import {
  DEFAULT_DEMO_GRACE_SECS,
  DEFAULT_DEMO_PERIOD_SECS,
  PLACEHOLDER_PROGRAM_IDS,
} from '@sassol/shared';

export type TeeAttestationMode = 'tdx' | 'sev-snp' | 'devnet-sim';

export interface AgentConfig {
  readonly port: number;
  readonly solanaRpcUrl: string;
  readonly escrowProgramId: string;
  readonly ccVerifierProgramId: string | null;
  readonly teeInferenceBaseUrl: string;
  readonly teeInferenceModel: string;
  readonly teeInferenceApiKey: string | null;
  readonly teeAttestationMode: TeeAttestationMode;
  readonly x402Network: string;
  readonly x402UsdcMint: string;
  readonly x402PricePer1kTokensAtomic: bigint;
  readonly x402MinPriceAtomic: bigint;
  readonly x402RecipientAddress: string | null;
  readonly demoPeriodSecs: number;
  readonly demoGraceSecs: number;
  readonly productId: bigint;
  readonly enclaveSeedHex: string | null;
  readonly allowPlainDevnet: boolean;
  readonly heartbeatAutoStart: boolean;
  readonly corsOrigin: string;
}

function parseAttestationMode(raw: string | undefined): TeeAttestationMode {
  if (raw === 'tdx' || raw === 'sev-snp' || raw === 'devnet-sim') {
    return raw;
  }
  return 'devnet-sim';
}

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const parsed = Number(raw);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function parsePositiveBigInt(raw: string | undefined, fallback: bigint): bigint {
  if (!raw || !/^\d+$/.test(raw.trim())) return fallback;
  const parsed = BigInt(raw.trim());
  return parsed > 0n ? parsed : fallback;
}

function parseNonNegativeBigInt(raw: string | undefined, fallback: bigint): bigint {
  if (!raw || !/^\d+$/.test(raw.trim())) return fallback;
  return BigInt(raw.trim());
}

function sanitizeInferenceBaseUrl(raw: string | undefined): string {
  const candidate = (raw || 'https://api.redpill.ai/v1').trim();
  const parsed = new URL(candidate);
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error(`Unsupported TEE_INFERENCE_BASE_URL protocol: ${parsed.protocol}`);
  }
  return candidate.replace(/\/+$/, '');
}

/**
 * Loads enclave agent configuration from process.env without logging or exposing secret keys.
 */
export function loadAgentConfig(env: NodeJS.ProcessEnv = process.env): AgentConfig {
  const apiKey = env.TEE_INFERENCE_API_KEY?.trim() || null;
  const seedHex = env.ENCLAVE_SEED_HEX?.trim() || null;

  if (seedHex && !/^[0-9a-fA-F]{64}$/.test(seedHex)) {
    throw new Error('ENCLAVE_SEED_HEX must be a 64-character hex string (32 bytes)');
  }

  return {
    port: parsePositiveInt(env.PORT, 8787),
    solanaRpcUrl: env.SOLANA_RPC_URL?.trim() || 'https://api.devnet.solana.com',
    escrowProgramId:
      env.SASSOL_ESCROW_PROGRAM_ID?.trim() || PLACEHOLDER_PROGRAM_IDS.sassolEscrow,
    ccVerifierProgramId: env.CC_VERIFIER_PROGRAM_ID?.trim() || null,
    teeInferenceBaseUrl: sanitizeInferenceBaseUrl(env.TEE_INFERENCE_BASE_URL),
    teeInferenceModel: env.TEE_INFERENCE_MODEL?.trim() || 'phala/deepseek-v4.1-flash',
    teeInferenceApiKey: apiKey,
    teeAttestationMode: parseAttestationMode(env.TEE_ATTESTATION_MODE),
    x402Network: env.X402_NETWORK?.trim() || 'solana-devnet',
    x402UsdcMint:
      env.X402_USDC_MINT?.trim() || '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU',
    x402PricePer1kTokensAtomic: parsePositiveBigInt(
      env.X402_PRICE_PER_1K_TOKENS_ATOMIC,
      500n
    ),
    x402MinPriceAtomic: parsePositiveBigInt(env.X402_MIN_PRICE_ATOMIC, 1_000n),
    x402RecipientAddress: env.X402_RECIPIENT_ADDRESS?.trim() || null,
    demoPeriodSecs: parsePositiveInt(env.DEMO_PERIOD_SECS, DEFAULT_DEMO_PERIOD_SECS),
    demoGraceSecs: parsePositiveInt(env.DEMO_GRACE_SECS, DEFAULT_DEMO_GRACE_SECS),
    productId: parseNonNegativeBigInt(env.SASSOL_PRODUCT_ID, 1n),
    enclaveSeedHex: seedHex,
    allowPlainDevnet: env.ALLOW_PLAIN_DEVNET !== 'false',
    heartbeatAutoStart: env.HEARTBEAT_AUTOSTART === 'true',
    corsOrigin: env.CORS_ORIGIN?.trim() || '*',
  };
}
