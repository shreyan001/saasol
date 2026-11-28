import http from 'node:http';
import { pathToFileURL } from 'node:url';
import { loadAgentConfig, type AgentConfig } from './config.js';
import {
  buildAttestationPayload,
  initializeEnclaveKeys,
  type EnclaveKeyMaterial,
  type HardwareType,
  type RuntimeMode,
} from './enclaveKeys.js';
import { HeartbeatEngine } from './heartbeat.js';
import {
  ConfidentialInferenceEngine,
  InferenceInputError,
  type FetchLike,
} from './inference.js';
import {
  X402MeteringEngine,
  type OnChainAgreementVerifier,
  type OnChainTxVerifier,
} from './x402.js';

export interface EnclaveHealthResponse {
  readonly status: 'ok';
  readonly service: 'sassol-inference-enclave';
  readonly enclavePubkey: string;
  readonly x25519PublicKey: string;
  readonly attestationPda: string;
  readonly hardwareType: HardwareType;
  readonly ccVerified: boolean;
  readonly mode: RuntimeMode;
  readonly escrowProgramId: string;
  readonly latestTraceRoot: string;
  readonly lastHeartbeatPeriod: number;
  readonly lastHeartbeatTs: number;
  readonly nextHeartbeatInSecs: number;
}

export interface EnclaveRuntime {
  readonly server: http.Server;
  readonly config: AgentConfig;
  readonly keys: EnclaveKeyMaterial;
  readonly x402: X402MeteringEngine;
  readonly inference: ConfidentialInferenceEngine;
  readonly heartbeat: HeartbeatEngine;
  close(): Promise<void>;
}

const MAX_JSON_BODY_BYTES = 262_144;

class BodyTooLargeError extends Error {
  constructor() {
    super(`Request body exceeds ${MAX_JSON_BODY_BYTES} bytes`);
    this.name = 'BodyTooLargeError';
  }
}

class InvalidJsonError extends Error {
  constructor() {
    super('Invalid JSON request body');
    this.name = 'InvalidJsonError';
  }
}

async function readJsonBody(req: http.IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let totalBytes = 0;

  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    totalBytes += buf.length;
    if (totalBytes > MAX_JSON_BODY_BYTES) {
      throw new BodyTooLargeError();
    }
    chunks.push(buf);
  }

  if (chunks.length === 0) {
    return {};
  }

  const rawText = Buffer.concat(chunks).toString('utf8').trim();
  if (!rawText) {
    return {};
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new InvalidJsonError();
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new InvalidJsonError();
  }

  return parsed as Record<string, unknown>;
}

function writeJson(
  res: http.ServerResponse,
  statusCode: number,
  body: unknown,
  corsOrigin: string,
  extraHeaders: Record<string, string> = {}
): void {
  const payload = JSON.stringify(body);
  res.writeHead(statusCode, {
    'content-type': 'application/json; charset=utf-8',
    'access-control-allow-origin': corsOrigin,
    'access-control-allow-methods': 'GET, POST, OPTIONS',
    'access-control-allow-headers':
      'Content-Type, Authorization, PAYMENT-SIGNATURE, X-PAYMENT',
    'access-control-expose-headers': 'PAYMENT-REQUIRED',
    'x-content-type-options': 'nosniff',
    ...extraHeaders,
  });
  res.end(payload);
}

function getHeaderString(
  headers: http.IncomingHttpHeaders,
  name: string
): string | null {
  const val = headers[name.toLowerCase()];
  if (typeof val === 'string') return val;
  if (Array.isArray(val) && typeof val[0] === 'string') return val[0];
  return null;
}

export async function buildHealthPayload(
  config: AgentConfig,
  keys: EnclaveKeyMaterial,
  heartbeat: HeartbeatEngine
): Promise<EnclaveHealthResponse> {
  const hb = await heartbeat.getStatus();
  return {
    status: 'ok',
    service: 'sassol-inference-enclave',
    enclavePubkey: keys.enclavePubkey,
    x25519PublicKey: keys.x25519PublicKey,
    attestationPda: keys.attestationPda,
    hardwareType: keys.hardwareType,
    ccVerified: keys.ccVerified,
    mode: keys.mode,
    escrowProgramId: config.escrowProgramId,
    latestTraceRoot: hb.latestTraceRoot,
    lastHeartbeatPeriod: hb.lastHeartbeatPeriod,
    lastHeartbeatTs: hb.lastHeartbeatTs,
    nextHeartbeatInSecs: hb.nextHeartbeatInSecs,
  };
}

/**
 * Creates the full M3A Confidential Inference Enclave runtime and HTTP server.
 */
export async function createEnclaveRuntime(
  config: AgentConfig,
  deps?: {
    fetchFn?: FetchLike;
    verifyOnChainTx?: OnChainTxVerifier;
    verifyAgreement?: OnChainAgreementVerifier;
    existsSync?: (path: string) => boolean;
    slotProvider?: () => Promise<number>;
  }
): Promise<EnclaveRuntime> {
  const keys = await initializeEnclaveKeys(config, {
    existsSync: deps?.existsSync,
  });
  const inference = new ConfidentialInferenceEngine(config, keys, deps?.fetchFn);
  const heartbeat = new HeartbeatEngine(config, keys, inference.traceAccumulator);
  const x402 = new X402MeteringEngine(config, keys.enclavePubkey, {
    verifyOnChainTx: deps?.verifyOnChainTx,
    verifyAgreement: deps?.verifyAgreement,
  });

  if (config.heartbeatAutoStart) {
    heartbeat.start();
  }

  const server = http.createServer(async (req, res) => {
    const corsOrigin = config.corsOrigin;
    try {
      if (req.method === 'OPTIONS') {
        res.writeHead(204, {
          'access-control-allow-origin': corsOrigin,
          'access-control-allow-methods': 'GET, POST, OPTIONS',
          'access-control-allow-headers':
            'Content-Type, Authorization, PAYMENT-SIGNATURE, X-PAYMENT',
          'access-control-expose-headers': 'PAYMENT-REQUIRED',
        });
        res.end();
        return;
      }

      const url = new URL(req.url || '/', 'http://127.0.0.1');
      const pathname = url.pathname;

      if (req.method === 'GET' && pathname === '/health') {
        const payload = await buildHealthPayload(config, keys, heartbeat);
        writeJson(res, 200, payload, corsOrigin);
        return;
      }

      if (req.method === 'GET' && pathname === '/v1/attestation') {
        const slot = deps?.slotProvider
          ? await deps.slotProvider()
          : await heartbeat.fetchCurrentSlot(1_500);
        const attestation = await buildAttestationPayload(keys, slot);
        writeJson(res, 200, attestation, corsOrigin);
        return;
      }

      if (req.method === 'GET' && pathname === '/v1/receipts') {
        writeJson(res, 200, inference.getReceipts(), corsOrigin);
        return;
      }

      if (req.method === 'GET' && pathname === '/v1/channels') {
        writeJson(
          res,
          200,
          {
            network: config.x402Network,
            mint: config.x402UsdcMint,
            recipient: x402.getRecipientAddress(),
            channels: x402.getChannels(),
          },
          corsOrigin
        );
        return;
      }

      if (req.method === 'GET' && pathname === '/v1/heartbeat') {
        const status = await heartbeat.getStatus();
        writeJson(res, 200, status, corsOrigin);
        return;
      }

      if (req.method === 'POST' && pathname === '/v1/heartbeat/preview') {
        const body = await readJsonBody(req);
        const period =
          typeof body.period === 'number' && Number.isSafeInteger(body.period)
            ? body.period
            : undefined;
        const submitOnChain = body.submitOnChain === true;
        const dryRun = body.dryRun === true;
        const preview = await heartbeat.previewHeartbeat({
          period,
          submitOnChain,
          dryRun,
        });
        writeJson(res, 200, preview, corsOrigin);
        return;
      }

      if (req.method === 'POST' && pathname === '/v1/confidential/chat') {
        const body = await readJsonBody(req);
        const paymentSigHeader =
          getHeaderString(req.headers, 'payment-signature') ??
          getHeaderString(req.headers, 'x-payment');

        const auth = await x402.authorizeRequest({
          resource: '/v1/confidential/chat',
          paymentSignatureHeader: paymentSigHeader,
          body,
        });

        if (!auth.authorized) {
          writeJson(
            res,
            402,
            {
              error: 'Payment Required',
              reason: auth.reason,
              challenge: auth.challenge,
            },
            corsOrigin,
            {
              'payment-required': auth.paymentRequiredHeader,
            }
          );
          return;
        }

        if (body.encryptedPrompt === undefined || body.encryptedPrompt === null) {
          writeJson(
            res,
            400,
            { error: 'encryptedPrompt envelope is required' },
            corsOrigin
          );
          return;
        }

        const result = await inference.executeConfidentialChat({
          encryptedPrompt: body.encryptedPrompt,
          agreementId: auth.agreementId,
          settlementChannelId: auth.settlementChannelId,
        });

        x402.meterFinalUsage(
          auth.settlementChannelId,
          auth.amountAuthorizedAtomic,
          BigInt(result.costUsdcAtomic)
        );

        writeJson(res, 200, result, corsOrigin);
        return;
      }

      writeJson(res, 404, { error: 'Not Found' }, corsOrigin);
    } catch (err) {
      if (err instanceof BodyTooLargeError) {
        writeJson(res, 413, { error: err.message }, corsOrigin);
        return;
      }
      if (err instanceof InvalidJsonError) {
        writeJson(res, 400, { error: err.message }, corsOrigin);
        return;
      }
      if (err instanceof InferenceInputError) {
        writeJson(res, err.statusCode, { error: err.message }, corsOrigin);
        return;
      }
      writeJson(res, 500, { error: 'Internal enclave error' }, corsOrigin);
    }
  });

  return {
    server,
    config,
    keys,
    x402,
    inference,
    heartbeat,
    async close() {
      heartbeat.stop();
      await new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      });
    },
  };
}

const isEntrypoint =
  typeof process.argv[1] === 'string' &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isEntrypoint) {
  const config = loadAgentConfig();
  const runtime = await createEnclaveRuntime(config);

  const shutdown = () => {
    void runtime.close().finally(() => process.exit(0));
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  runtime.server.listen(config.port, '0.0.0.0', () => {
    console.log(
      `[sassol-agent] confidential inference enclave listening on :${config.port} (mode=${runtime.keys.mode}, pubkey=${runtime.keys.enclavePubkey})`
    );
  });
}
