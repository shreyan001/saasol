import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MetricsOverviewDTOSchema } from '../src/index.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const fixturePath = resolve(__dirname, '../../../fixtures/lifecycle.v1.json');

test('fixture: lifecycle.v1.json exists and adheres to INTEGRATION-CONTRACT', () => {
  const content = readFileSync(fixturePath, 'utf8');
  const fixture = JSON.parse(content);

  assert.equal(fixture.version, '1.0.0');
  assert.equal(fixture.name, 'lifecycle.v1');
  assert.ok(fixture.wallets.steward);
  assert.ok(fixture.wallets.subscriberA);
  assert.ok(fixture.wallets.subscriberB);
  assert.ok(fixture.wallets.enclaveSigner);

  assert.equal(fixture.steps.length, 12);
  const ixNames = fixture.steps.map((s: { ix: string }) => s.ix);
  assert.deepEqual(ixNames, [
    'initialize_config',
    'register_product',
    'activate_product',
    'subscribe',
    'subscribe',
    'heartbeat',
    'release_period',
    'heartbeat',
    'release_period',
    'declare_abandoned',
    'claim_refund',
    'claim_refund',
  ]);

  const parsedMetrics = MetricsOverviewDTOSchema.parse(fixture.expect.finalMetrics);
  assert.equal(parsedMetrics.products, 1);
});
