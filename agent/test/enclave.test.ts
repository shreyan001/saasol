import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { after, before, describe, it } from 'node:test';
import {
  generateKeyPairSigner,
  getBase58Decoder,
  signBytes,
  type Address,
} from '@solana/kit';
import { loadAgentConfig } from '../src/config.js';
import {
  deriveE2eeAesKey,
  exportX25519PublicKeyBase64,
  verifyEd25519Signature,
} from '../src/enclaveKeys.js';
import { createEnclaveRuntime, type EnclaveRuntime } from '../src/index.js';
import {
  buildSubscriptionProofMessage,
  buildX402VoucherMessage,
  type X402ChallengePayload,
} from '../src/x402.js';

async function startTestServer(
  envOverrides: NodeJS.ProcessEnv = {},
  deps?: Parameters<typeof createEnclaveRuntime>[1]
): Promise<{ runtime: EnclaveRuntime; baseUrl: string }> {
  const config = loadAgentConfig({
    ...process.env,
    PORT: '0',
    TEE_ATTESTATION_MODE: 'devnet-sim',
    TEE_INFERENCE_API_KEY: '',
    HEARTBEAT_AUTOSTART: 'false',
    ...envOverrides,
  });
  const runtime = await createEnclaveRuntime(config, {
    slotProvider: async () => 123_456_789,
    ...deps,
  });
  await new Promise<void>((resolve) => {
    runtime.server.listen(0, '127.0.0.1', () => resolve());
  });
  const addr = runtime.server.address() as AddressInfo;
  return {
    runtime,
    baseUrl: `http://127.0.0.1:${addr.port}`,
  };
}

describe('SASSOL Confidential Inference Enclave (M3A)', () => {
  let runtime: EnclaveRuntime;
  let baseUrl: string;

  before(async () => {
    const started = await startTestServer();
    runtime = started.runtime;
    baseUrl = started.baseUrl;
  });

  after(async () => {
    await runtime.close();
  });

  it('GET /health returns enclave status, pubkeys, and honest devnet-sim mode', async () => {
    const res = await fetch(`${baseUrl}/health`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('access-control-allow-origin'), '*');

    const body = (await res.json()) as Record<string, unknown>;
    assert.equal(body.status, 'ok');
    assert.equal(body.service, 'sassol-inference-enclave');
    assert.equal(body.hardwareType, 'sim');
    assert.equal(body.ccVerified, false);
    assert.equal(body.mode, 'devnet-sim');
    assert.equal(typeof body.enclavePubkey, 'string');
    assert.equal(typeof body.x25519PublicKey, 'string');
    assert.equal(typeof body.attestationPda, 'string');
    assert.equal(body.lastHeartbeatPeriod, 0);
  });

  it('never fakes live mode when TEE_ATTESTATION_MODE=tdx without hardware socket', async () => {
    const started = await startTestServer(
      { TEE_ATTESTATION_MODE: 'tdx' },
      { existsSync: () => false }
    );
    try {
      const res = await fetch(`${started.baseUrl}/health`);
      const body = (await res.json()) as Record<string, unknown>;
      assert.equal(body.mode, 'devnet-sim');
      assert.equal(body.hardwareType, 'sim');
      assert.equal(body.ccVerified, false);
    } finally {
      await started.runtime.close();
    }
  });

  it('GET /v1/attestation returns signed quote and E2EE public key', async () => {
    const res = await fetch(`${baseUrl}/v1/attestation`);
    assert.equal(res.status, 200);
    const body = (await res.json()) as Record<string, unknown>;
    assert.equal(typeof body.quote, 'string');
    assert.match(String(body.measurement), /^0x[0-9a-f]{64}$/);
    assert.equal(body.enclavePubkey, runtime.keys.enclavePubkey);
    assert.equal(body.x25519PublicKey, runtime.keys.x25519PublicKey);
    assert.equal(body.attestationPda, runtime.keys.attestationPda);
    assert.equal(body.slot, 123_456_789);
    assert.equal(body.mode, 'devnet-sim');

    const decodedQuote = JSON.parse(
      Buffer.from(String(body.quote), 'base64').toString('utf8')
    ) as { payload: Record<string, unknown>; signature: string };
    const sigValid = await verifyEd25519Signature(
      runtime.keys.enclavePubkey,
      decodedQuote.signature,
      new TextEncoder().encode(JSON.stringify(decodedQuote.payload))
    );
    assert.equal(sigValid, true);
  });

  it('POST /v1/confidential/chat returns 402 -> accepts PAYMENT-SIGNATURE -> returns signed receipt & rejects replay', async () => {
    // 1. Unpaid request triggers HTTP 402 with PAYMENT-REQUIRED header
    const unpaidRes = await fetch(`${baseUrl}/v1/confidential/chat`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        encryptedPrompt: { alg: 'plain-devnet', prompt: 'Summarize zero-training proof' },
      }),
    });
    assert.equal(unpaidRes.status, 402);

    const paymentRequiredHeader = unpaidRes.headers.get('payment-required');
    assert.ok(paymentRequiredHeader, 'PAYMENT-REQUIRED header must be present');
    const decodedChallenge = JSON.parse(
      Buffer.from(paymentRequiredHeader, 'base64').toString('utf8')
    ) as X402ChallengePayload;
    assert.equal(decodedChallenge.network, 'solana-devnet');
    assert.equal(
      decodedChallenge.mint,
      '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU'
    );
    assert.equal(decodedChallenge.recipient, runtime.keys.enclavePubkey);

    // 2. Sign x402 voucher with payer Ed25519 key
    const payer = await generateKeyPairSigner();
    const channelId = `chan-${crypto.randomBytes(6).toString('hex')}`;
    const voucherMessage = buildX402VoucherMessage({
      network: decodedChallenge.network,
      mint: decodedChallenge.mint,
      recipient: decodedChallenge.recipient,
      amountAtomic: decodedChallenge.amountAtomic,
      nonce: decodedChallenge.nonce,
      channelId,
    });
    const sigBytes = await signBytes(payer.keyPair.privateKey, voucherMessage);
    const sigBase58 = getBase58Decoder().decode(sigBytes);

    const paymentSignatureHeader = Buffer.from(
      JSON.stringify({
        network: decodedChallenge.network,
        mint: decodedChallenge.mint,
        recipient: decodedChallenge.recipient,
        payer: payer.address,
        amountAtomic: decodedChallenge.amountAtomic,
        nonce: decodedChallenge.nonce,
        expiresAt: decodedChallenge.expiresAt,
        channelId,
        cumulativeAtomic: decodedChallenge.amountAtomic,
        signature: sigBase58,
      }),
      'utf8'
    ).toString('base64');

    const receiptsBefore = (await (await fetch(`${baseUrl}/v1/receipts`)).json()) as {
      latestTraceRoot: string;
      count: number;
    };

    const paidRes = await fetch(`${baseUrl}/v1/confidential/chat`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'payment-signature': paymentSignatureHeader,
      },
      body: JSON.stringify({
        encryptedPrompt: { alg: 'plain-devnet', prompt: 'Summarize zero-training proof' },
      }),
    });
    assert.equal(paidRes.status, 200);

    const paidBody = (await paidRes.json()) as {
      encryptedReply: { alg: string; content: string };
      receiptHash: string;
      signature: string;
      tokensUsed: number;
      costUsdcAtomic: string;
      settlementChannelId: string;
      zeroTraining: boolean;
      merkleRoot: string;
    };

    assert.equal(paidBody.encryptedReply.alg, 'plain-devnet');
    assert.match(paidBody.encryptedReply.content, /\[devnet-sim:/);
    assert.equal(paidBody.zeroTraining, true);
    assert.equal(paidBody.settlementChannelId, channelId);
    assert.ok(paidBody.tokensUsed > 0);

    // 3. Verify Ed25519 enclave receipt signature
    const receiptVerified = await verifyEd25519Signature(
      runtime.keys.enclavePubkey,
      paidBody.signature,
      Uint8Array.from(Buffer.from(paidBody.receiptHash, 'hex'))
    );
    assert.equal(receiptVerified, true);

    // 4. Verify Merkle trace root updated
    const receiptsAfter = (await (await fetch(`${baseUrl}/v1/receipts`)).json()) as {
      latestTraceRoot: string;
      count: number;
    };
    assert.equal(receiptsAfter.count, receiptsBefore.count + 1);
    assert.notEqual(receiptsAfter.latestTraceRoot, receiptsBefore.latestTraceRoot);
    assert.equal(receiptsAfter.latestTraceRoot, paidBody.merkleRoot);

    // 5. Replay same PAYMENT-SIGNATURE nonce MUST be rejected with 402
    const replayRes = await fetch(`${baseUrl}/v1/confidential/chat`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'payment-signature': paymentSignatureHeader,
      },
      body: JSON.stringify({
        encryptedPrompt: { alg: 'plain-devnet', prompt: 'Replay attempt' },
      }),
    });
    assert.equal(replayRes.status, 402);
    const replayBody = (await replayRes.json()) as { reason: string };
    assert.match(replayBody.reason, /Replay rejected/i);
  });

  it('supports full X25519 + AES-256-GCM E2EE prompt/reply encryption and subscriber proof', async () => {
    const subscriber = await generateKeyPairSigner();
    const clientX25519 = crypto.generateKeyPairSync('x25519');
    const clientPubBase64 = exportX25519PublicKeyBase64(clientX25519.publicKey);
    const salt = crypto.randomBytes(16);
    const iv = crypto.randomBytes(12);

    const aesKey = deriveE2eeAesKey(
      clientX25519.privateKey,
      runtime.keys.x25519PublicKey,
      salt
    );
    const plaintextPrompt = 'Confidential medical SaaS query #42';
    const cipher = crypto.createCipheriv('aes-256-gcm', aesKey, iv);
    const ciphertext = Buffer.concat([cipher.update(plaintextPrompt, 'utf8'), cipher.final()]);
    const authTag = cipher.getAuthTag();

    const agreementId = '99';
    const nonce = crypto.randomBytes(12).toString('hex');
    const subSigBytes = await signBytes(
      subscriber.keyPair.privateKey,
      buildSubscriptionProofMessage({
        agreementId,
        subscriberPubkey: subscriber.address,
        nonce,
      })
    );

    const res = await fetch(`${baseUrl}/v1/confidential/chat`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        agreementId,
        subscriberPubkey: subscriber.address,
        nonce,
        subscriberSignature: getBase58Decoder().decode(subSigBytes),
        encryptedPrompt: {
          alg: 'aes-256-gcm-x25519',
          clientPublicKey: clientPubBase64,
          iv: iv.toString('base64'),
          ciphertext: ciphertext.toString('base64'),
          authTag: authTag.toString('base64'),
          salt: salt.toString('base64'),
        },
      }),
    });

    assert.equal(res.status, 200);
    const body = (await res.json()) as {
      encryptedReply: {
        alg: string;
        enclaveX25519PublicKey: string;
        iv: string;
        ciphertext: string;
        authTag: string;
        salt: string;
      };
      settlementChannelId: string;
    };
    assert.equal(body.encryptedReply.alg, 'aes-256-gcm-x25519');
    assert.equal(body.settlementChannelId, `sub:99:${subscriber.address}`);

    // Decrypt reply client-side
    const replyKey = deriveE2eeAesKey(
      clientX25519.privateKey,
      body.encryptedReply.enclaveX25519PublicKey,
      Buffer.from(body.encryptedReply.salt, 'base64')
    );
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      replyKey,
      Buffer.from(body.encryptedReply.iv, 'base64')
    );
    decipher.setAuthTag(Buffer.from(body.encryptedReply.authTag, 'base64'));
    const decryptedReply = Buffer.concat([
      decipher.update(Buffer.from(body.encryptedReply.ciphertext, 'base64')),
      decipher.final(),
    ]).toString('utf8');
    assert.match(decryptedReply, /\[devnet-sim:/);

    // Verify channel telemetry recorded
    const channelsRes = await fetch(`${baseUrl}/v1/channels`);
    assert.equal(channelsRes.status, 200);
    const channelsBody = (await channelsRes.json()) as {
      channels: Array<{ channelId: string; callCount: number }>;
    };
    const subChannel = channelsBody.channels.find(
      (c) => c.channelId === `sub:99:${subscriber.address}`
    );
    assert.ok(subChannel);
    assert.equal(subChannel.callCount, 1);
  });

  it('POST /v1/heartbeat/preview builds & signs a v1 @solana/kit transaction anchoring latestTraceRoot', async () => {
    const res = await fetch(`${baseUrl}/v1/heartbeat/preview`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ submitOnChain: false }),
    });
    assert.equal(res.status, 200);
    const body = (await res.json()) as {
      preview: boolean;
      submitted: boolean;
      transactionVersion: number;
      period: number;
      latestTraceRoot: string;
      txSignature: string;
      wireTransactionBase64: string;
      status: { lastHeartbeatPeriod: number; latestTraceRoot: string };
    };

    assert.equal(body.preview, true);
    assert.equal(body.submitted, false);
    assert.equal(body.transactionVersion, 1);
    assert.equal(body.period, 1);
    assert.equal(body.status.lastHeartbeatPeriod, 1);
    assert.equal(body.latestTraceRoot, runtime.inference.traceAccumulator.getRootHex());
    assert.ok(body.txSignature.length > 32);
    assert.ok(Buffer.from(body.wireTransactionBase64, 'base64').length > 64);
  });

  it('calls configured TEE_INFERENCE_BASE_URL /chat/completions when TEE_INFERENCE_API_KEY is present', async () => {
    let capturedUrl = '';
    let capturedAuth = '';
    const mockFetch: typeof fetch = async (input, init) => {
      capturedUrl = String(input);
      const headers = new Headers(init?.headers);
      capturedAuth = headers.get('authorization') || '';
      return new Response(
        JSON.stringify({
          model: 'phala/deepseek-v4.1-flash',
          choices: [{ message: { content: 'Live TEE confidential answer' } }],
          usage: { total_tokens: 42 },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    };

    const started = await startTestServer(
      {
        TEE_INFERENCE_API_KEY: 'test-redpill-key',
        TEE_INFERENCE_BASE_URL: 'https://api.redpill.ai/v1',
      },
      { fetchFn: mockFetch }
    );

    try {
      const sub = await generateKeyPairSigner();
      const nonce = 'nonce-live-tee-1';
      const sig = await signBytes(
        sub.keyPair.privateKey,
        buildSubscriptionProofMessage({
          agreementId: '7',
          subscriberPubkey: sub.address as Address,
          nonce,
        })
      );

      const res = await fetch(`${started.baseUrl}/v1/confidential/chat`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          agreementId: '7',
          subscriberPubkey: sub.address,
          nonce,
          subscriberSignature: getBase58Decoder().decode(sig),
          encryptedPrompt: { alg: 'plain-devnet', prompt: 'Hello TEE' },
        }),
      });
      assert.equal(res.status, 200);
      const body = (await res.json()) as {
        encryptedReply: { content: string };
        tokensUsed: number;
      };
      assert.equal(capturedUrl, 'https://api.redpill.ai/v1/chat/completions');
      assert.equal(capturedAuth, 'Bearer test-redpill-key');
      assert.equal(body.encryptedReply.content, 'Live TEE confidential answer');
      assert.equal(body.tokensUsed, 42);
    } finally {
      await started.runtime.close();
    }
  });

  it('enforces monotonic cumulativeAtomic on x402 payment channels and rejects tampered signatures', async () => {
    const payer = await generateKeyPairSigner();
    const channelId = `mono-${crypto.randomBytes(4).toString('hex')}`;

    const signVoucher = async (amountAtomic: string, cumulativeAtomic: string, nonce: string) => {
      const msg = buildX402VoucherMessage({
        network: 'solana-devnet',
        mint: '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU',
        recipient: runtime.keys.enclavePubkey,
        amountAtomic,
        nonce,
        channelId,
      });
      const sig = getBase58Decoder().decode(await signBytes(payer.keyPair.privateKey, msg));
      return Buffer.from(
        JSON.stringify({
          network: 'solana-devnet',
          mint: '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU',
          recipient: runtime.keys.enclavePubkey,
          payer: payer.address,
          amountAtomic,
          cumulativeAtomic,
          nonce,
          channelId,
          signature: sig,
        }),
        'utf8'
      ).toString('base64');
    };

    // Call 1: cumulative 1000
    const hdr1 = await signVoucher('1000', '1000', 'nonce-mono-1');
    const res1 = await fetch(`${baseUrl}/v1/confidential/chat`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'payment-signature': hdr1 },
      body: JSON.stringify({ encryptedPrompt: { alg: 'plain-devnet', prompt: 'Call 1' } }),
    });
    assert.equal(res1.status, 200);

    // Call 2: cumulative 2500
    const hdr2 = await signVoucher('1500', '2500', 'nonce-mono-2');
    const res2 = await fetch(`${baseUrl}/v1/confidential/chat`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'payment-signature': hdr2 },
      body: JSON.stringify({ encryptedPrompt: { alg: 'plain-devnet', prompt: 'Call 2' } }),
    });
    assert.equal(res2.status, 200);

    // Call 3: non-monotonic cumulative 2000 (< 2500 + 1000) MUST reject with 402
    const hdr3 = await signVoucher('1000', '2000', 'nonce-mono-3');
    const res3 = await fetch(`${baseUrl}/v1/confidential/chat`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'payment-signature': hdr3 },
      body: JSON.stringify({ encryptedPrompt: { alg: 'plain-devnet', prompt: 'Call 3' } }),
    });
    assert.equal(res3.status, 402);

    // Tampered signature MUST reject with 402
    const badSigner = await generateKeyPairSigner();
    const badSig = getBase58Decoder().decode(
      await signBytes(
        badSigner.keyPair.privateKey,
        new TextEncoder().encode('wrong-payload')
      )
    );
    const badHdr = Buffer.from(
      JSON.stringify({
        network: 'solana-devnet',
        mint: '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU',
        recipient: runtime.keys.enclavePubkey,
        payer: payer.address,
        amountAtomic: '1000',
        nonce: 'nonce-tampered-1',
        signature: badSig,
      }),
      'utf8'
    ).toString('base64');
    const resBad = await fetch(`${baseUrl}/v1/confidential/chat`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'payment-signature': badHdr },
      body: JSON.stringify({ encryptedPrompt: { alg: 'plain-devnet', prompt: 'Bad sig' } }),
    });
    assert.equal(resBad.status, 402);

    const channelsBody = (await (await fetch(`${baseUrl}/v1/channels`)).json()) as {
      channels: Array<{ channelId: string; cumulativeAtomic: string; callCount: number }>;
    };
    const monoChan = channelsBody.channels.find((c) => c.channelId === channelId);
    assert.ok(monoChan);
    assert.equal(monoChan.cumulativeAtomic, '2500');
    assert.equal(monoChan.callCount, 2);
  });

  it('rejects plain-devnet envelopes when live hardware TEE mode has ALLOW_PLAIN_DEVNET=false', async () => {
    const started = await startTestServer(
      {
        TEE_ATTESTATION_MODE: 'tdx',
        CC_VERIFIER_PROGRAM_ID: 'DNvAQVL59YE2aVBf2xGCzQVoyyVrjcvnk5v56Y28C4rQ',
        TEE_INFERENCE_API_KEY: 'test-key',
        ALLOW_PLAIN_DEVNET: 'false',
      },
      {
        existsSync: (p) => p === '/var/run/tappd.sock',
        fetchFn: async () =>
          new Response(
            JSON.stringify({ choices: [{ message: { content: 'ok' } }] }),
            { status: 200 }
          ),
      }
    );

    try {
      const sub = await generateKeyPairSigner();
      const nonce = 'nonce-live-plain-check';
      const sig = await signBytes(
        sub.keyPair.privateKey,
        buildSubscriptionProofMessage({
          agreementId: '1',
          subscriberPubkey: sub.address,
          nonce,
        })
      );
      const res = await fetch(`${started.baseUrl}/v1/confidential/chat`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          agreementId: '1',
          subscriberPubkey: sub.address,
          nonce,
          subscriberSignature: getBase58Decoder().decode(sig),
          encryptedPrompt: { alg: 'plain-devnet', prompt: 'Should be rejected' },
        }),
      });
      assert.equal(res.status, 400);
    } finally {
      await started.runtime.close();
    }
  });
});
