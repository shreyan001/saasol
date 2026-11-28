import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { db } from '../src/db/memory.js';
import type { EventDTO } from '@sassol/shared';

test('api: /health returns ok', async () => {
  const app = createApp();
  const res = await app.request('/health');
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.status, 'ok');
  assert.equal(data.service, 'sassol-api');
});

test('api: idempotent ingest and products listing', async () => {
  db.reset();
  const app = createApp();

  const regEvent: EventDTO = {
    signature: '5wG...sig1',
    ixIndex: 0,
    eventIndex: 0,
    slot: '1010',
    blockTime: 1010,
    name: 'ProductRegistered',
    data: {
      productId: '1',
      steward: 'Stew1111111111111111111111111111111111111111',
      archetype: 'EverydaySaas',
      mode: 'ProprietaryAttested',
      pricePerPeriod: '1000000',
      periodSecs: '60',
      graceSecs: '30',
      launchDeadlineTs: '2000',
      openSourcePledgeSubs: 100,
      dataFlowAgreementHash: '00'.repeat(32),
      agreementUri: 'https://sassol.app/manifest.json',
      walkawayBundleUri: '',
    },
  };

  // Ingest once
  const ingRes1 = await app.request('/v1/ingest/helius', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(regEvent),
  });
  assert.equal(ingRes1.status, 200);
  const summary1 = await ingRes1.json();
  assert.equal(summary1.ingested, 1);
  assert.equal(summary1.duplicates, 0);

  // Ingest duplicate
  const ingRes2 = await app.request('/v1/ingest/helius', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(regEvent),
  });
  assert.equal(ingRes2.status, 200);
  const summary2 = await ingRes2.json();
  assert.equal(summary2.ingested, 0);
  assert.equal(summary2.duplicates, 1);

  // Verify /v1/products has exactly 1 product
  const prodRes = await app.request('/v1/products');
  assert.equal(prodRes.status, 200);
  const products = await prodRes.json();
  assert.equal(products.length, 1);
  assert.equal(products[0].productId, '1');
});

test('api: voting enforces 3 points per platform per subscribed user', async () => {
  db.reset();
  const app = createApp();

  const subscriberWallet = 'SubA1111111111111111111111111111111111111111';
  const strangerWallet = 'Stranger11111111111111111111111111111111111';

  // 1. Non-subscriber tries to vote -> rejected
  const votePayload1 = {
    wallet: strangerWallet,
    vote: {
      v: 1,
      round: '2026-W48',
      allocations: [{ productId: '1', topic: 'Fixes', points: 2 }],
      nonce: 'nonce1',
      exp: Date.now() + 60000,
    },
  };
  const voteRes1 = await app.request('/v1/votes', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(votePayload1),
  });
  assert.equal(voteRes1.status, 400);
  const err1 = await voteRes1.json();
  assert.match(err1.message, /live agreement/);

  // 2. Ingest product + subscription for subscriberWallet
  db.ingestEvent({
    signature: 'sig-reg',
    ixIndex: 0,
    eventIndex: 0,
    slot: '100',
    blockTime: 100,
    name: 'ProductRegistered',
    data: { productId: '1', steward: 'stew' },
  });
  db.ingestEvent({
    signature: 'sig-sub',
    ixIndex: 0,
    eventIndex: 0,
    slot: '101',
    blockTime: 101,
    name: 'Subscribed',
    data: {
      productId: '1',
      agreementId: '101',
      subscriber: subscriberWallet,
      fundedPeriods: 3,
    },
  });

  // 3. Subscriber tries to vote with 4 points (> 3 limit) -> rejected
  const votePayloadOver = {
    wallet: subscriberWallet,
    vote: {
      v: 1,
      round: '2026-W48',
      allocations: [
        { productId: '1', topic: 'Fixes', points: 3 },
        { productId: '1', topic: 'Features', points: 1 },
      ],
      nonce: 'nonce2',
      exp: Date.now() + 60000,
    },
  };
  const voteResOver = await app.request('/v1/votes', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(votePayloadOver),
  });
  assert.equal(voteResOver.status, 400);

  // 4. Valid vote: 3 points allocated
  const votePayloadValid = {
    wallet: subscriberWallet,
    vote: {
      v: 1,
      round: '2026-W48',
      allocations: [
        { productId: '1', topic: 'Fixes', points: 2 },
        { productId: '1', topic: 'Features', points: 1 },
      ],
      nonce: 'nonce3',
      exp: Date.now() + 60000,
    },
  };
  const voteResValid = await app.request('/v1/votes', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(votePayloadValid),
  });
  assert.equal(voteResValid.status, 200);

  // 5. Tally reflects points and 1 unique voter
  const tallyRes = await app.request('/v1/votes/tally?round=2026-W48');
  assert.equal(tallyRes.status, 200);
  const tallies = await tallyRes.json();
  assert.equal(tallies.length, 2);
  const fixes = tallies.find((t: { topic: string }) => t.topic === 'Fixes');
  assert.equal(fixes.points, 2);
  assert.equal(fixes.voters, 1);

  // 6. Replay nonce rejection
  const voteResReplay = await app.request('/v1/votes', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(votePayloadValid),
  });
  assert.equal(voteResReplay.status, 400);
});

test('api: full lifecycle replay calculates metrics and refund state', async () => {
  db.reset();
  const app = createApp();

  const lifecycleEvents: EventDTO[] = [
    {
      signature: 'sig1',
      ixIndex: 0,
      eventIndex: 0,
      slot: '100',
      blockTime: 100,
      name: 'ProductRegistered',
      data: {
        productId: '1',
        steward: 'Stew1111111111111111111111111111111111111111',
        pricePerPeriod: '1000000',
      },
    },
    {
      signature: 'sig2',
      ixIndex: 0,
      eventIndex: 0,
      slot: '110',
      blockTime: 110,
      name: 'ProductActivated',
      data: { productId: '1' },
    },
    {
      signature: 'sig3',
      ixIndex: 0,
      eventIndex: 0,
      slot: '120',
      blockTime: 120,
      name: 'Subscribed',
      data: {
        productId: '1',
        agreementId: '101',
        subscriber: 'SubA1111111111111111111111111111111111111111',
        fundedPeriods: 3,
      },
    },
    {
      signature: 'sig4',
      ixIndex: 0,
      eventIndex: 0,
      slot: '130',
      blockTime: 130,
      name: 'HeartbeatRecorded',
      data: { productId: '1', period: '1', timestamp: '130' },
    },
    {
      signature: 'sig5',
      ixIndex: 0,
      eventIndex: 0,
      slot: '140',
      blockTime: 140,
      name: 'PeriodReleased',
      data: { productId: '1', agreementId: '101' },
    },
    {
      signature: 'sig6',
      ixIndex: 0,
      eventIndex: 0,
      slot: '150',
      blockTime: 150,
      name: 'ProductAbandoned',
      data: { productId: '1' },
    },
    {
      signature: 'sig7',
      ixIndex: 0,
      eventIndex: 0,
      slot: '160',
      blockTime: 160,
      name: 'RefundClaimed',
      data: {
        productId: '1',
        agreementId: '101',
        escrowAmount: '1000000',
        contingencyAmount: '400000',
      },
    },
  ];

  await app.request('/v1/ingest/helius', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(lifecycleEvents),
  });

  const metricsRes = await app.request('/v1/metrics/overview');
  assert.equal(metricsRes.status, 200);
  const metrics = await metricsRes.json();
  assert.equal(metrics.products, 1);
  assert.equal(metrics.activeProducts, 0); // abandoned
  assert.equal(metrics.refundsPaid, '1400000');
  assert.equal(metrics.escrowTvl, '0');

  const agRes = await app.request('/v1/agreements?subscriber=SubA1111111111111111111111111111111111111111');
  assert.equal(agRes.status, 200);
  const ags = await agRes.json();
  assert.equal(ags.length, 1);
  assert.equal(ags[0].refunded, true);
  assert.equal(ags[0].escrowBalance, '0');
});
