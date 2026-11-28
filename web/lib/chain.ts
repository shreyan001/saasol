import { address, type Address } from '@solana/kit';
import { PLACEHOLDER_PROGRAM_IDS } from '@sassol/shared';

export const CLUSTER = (process.env.NEXT_PUBLIC_SOLANA_CLUSTER ?? 'localnet') as
  | 'localnet'
  | 'devnet'
  | 'mainnet';

export const RPC_URL =
  process.env.NEXT_PUBLIC_SOLANA_RPC_URL ??
  (CLUSTER === 'devnet'
    ? 'https://api.devnet.solana.com'
    : 'http://127.0.0.1:8899');

export const DEVNET_USDC_MINT: Address = address(
  process.env.NEXT_PUBLIC_USDC_MINT ?? '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU'
);

export const ESCROW_PROGRAM_ID: Address =
  process.env.NEXT_PUBLIC_SASSOL_ESCROW_PROGRAM_ID &&
  address(process.env.NEXT_PUBLIC_SASSOL_ESCROW_PROGRAM_ID)
    ? address(process.env.NEXT_PUBLIC_SASSOL_ESCROW_PROGRAM_ID)
    : PLACEHOLDER_PROGRAM_IDS.sassolEscrow;

export const BUDGET_PROGRAM_ID: Address =
  process.env.NEXT_PUBLIC_SASSOL_BUDGET_PROGRAM_ID &&
  address(process.env.NEXT_PUBLIC_SASSOL_BUDGET_PROGRAM_ID)
    ? address(process.env.NEXT_PUBLIC_SASSOL_BUDGET_PROGRAM_ID)
    : PLACEHOLDER_PROGRAM_IDS.sassolBudget;

export const REGISTRY_PROGRAM_ID: Address =
  process.env.NEXT_PUBLIC_SASSOL_REGISTRY_PROGRAM_ID &&
  address(process.env.NEXT_PUBLIC_SASSOL_REGISTRY_PROGRAM_ID)
    ? address(process.env.NEXT_PUBLIC_SASSOL_REGISTRY_PROGRAM_ID)
    : PLACEHOLDER_PROGRAM_IDS.sassolRegistry;
