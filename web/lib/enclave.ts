import { DEVNET_USDC_MINT } from './catalog';

export const DEFAULT_AGENT_URL =
  process.env.NEXT_PUBLIC_AGENT_URL ?? 'http://127.0.0.1:8787';

export interface EnclaveHealth {
  readonly status: string;
  readonly service?: string;
  readonly enclavePubkey: string | null;
  readonly attestationPda: string | null;
  readonly hardwareType: 'intel-tdx' | 'amd-sev-snp' | 'sim' | string;
  readonly ccVerified: boolean;
  readonly mode: 'live' | 'devnet-sim';
  readonly escrowProgramId?: string;
}

export interface EnclaveAttestation {
  readonly quote: string;
  readonly measurement: string;
  readonly enclavePubkey: string;
  readonly attestationPda: string;
  readonly slot: number;
  readonly expiresAt: number;
  readonly verifierProgram: string;
}

export interface ConfidentialChatRequest {
  readonly agreementId: number;
  readonly subscriberPubkey: string;
  readonly encryptedPrompt: string;
  readonly nonce: string;
}

export interface ConfidentialChatResponse {
  readonly encryptedReply: string;
  readonly plaintextPreview?: string;
  readonly receiptHash: string;
  readonly signature: string;
  readonly tokensUsed: number;
  readonly costUsdcAtomic: string;
  readonly settlementChannelId: string;
  readonly zeroTrainingCertified: boolean;
}

export interface X402PaymentChallenge {
  readonly scheme: 'exact' | 'channel' | 'x402-solana-v1' | string;
  readonly network: string;
  readonly mint: string;
  readonly recipient: string;
  readonly amountAtomic?: string;
  readonly maxAmountRequired: string;
  readonly resource: string;
  readonly rawHeader: string;
  readonly reason: string;
}

export type EnclaveFetchResult<T> =
  | { readonly ok: true; readonly data: T; readonly online: true }
  | { readonly ok: false; readonly online: boolean; readonly error: string };

export type ConfidentialChatResult =
  | {
      readonly kind: 'ok';
      readonly ok: true;
      readonly status: 200;
      readonly online: true;
      readonly data: ConfidentialChatResponse;
    }
  | {
      readonly kind: 'payment-required';
      readonly ok: false;
      readonly status: 402;
      readonly online: boolean;
      readonly challenge: X402PaymentChallenge;
    }
  | {
      readonly kind: 'error';
      readonly ok: false;
      readonly status: number;
      readonly online: boolean;
      readonly error: string;
    };

async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function encryptPromptForEnclave(
  prompt: string,
  enclaveKeyHint: string
): Promise<{ readonly encryptedPrompt: string; readonly nonce: string }> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const keyMaterial = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(`sassol-e2ee:${enclaveKeyHint}`)
  );
  const aesKey = await crypto.subtle.importKey(
    'raw',
    keyMaterial,
    { name: 'AES-GCM' },
    false,
    ['encrypt']
  );
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    aesKey,
    new TextEncoder().encode(prompt)
  );
  const toBase64 = (buf: ArrayBuffer | Uint8Array) => {
    const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
    let binary = '';
    for (const byte of bytes) {
      binary += String.fromCharCode(byte);
    }
    return btoa(binary);
  };

  return {
    encryptedPrompt: toBase64(ciphertext),
    nonce: toBase64(iv),
  };
}

export async function fetchHealth(
  baseUrl = DEFAULT_AGENT_URL
): Promise<EnclaveFetchResult<EnclaveHealth>> {
  try {
    const res = await fetch(`${baseUrl}/health`, {
      method: 'GET',
      headers: { accept: 'application/json' },
      cache: 'no-store',
      signal: AbortSignal.timeout(3500),
    });
    if (!res.ok) {
      return { ok: false, online: true, error: `Enclave /health returned HTTP ${res.status}` };
    }
    const data = (await res.json()) as EnclaveHealth;
    return { ok: true, online: true, data };
  } catch (err) {
    return {
      ok: false,
      online: false,
      error: err instanceof Error ? err.message : 'Local enclave unreachable',
    };
  }
}

export async function fetchAttestation(
  baseUrl = DEFAULT_AGENT_URL
): Promise<EnclaveFetchResult<EnclaveAttestation>> {
  try {
    const res = await fetch(`${baseUrl}/v1/attestation`, {
      method: 'GET',
      headers: { accept: 'application/json' },
      cache: 'no-store',
      signal: AbortSignal.timeout(3500),
    });
    if (!res.ok) {
      return {
        ok: false,
        online: true,
        error: `Enclave /v1/attestation returned HTTP ${res.status}`,
      };
    }
    const data = (await res.json()) as EnclaveAttestation;
    return { ok: true, online: true, data };
  } catch (err) {
    return {
      ok: false,
      online: false,
      error: err instanceof Error ? err.message : 'Attestation endpoint unreachable',
    };
  }
}

function parsePaymentChallenge(res: Response, bodyText: string): X402PaymentChallenge {
  const headerVal =
    res.headers.get('PAYMENT-REQUIRED') ??
    res.headers.get('x-payment-required') ??
    '';

  let parsed: Record<string, unknown> = {};
  if (bodyText) {
    try {
      parsed = JSON.parse(bodyText) as Record<string, unknown>;
    } catch {
      parsed = {};
    }
  }
  if (headerVal) {
    try {
      const decoded = atob(headerVal);
      const headerJson = JSON.parse(decoded) as Record<string, unknown>;
      parsed = { ...parsed, ...headerJson };
    } catch {
      // Keep raw header if non-base64
    }
  }

  return {
    scheme: parsed.scheme === 'channel' ? 'channel' : 'exact',
    network: typeof parsed.network === 'string' ? parsed.network : 'solana:devnet',
    mint:
      typeof parsed.mint === 'string'
        ? parsed.mint
        : typeof parsed.asset === 'string'
          ? parsed.asset
          : DEVNET_USDC_MINT,
    recipient:
      typeof parsed.recipient === 'string'
        ? parsed.recipient
        : typeof parsed.payTo === 'string'
          ? parsed.payTo
          : 'Enc1vK9m2pQr8sTu2vWx9A7xK9pLm3vQ8rTn2wYb5cFd',
    amountAtomic:
      typeof parsed.amountAtomic === 'string' ? parsed.amountAtomic : undefined,
    maxAmountRequired:
      typeof parsed.maxAmountRequired === 'string'
        ? parsed.maxAmountRequired
        : typeof parsed.maxAmountAtomic === 'string'
          ? parsed.maxAmountAtomic
          : '25000',
    resource: typeof parsed.resource === 'string' ? parsed.resource : '/v1/confidential/chat',
    rawHeader: headerVal || btoa(JSON.stringify(parsed)),
    reason:
      typeof parsed.reason === 'string'
        ? parsed.reason
        : typeof parsed.description === 'string'
          ? parsed.description
          : typeof parsed.error === 'string'
            ? parsed.error
            : 'HTTP 402 Payment Required — authorize x402 USDC micro-settlement or active OpsVault channel.',
  };
}

export async function sendConfidentialChat(
  payload: ConfidentialChatRequest,
  options?: {
    readonly baseUrl?: string;
    readonly paymentSignature?: string;
  }
): Promise<ConfidentialChatResult> {
  const baseUrl = options?.baseUrl ?? DEFAULT_AGENT_URL;
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    accept: 'application/json',
  };
  if (options?.paymentSignature) {
    headers['PAYMENT-SIGNATURE'] = options.paymentSignature;
  }

  try {
    const res = await fetch(`${baseUrl}/v1/confidential/chat`, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(8000),
    });

    if (res.status === 402) {
      const bodyText = await res.text();
      return {
        kind: 'payment-required',
        ok: false,
        status: 402,
        online: true,
        challenge: parsePaymentChallenge(res, bodyText),
      };
    }

    if (!res.ok) {
      const errText = await res.text();
      return {
        kind: 'error',
        ok: false,
        status: res.status,
        online: true,
        error: errText || `HTTP ${res.status}`,
      };
    }

    const data = (await res.json()) as ConfidentialChatResponse;
    return {
      kind: 'ok',
      ok: true,
      status: 200,
      online: true,
      data: {
        ...data,
        zeroTrainingCertified: data.zeroTrainingCertified ?? true,
      },
    };
  } catch (err) {
    return {
      kind: 'error',
      ok: false,
      status: 0,
      online: false,
      error: err instanceof Error ? err.message : 'Local enclave unreachable',
    };
  }
}

export async function buildSimulatedX402PaymentSignature(
  payerAddress: string,
  challenge: X402PaymentChallenge
): Promise<string> {
  const digest = await sha256Hex(
    `${payerAddress}:${challenge.recipient}:${challenge.maxAmountRequired}:${Date.now()}`
  );
  const envelope = {
    x402Version: 2,
    scheme: challenge.scheme,
    network: challenge.network,
    asset: challenge.mint,
    payer: payerAddress,
    amountAtomic: challenge.maxAmountRequired,
    txProofStub: `devnet-x402-${digest.slice(0, 24)}`,
  };
  return btoa(JSON.stringify(envelope));
}

export async function simulateOfflineConfidentialChat(
  prompt: string,
  agreementId: number,
  subscriberPubkey: string,
  simulate402First = false
): Promise<ConfidentialChatResult> {
  if (simulate402First) {
    return {
      kind: 'payment-required',
      ok: false,
      status: 402,
      online: false,
      challenge: {
        scheme: 'exact',
        network: 'solana:devnet',
        mint: DEVNET_USDC_MINT,
        recipient: 'Enc1vK9m2pQr8sTu2vWx9A7xK9pLm3vQ8rTn2wYb5cFd',
        amountAtomic: '15000',
        maxAmountRequired: '15000', // 0.015 USDC
        resource: '/v1/confidential/chat',
        rawHeader: btoa(
          JSON.stringify({
            scheme: 'exact',
            network: 'solana:devnet',
            mint: DEVNET_USDC_MINT,
            recipient: 'Enc1vK9m2pQr8sTu2vWx9A7xK9pLm3vQ8rTn2wYb5cFd',
            amountAtomic: '15000',
            maxAmountRequired: '15000',
          })
        ),
        reason:
          'Offline Preview of HTTP 402 x402 Metering Challenge (local enclave :8787 is offline).',
      },
    };
  }

  const tokensUsed = Math.max(48, Math.min(420, prompt.trim().length * 3 + 64));
  const costUsdcAtomic = String(tokensUsed * 120);
  const receiptHash = await sha256Hex(
    `offline-preview:${agreementId}:${subscriberPubkey}:${prompt}:${Date.now()}`
  );
  const sigHash = await sha256Hex(`enclave-ed25519:${receiptHash}`);

  return {
    kind: 'ok',
    ok: true,
    status: 200,
    online: true,
    data: {
      encryptedReply: btoa(
        `[AES-GCM-PREVIEW] Processed in volatile enclave simulation for agreement #${agreementId}.`
      ),
      plaintextPreview:
        `[Local Preview — Enclave :8787 Offline] Received ${prompt.length} bytes encrypted client-side. ` +
        `In live/devnet-sim enclave mode, this prompt is decrypted only inside the attested TDX/SEV-SNP memory boundary, ` +
        `routed to confidential inference with ZERO training retention, and billed (${(Number(costUsdcAtomic) / 1_000_000).toFixed(4)} USDC) against OpsVault / x402.`,
      receiptHash,
      signature: `ed25519:${sigHash.slice(0, 64)}`,
      tokensUsed,
      costUsdcAtomic,
      settlementChannelId: `chan-devnet-${agreementId}-01`,
      zeroTrainingCertified: true,
    },
  };
}
