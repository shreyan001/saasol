import { DEFAULT_DEMO_PERIOD_SECS, PLACEHOLDER_PROGRAM_IDS } from '@sassol/shared';

export type TeeAttestationMode = 'tdx' | 'sev-snp' | 'devnet-sim';

export interface AgentConfig {
  readonly port: number;
  readonly solanaRpcUrl: string;
  readonly escrowProgramId: string;
  readonly ccVerifierProgramId: string | null;
  readonly teeInferenceBaseUrl: string;
  readonly teeInferenceModel: string;
  readonly teeAttestationMode: TeeAttestationMode;
  readonly x402Network: string;
  readonly x402UsdcMint: string;
  readonly demoPeriodSecs: number;
}

function parseAttestationMode(raw: string | undefined): TeeAttestationMode {
  if (raw === 'tdx' || raw === 'sev-snp' || raw === 'devnet-sim') {
    return raw;
  }
  return 'devnet-sim';
}

/**
 * Loads enclave agent configuration from process.env without logging secret keys.
 */
export function loadAgentConfig(env: NodeJS.ProcessEnv = process.env): AgentConfig {
  const port = Number(env.PORT || 8787);
  const demoPeriodSecs = Number(env.DEMO_PERIOD_SECS || DEFAULT_DEMO_PERIOD_SECS);

  return {
    port: Number.isFinite(port) && port > 0 ? port : 8787,
    solanaRpcUrl: env.SOLANA_RPC_URL || 'https://api.devnet.solana.com',
    escrowProgramId:
      env.SASSOL_ESCROW_PROGRAM_ID || PLACEHOLDER_PROGRAM_IDS.sassolEscrow,
    ccVerifierProgramId: env.CC_VERIFIER_PROGRAM_ID || null,
    teeInferenceBaseUrl: env.TEE_INFERENCE_BASE_URL || 'https://api.redpill.ai/v1',
    teeInferenceModel: env.TEE_INFERENCE_MODEL || 'phala/deepseek-v4.1-flash',
    teeAttestationMode: parseAttestationMode(env.TEE_ATTESTATION_MODE),
    x402Network: env.X402_NETWORK || 'solana-devnet',
    x402UsdcMint:
      env.X402_USDC_MINT || '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU',
    demoPeriodSecs:
      Number.isFinite(demoPeriodSecs) && demoPeriodSecs > 0
        ? demoPeriodSecs
        : DEFAULT_DEMO_PERIOD_SECS,
  };
}
