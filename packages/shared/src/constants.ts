import { address, type Address } from '@solana/kit';

/**
 * Normative basis-point splits from openspec/specs/escrow-core.md (SPEC-ESCROW-001).
 * Invariant: PROTOCOL_FEE_BPS + OPS_RESERVE_BPS + CONTINGENCY_BPS + STEWARD_SHARE_BPS === BPS_DENOMINATOR.
 */
export const PROTOCOL_FEE_BPS = 250 as const;
export const OPS_RESERVE_BPS = 3000 as const;
export const CONTINGENCY_BPS = 2000 as const;
export const STEWARD_SHARE_BPS = 4750 as const;
export const BPS_DENOMINATOR = 10_000 as const;

export const BPS_SPLITS = {
  protocolFee: PROTOCOL_FEE_BPS,
  opsReserve: OPS_RESERVE_BPS,
  contingency: CONTINGENCY_BPS,
  stewardShare: STEWARD_SHARE_BPS,
  denominator: BPS_DENOMINATOR,
} as const;

/**
 * Normative PDA seed prefixes from openspec/specs/escrow-core.md (SPEC-ESCROW-001 §1).
 */
export const PDA_SEEDS = {
  config: 'config',
  product: 'product',
  agreement: 'agreement',
  agreementVault: 'agreement_vault',
  opsVault: 'ops_vault',
  contingencyVault: 'contingency_vault',
} as const;

/**
 * Maximum byte length for off-chain agreement/walkaway URIs on-chain.
 */
export const MAX_URI_BYTES = 128 as const;

/**
 * Default timing parameters (M1/M4 Devnet demo vs production).
 */
export const DEFAULT_DEMO_PERIOD_SECS = 60 as const;
export const DEFAULT_DEMO_GRACE_SECS = 30 as const;
export const DEFAULT_PRODUCTION_PERIOD_SECS = 2_592_000 as const;

/**
 * Placeholder M1 program IDs matching Anchor.toml. Replaced upon M4 Devnet deployment.
 */
export const PLACEHOLDER_PROGRAM_IDS: {
  readonly sassolEscrow: Address;
  readonly sassolBudget: Address;
  readonly sassolRegistry: Address;
} = {
  sassolEscrow: address('DNvAQVL59YE2aVBf2xGCzQVoyyVrjcvnk5v56Y28C4rQ'),
  sassolBudget: address('4MphJHGyACj6QKPa2oAyBT4zdz7tqftYhzpH3L53CKu8'),
  sassolRegistry: address('5rx4h3QoLjn6ecizkuXiNmayrqT2cGtu5sLm3HCnL5P2'),
};

export const ProductStatus = {
  Pending: 'Pending',
  PreLaunch: 'PreLaunch',
  Active: 'Active',
  Abandoned: 'Abandoned',
} as const;
export type ProductStatus = (typeof ProductStatus)[keyof typeof ProductStatus];

export const ListingArchetype = {
  ProprietaryAttested: 'ProprietaryAttested',
  StewardManagedOSS: 'StewardManagedOSS',
} as const;
export type ListingArchetype = (typeof ListingArchetype)[keyof typeof ListingArchetype];

export const ContractMode = {
  PreLaunchBet: 'PreLaunchBet',
  YearlyEscrow: 'YearlyEscrow',
  LifetimeDeal: 'LifetimeDeal',
  RecurringEscrow: 'RecurringEscrow',
} as const;
export type ContractMode = (typeof ContractMode)[keyof typeof ContractMode];

export interface PeriodSplit {
  readonly fee: bigint;
  readonly ops: bigint;
  readonly contingency: bigint;
  readonly stewardShare: bigint;
}

/**
 * Deterministic zero-leak integer split mirroring SPEC-ESCROW-001 §2.
 * Invariant: fee + ops + contingency + stewardShare === pricePerPeriod.
 */
export function computePeriodSplit(pricePerPeriod: bigint): PeriodSplit {
  if (pricePerPeriod <= 0n) {
    throw new RangeError('pricePerPeriod must be greater than 0');
  }

  const denom = BigInt(BPS_DENOMINATOR);
  const fee = (pricePerPeriod * BigInt(PROTOCOL_FEE_BPS)) / denom;
  const ops = (pricePerPeriod * BigInt(OPS_RESERVE_BPS)) / denom;
  const contingency = (pricePerPeriod * BigInt(CONTINGENCY_BPS)) / denom;
  const stewardShare = pricePerPeriod - fee - ops - contingency;

  return { fee, ops, contingency, stewardShare };
}
