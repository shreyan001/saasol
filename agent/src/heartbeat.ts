import crypto from 'node:crypto';
import {
  AccountRole,
  address,
  appendTransactionMessageInstruction,
  blockhash,
  createClient,
  createTransactionMessage,
  extendClient,
  getBase64EncodedWireTransaction,
  getProgramDerivedAddress,
  getSignatureFromTransaction,
  isAddress,
  pipe,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
  signTransactionMessageWithSigners,
  type Address,
  type Instruction,
} from '@solana/kit';
import { solanaRpc } from '@solana/kit-plugin-rpc';
import { PDA_SEEDS, PLACEHOLDER_PROGRAM_IDS } from '@sassol/shared';
import type { AgentConfig } from './config.js';
import type { EnclaveKeyMaterial, RuntimeMode } from './enclaveKeys.js';
import type { MerkleTraceAccumulator } from './inference.js';

export interface HeartbeatStatus {
  readonly lastHeartbeatPeriod: number;
  readonly lastHeartbeatTs: number;
  readonly latestTraceRoot: string;
  readonly nextHeartbeatInSecs: number;
  readonly periodSecs: number;
  readonly graceSecs: number;
  readonly productId: string;
  readonly productPda: string;
  readonly escrowProgramId: string;
  readonly enclavePubkey: string;
  readonly attestationPda: string;
  readonly mode: RuntimeMode;
  readonly lastTxSignature: string | null;
  readonly lastError: string | null;
}

export interface HeartbeatPreviewResult {
  readonly preview: true;
  readonly submitted: boolean;
  readonly transactionVersion: 1;
  readonly period: number;
  readonly latestTraceRoot: string;
  readonly txSignature: string;
  readonly wireTransactionBase64: string;
  readonly status: HeartbeatStatus;
}

function u64ToLeBytes(value: bigint): Uint8Array {
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64LE(value);
  return Uint8Array.from(buf);
}

function anchorDiscriminator(ixName: string): Uint8Array {
  const hash = crypto.createHash('sha256').update(`global:${ixName}`).digest();
  return Uint8Array.from(hash.subarray(0, 8));
}

const HEARTBEAT_DISCRIMINATOR = anchorDiscriminator('heartbeat');
const FALLBACK_PREVIEW_BLOCKHASH = blockhash('11111111111111111111111111111111');

export function createEnclaveSolanaClient(
  config: AgentConfig,
  keys: EnclaveKeyMaterial
) {
  return createClient()
    .use((client) => extendClient(client, { payer: keys.enclaveSigner }))
    .use(
      solanaRpc({
        rpcUrl: config.solanaRpcUrl,
        transactionConfig: { version: 1 },
      })
    );
}

export class HeartbeatEngine {
  private readonly solanaClient: ReturnType<typeof createEnclaveSolanaClient>;
  private readonly escrowProgramAddress: Address;
  private lastHeartbeatPeriod = 0;
  private lastHeartbeatTs = 0;
  private lastTxSignature: string | null = null;
  private lastError: string | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(
    private readonly config: AgentConfig,
    private readonly keys: EnclaveKeyMaterial,
    private readonly traceAccumulator: MerkleTraceAccumulator
  ) {
    this.solanaClient = createEnclaveSolanaClient(config, keys);
    this.escrowProgramAddress = isAddress(config.escrowProgramId)
      ? address(config.escrowProgramId)
      : PLACEHOLDER_PROGRAM_IDS.sassolEscrow;
  }

  public async deriveProductPda(): Promise<Address> {
    const [productPda] = await getProgramDerivedAddress({
      programAddress: this.escrowProgramAddress,
      seeds: [PDA_SEEDS.product, u64ToLeBytes(this.config.productId)],
    });
    return productPda;
  }

  public async fetchCurrentSlot(timeoutMs = 2_000): Promise<number> {
    try {
      const slotBigInt = await Promise.race([
        this.solanaClient.rpc.getSlot().send(),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('RPC getSlot timeout')), timeoutMs)
        ),
      ]);
      return Number(slotBigInt);
    } catch {
      return 0;
    }
  }

  public async getStatus(): Promise<HeartbeatStatus> {
    const productPda = await this.deriveProductPda();
    const nowSecs = Math.floor(Date.now() / 1000);
    const nextHeartbeatInSecs =
      this.lastHeartbeatTs === 0
        ? 0
        : Math.max(0, this.lastHeartbeatTs + this.config.demoPeriodSecs - nowSecs);

    return {
      lastHeartbeatPeriod: this.lastHeartbeatPeriod,
      lastHeartbeatTs: this.lastHeartbeatTs,
      latestTraceRoot: this.traceAccumulator.getRootHex(),
      nextHeartbeatInSecs,
      periodSecs: this.config.demoPeriodSecs,
      graceSecs: this.config.demoGraceSecs,
      productId: this.config.productId.toString(),
      productPda,
      escrowProgramId: this.escrowProgramAddress,
      enclavePubkey: this.keys.enclavePubkey,
      attestationPda: this.keys.attestationPda,
      mode: this.keys.mode,
      lastTxSignature: this.lastTxSignature,
      lastError: this.lastError,
    };
  }

  public async buildHeartbeatInstruction(
    period: number,
    traceRootBytes: Uint8Array
  ): Promise<Instruction> {
    if (traceRootBytes.length !== 32) {
      throw new Error(`latestTraceRoot must be 32 bytes, got ${traceRootBytes.length}`);
    }

    const productPda = await this.deriveProductPda();
    const data = new Uint8Array(8 + 8 + 8 + 32);
    data.set(HEARTBEAT_DISCRIMINATOR, 0);
    data.set(u64ToLeBytes(this.config.productId), 8);
    data.set(u64ToLeBytes(BigInt(period)), 16);
    data.set(traceRootBytes, 24);

    const accounts = [
      { address: productPda, role: AccountRole.WRITABLE },
      { address: this.keys.enclavePubkey, role: AccountRole.READONLY_SIGNER },
      ...(this.keys.ccVerified
        ? [{ address: this.keys.attestationPda, role: AccountRole.READONLY }]
        : []),
    ];

    return {
      programAddress: this.escrowProgramAddress,
      accounts,
      data,
    };
  }

  public async previewHeartbeat(options?: {
    period?: number;
    submitOnChain?: boolean;
    dryRun?: boolean;
  }): Promise<HeartbeatPreviewResult> {
    const requestedPeriod =
      typeof options?.period === 'number' &&
      Number.isSafeInteger(options.period) &&
      options.period > this.lastHeartbeatPeriod
        ? options.period
        : this.lastHeartbeatPeriod + 1;

    const traceRootBytes = this.traceAccumulator.getRootBytes();
    const traceRootHex = this.traceAccumulator.getRootHex();
    const instruction = await this.buildHeartbeatInstruction(requestedPeriod, traceRootBytes);

    let latestBlockhash: { blockhash: ReturnType<typeof blockhash>; lastValidBlockHeight: bigint } =
      {
        blockhash: FALLBACK_PREVIEW_BLOCKHASH,
        lastValidBlockHeight: 0n,
      };

    if (options?.submitOnChain) {
      const { value } = await this.solanaClient.rpc.getLatestBlockhash().send();
      latestBlockhash = value;
    }

    const txMessage = pipe(
      createTransactionMessage({ version: 1 }),
      (tx) => setTransactionMessageFeePayerSigner(this.keys.enclaveSigner, tx),
      (tx) => setTransactionMessageLifetimeUsingBlockhash(latestBlockhash, tx),
      (tx) => appendTransactionMessageInstruction(instruction, tx)
    );

    const signedTx = await signTransactionMessageWithSigners(txMessage);
    const txSignature = getSignatureFromTransaction(signedTx);
    const wireTransactionBase64 = getBase64EncodedWireTransaction(signedTx);

    let submitted = false;
    if (options?.submitOnChain) {
      try {
        await this.solanaClient.rpc
          .sendTransaction(wireTransactionBase64, { encoding: 'base64' })
          .send();
        submitted = true;
        this.lastError = null;
      } catch (err) {
        this.lastError = err instanceof Error ? err.message : 'Failed to submit heartbeat tx';
      }
    }

    if (!options?.dryRun) {
      this.lastHeartbeatPeriod = requestedPeriod;
      this.lastHeartbeatTs = Math.floor(Date.now() / 1000);
      this.lastTxSignature = txSignature;
    }

    const status = await this.getStatus();

    return {
      preview: true,
      submitted,
      transactionVersion: 1,
      period: requestedPeriod,
      latestTraceRoot: traceRootHex,
      txSignature,
      wireTransactionBase64,
      status,
    };
  }

  public start(): void {
    if (this.timer) return;
    const intervalMs = Math.max(5_000, this.config.demoPeriodSecs * 1000);
    this.timer = setInterval(() => {
      void this.previewHeartbeat({
        submitOnChain: this.keys.mode === 'live',
      }).catch((err: unknown) => {
        this.lastError = err instanceof Error ? err.message : 'Heartbeat crank error';
      });
    }, intervalMs);
    this.timer.unref();
  }

  public stop(): void {
    if (!this.timer) return;
    clearInterval(this.timer);
    this.timer = null;
  }
}
