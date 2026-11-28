import crypto from 'node:crypto';
import { isAddress, type Address } from '@solana/kit';
import type { AgentConfig } from './config.js';
import { verifyEd25519Signature } from './enclaveKeys.js';

export interface X402ChallengePayload {
  readonly scheme: 'x402-solana-v1';
  readonly network: string;
  readonly mint: string;
  readonly recipient: string;
  readonly amountAtomic: string;
  readonly maxAmountRequired: string;
  readonly resource: string;
  readonly nonce: string;
  readonly expiresAt: number;
  readonly description: string;
}

export interface X402PaymentVoucher {
  readonly network: string;
  readonly mint: string;
  readonly recipient: string;
  readonly payer: string;
  readonly amountAtomic: string | number;
  readonly nonce: string;
  readonly expiresAt?: number;
  readonly channelId?: string;
  readonly cumulativeAtomic?: string | number;
  readonly signature?: string;
  readonly txSignature?: string;
}

export interface SubscriberProofInput {
  readonly agreementId: string | number;
  readonly subscriberPubkey: string;
  readonly nonce: string;
  readonly subscriberSignature: string;
}

export interface PaymentAuthorization {
  readonly authorized: true;
  readonly rail: 'x402-voucher' | 'x402-tx' | 'subscription-proof';
  readonly payer: string;
  readonly settlementChannelId: string;
  readonly amountAuthorizedAtomic: bigint;
  readonly nonce: string;
  readonly agreementId: string | null;
}

export interface PaymentDenied {
  readonly authorized: false;
  readonly statusCode: 402;
  readonly reason: string;
  readonly challenge: X402ChallengePayload;
  readonly paymentRequiredHeader: string;
}

export interface SettlementChannelRecord {
  readonly channelId: string;
  readonly payer: string;
  readonly recipient: string;
  readonly mint: string;
  readonly rail: 'x402-voucher' | 'x402-tx' | 'subscription-proof';
  readonly cumulativeAtomic: string;
  readonly callCount: number;
  readonly lastNonce: string;
  readonly lastUpdatedTs: number;
}

interface MutableChannelState {
  channelId: string;
  payer: string;
  recipient: string;
  mint: string;
  rail: 'x402-voucher' | 'x402-tx' | 'subscription-proof';
  cumulativeAtomic: bigint;
  monotonicVoucherMode: boolean;
  callCount: number;
  lastNonce: string;
  lastUpdatedTs: number;
}

export type OnChainTxVerifier = (params: {
  txSignature: string;
  payer: string;
  recipient: string;
  mint: string;
  minAmountAtomic: bigint;
}) => Promise<boolean>;

export type OnChainAgreementVerifier = (params: {
  agreementId: string;
  subscriberPubkey: string;
}) => Promise<boolean>;

const MAX_NONCE_ENTRIES = 10_000;
const MAX_CHANNEL_ENTRIES = 5_000;
const DEFAULT_CHALLENGE_TTL_MS = 5 * 60 * 1000;

export function buildX402VoucherMessage(params: {
  network: string;
  mint: string;
  recipient: string;
  amountAtomic: string;
  nonce: string;
  channelId?: string;
}): Uint8Array {
  const base = `sassol:x402:${params.network}:${params.mint}:${params.recipient}:${params.amountAtomic}:${params.nonce}`;
  const full = params.channelId ? `${base}:${params.channelId}` : base;
  return new TextEncoder().encode(full);
}

export function buildSubscriptionProofMessage(params: {
  agreementId: string;
  subscriberPubkey: string;
  nonce: string;
}): Uint8Array {
  return new TextEncoder().encode(
    `sassol:sub:${params.agreementId}:${params.subscriberPubkey}:${params.nonce}`
  );
}

function parsePositiveAtomic(value: string | number | undefined): bigint | null {
  if (typeof value === 'number') {
    if (!Number.isSafeInteger(value) || value <= 0) return null;
    return BigInt(value);
  }
  if (typeof value === 'string' && /^\d+$/.test(value.trim())) {
    const parsed = BigInt(value.trim());
    return parsed > 0n ? parsed : null;
  }
  return null;
}

function decodePaymentSignatureHeader(rawHeader: string): X402PaymentVoucher | null {
  const trimmed = rawHeader.trim();
  if (!trimmed || trimmed.length > 16_384) {
    return null;
  }

  try {
    const jsonText = trimmed.startsWith('{')
      ? trimmed
      : Buffer.from(trimmed, 'base64').toString('utf8');
    const parsed: unknown = JSON.parse(jsonText);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return null;
    }
    return parsed as X402PaymentVoucher;
  } catch {
    return null;
  }
}

export class X402MeteringEngine {
  private readonly usedNonces = new Map<string, number>();
  private readonly channels = new Map<string, MutableChannelState>();
  private readonly recipientAddress: string;
  private readonly verifyOnChainTx?: OnChainTxVerifier;
  private readonly verifyAgreement?: OnChainAgreementVerifier;

  constructor(
    private readonly config: AgentConfig,
    recipientAddress: string,
    hooks?: {
      verifyOnChainTx?: OnChainTxVerifier;
      verifyAgreement?: OnChainAgreementVerifier;
    }
  ) {
    this.recipientAddress = config.x402RecipientAddress || recipientAddress;
    this.verifyOnChainTx = hooks?.verifyOnChainTx;
    this.verifyAgreement = hooks?.verifyAgreement;
  }

  public getRecipientAddress(): string {
    return this.recipientAddress;
  }

  public createChallenge(
    resource: string,
    amountAtomic: bigint = this.config.x402MinPriceAtomic
  ): {
    challenge: X402ChallengePayload;
    paymentRequiredHeader: string;
  } {
    const amountStr = amountAtomic.toString();
    const challenge: X402ChallengePayload = {
      scheme: 'x402-solana-v1',
      network: this.config.x402Network,
      mint: this.config.x402UsdcMint,
      recipient: this.recipientAddress,
      amountAtomic: amountStr,
      maxAmountRequired: amountStr,
      resource,
      nonce: crypto.randomBytes(16).toString('hex'),
      expiresAt: Date.now() + DEFAULT_CHALLENGE_TTL_MS,
      description: 'SASSOL confidential inference metered USDC payment challenge',
    };
    const paymentRequiredHeader = Buffer.from(JSON.stringify(challenge), 'utf8').toString('base64');
    return { challenge, paymentRequiredHeader };
  }

  private deny(resource: string, reason: string, requiredAtomic: bigint): PaymentDenied {
    const { challenge, paymentRequiredHeader } = this.createChallenge(resource, requiredAtomic);
    return {
      authorized: false,
      statusCode: 402,
      reason,
      challenge,
      paymentRequiredHeader,
    };
  }

  private recordNonce(nonceKey: string): void {
    const now = Date.now();
    if (this.usedNonces.size >= MAX_NONCE_ENTRIES) {
      for (const [k, ts] of this.usedNonces.entries()) {
        if (now - ts > DEFAULT_CHALLENGE_TTL_MS * 12) {
          this.usedNonces.delete(k);
        }
        if (this.usedNonces.size < MAX_NONCE_ENTRIES) break;
      }
      if (this.usedNonces.size >= MAX_NONCE_ENTRIES) {
        const oldest = this.usedNonces.keys().next().value;
        if (oldest) this.usedNonces.delete(oldest);
      }
    }
    this.usedNonces.set(nonceKey, now);
  }

  private upsertChannel(params: {
    channelId: string;
    payer: string;
    rail: 'x402-voucher' | 'x402-tx' | 'subscription-proof';
    deltaAtomic: bigint;
    nonce: string;
    absoluteCumulative?: bigint;
  }): void {
    const existing = this.channels.get(params.channelId);
    const now = Math.floor(Date.now() / 1000);

    if (existing) {
      existing.cumulativeAtomic =
        params.absoluteCumulative !== undefined
          ? params.absoluteCumulative
          : existing.cumulativeAtomic + params.deltaAtomic;
      existing.monotonicVoucherMode = params.absoluteCumulative !== undefined;
      existing.callCount += 1;
      existing.lastNonce = params.nonce;
      existing.lastUpdatedTs = now;
      return;
    }

    if (this.channels.size >= MAX_CHANNEL_ENTRIES) {
      const oldest = this.channels.keys().next().value;
      if (oldest) this.channels.delete(oldest);
    }

    this.channels.set(params.channelId, {
      channelId: params.channelId,
      payer: params.payer,
      recipient: this.recipientAddress,
      mint: this.config.x402UsdcMint,
      rail: params.rail,
      cumulativeAtomic:
        params.absoluteCumulative !== undefined ? params.absoluteCumulative : params.deltaAtomic,
      monotonicVoucherMode: params.absoluteCumulative !== undefined,
      callCount: 1,
      lastNonce: params.nonce,
      lastUpdatedTs: now,
    });
  }

  public async authorizeRequest(params: {
    resource: string;
    paymentSignatureHeader?: string | null;
    body?: Record<string, unknown> | null;
    requiredAtomic?: bigint;
  }): Promise<PaymentAuthorization | PaymentDenied> {
    const requiredAtomic = params.requiredAtomic ?? this.config.x402MinPriceAtomic;

    if (params.paymentSignatureHeader && params.paymentSignatureHeader.trim().length > 0) {
      return this.verifyPaymentSignatureHeader(
        params.resource,
        params.paymentSignatureHeader,
        requiredAtomic
      );
    }

    const body = params.body;
    if (
      body &&
      body.agreementId !== undefined &&
      body.agreementId !== null &&
      typeof body.subscriberPubkey === 'string' &&
      typeof body.nonce === 'string' &&
      typeof body.subscriberSignature === 'string'
    ) {
      return this.verifySubscriberProof(
        params.resource,
        {
          agreementId: body.agreementId as string | number,
          subscriberPubkey: body.subscriberPubkey,
          nonce: body.nonce,
          subscriberSignature: body.subscriberSignature,
        },
        requiredAtomic
      );
    }

    return this.deny(
      params.resource,
      'Missing PAYMENT-SIGNATURE header or valid agreementId + subscriber proof',
      requiredAtomic
    );
  }

  private async verifyPaymentSignatureHeader(
    resource: string,
    rawHeader: string,
    requiredAtomic: bigint
  ): Promise<PaymentAuthorization | PaymentDenied> {
    const voucher = decodePaymentSignatureHeader(rawHeader);
    if (!voucher) {
      return this.deny(resource, 'Malformed PAYMENT-SIGNATURE payload', requiredAtomic);
    }

    if (voucher.network !== this.config.x402Network) {
      return this.deny(
        resource,
        `Network mismatch: expected ${this.config.x402Network}`,
        requiredAtomic
      );
    }
    if (voucher.mint !== this.config.x402UsdcMint) {
      return this.deny(
        resource,
        `Mint mismatch: expected ${this.config.x402UsdcMint}`,
        requiredAtomic
      );
    }
    if (voucher.recipient !== this.recipientAddress) {
      return this.deny(resource, 'Recipient address mismatch', requiredAtomic);
    }
    if (typeof voucher.payer !== 'string' || !isAddress(voucher.payer)) {
      return this.deny(resource, 'Invalid payer Solana address', requiredAtomic);
    }
    if (typeof voucher.nonce !== 'string' || voucher.nonce.trim().length < 8 || voucher.nonce.length > 128) {
      return this.deny(resource, 'Invalid or missing voucher nonce', requiredAtomic);
    }
    if (voucher.expiresAt !== undefined) {
      if (typeof voucher.expiresAt !== 'number' || Date.now() > voucher.expiresAt) {
        return this.deny(resource, 'Expired PAYMENT-SIGNATURE voucher', requiredAtomic);
      }
    }

    const amountAtomic = parsePositiveAtomic(voucher.amountAtomic);
    if (!amountAtomic || amountAtomic < requiredAtomic) {
      return this.deny(
        resource,
        `Insufficient payment amount: requires >= ${requiredAtomic.toString()} atomic units`,
        requiredAtomic
      );
    }

    const nonceKey = `x402:${voucher.payer}:${voucher.nonce}`;
    if (this.usedNonces.has(nonceKey)) {
      return this.deny(resource, 'Replay rejected: voucher nonce already used', requiredAtomic);
    }

    const channelId =
      typeof voucher.channelId === 'string' && voucher.channelId.trim().length > 0
        ? voucher.channelId.trim()
        : `x402:${voucher.payer}:${this.config.x402UsdcMint}`;

    let absoluteCumulative: bigint | undefined;
    if (voucher.cumulativeAtomic !== undefined) {
      const parsedCum = parsePositiveAtomic(voucher.cumulativeAtomic);
      if (!parsedCum) {
        return this.deny(resource, 'Invalid cumulativeAtomic value', requiredAtomic);
      }
      const prev = this.channels.get(channelId)?.cumulativeAtomic ?? 0n;
      if (parsedCum < prev + requiredAtomic) {
        return this.deny(
          resource,
          'Monotonic channel invariant failed: cumulativeAtomic must increase by at least request cost',
          requiredAtomic
        );
      }
      absoluteCumulative = parsedCum;
    }

    let rail: 'x402-voucher' | 'x402-tx' | null = null;

    if (typeof voucher.signature === 'string' && voucher.signature.trim().length > 0) {
      const message = buildX402VoucherMessage({
        network: voucher.network,
        mint: voucher.mint,
        recipient: voucher.recipient,
        amountAtomic: amountAtomic.toString(),
        nonce: voucher.nonce,
        channelId: voucher.channelId,
      });
      const validSig = await verifyEd25519Signature(
        voucher.payer as Address,
        voucher.signature.trim(),
        message
      );
      if (!validSig) {
        return this.deny(resource, 'Invalid Ed25519 voucher signature', requiredAtomic);
      }
      rail = 'x402-voucher';
    } else if (
      typeof voucher.txSignature === 'string' &&
      voucher.txSignature.trim().length > 0 &&
      this.verifyOnChainTx
    ) {
      const verifiedTx = await this.verifyOnChainTx({
        txSignature: voucher.txSignature.trim(),
        payer: voucher.payer,
        recipient: voucher.recipient,
        mint: voucher.mint,
        minAmountAtomic: requiredAtomic,
      });
      if (!verifiedTx) {
        return this.deny(resource, 'On-chain transaction verification failed', requiredAtomic);
      }
      rail = 'x402-tx';
    } else {
      return this.deny(
        resource,
        'PAYMENT-SIGNATURE requires a valid Ed25519 signature or verified txSignature',
        requiredAtomic
      );
    }

    this.recordNonce(nonceKey);
    this.upsertChannel({
      channelId,
      payer: voucher.payer,
      rail,
      deltaAtomic: amountAtomic,
      nonce: voucher.nonce,
      absoluteCumulative,
    });

    return {
      authorized: true,
      rail,
      payer: voucher.payer,
      settlementChannelId: channelId,
      amountAuthorizedAtomic: amountAtomic,
      nonce: voucher.nonce,
      agreementId: null,
    };
  }

  private async verifySubscriberProof(
    resource: string,
    proof: SubscriberProofInput,
    requiredAtomic: bigint
  ): Promise<PaymentAuthorization | PaymentDenied> {
    const agreementId = String(proof.agreementId).trim();
    if (!agreementId || agreementId.length > 64) {
      return this.deny(resource, 'Invalid agreementId', requiredAtomic);
    }
    if (!isAddress(proof.subscriberPubkey)) {
      return this.deny(resource, 'Invalid subscriberPubkey', requiredAtomic);
    }
    if (proof.nonce.trim().length < 8 || proof.nonce.length > 128) {
      return this.deny(resource, 'Invalid subscriber nonce', requiredAtomic);
    }

    const nonceKey = `sub:${agreementId}:${proof.subscriberPubkey}:${proof.nonce}`;
    if (this.usedNonces.has(nonceKey)) {
      return this.deny(resource, 'Replay rejected: subscriber nonce already used', requiredAtomic);
    }

    const message = buildSubscriptionProofMessage({
      agreementId,
      subscriberPubkey: proof.subscriberPubkey,
      nonce: proof.nonce,
    });

    const validSig = await verifyEd25519Signature(
      proof.subscriberPubkey as Address,
      proof.subscriberSignature.trim(),
      message
    );
    if (!validSig) {
      return this.deny(resource, 'Invalid subscriber Ed25519 signature', requiredAtomic);
    }

    if (this.verifyAgreement) {
      const active = await this.verifyAgreement({
        agreementId,
        subscriberPubkey: proof.subscriberPubkey,
      });
      if (!active) {
        return this.deny(resource, 'On-chain subscription agreement inactive or mismatched', requiredAtomic);
      }
    }

    const channelId = `sub:${agreementId}:${proof.subscriberPubkey}`;
    this.recordNonce(nonceKey);
    this.upsertChannel({
      channelId,
      payer: proof.subscriberPubkey,
      rail: 'subscription-proof',
      deltaAtomic: requiredAtomic,
      nonce: proof.nonce,
    });

    return {
      authorized: true,
      rail: 'subscription-proof',
      payer: proof.subscriberPubkey,
      settlementChannelId: channelId,
      amountAuthorizedAtomic: requiredAtomic,
      nonce: proof.nonce,
      agreementId,
    };
  }

  public meterFinalUsage(channelId: string, authorizedAtomic: bigint, actualAtomic: bigint): void {
    const channel = this.channels.get(channelId);
    if (!channel || channel.monotonicVoucherMode) return;
    if (channel.rail === 'x402-voucher' || channel.rail === 'subscription-proof') {
      const capped = actualAtomic <= authorizedAtomic ? actualAtomic : authorizedAtomic;
      const diff = authorizedAtomic - capped;
      if (diff > 0n && channel.cumulativeAtomic >= diff) {
        channel.cumulativeAtomic -= diff;
      }
    }
  }

  public getChannels(): SettlementChannelRecord[] {
    return Array.from(this.channels.values()).map((c) => ({
      channelId: c.channelId,
      payer: c.payer,
      recipient: c.recipient,
      mint: c.mint,
      rail: c.rail,
      cumulativeAtomic: c.cumulativeAtomic.toString(),
      callCount: c.callCount,
      lastNonce: c.lastNonce,
      lastUpdatedTs: c.lastUpdatedTs,
    }));
  }
}
