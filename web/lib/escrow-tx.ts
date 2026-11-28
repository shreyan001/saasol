import {
  AccountRole,
  address,
  appendTransactionMessageInstruction,
  blockhash,
  compileTransaction,
  createTransactionMessage,
  getAddressEncoder,
  getBase64EncodedWireTransaction,
  getI64Encoder,
  getProgramDerivedAddress,
  getU64Encoder,
  isAddress,
  pipe,
  setTransactionMessageConfig,
  setTransactionMessageFeePayer,
  setTransactionMessageLifetimeUsingBlockhash,
  type Address,
  type Instruction,
} from '@solana/kit';
import {
  ContractMode,
  ListingArchetype,
  PDA_SEEDS,
  PLACEHOLDER_PROGRAM_IDS,
} from '@sassol/shared';
import { DEVNET_USDC_MINT } from './catalog';

const TOKEN_2022_PROGRAM_ID = address('TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb');
const SYSTEM_PROGRAM_ID = address('11111111111111111111111111111111');
const DEFAULT_PREVIEW_PAYER = address('11111111111111111111111111111112');
const PLACEHOLDER_BLOCKHASH = blockhash('11111111111111111111111111111111');

const addressEncoder = getAddressEncoder();
const u64Encoder = getU64Encoder();
const i64Encoder = getI64Encoder();

export function getEscrowProgramId(): Address {
  const envId = process.env.NEXT_PUBLIC_SASSOL_ESCROW_PROGRAM_ID;
  if (envId && isAddress(envId)) {
    return envId;
  }
  return PLACEHOLDER_PROGRAM_IDS.sassolEscrow;
}

export async function computeSha256Bytes(input: string): Promise<Uint8Array> {
  const encoded = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return new Uint8Array(digest);
}

export async function computeSha256Hex(input: string): Promise<string> {
  const bytes = await computeSha256Bytes(input);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

async function anchorDiscriminator(ixName: string): Promise<Uint8Array> {
  const digest = await computeSha256Bytes(`global:${ixName}`);
  return digest.slice(0, 8);
}

function concatBytes(...chunks: readonly ArrayLike<number>[]): Uint8Array {
  const total = chunks.reduce((acc, c) => acc + c.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

function encodeBorshString(value: string): Uint8Array {
  const utf8 = new TextEncoder().encode(value);
  const len = new Uint8Array(4);
  new DataView(len.buffer).setUint32(0, utf8.length, true);
  return concatBytes(len, utf8);
}

function hexToBytes32(hex: string): Uint8Array {
  const clean = hex.replace(/^0x/, '').padEnd(64, '0').slice(0, 64);
  const out = new Uint8Array(32);
  for (let i = 0; i < 32; i++) {
    out[i] = Number.parseInt(clean.slice(i * 2, i * 2 + 2), 16) || 0;
  }
  return out;
}

function encodeArchetype(archetype: ListingArchetype): Uint8Array {
  return new Uint8Array([archetype === ListingArchetype.ProprietaryAttested ? 0 : 1]);
}

function encodeContractMode(mode: ContractMode): Uint8Array {
  switch (mode) {
    case ContractMode.PreLaunchBet:
      return new Uint8Array([0]);
    case ContractMode.YearlyEscrow:
      return new Uint8Array([1]);
    case ContractMode.LifetimeDeal:
      return new Uint8Array([2]);
    case ContractMode.RecurringEscrow:
      return new Uint8Array([3]);
  }
}

export async function deriveProtocolConfigPda(
  programAddress: Address = getEscrowProgramId()
): Promise<Address> {
  const [pda] = await getProgramDerivedAddress({
    programAddress,
    seeds: [PDA_SEEDS.config],
  });
  return pda;
}

export async function deriveProductPda(
  productId: number | bigint,
  programAddress: Address = getEscrowProgramId()
): Promise<Address> {
  const [pda] = await getProgramDerivedAddress({
    programAddress,
    seeds: [PDA_SEEDS.product, u64Encoder.encode(BigInt(productId))],
  });
  return pda;
}

export async function deriveAgreementPda(
  agreementId: number | bigint,
  programAddress: Address = getEscrowProgramId()
): Promise<Address> {
  const [pda] = await getProgramDerivedAddress({
    programAddress,
    seeds: [PDA_SEEDS.agreement, u64Encoder.encode(BigInt(agreementId))],
  });
  return pda;
}

export async function deriveAgreementVaultPda(
  agreementId: number | bigint,
  programAddress: Address = getEscrowProgramId()
): Promise<Address> {
  const [pda] = await getProgramDerivedAddress({
    programAddress,
    seeds: [PDA_SEEDS.agreementVault, u64Encoder.encode(BigInt(agreementId))],
  });
  return pda;
}

export async function deriveOpsVaultPda(
  productId: number | bigint,
  programAddress: Address = getEscrowProgramId()
): Promise<Address> {
  const [pda] = await getProgramDerivedAddress({
    programAddress,
    seeds: [PDA_SEEDS.opsVault, u64Encoder.encode(BigInt(productId))],
  });
  return pda;
}

export async function deriveContingencyVaultPda(
  productId: number | bigint,
  programAddress: Address = getEscrowProgramId()
): Promise<Address> {
  const [pda] = await getProgramDerivedAddress({
    programAddress,
    seeds: [PDA_SEEDS.contingencyVault, u64Encoder.encode(BigInt(productId))],
  });
  return pda;
}

export interface EscrowPdaBundle {
  readonly programId: Address;
  readonly protocolConfig: Address;
  readonly product: Address;
  readonly opsVault: Address;
  readonly contingencyVault: Address;
  readonly agreement: Address;
  readonly agreementVault: Address;
}

export async function deriveEscrowPdaBundle(
  productId: number,
  agreementId = 1,
  programId: Address = getEscrowProgramId()
): Promise<EscrowPdaBundle> {
  const [protocolConfig, product, opsVault, contingencyVault, agreement, agreementVault] =
    await Promise.all([
      deriveProtocolConfigPda(programId),
      deriveProductPda(productId, programId),
      deriveOpsVaultPda(productId, programId),
      deriveContingencyVaultPda(productId, programId),
      deriveAgreementPda(agreementId, programId),
      deriveAgreementVaultPda(agreementId, programId),
    ]);

  return {
    programId,
    protocolConfig,
    product,
    opsVault,
    contingencyVault,
    agreement,
    agreementVault,
  };
}

export interface TxPreviewResult {
  readonly instructionName: string;
  readonly programId: Address;
  readonly pdas: EscrowPdaBundle;
  readonly instruction: Instruction;
  readonly txVersion: 1 | 0;
  readonly walletSupportsV1: boolean;
  readonly wireBase64: string;
  readonly byteSize: number;
  readonly maxBytes: number;
  readonly accountCount: number;
  readonly previewNote: string;
}

function safeAddress(candidate: string | null | undefined, fallback: Address): Address {
  if (candidate && isAddress(candidate)) {
    return candidate;
  }
  return fallback;
}

function compilePreviewInstruction(params: {
  readonly instructionName: string;
  readonly instruction: Instruction;
  readonly payer: Address;
  readonly supportsV1: boolean;
  readonly pdas: EscrowPdaBundle;
  readonly previewNote: string;
}): TxPreviewResult {
  const txVersion: 1 | 0 = params.supportsV1 ? 1 : 0;

  const baseMessage = pipe(
    createTransactionMessage({ version: txVersion }),
    (m) => setTransactionMessageFeePayer(params.payer, m),
    (m) => setTransactionMessageLifetimeUsingBlockhash({ blockhash: PLACEHOLDER_BLOCKHASH, lastValidBlockHeight: 0n }, m),
    (m) => appendTransactionMessageInstruction(params.instruction, m)
  );

  const finalMessage =
    txVersion === 1
      ? setTransactionMessageConfig(
          {
            computeUnitLimit: 180_000,
            loadedAccountsDataSizeLimit: 65_536,
            priorityFeeLamports: 5_000n,
          },
          baseMessage as Extract<typeof baseMessage, { version: 1 }>
        )
      : baseMessage;

  const compiled = compileTransaction(finalMessage);
  const wireBase64 = getBase64EncodedWireTransaction(compiled);
  const byteSize = Math.ceil((wireBase64.length * 3) / 4);

  return {
    instructionName: params.instructionName,
    programId: params.pdas.programId,
    pdas: params.pdas,
    instruction: params.instruction,
    txVersion,
    walletSupportsV1: params.supportsV1,
    wireBase64,
    byteSize,
    maxBytes: txVersion === 1 ? 4096 : 1232,
    accountCount: params.instruction.accounts?.length ?? 0,
    previewNote: params.previewNote,
  };
}

export async function buildSubscribeTxPreview(params: {
  readonly productId: number;
  readonly agreementId: number;
  readonly periods: number;
  readonly mode: ContractMode;
  readonly subscriberAddress?: string | null;
  readonly refundToAddress?: string | null;
  readonly stewardAddress?: string | null;
  readonly supportsV1: boolean;
}): Promise<TxPreviewResult> {
  const payer = safeAddress(params.subscriberAddress, DEFAULT_PREVIEW_PAYER);
  const refundTo = safeAddress(params.refundToAddress, payer);
  const pdas = await deriveEscrowPdaBundle(params.productId, params.agreementId);
  const mint = address(DEVNET_USDC_MINT);

  const disc = await anchorDiscriminator('subscribe');
  const data = concatBytes(
    disc,
    u64Encoder.encode(BigInt(params.productId)),
    u64Encoder.encode(BigInt(params.periods)),
    encodeContractMode(params.mode),
    addressEncoder.encode(refundTo)
  );

  const instruction: Instruction = {
    programAddress: pdas.programId,
    accounts: [
      { address: payer, role: AccountRole.WRITABLE_SIGNER },
      { address: pdas.protocolConfig, role: AccountRole.WRITABLE },
      { address: pdas.product, role: AccountRole.WRITABLE },
      { address: pdas.agreement, role: AccountRole.WRITABLE },
      { address: pdas.agreementVault, role: AccountRole.WRITABLE },
      { address: mint, role: AccountRole.READONLY },
      { address: TOKEN_2022_PROGRAM_ID, role: AccountRole.READONLY },
      { address: SYSTEM_PROGRAM_ID, role: AccountRole.READONLY },
    ],
    data,
  };

  return compilePreviewInstruction({
    instructionName: 'subscribe',
    instruction,
    payer,
    supportsV1: params.supportsV1,
    pdas,
    previewNote: `Single atomic subscribe(${params.productId}, ${params.periods} periods, ${params.mode}) transferring USDC into AgreementVault PDA.`,
  });
}

export async function buildReleasePeriodTxPreview(params: {
  readonly productId: number;
  readonly agreementId: number;
  readonly stewardAddress: string;
  readonly crankSignerAddress?: string | null;
  readonly supportsV1: boolean;
}): Promise<TxPreviewResult> {
  const payer = safeAddress(params.crankSignerAddress, DEFAULT_PREVIEW_PAYER);
  const steward = safeAddress(params.stewardAddress, DEFAULT_PREVIEW_PAYER);
  const pdas = await deriveEscrowPdaBundle(params.productId, params.agreementId);

  const disc = await anchorDiscriminator('release_period');
  const data = concatBytes(disc, u64Encoder.encode(BigInt(params.agreementId)));

  const instruction: Instruction = {
    programAddress: pdas.programId,
    accounts: [
      { address: payer, role: AccountRole.WRITABLE_SIGNER },
      { address: pdas.protocolConfig, role: AccountRole.READONLY },
      { address: pdas.product, role: AccountRole.WRITABLE },
      { address: pdas.agreement, role: AccountRole.WRITABLE },
      { address: pdas.agreementVault, role: AccountRole.WRITABLE },
      { address: pdas.opsVault, role: AccountRole.WRITABLE },
      { address: pdas.contingencyVault, role: AccountRole.WRITABLE },
      { address: steward, role: AccountRole.WRITABLE },
      { address: TOKEN_2022_PROGRAM_ID, role: AccountRole.READONLY },
    ],
    data,
  };

  return compilePreviewInstruction({
    instructionName: 'release_period',
    instruction,
    payer,
    supportsV1: params.supportsV1,
    pdas,
    previewNote:
      'Permissionless crank executing atomic 4-way zero-leak split (47.5% Steward / 30% OpsVault / 20% Contingency / 2.5% Treasury).',
  });
}

export async function buildClaimRefundTxPreview(params: {
  readonly productId: number;
  readonly agreementId: number;
  readonly refundToAddress?: string | null;
  readonly callerAddress?: string | null;
  readonly supportsV1: boolean;
}): Promise<TxPreviewResult> {
  const payer = safeAddress(params.callerAddress, DEFAULT_PREVIEW_PAYER);
  const refundTo = safeAddress(params.refundToAddress, payer);
  const pdas = await deriveEscrowPdaBundle(params.productId, params.agreementId);

  const disc = await anchorDiscriminator('claim_refund');
  const data = concatBytes(disc, u64Encoder.encode(BigInt(params.agreementId)));

  const instruction: Instruction = {
    programAddress: pdas.programId,
    accounts: [
      { address: payer, role: AccountRole.WRITABLE_SIGNER },
      { address: pdas.protocolConfig, role: AccountRole.READONLY },
      { address: pdas.product, role: AccountRole.READONLY },
      { address: pdas.agreement, role: AccountRole.WRITABLE },
      { address: pdas.agreementVault, role: AccountRole.WRITABLE },
      { address: pdas.contingencyVault, role: AccountRole.WRITABLE },
      { address: refundTo, role: AccountRole.WRITABLE },
      { address: TOKEN_2022_PROGRAM_ID, role: AccountRole.READONLY },
    ],
    data,
  };

  return compilePreviewInstruction({
    instructionName: 'claim_refund',
    instruction,
    payer,
    supportsV1: params.supportsV1,
    pdas,
    previewNote:
      'Permissionless pro-rata refund returning unreleased escrow + 20% contingency contribution when abandoned, missed launch deadline, or expired grace window.',
  });
}

export async function buildRegisterProductTxPreview(params: {
  readonly nextProductId: number;
  readonly stewardAddress?: string | null;
  readonly enclaveSignerAddress?: string | null;
  readonly archetype: ListingArchetype;
  readonly pricePerPeriodAtomic: bigint;
  readonly periodSecs: number;
  readonly graceSecs: number;
  readonly launchDeadlineTs: number;
  readonly openSourcePledgeSubs: number;
  readonly openBiddingEnabled: boolean;
  readonly dataFlowHashHex: string;
  readonly agreementUri: string;
  readonly walkawayBundleUri: string;
  readonly supportsV1: boolean;
}): Promise<TxPreviewResult> {
  const steward = safeAddress(params.stewardAddress, DEFAULT_PREVIEW_PAYER);
  const enclaveSigner = safeAddress(params.enclaveSignerAddress, steward);
  const pdas = await deriveEscrowPdaBundle(params.nextProductId, 1);

  const disc = await anchorDiscriminator('register_product');
  const data = concatBytes(
    disc,
    encodeArchetype(params.archetype),
    addressEncoder.encode(enclaveSigner),
    u64Encoder.encode(params.pricePerPeriodAtomic),
    i64Encoder.encode(BigInt(params.periodSecs)),
    i64Encoder.encode(BigInt(params.graceSecs)),
    i64Encoder.encode(BigInt(params.launchDeadlineTs)),
    u64Encoder.encode(BigInt(params.openSourcePledgeSubs)),
    new Uint8Array([params.openBiddingEnabled ? 1 : 0]),
    hexToBytes32(params.dataFlowHashHex),
    encodeBorshString(params.agreementUri.slice(0, 128)),
    encodeBorshString(params.walkawayBundleUri.slice(0, 128))
  );

  const instruction: Instruction = {
    programAddress: pdas.programId,
    accounts: [
      { address: steward, role: AccountRole.WRITABLE_SIGNER },
      { address: pdas.protocolConfig, role: AccountRole.WRITABLE },
      { address: pdas.product, role: AccountRole.WRITABLE },
      { address: pdas.opsVault, role: AccountRole.WRITABLE },
      { address: pdas.contingencyVault, role: AccountRole.WRITABLE },
      { address: address(DEVNET_USDC_MINT), role: AccountRole.READONLY },
      { address: TOKEN_2022_PROGRAM_ID, role: AccountRole.READONLY },
      { address: SYSTEM_PROGRAM_ID, role: AccountRole.READONLY },
    ],
    data,
  };

  return compilePreviewInstruction({
    instructionName: 'register_product',
    instruction,
    payer: steward,
    supportsV1: params.supportsV1,
    pdas,
    previewNote: `Anchors ${params.archetype} product + DataFlowAgreement SHA-256 hash + OpsVault & ContingencyVault PDAs.`,
  });
}

export async function buildDeclareAbandonedTxPreview(params: {
  readonly productId: number;
  readonly stewardAddress?: string | null;
  readonly reasonCode: number;
  readonly supportsV1: boolean;
}): Promise<TxPreviewResult> {
  const steward = safeAddress(params.stewardAddress, DEFAULT_PREVIEW_PAYER);
  const pdas = await deriveEscrowPdaBundle(params.productId, 1);

  const disc = await anchorDiscriminator('declare_abandoned');
  const data = concatBytes(
    disc,
    u64Encoder.encode(BigInt(params.productId)),
    new Uint8Array([params.reasonCode & 0xff])
  );

  const instruction: Instruction = {
    programAddress: pdas.programId,
    accounts: [
      { address: steward, role: AccountRole.WRITABLE_SIGNER },
      { address: pdas.product, role: AccountRole.WRITABLE },
    ],
    data,
  };

  return compilePreviewInstruction({
    instructionName: 'declare_abandoned',
    instruction,
    payer: steward,
    supportsV1: params.supportsV1,
    pdas,
    previewNote:
      'Irreversible steward killswitch setting ProductStatus::Abandoned and unlocking instant pro-rata + 20% contingency refunds.',
  });
}
