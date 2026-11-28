import { z } from 'zod';
import {
  ContractModeEnum,
  ListingArchetypeEnum,
  ProductStatusEnum,
} from './generated.js';

export const HealthStatusEnum = z.enum([
  'live',
  'grace',
  'missed',
  'abandoned',
  'prelaunch',
  'pending',
]);
export type HealthStatus = z.infer<typeof HealthStatusEnum>;

export const ProductDTOSchema = z.object({
  address: z.string(),
  productId: z.string(),
  archetype: ListingArchetypeEnum,
  mode: ContractModeEnum,
  steward: z.string(),
  enclaveSigner: z.string().nullable(),
  enclaveAttestationPda: z.string().nullable(),
  teeVerified: z.boolean(),
  dataFlowAgreementHash: z.string(),
  agreementUri: z.string(),
  walkawayBundleUri: z.string(),
  pricePerPeriod: z.string(),
  periodSecs: z.string(),
  graceSecs: z.string(),
  launchDeadlineTs: z.string(),
  openSourcePledgeSubs: z.number(),
  committedSubscriptions: z.number(),
  openBiddingEnabled: z.boolean(),
  status: ProductStatusEnum,
  lastHeartbeatPeriod: z.string(),
  lastHeartbeatTs: z.string(),
  latestTraceRoot: z.string(),
  opsReserveBalance: z.string(),
  contingencyReserveBalance: z.string(),
  health: HealthStatusEnum,
  slot: z.string(),
});
export type ProductDTO = z.infer<typeof ProductDTOSchema>;

export const RefundAmountSchema = z.object({
  escrow: z.string(),
  contingency: z.string(),
});

export const AgreementDTOSchema = z.object({
  address: z.string(),
  agreementId: z.string(),
  productId: z.string(),
  mode: ContractModeEnum,
  subscriber: z.string(),
  refundTo: z.string(),
  pricePerPeriod: z.string(),
  periodSecs: z.string(),
  graceSecs: z.string(),
  startTs: z.string(),
  startProductPeriod: z.string(),
  fundedPeriods: z.number(),
  releasedPeriods: z.number(),
  escrowBalance: z.string(),
  contingencyContributed: z.string(),
  dataFlowAgreementHash: z.string(),
  refunded: z.boolean(),
  nextReleaseDue: z.boolean(),
  refundEligible: z.boolean(),
  refundAmount: RefundAmountSchema,
  slot: z.string(),
});
export type AgreementDTO = z.infer<typeof AgreementDTOSchema>;

export const EventDTOSchema = z.object({
  signature: z.string(),
  ixIndex: z.number(),
  eventIndex: z.number(),
  slot: z.string(),
  blockTime: z.number().nullable(),
  name: z.string(),
  data: z.record(z.unknown()),
});
export type EventDTO = z.infer<typeof EventDTOSchema>;

export const MetricsOverviewDTOSchema = z.object({
  escrowTvl: z.string(),
  opsReserves: z.string(),
  contingencyReserves: z.string(),
  liveAgreements: z.number(),
  products: z.number(),
  activeProducts: z.number(),
  stewards: z.number(),
  activations: z.number(),
  refundsPaid: z.string(),
  normalisedMrr: z.string(),
  newAgreements7d: z.number(),
  asOfSlot: z.string(),
});
export type MetricsOverviewDTO = z.infer<typeof MetricsOverviewDTOSchema>;

export const VoteAllocationSchema = z.object({
  productId: z.string(),
  topic: z.string(),
  points: z.number().int().min(1),
});

export const VoteDTOSchema = z.object({
  v: z.literal(1),
  round: z.string(),
  allocations: z.array(VoteAllocationSchema),
  nonce: z.string(),
  exp: z.number(),
});
export type VoteDTO = z.infer<typeof VoteDTOSchema>;

export const VoteTallyDTOSchema = z.object({
  round: z.string(),
  productId: z.string(),
  topic: z.string(),
  points: z.number(),
  voters: z.number(),
});
export type VoteTallyDTO = z.infer<typeof VoteTallyDTOSchema>;

export const ProfileDTOSchema = z.object({
  wallet: z.string(),
  role: z.enum(['subscriber', 'steward']),
  createdAt: z.string(),
});
export type ProfileDTO = z.infer<typeof ProfileDTOSchema>;

export const ErrorDTOSchema = z.object({
  code: z.string(),
  message: z.string(),
});
export type ErrorDTO = z.infer<typeof ErrorDTOSchema>;
