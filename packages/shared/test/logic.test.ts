import test from 'node:test';
import assert from 'node:assert/strict';
import {
  deriveHealth,
  isRefundEligible,
  computeRefund,
  computePeriodSplit,
  computeNormalisedMrr,
  ProductDTOSchema,
  AgreementDTOSchema,
  EventDTOSchema,
  MetricsOverviewDTOSchema,
  VoteDTOSchema,
} from '../src/index.js';

test('logic: deriveHealth handles all lifecycle phases', () => {
  const base = {
    status: 'Active',
    launchDeadlineTs: '1000',
    lastHeartbeatTs: '1000',
    periodSecs: '60',
    graceSecs: '30',
  };

  // Live
  assert.equal(deriveHealth(base, 1050), 'live');
  // In grace
  assert.equal(deriveHealth(base, 1070), 'grace');
  // Missed
  assert.equal(deriveHealth(base, 1100), 'missed');

  // Abandoned always returns abandoned
  assert.equal(deriveHealth({ ...base, status: 'Abandoned' }, 1050), 'abandoned');

  // Pending
  assert.equal(deriveHealth({ ...base, status: 'Pending' }, 900), 'pending');
  assert.equal(deriveHealth({ ...base, status: 'Pending' }, 1001), 'missed');

  // Pre-launch active with no heartbeat yet
  assert.equal(
    deriveHealth({ ...base, lastHeartbeatTs: '0' }, 900),
    'prelaunch'
  );
  assert.equal(
    deriveHealth({ ...base, lastHeartbeatTs: '0' }, 1001),
    'missed'
  );
});

test('logic: isRefundEligible and computeRefund mirror SPEC-ESCROW-001', () => {
  const activeProduct = {
    status: 'Active',
    launchDeadlineTs: '1000',
    lastHeartbeatTs: '1000',
    periodSecs: '60',
    graceSecs: '30',
  };

  const agreement = {
    refunded: false,
    escrowBalance: '1000000',
    contingencyContributed: '200000',
  };

  // Active & healthy -> cannot refund
  assert.equal(isRefundEligible(activeProduct, agreement, 1050), false);

  // Active & missed heartbeat -> eligible!
  assert.equal(isRefundEligible(activeProduct, agreement, 1100), true);
  // Missed heartbeat refund: escrow only, contingency stays in reserve for Waterfall fixes
  const missedRefund = computeRefund(activeProduct, agreement);
  assert.equal(missedRefund.escrow, '1000000');
  assert.equal(missedRefund.contingency, '0');

  // Abandoned product -> eligible, escrow + 100% contingency returned
  const abandonedProduct = { ...activeProduct, status: 'Abandoned' };
  assert.equal(isRefundEligible(abandonedProduct, agreement, 1050), true);
  const abandonedRefund = computeRefund(abandonedProduct, agreement);
  assert.equal(abandonedRefund.escrow, '1000000');
  assert.equal(abandonedRefund.contingency, '200000');

  // Already refunded -> never eligible
  assert.equal(
    isRefundEligible(abandonedProduct, { ...agreement, refunded: true }, 1050),
    false
  );
});

test('logic: computePeriodSplit splits 2.5% fee, 30% ops, 20% contingency, remainder steward', () => {
  const split1 = computePeriodSplit(10_000n);
  assert.equal(split1.fee, 250n);
  assert.equal(split1.ops, 3000n);
  assert.equal(split1.contingency, 2000n);
  assert.equal(split1.stewardShare, 4750n);

  // Zero-dust check for prime 997n
  const split2 = computePeriodSplit(997n);
  const sum = split2.fee + split2.ops + split2.contingency + split2.stewardShare;
  assert.equal(sum, 997n);
});

test('logic: computeNormalisedMrr normalises period to 30 days', () => {
  const agreements = [
    {
      refunded: false,
      escrowBalance: '1000000',
      pricePerPeriod: '1000000', // 1 USDC per 60s
      periodSecs: '60',
    },
    {
      refunded: true, // skipped
      escrowBalance: '1000000',
      pricePerPeriod: '5000000',
      periodSecs: '60',
    },
  ];

  // 1,000,000 * 2,592,000 / 60 = 43,200,000,000
  const mrr = computeNormalisedMrr(agreements);
  assert.equal(mrr, '43200000000');
});

test('schemas: DTO schemas parse valid objects cleanly', () => {
  const sampleProduct = {
    address: '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU',
    productId: '1',
    archetype: 'EverydaySaas',
    mode: 'ProprietaryAttested',
    steward: '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU',
    enclaveSigner: null,
    enclaveAttestationPda: null,
    teeVerified: false,
    dataFlowAgreementHash: '00'.repeat(32),
    agreementUri: 'https://sassol.dev/manifest.yaml',
    walkawayBundleUri: '',
    pricePerPeriod: '1000000',
    periodSecs: '60',
    graceSecs: '30',
    launchDeadlineTs: '1796390400',
    openSourcePledgeSubs: 50,
    committedSubscriptions: 12,
    openBiddingEnabled: true,
    status: 'Active',
    lastHeartbeatPeriod: '1',
    lastHeartbeatTs: '1796390000',
    latestTraceRoot: '00'.repeat(32),
    opsReserveBalance: '300000',
    contingencyReserveBalance: '200000',
    health: 'live',
    slot: '1000',
  };

  const parsed = ProductDTOSchema.parse(sampleProduct);
  assert.equal(parsed.productId, '1');
  assert.equal(parsed.health, 'live');

  const sampleVote = {
    v: 1,
    round: '2026-W48',
    allocations: [
      { productId: '1', topic: 'Performance', points: 2 },
      { productId: '2', topic: 'Privacy', points: 1 },
    ],
    nonce: 'abc123nonce',
    exp: Date.now() + 86400000,
  };
  const parsedVote = VoteDTOSchema.parse(sampleVote);
  assert.equal(parsedVote.allocations.length, 2);
});
