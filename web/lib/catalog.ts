import {
  ContractMode,
  DEFAULT_DEMO_GRACE_SECS,
  DEFAULT_DEMO_PERIOD_SECS,
  ListingArchetype,
  ProductStatus,
} from '@sassol/shared';

/**
 * Devnet USDC mint confirmed in DP-1 & .env.example.
 */
export const DEVNET_USDC_MINT = '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU' as const;

export interface DataFlowAgreementSummary {
  readonly sha256Hash: string;
  readonly agreementUri: string;
  readonly dataCollected: string;
  readonly deploymentTarget: string;
  readonly zeroTrainingGuaranteed: boolean;
  readonly breachRemedy: string;
  readonly retentionWindow: string;
}

export interface CatalogProduct {
  readonly productId: number;
  readonly slug: string;
  readonly name: string;
  readonly tagline: string;
  readonly category: string;
  readonly archetype: ListingArchetype;
  readonly supportedModes: readonly ContractMode[];
  readonly defaultMode: ContractMode;
  readonly status: ProductStatus;
  readonly steward: string;
  readonly stewardName: string;
  readonly enclaveSigner: string;
  readonly enclaveAttestationPda: string | null;
  readonly teeVerified: boolean;
  readonly hardwareLabel: string;
  readonly pricePerPeriodAtomic: bigint;
  readonly defaultPeriods: number;
  readonly periodSecs: number;
  readonly graceSecs: number;
  readonly launchDeadlineTs: number;
  readonly openSourcePledgeSubs: number;
  readonly committedSubscriptions: number;
  readonly openBiddingEnabled: boolean;
  readonly upvotes: number;
  readonly heartbeatStreak: number;
  readonly tvlUsdc: number;
  readonly opsReserveUsdc: number;
  readonly contingencyReserveUsdc: number;
  readonly walkawayBundleUri: string;
  readonly walkawayComposeYaml: string;
  readonly dataFlow: DataFlowAgreementSummary;
  readonly previewStage: 'Devnet Preview';
}

export interface UserAgreement {
  readonly agreementId: number;
  readonly productId: number;
  readonly productName: string;
  readonly archetype: ListingArchetype;
  readonly mode: ContractMode;
  readonly subscriber: string;
  readonly refundTo: string;
  readonly pricePerPeriodAtomic: bigint;
  readonly periodSecs: number;
  readonly graceSecs: number;
  readonly startTs: number;
  readonly startProductPeriod: number;
  readonly fundedPeriods: number;
  readonly releasedPeriods: number;
  readonly escrowBalanceAtomic: bigint;
  readonly contingencyContributedAtomic: bigint;
  readonly dataFlowHash: string;
  readonly lastHeartbeatTs: number;
  readonly productStatus: ProductStatus;
  readonly refunded: boolean;
  readonly walkawayBundleUri: string;
  readonly walkawayComposeYaml: string;
  readonly txSignature: string | null;
  readonly isLocalDemo?: boolean;
}

export interface ContingencyProposal {
  readonly proposalId: number;
  readonly productId: number;
  readonly productName: string;
  readonly title: string;
  readonly category: 'Emergency Bug Fix' | 'Infra Failover' | 'Steward Succession';
  readonly summary: string;
  readonly recipient: string;
  readonly requestedUsdc: number;
  readonly poolBalanceUsdc: number;
  readonly yesStakeUsdc: number;
  readonly noStakeUsdc: number;
  readonly eligibleStakeUsdc: number;
  readonly endsAtTs: number;
  readonly descriptionHash: string;
}

export interface OperatorBid {
  readonly bidId: number;
  readonly productId: number;
  readonly productName: string;
  readonly operatorAddress: string;
  readonly operatorLabel: string;
  readonly region: string;
  readonly hardwareSpec: string;
  readonly proposedSplitBps: number;
  readonly monthlyCostUsdc: number;
  readonly attestationPda: string;
  readonly status: 'Open Review' | 'Shortlisted' | 'Active Operator';
}

/**
 * TEE 2.0x Composite Score formula:
 * Upvotes * (teeVerified ? 2 : 1) + HeartbeatStreak * 10
 */
export function computeCompositeScore(product: Pick<CatalogProduct, 'upvotes' | 'teeVerified' | 'heartbeatStreak'>): number {
  return product.upvotes * (product.teeVerified ? 2 : 1) + product.heartbeatStreak * 10;
}

export function formatUsdcFromAtomic(atomic: bigint, decimals = 2): string {
  const whole = Number(atomic) / 1_000_000;
  return whole.toFixed(decimals);
}

const NOW_UNIX = Math.floor(Date.now() / 1000);

export const SEEDED_CATALOG: readonly CatalogProduct[] = [
  {
    productId: 1,
    slug: 'kestrel-research-notebook',
    name: 'Kestrel Private Notebook',
    tagline: 'Encrypted AI research canvas with verifiable zero-training execution trails.',
    category: 'Private AI Workspace',
    archetype: ListingArchetype.ProprietaryAttested,
    supportedModes: [ContractMode.RecurringEscrow, ContractMode.YearlyEscrow, ContractMode.LifetimeDeal],
    defaultMode: ContractMode.YearlyEscrow,
    status: ProductStatus.Active,
    steward: '7xK9pLm3vQ8rTn2wYb5cFd1sHj4kMn6pQr8sTu2vWx9A',
    stewardName: 'Kestrel Labs (Proprietary)',
    enclaveSigner: 'Enc1vK9m2pQr8sTu2vWx9A7xK9pLm3vQ8rTn2wYb5cFd',
    enclaveAttestationPda: 'CCpda11111111111111111111111111111111111111',
    teeVerified: true,
    hardwareLabel: 'Intel TDX · Solana CC Beta',
    pricePerPeriodAtomic: 12_000_000n, // 12.00 USDC
    defaultPeriods: 12,
    periodSecs: DEFAULT_DEMO_PERIOD_SECS,
    graceSecs: DEFAULT_DEMO_GRACE_SECS,
    launchDeadlineTs: 0,
    openSourcePledgeSubs: 500,
    committedSubscriptions: 342,
    openBiddingEnabled: false,
    upvotes: 184,
    heartbeatStreak: 48,
    tvlUsdc: 49_248,
    opsReserveUsdc: 14_774,
    contingencyReserveUsdc: 9_850,
    walkawayBundleUri: 'ipfs://bafybeikestrelwalkawaydockercomposev1',
    walkawayComposeYaml: `services:
  kestrel-notebook:
    image: ghcr.io/sassol-labs/kestrel-notebook:1.4.2
    ports:
      - "3080:3080"
    environment:
      - STORAGE_MODE=local-encrypted
      - ZERO_TRAINING_ENFORCED=true
      - INFERENCE_UPSTREAM=http://localhost:8787/v1
    volumes:
      - ./kestrel-vault:/data/vault
    restart: unless-stopped
`,
    dataFlow: {
      sha256Hash: '8a4f2c91d0e7b31a5f4298c10a77e392d1c44b8f0931a62e77c9012f38b1a40d',
      agreementUri: 'ipfs://bafybeikestreldataflowagreementv1',
      dataCollected: 'Client-encrypted note blobs & ephemeral prompt ciphertext only.',
      deploymentTarget: 'GCP Confidential Space (Intel TDX) · us-central1',
      zeroTrainingGuaranteed: true,
      breachRemedy: 'Immediate killswitch + 100% unreleased escrow + 20% contingency buffer.',
      retentionWindow: '0s post-inference RAM purge',
    },
    previewStage: 'Devnet Preview',
  },
  {
    productId: 2,
    slug: 'sentinel-diff-reviewer',
    name: 'Sentinel Confidential Diff',
    tagline: 'Pre-launch proprietary security & PR reviewer running inside GPU TEE silicon.',
    category: 'Developer Tools',
    archetype: ListingArchetype.ProprietaryAttested,
    supportedModes: [ContractMode.PreLaunchBet, ContractMode.YearlyEscrow],
    defaultMode: ContractMode.PreLaunchBet,
    status: ProductStatus.PreLaunch,
    steward: '9pQr8sTu2vWx9A7xK9pLm3vQ8rTn2wYb5cFd1sHj4kMn',
    stewardName: 'Sentinel Security Inc.',
    enclaveSigner: 'Enc2sNt9pQr8sTu2vWx9A7xK9pLm3vQ8rTn2wYb5cFe',
    enclaveAttestationPda: 'CCpda22222222222222222222222222222222222222',
    teeVerified: true,
    hardwareLabel: 'AMD SEV-SNP + H200 TEE',
    pricePerPeriodAtomic: 25_000_000n, // 25.00 USDC
    defaultPeriods: 6,
    periodSecs: DEFAULT_DEMO_PERIOD_SECS,
    graceSecs: DEFAULT_DEMO_GRACE_SECS,
    launchDeadlineTs: NOW_UNIX + 14 * 24 * 3600,
    openSourcePledgeSubs: 250,
    committedSubscriptions: 189,
    openBiddingEnabled: false,
    upvotes: 142,
    heartbeatStreak: 19,
    tvlUsdc: 28_350,
    opsReserveUsdc: 8_505,
    contingencyReserveUsdc: 5_670,
    walkawayBundleUri: 'ipfs://bafybeisentinelwalkawaydockercomposev1',
    walkawayComposeYaml: `services:
  sentinel-cli-runner:
    image: ghcr.io/sassol-labs/sentinel-local-runner:0.9.0
    environment:
      - REPO_MOUNT=/workspace
      - TELEMETRY=disabled
    volumes:
      - .:/workspace:ro
`,
    dataFlow: {
      sha256Hash: '3c19e847b2a091f4d6238a5e719c04b8f20e1a6739d55c8b41e7093a28f6c112',
      agreementUri: 'ipfs://bafybeisentineldataflowagreementv1',
      dataCollected: 'Transient git diff chunks encrypted to enclave ephemeral Ed25519 key.',
      deploymentTarget: 'Phala Cloud GPU TEE (Intel TDX + NVIDIA H200)',
      zeroTrainingGuaranteed: true,
      breachRemedy: 'Automatic 100% refund if launch deadline missed or heartbeat stalls.',
      retentionWindow: 'Volatile enclave tmpfs only (purged on HTTP response)',
    },
    previewStage: 'Devnet Preview',
  },
  {
    productId: 3,
    slug: 'archive-rss-steward',
    name: 'ArchiveMesh Knowledge Vault',
    tagline: 'Steward-hosted open-source RSS, bookmark & local-first RAG engine (MIT).',
    category: 'Knowledge & Feeds',
    archetype: ListingArchetype.StewardManagedOSS,
    supportedModes: [ContractMode.RecurringEscrow, ContractMode.LifetimeDeal, ContractMode.YearlyEscrow],
    defaultMode: ContractMode.LifetimeDeal,
    status: ProductStatus.Active,
    steward: '4fGh7jKl9mNp2qRs5tUv8wXy1zAb3cDe6fGh9jKl2mNp',
    stewardName: 'Northstar Ops Collective (OSS Steward)',
    enclaveSigner: 'Enc3aRc7jKl9mNp2qRs5tUv8wXy1zAb3cDe6fGh9jKl',
    enclaveAttestationPda: 'CCpda33333333333333333333333333333333333333',
    teeVerified: true,
    hardwareLabel: 'Intel TDX · Open-Bidding Enabled',
    pricePerPeriodAtomic: 8_000_000n, // 8.00 USDC
    defaultPeriods: 4,
    periodSecs: DEFAULT_DEMO_PERIOD_SECS,
    graceSecs: DEFAULT_DEMO_GRACE_SECS,
    launchDeadlineTs: 0,
    openSourcePledgeSubs: 0, // Already OSS
    committedSubscriptions: 418,
    openBiddingEnabled: true,
    upvotes: 165,
    heartbeatStreak: 62,
    tvlUsdc: 36_840,
    opsReserveUsdc: 11_052,
    contingencyReserveUsdc: 7_368,
    walkawayBundleUri: 'ipfs://bafybeiarchivemeshcomposemitv2',
    walkawayComposeYaml: `services:
  archivemesh-web:
    image: ghcr.io/archivemesh/archivemesh:2.3.1
    ports:
      - "8080:8080"
    environment:
      - DATABASE_URL=postgres://archive:archive@postgres:5432/archive
      - ENCLAVE_EMBEDDINGS_URL=http://enclave:8787/v1
    depends_on:
      - postgres
  postgres:
    image: pgvector/pgvector:pg16
    environment:
      - POSTGRES_USER=archive
      - POSTGRES_PASSWORD=archive
      - POSTGRES_DB=archive
    volumes:
      - pgdata:/var/lib/postgresql/data
volumes:
  pgdata:
`,
    dataFlow: {
      sha256Hash: 'd901a7c45e82b39f106d4e2a8c73f5b19204e6a8d3c1f70b59e24a8c61d3b705',
      agreementUri: 'ipfs://bafybeiarchivemeshdataflowv2',
      dataCollected: 'Encrypted RSS OPML, saved articles, and user-scoped vector embeddings.',
      deploymentTarget: 'Managed Docker Compose in Intel TDX (or self-host via Walkaway YAML)',
      zeroTrainingGuaranteed: true,
      breachRemedy: 'One-click personal server export + pro-rata + 20% contingency refund.',
      retentionWindow: 'User-controlled exportable Postgres volume',
    },
    previewStage: 'Devnet Preview',
  },
  {
    productId: 4,
    slug: 'loomboard-team-workspace',
    name: 'LoomBoard Private Workspace',
    tagline: 'Zero-knowledge team docs & kanban operated by vetted DevOps stewards.',
    category: 'Team Collaboration',
    archetype: ListingArchetype.StewardManagedOSS,
    supportedModes: [ContractMode.RecurringEscrow, ContractMode.YearlyEscrow],
    defaultMode: ContractMode.RecurringEscrow,
    status: ProductStatus.Active,
    steward: '2bCd5eFg8hJk1mNp4qRs7tUv0wXy3zAb6cDe9fGh2jKl',
    stewardName: 'MeshSteward Guild (OSS Steward)',
    enclaveSigner: 'Enc4lMb5eFg8hJk1mNp4qRs7tUv0wXy3zAb6cDe9fGh',
    enclaveAttestationPda: null,
    teeVerified: false,
    hardwareLabel: 'Standard Docker Host (Non-TEE)',
    pricePerPeriodAtomic: 15_000_000n, // 15.00 USDC
    defaultPeriods: 3,
    periodSecs: DEFAULT_DEMO_PERIOD_SECS,
    graceSecs: DEFAULT_DEMO_GRACE_SECS,
    launchDeadlineTs: 0,
    openSourcePledgeSubs: 0,
    committedSubscriptions: 127,
    openBiddingEnabled: true,
    upvotes: 118,
    heartbeatStreak: 27,
    tvlUsdc: 19_050,
    opsReserveUsdc: 5_715,
    contingencyReserveUsdc: 3_810,
    walkawayBundleUri: 'ipfs://bafybeiloomboardwalkawayyamlv1',
    walkawayComposeYaml: `services:
  loomboard-app:
    image: ghcr.io/loomboard-oss/loomboard-server:1.8.0
    ports:
      - "4000:4000"
    environment:
      - E2EE_REQUIRED=true
      - REDIS_URL=redis://redis:6379
    depends_on:
      - redis
  redis:
    image: redis:7-alpine
    volumes:
      - loomdata:/data
volumes:
  loomdata:
`,
    dataFlow: {
      sha256Hash: '5f7c2b19a4d83e06c12f8a4b7d93e501a28c4b6e79d103f5a82c4e6b91d3f072',
      agreementUri: 'ipfs://bafybeiloomboarddataflowv1',
      dataCollected: 'Client-side encrypted CRDT document deltas; steward holds zero plaintext keys.',
      deploymentTarget: 'Steward-managed bare-metal Docker host (non-TEE; 1.0x score weight)',
      zeroTrainingGuaranteed: true,
      breachRemedy: 'Open-bidding steward succession or instant pro-rata escrow refund.',
      retentionWindow: 'Encrypted snapshot exportable anytime',
    },
    previewStage: 'Devnet Preview',
  },
];

export const SEEDED_AGREEMENTS: readonly UserAgreement[] = [
  {
    agreementId: 101,
    productId: 1,
    productName: 'Kestrel Private Notebook',
    archetype: ListingArchetype.ProprietaryAttested,
    mode: ContractMode.YearlyEscrow,
    subscriber: 'DemoSubscriber11111111111111111111111111111',
    refundTo: 'DemoSubscriber11111111111111111111111111111',
    pricePerPeriodAtomic: 12_000_000n,
    periodSecs: DEFAULT_DEMO_PERIOD_SECS,
    graceSecs: DEFAULT_DEMO_GRACE_SECS,
    startTs: NOW_UNIX - 95,
    startProductPeriod: 47,
    fundedPeriods: 6,
    releasedPeriods: 1,
    escrowBalanceAtomic: 60_000_000n, // 5 remaining periods
    contingencyContributedAtomic: 2_400_000n, // 20% of 1 released period
    dataFlowHash: '8a4f2c91d0e7b31a5f4298c10a77e392d1c44b8f0931a62e77c9012f38b1a40d',
    lastHeartbeatTs: NOW_UNIX - 22,
    productStatus: ProductStatus.Active,
    refunded: false,
    walkawayBundleUri: 'ipfs://bafybeikestrelwalkawaydockercomposev1',
    walkawayComposeYaml: `services:
  kestrel-notebook:
    image: ghcr.io/sassol-labs/kestrel-notebook:1.4.2
    ports:
      - "3080:3080"
    environment:
      - STORAGE_MODE=local-encrypted
      - ZERO_TRAINING_ENFORCED=true
      - INFERENCE_UPSTREAM=http://localhost:8787/v1
    volumes:
      - ./kestrel-vault:/data/vault
    restart: unless-stopped
`,
    txSignature: null,
  },
  {
    agreementId: 102,
    productId: 3,
    productName: 'ArchiveMesh Knowledge Vault',
    archetype: ListingArchetype.StewardManagedOSS,
    mode: ContractMode.LifetimeDeal,
    subscriber: 'DemoSubscriber11111111111111111111111111111',
    refundTo: 'DemoSubscriber11111111111111111111111111111',
    pricePerPeriodAtomic: 8_000_000n,
    periodSecs: DEFAULT_DEMO_PERIOD_SECS,
    graceSecs: DEFAULT_DEMO_GRACE_SECS,
    startTs: NOW_UNIX - 190,
    startProductPeriod: 60,
    fundedPeriods: 4,
    releasedPeriods: 2,
    escrowBalanceAtomic: 16_000_000n,
    contingencyContributedAtomic: 3_200_000n,
    dataFlowHash: 'd901a7c45e82b39f106d4e2a8c73f5b19204e6a8d3c1f70b59e24a8c61d3b705',
    lastHeartbeatTs: NOW_UNIX - 14,
    productStatus: ProductStatus.Active,
    refunded: false,
    walkawayBundleUri: 'ipfs://bafybeiarchivemeshcomposemitv2',
    walkawayComposeYaml: `services:
  archivemesh-web:
    image: ghcr.io/archivemesh/archivemesh:2.3.1
    ports:
      - "8080:8080"
    environment:
      - DATABASE_URL=postgres://archive:archive@postgres:5432/archive
      - ENCLAVE_EMBEDDINGS_URL=http://enclave:8787/v1
    depends_on:
      - postgres
  postgres:
    image: pgvector/pgvector:pg16
    environment:
      - POSTGRES_USER=archive
      - POSTGRES_PASSWORD=archive
      - POSTGRES_DB=archive
    volumes:
      - pgdata:/var/lib/postgresql/data
volumes:
  pgdata:
`,
    txSignature: null,
  },
];

export const SEEDED_PROPOSALS: readonly ContingencyProposal[] = [
  {
    proposalId: 1,
    productId: 3,
    productName: 'ArchiveMesh Knowledge Vault',
    title: 'Patch pgvector HNSW index leak in Docker image 2.3.1',
    category: 'Emergency Bug Fix',
    summary:
      'Independent security contributor submitted reproducible fix for memory fragmentation during multi-tenant OPML imports.',
    recipient: '8mNp4qRs7tUv0wXy3zAb6cDe9fGh2jKl5mNp8qRs1tUv',
    requestedUsdc: 1_200,
    poolBalanceUsdc: 7_368, // 16.3% <= 20% max cap
    yesStakeUsdc: 14_200,
    noStakeUsdc: 1_800,
    eligibleStakeUsdc: 24_000,
    endsAtTs: NOW_UNIX + 2 * 24 * 3600 + 11 * 3600,
    descriptionHash: 'b421c8e90f12a773c419b0e5d2a4c68f1e307d92a5c1b84f30e6d2a9c4b1e708',
  },
  {
    proposalId: 2,
    productId: 4,
    productName: 'LoomBoard Private Workspace',
    title: 'Migrate primary host from bare-metal to Intel TDX enclave',
    category: 'Infra Failover',
    summary:
      'Fund 3-week migration grant so LoomBoard achieves Solana Confidential Compute attestation and 2.0x directory score.',
    recipient: '3zAb6cDe9fGh2jKl5mNp8qRs1tUv4wXy7zAb0cDe3fGh',
    requestedUsdc: 720,
    poolBalanceUsdc: 3_810, // 18.9% <= 20% max cap
    yesStakeUsdc: 6_400,
    noStakeUsdc: 3_100,
    eligibleStakeUsdc: 16_000,
    endsAtTs: NOW_UNIX + 1 * 24 * 3600 + 18 * 3600,
    descriptionHash: 'f09a1e3c7b2d5846a109c3e5f7b2d486a091c3e5f7b2d486a091c3e5f7b2d486',
  },
];

export const SEEDED_OPERATOR_BIDS: readonly OperatorBid[] = [
  {
    bidId: 11,
    productId: 3,
    productName: 'ArchiveMesh Knowledge Vault',
    operatorAddress: 'Op1TDX7xK9pLm3vQ8rTn2wYb5cFd1sHj4kMn6pQr8sTu',
    operatorLabel: 'Helvetia Confidential Nodes',
    region: 'eu-central (Zurich)',
    hardwareSpec: 'Intel TDX · 64 GB EPC · NVMe Encrypted',
    proposedSplitBps: 4500,
    monthlyCostUsdc: 185,
    attestationPda: 'CCbid11111111111111111111111111111111111111',
    status: 'Active Operator',
  },
  {
    bidId: 12,
    productId: 3,
    productName: 'ArchiveMesh Knowledge Vault',
    operatorAddress: 'Op2PHL9pQr8sTu2vWx9A7xK9pLm3vQ8rTn2wYb5cFd1s',
    operatorLabel: 'Pacific Phala GPU Mesh',
    region: 'us-west (Oregon)',
    hardwareSpec: 'AMD SEV-SNP + H200 · Low-latency Embeddings',
    proposedSplitBps: 4250,
    monthlyCostUsdc: 210,
    attestationPda: 'CCbid22222222222222222222222222222222222222',
    status: 'Shortlisted',
  },
  {
    bidId: 13,
    productId: 4,
    productName: 'LoomBoard Private Workspace',
    operatorAddress: 'Op3AKS4fGh7jKl9mNp2qRs5tUv8wXy1zAb3cDe6fGh9j',
    operatorLabel: 'Sovereign Akash TEE Guild',
    region: 'us-east (Virginia)',
    hardwareSpec: 'Intel TDX · Automated Postgres Wal-G Backups',
    proposedSplitBps: 4750,
    monthlyCostUsdc: 160,
    attestationPda: 'CCbid33333333333333333333333333333333333333',
    status: 'Open Review',
  },
];
