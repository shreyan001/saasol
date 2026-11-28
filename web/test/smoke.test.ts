import test from 'node:test';
import assert from 'node:assert/strict';
import { address } from '@solana/kit';
import { buildV1Transaction, mapProgramError } from '../lib/send-tx.js';
import { ESCROW_PROGRAM_ID, DEVNET_USDC_MINT } from '../lib/chain.js';

test('web: buildV1Transaction compiles a version 1 wire transaction', () => {
  const payer = address('11111111111111111111111111111112');
  const dummyInstruction = {
    programAddress: ESCROW_PROGRAM_ID,
    accounts: [],
    data: new Uint8Array([1, 2, 3]),
  };

  const { wireTransactionBase64 } = buildV1Transaction({
    feePayer: payer,
    instructions: dummyInstruction,
  });

  assert.ok(wireTransactionBase64.length > 0);
  assert.match(wireTransactionBase64, /^[A-Za-z0-9+/=]+$/);
});

test('web: mapProgramError maps custom program codes to friendly text', () => {
  const err6003 = { message: 'Transaction simulation failed: custom program error: 6003' };
  assert.equal(mapProgramError(err6003), 'Funded periods must be between 1 and 12');

  const err6004 = { message: 'Error: custom program error: 0x1774' }; // 0x1774 = 6004
  assert.equal(mapProgramError(err6004), 'Heartbeat missed or out of sequence');

  const errUnknown = { message: 'Some unexpected network failure' };
  assert.equal(mapProgramError(errUnknown), 'Some unexpected network failure');
});

test('web: chain constants export valid Solana addresses', () => {
  assert.ok(ESCROW_PROGRAM_ID.length > 30);
  assert.ok(DEVNET_USDC_MINT.length > 30);
});
