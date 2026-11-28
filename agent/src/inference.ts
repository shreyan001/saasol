import crypto from 'node:crypto';
import type { AgentConfig } from './config.js';
import {
  deriveE2eeAesKey,
  signDigestWithEnclave,
  type EnclaveKeyMaterial,
  type RuntimeMode,
} from './enclaveKeys.js';

export class InferenceInputError extends Error {
  constructor(
    message: string,
    public readonly statusCode: 400 | 502 = 400
  ) {
    super(message);
    this.name = 'InferenceInputError';
  }
}

export type EncryptedPromptEnvelope =
  | {
      readonly alg: 'plain-devnet';
      readonly prompt: string;
    }
  | {
      readonly alg: 'aes-256-gcm-x25519' | 'aes-256-gcm';
      readonly clientPublicKey: string;
      readonly iv: string;
      readonly ciphertext: string;
      readonly authTag: string;
      readonly salt?: string;
    };

export type EncryptedReplyEnvelope =
  | {
      readonly alg: 'plain-devnet';
      readonly content: string;
    }
  | {
      readonly alg: 'aes-256-gcm-x25519';
      readonly enclaveX25519PublicKey: string;
      readonly iv: string;
      readonly ciphertext: string;
      readonly authTag: string;
      readonly salt: string;
    };

export interface InferenceReceipt {
  readonly receiptHash: string;
  readonly agreementId: string | null;
  readonly promptHash: string;
  readonly replyHash: string;
  readonly model: string;
  readonly timestamp: number;
  readonly zeroTraining: true;
  readonly signature: string;
  readonly tokensUsed: number;
  readonly costUsdcAtomic: string;
  readonly settlementChannelId: string;
  readonly mode: RuntimeMode;
  readonly merkleRoot: string;
}

export interface ConfidentialChatResult {
  readonly encryptedReply: EncryptedReplyEnvelope;
  readonly receiptHash: string;
  readonly signature: string;
  readonly tokensUsed: number;
  readonly costUsdcAtomic: string;
  readonly settlementChannelId: string;
  readonly model: string;
  readonly zeroTraining: true;
  readonly timestamp: number;
  readonly mode: RuntimeMode;
  readonly merkleRoot: string;
}

const MAX_PROMPT_CHARS = 32_768;
const MAX_STORED_RECEIPTS = 500;
const ZERO_HASH_HEX = '00'.repeat(32);

export function sha256Hex(input: string | Uint8Array): string {
  return crypto.createHash('sha256').update(input).digest('hex');
}

export function computeReceiptHash(params: {
  agreementId: string | null;
  promptHash: string;
  replyHash: string;
  model: string;
  timestamp: number;
  zeroTraining: true;
}): string {
  const canonical = JSON.stringify({
    agreementId: params.agreementId,
    promptHash: params.promptHash,
    replyHash: params.replyHash,
    model: params.model,
    timestamp: params.timestamp,
    zeroTraining: params.zeroTraining,
  });
  return sha256Hex(canonical);
}

/**
 * Deterministic binary SHA-256 Merkle tree accumulator for execution/data-flow receipts.
 */
export class MerkleTraceAccumulator {
  private readonly leaves: Uint8Array[] = [];
  private cachedRoot: Uint8Array = new Uint8Array(32);

  public appendLeaf(leafDigest32: Uint8Array): Uint8Array {
    if (leafDigest32.length !== 32) {
      throw new Error(`Merkle leaf must be 32 bytes, got ${leafDigest32.length}`);
    }
    this.leaves.push(Uint8Array.from(leafDigest32));
    this.cachedRoot = computeMerkleRoot(this.leaves);
    return this.getRootBytes();
  }

  public getLeafCount(): number {
    return this.leaves.length;
  }

  public getRootBytes(): Uint8Array {
    return Uint8Array.from(this.cachedRoot);
  }

  public getRootHex(): string {
    return this.leaves.length === 0
      ? ZERO_HASH_HEX
      : Buffer.from(this.cachedRoot).toString('hex');
  }
}

export function computeMerkleRoot(leaves: readonly Uint8Array[]): Uint8Array {
  if (leaves.length === 0) {
    return new Uint8Array(32);
  }
  let level: Uint8Array[] = leaves.map((leaf) => Uint8Array.from(leaf));
  while (level.length > 1) {
    const next: Uint8Array[] = [];
    for (let i = 0; i < level.length; i += 2) {
      const left = level[i]!;
      const right = level[i + 1] ?? left;
      const hash = crypto
        .createHash('sha256')
        .update(left)
        .update(right)
        .digest();
      next.push(Uint8Array.from(hash));
    }
    level = next;
  }
  return level[0]!;
}

function decryptPromptEnvelope(
  envelope: unknown,
  keys: EnclaveKeyMaterial,
  config: AgentConfig
): {
  prompt: string;
  replyTargetPublicKey: string | null;
} {
  if (!envelope || typeof envelope !== 'object' || Array.isArray(envelope)) {
    throw new InferenceInputError('encryptedPrompt must be a valid object envelope');
  }

  const candidate = envelope as Record<string, unknown>;
  if (candidate.alg === 'plain-devnet') {
    if (keys.mode === 'live' && !config.allowPlainDevnet) {
      throw new InferenceInputError(
        'Plaintext devnet envelope is disabled in live hardware TEE mode; use aes-256-gcm-x25519'
      );
    }
    if (typeof candidate.prompt !== 'string' || candidate.prompt.trim().length === 0) {
      throw new InferenceInputError('plain-devnet envelope requires a non-empty prompt string');
    }
    if (candidate.prompt.length > MAX_PROMPT_CHARS) {
      throw new InferenceInputError(`Prompt exceeds maximum ${MAX_PROMPT_CHARS} characters`);
    }
    return { prompt: candidate.prompt, replyTargetPublicKey: null };
  }

  if (candidate.alg === 'aes-256-gcm-x25519' || candidate.alg === 'aes-256-gcm') {
    if (
      typeof candidate.clientPublicKey !== 'string' ||
      typeof candidate.iv !== 'string' ||
      typeof candidate.ciphertext !== 'string' ||
      typeof candidate.authTag !== 'string'
    ) {
      throw new InferenceInputError(
        'E2EE envelope requires clientPublicKey, iv, ciphertext, and authTag'
      );
    }

    try {
      const iv = Buffer.from(candidate.iv, 'base64');
      const authTag = Buffer.from(candidate.authTag, 'base64');
      const ciphertext = Buffer.from(candidate.ciphertext, 'base64');
      const salt =
        typeof candidate.salt === 'string' && candidate.salt.length > 0
          ? Buffer.from(candidate.salt, 'base64')
          : Buffer.alloc(0);

      if (iv.length !== 12) {
        throw new Error('AES-256-GCM requires a 12-byte IV');
      }
      if (authTag.length !== 16) {
        throw new Error('AES-256-GCM requires a 16-byte authTag');
      }

      const aesKey = deriveE2eeAesKey(keys.x25519PrivateKey, candidate.clientPublicKey, salt);
      const decipher = crypto.createDecipheriv('aes-256-gcm', aesKey, iv);
      decipher.setAuthTag(authTag);
      const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString(
        'utf8'
      );

      if (decrypted.trim().length === 0 || decrypted.length > MAX_PROMPT_CHARS) {
        throw new Error('Decrypted prompt length out of bounds');
      }

      return {
        prompt: decrypted,
        replyTargetPublicKey: candidate.clientPublicKey,
      };
    } catch (err) {
      throw new InferenceInputError(
        `Failed to decrypt E2EE prompt: ${err instanceof Error ? err.message : 'invalid ciphertext'}`
      );
    }
  }

  throw new InferenceInputError('Unsupported encryptedPrompt algorithm');
}

function encryptReply(
  replyText: string,
  keys: EnclaveKeyMaterial,
  clientPublicKey: string | null
): EncryptedReplyEnvelope {
  if (!clientPublicKey) {
    return { alg: 'plain-devnet', content: replyText };
  }

  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const aesKey = deriveE2eeAesKey(keys.x25519PrivateKey, clientPublicKey, salt);
  const cipher = crypto.createCipheriv('aes-256-gcm', aesKey, iv);
  const ciphertext = Buffer.concat([cipher.update(replyText, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return {
    alg: 'aes-256-gcm-x25519',
    enclaveX25519PublicKey: keys.x25519PublicKey,
    iv: iv.toString('base64'),
    ciphertext: ciphertext.toString('base64'),
    authTag: authTag.toString('base64'),
    salt: salt.toString('base64'),
  };
}

export type FetchLike = typeof fetch;

export class ConfidentialInferenceEngine {
  private readonly receipts: InferenceReceipt[] = [];
  public readonly traceAccumulator = new MerkleTraceAccumulator();
  private readonly fetchFn: FetchLike;

  constructor(
    private readonly config: AgentConfig,
    private readonly keys: EnclaveKeyMaterial,
    fetchFn: FetchLike = fetch
  ) {
    this.fetchFn = fetchFn;
  }

  private async runLlmCompletion(prompt: string): Promise<{
    replyText: string;
    tokensUsed: number;
    model: string;
  }> {
    if (!this.config.teeInferenceApiKey) {
      const replyText = `[devnet-sim:${this.config.teeInferenceModel}] Attested enclave processed prompt (${prompt.length} chars) with zero-training receipt policy. Configure TEE_INFERENCE_API_KEY + hardware TEE socket for live LLM completions.`;
      const tokensUsed = Math.max(16, Math.ceil((prompt.length + replyText.length) / 4));
      return {
        replyText,
        tokensUsed,
        model: this.config.teeInferenceModel,
      };
    }

    const endpoint = `${this.config.teeInferenceBaseUrl}/chat/completions`;
    let response: Response;
    try {
      response = await this.fetchFn(endpoint, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${this.config.teeInferenceApiKey}`,
        },
        body: JSON.stringify({
          model: this.config.teeInferenceModel,
          messages: [
            {
              role: 'system',
              content:
                'You are SASSOL Confidential AI running inside a verifiable private enclave. Zero-training guarantee is active.',
            },
            { role: 'user', content: prompt },
          ],
          temperature: 0.2,
        }),
        signal: AbortSignal.timeout(30_000),
      });
    } catch {
      throw new InferenceInputError('Confidential LLM upstream request failed', 502);
    }

    if (!response.ok) {
      throw new InferenceInputError(
        `Confidential LLM upstream returned HTTP ${response.status}`,
        502
      );
    }

    const data = (await response.json()) as {
      model?: string;
      choices?: Array<{ message?: { content?: string } }>;
      usage?: { total_tokens?: number };
    };
    const content = data.choices?.[0]?.message?.content;
    if (typeof content !== 'string' || content.length === 0) {
      throw new InferenceInputError('Confidential LLM upstream returned empty completion', 502);
    }

    const tokensUsed =
      typeof data.usage?.total_tokens === 'number' && data.usage.total_tokens > 0
        ? data.usage.total_tokens
        : Math.max(16, Math.ceil((prompt.length + content.length) / 4));

    return {
      replyText: content,
      tokensUsed,
      model: typeof data.model === 'string' && data.model ? data.model : this.config.teeInferenceModel,
    };
  }

  public computeMeteredCostAtomic(tokensUsed: number): bigint {
    const tokenCost =
      (BigInt(Math.max(1, tokensUsed)) * this.config.x402PricePer1kTokensAtomic + 999n) / 1000n;
    return tokenCost > this.config.x402MinPriceAtomic
      ? tokenCost
      : this.config.x402MinPriceAtomic;
  }

  public async executeConfidentialChat(params: {
    encryptedPrompt: unknown;
    agreementId: string | null;
    settlementChannelId: string;
  }): Promise<ConfidentialChatResult> {
    const { prompt, replyTargetPublicKey } = decryptPromptEnvelope(
      params.encryptedPrompt,
      this.keys,
      this.config
    );

    const { replyText, tokensUsed, model } = await this.runLlmCompletion(prompt);
    const costUsdcAtomic = this.computeMeteredCostAtomic(tokensUsed);
    const timestamp = Math.floor(Date.now() / 1000);
    const promptHash = sha256Hex(prompt);
    const replyHash = sha256Hex(replyText);

    const receiptHash = computeReceiptHash({
      agreementId: params.agreementId,
      promptHash,
      replyHash,
      model,
      timestamp,
      zeroTraining: true,
    });

    const receiptDigest = Uint8Array.from(Buffer.from(receiptHash, 'hex'));
    const signature = await signDigestWithEnclave(this.keys, receiptDigest);
    this.traceAccumulator.appendLeaf(receiptDigest);
    const merkleRoot = this.traceAccumulator.getRootHex();

    const receipt: InferenceReceipt = {
      receiptHash,
      agreementId: params.agreementId,
      promptHash,
      replyHash,
      model,
      timestamp,
      zeroTraining: true,
      signature,
      tokensUsed,
      costUsdcAtomic: costUsdcAtomic.toString(),
      settlementChannelId: params.settlementChannelId,
      mode: this.keys.mode,
      merkleRoot,
    };

    if (this.receipts.length >= MAX_STORED_RECEIPTS) {
      this.receipts.shift();
    }
    this.receipts.push(receipt);

    const encryptedReply = encryptReply(replyText, this.keys, replyTargetPublicKey);

    return {
      encryptedReply,
      receiptHash,
      signature,
      tokensUsed,
      costUsdcAtomic: costUsdcAtomic.toString(),
      settlementChannelId: params.settlementChannelId,
      model,
      zeroTraining: true,
      timestamp,
      mode: this.keys.mode,
      merkleRoot,
    };
  }

  public getReceipts(): {
    latestTraceRoot: string;
    count: number;
    receipts: readonly InferenceReceipt[];
  } {
    return {
      latestTraceRoot: this.traceAccumulator.getRootHex(),
      count: this.receipts.length,
      receipts: [...this.receipts],
    };
  }
}
