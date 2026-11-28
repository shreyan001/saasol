'use client';

import { useCallback, useEffect, useState } from 'react';
import { useConnectedWallet } from '@solana/kit-plugin-wallet/react';
import { useClient } from '@solana/react';
import type { AppClient } from '@/app/providers';
import {
  buildSimulatedX402PaymentSignature,
  DEFAULT_AGENT_URL,
  encryptPromptForEnclave,
  fetchAttestation,
  fetchHealth,
  sendConfidentialChat,
  simulateOfflineConfidentialChat,
  type ConfidentialChatResponse,
  type EnclaveAttestation,
  type EnclaveHealth,
  type X402PaymentChallenge,
} from '@/lib/enclave';
import { useVaultStore } from '@/lib/vault-store';

interface ChatTranscriptEntry {
  readonly id: string;
  readonly timestamp: string;
  readonly agreementId: number;
  readonly promptPlaintext: string;
  readonly encryptedPreview: string;
  readonly nonce: string;
  readonly replyText: string;
  readonly receipt: ConfidentialChatResponse;
  readonly sourceMode: 'live-enclave' | 'devnet-sim-enclave' | 'offline-preview';
}

export default function AgentPage() {
  const client = useClient<AppClient>();
  const connected = useConnectedWallet(client);
  const { agreements } = useVaultStore();

  const [health, setHealth] = useState<EnclaveHealth | null>(null);
  const [attestation, setAttestation] = useState<EnclaveAttestation | null>(null);
  const [enclaveOnline, setEnclaveOnline] = useState<boolean | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const [selectedAgreementId, setSelectedAgreementId] = useState<number>(
    agreements[0]?.agreementId ?? 101
  );
  const [prompt, setPrompt] = useState<string>(
    'Summarize our Q4 zero-knowledge audit findings without retaining prompt state.'
  );
  const [requireX402Confirm, setRequireX402Confirm] = useState<boolean>(false);
  const [pendingChallenge, setPendingChallenge] = useState<{
    readonly challenge: X402PaymentChallenge;
    readonly encryptedPrompt: string;
    readonly nonce: string;
    readonly promptPlaintext: string;
  } | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [transcript, setTranscript] = useState<ChatTranscriptEntry[]>([]);
  const [selectedReceiptId, setSelectedReceiptId] = useState<string | null>(null);

  const loadEnclaveStatus = useCallback(async () => {
    setIsRefreshing(true);
    const [hRes, aRes] = await Promise.all([fetchHealth(), fetchAttestation()]);
    if (hRes.ok) {
      setHealth(hRes.data);
      setEnclaveOnline(true);
      setHealthError(null);
    } else {
      setHealth(null);
      setEnclaveOnline(hRes.online);
      setHealthError(hRes.error);
    }

    if (aRes.ok) {
      setAttestation(aRes.data);
    } else {
      setAttestation(null);
    }
    setIsRefreshing(false);
  }, []);

  useEffect(() => {
    void loadEnclaveStatus();
  }, [loadEnclaveStatus]);

  const subscriberPubkey = connected
    ? String(connected.account.address)
    : 'DemoSubscriber11111111111111111111111111111';

  const appendReceipt = (
    promptPlaintext: string,
    encryptedPrompt: string,
    nonce: string,
    receipt: ConfidentialChatResponse,
    sourceMode: ChatTranscriptEntry['sourceMode']
  ) => {
    const entryId = `rcpt-${Date.now().toString(36)}`;
    const entry: ChatTranscriptEntry = {
      id: entryId,
      timestamp: new Date().toLocaleTimeString(),
      agreementId: selectedAgreementId,
      promptPlaintext,
      encryptedPreview: `${encryptedPrompt.slice(0, 28)}…`,
      nonce,
      replyText:
        receipt.plaintextPreview ??
        `Encrypted enclave payload (${receipt.encryptedReply.slice(0, 32)}…)`,
      receipt,
      sourceMode,
    };
    setTranscript((prev) => [entry, ...prev]);
    setSelectedReceiptId(entryId);
  };

  const handleSendPrompt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim()) return;
    setIsSending(true);
    setChatError(null);
    setPendingChallenge(null);

    try {
      const keyHint =
        attestation?.enclavePubkey ?? health?.enclavePubkey ?? 'devnet-enclave-preview';
      const { encryptedPrompt, nonce } = await encryptPromptForEnclave(prompt, keyHint);

      if (enclaveOnline) {
        const res = await sendConfidentialChat({
          agreementId: selectedAgreementId,
          subscriberPubkey,
          encryptedPrompt,
          nonce,
        });

        if (res.kind === 'ok') {
          appendReceipt(
            prompt,
            encryptedPrompt,
            nonce,
            res.data,
            health?.mode === 'live' ? 'live-enclave' : 'devnet-sim-enclave'
          );
          setPrompt('');
          return;
        }

        if (res.kind === 'payment-required') {
          setPendingChallenge({
            challenge: res.challenge,
            encryptedPrompt,
            nonce,
            promptPlaintext: prompt,
          });
          return;
        }

        setChatError(`Enclave returned status ${res.status}: ${res.error}`);
        return;
      }

      // Offline fallback path (explicitly labeled Offline Preview)
      const simRes = await simulateOfflineConfidentialChat(
        prompt,
        selectedAgreementId,
        subscriberPubkey,
        requireX402Confirm
      );

      if (simRes.kind === 'payment-required') {
        setPendingChallenge({
          challenge: simRes.challenge,
          encryptedPrompt,
          nonce,
          promptPlaintext: prompt,
        });
        return;
      }

      if (simRes.kind === 'ok') {
        appendReceipt(prompt, encryptedPrompt, nonce, simRes.data, 'offline-preview');
        setPrompt('');
      }
    } finally {
      setIsSending(false);
    }
  };

  const handleAuthorizeX402Retry = async () => {
    if (!pendingChallenge) return;
    setIsSending(true);
    setChatError(null);
    try {
      const paymentSignature = await buildSimulatedX402PaymentSignature(
        subscriberPubkey,
        pendingChallenge.challenge
      );

      if (enclaveOnline) {
        const res = await sendConfidentialChat(
          {
            agreementId: selectedAgreementId,
            subscriberPubkey,
            encryptedPrompt: pendingChallenge.encryptedPrompt,
            nonce: pendingChallenge.nonce,
          },
          { paymentSignature }
        );
        if (res.kind === 'ok') {
          appendReceipt(
            pendingChallenge.promptPlaintext,
            pendingChallenge.encryptedPrompt,
            pendingChallenge.nonce,
            res.data,
            health?.mode === 'live' ? 'live-enclave' : 'devnet-sim-enclave'
          );
          setPendingChallenge(null);
          setPrompt('');
          return;
        }
        setChatError(
          res.kind === 'payment-required'
            ? 'Payment signature rejected by enclave x402 verifier.'
            : res.error
        );
        return;
      }

      const simRes = await simulateOfflineConfidentialChat(
        pendingChallenge.promptPlaintext,
        selectedAgreementId,
        subscriberPubkey,
        false
      );
      if (simRes.ok) {
        appendReceipt(
          pendingChallenge.promptPlaintext,
          pendingChallenge.encryptedPrompt,
          pendingChallenge.nonce,
          simRes.data,
          'offline-preview'
        );
        setPendingChallenge(null);
        setPrompt('');
      }
    } finally {
      setIsSending(false);
    }
  };

  const activeReceipt =
    transcript.find((t) => t.id === selectedReceiptId) ?? transcript[0] ?? null;

  const totalCostAtomic = transcript.reduce(
    (sum, item) => sum + BigInt(item.receipt.costUsdcAtomic || '0'),
    0n
  );

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-5 py-8">
      {/* Header & Attestation Banner */}
      <section className="border border-[var(--border)] bg-[var(--surface)] p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] uppercase tracking-wider">
              <span className="border border-[var(--verified)] bg-[var(--verified-soft)] px-2 py-0.5 text-[var(--verified)]">
                Solana Confidential Compute (Devnet Beta)
              </span>
              {health ? (
                <span
                  className={`border px-2 py-0.5 ${
                    health.mode === 'live'
                      ? 'border-[var(--verified)] bg-[var(--verified-soft)] text-[var(--verified)]'
                      : 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  }`}
                >
                  Mode: {health.mode}
                </span>
              ) : (
                <span className="border border-[var(--warning)] bg-[var(--warning-soft)] px-2 py-0.5 text-[var(--warning)]">
                  Offline Fallback · Local Preview
                </span>
              )}
              <span className="border border-[var(--border)] bg-[var(--surface-subtle)] px-2 py-0.5 text-[var(--muted)]">
                CC PDA Lookup ≤ 1,500 CU
              </span>
            </div>

            <h1 className="mt-3 text-2xl font-semibold tracking-tight">
              Confidential AI &amp; Data-Trail Workspace
            </h1>
            <p className="mt-1 text-xs text-[var(--muted)]">
              End-to-end AES-GCM encrypted prompts routed to the enclave endpoint (
              <code className="font-mono">{DEFAULT_AGENT_URL}</code>) with x402 / Payment
              Channel metering and verifiable SHA-256 zero-training receipts.
            </p>
          </div>

          <button
            type="button"
            disabled={isRefreshing}
            onClick={() => void loadEnclaveStatus()}
            className="cursor-pointer border border-[var(--ink)] bg-[var(--surface)] px-3 py-1.5 font-mono text-xs transition hover:bg-[var(--ink)] hover:text-white disabled:opacity-50"
          >
            {isRefreshing ? 'Checking Enclave…' : 'Refresh /health & PDA'}
          </button>
        </div>

        {enclaveOnline === false ? (
          <div className="mt-4 border border-[var(--warning)] bg-[var(--warning-soft)] p-3.5 text-xs">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--warning)]">
              Local Enclave Unreachable ({DEFAULT_AGENT_URL})
            </p>
            <p className="mt-1 text-[var(--ink)]">
              {healthError ?? 'Connection refused.'} Start Lane I&apos;s enclave daemon to run
              live <code className="font-mono">/health</code>,{' '}
              <code className="font-mono">/v1/attestation</code>, and{' '}
              <code className="font-mono">/v1/confidential/chat</code>. Below, you can still
              inspect the encrypted payload + HTTP 402 x402 flow using the clearly labeled{' '}
              <strong>Offline Preview</strong> simulator.
            </p>
          </div>
        ) : null}

        {/* Hardware Attestation Inspector */}
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="border border-[var(--border)] bg-[var(--surface-subtle)] p-3 font-mono text-xs">
            <p className="text-[10px] uppercase tracking-wider text-[var(--muted)]">
              Enclave Status
            </p>
            <p className="mt-1 font-semibold">
              {health ? `${health.status} (${health.hardwareType})` : 'Offline (Preview Ready)'}
            </p>
          </div>
          <div className="border border-[var(--border)] bg-[var(--surface-subtle)] p-3 font-mono text-xs">
            <p className="text-[10px] uppercase tracking-wider text-[var(--muted)]">
              CC Attestation PDA
            </p>
            <p className="mt-1 truncate font-semibold">
              {attestation?.attestationPda ?? health?.attestationPda ?? 'Not anchored yet'}
            </p>
          </div>
          <div className="border border-[var(--border)] bg-[var(--surface-subtle)] p-3 font-mono text-xs">
            <p className="text-[10px] uppercase tracking-wider text-[var(--muted)]">
              Enclave Signer
            </p>
            <p className="mt-1 truncate font-semibold">
              {attestation?.enclavePubkey ?? health?.enclavePubkey ?? 'Pending keygen'}
            </p>
          </div>
          <div className="border border-[var(--border)] bg-[var(--surface-subtle)] p-3 font-mono text-xs">
            <p className="text-[10px] uppercase tracking-wider text-[var(--muted)]">
              CC Verifier &amp; Slot
            </p>
            <p className="mt-1 truncate font-semibold tabular-nums">
              {attestation
                ? `Slot #${attestation.slot} · ${attestation.verifierProgram.slice(0, 8)}…`
                : 'Devnet Beta · ≤ 1,500 CU'}
            </p>
          </div>
        </div>
      </section>

      {/* Main Split: Encrypted Chat + Receipt/x402 Inspector */}
      <section className="grid gap-6 lg:grid-cols-12">
        {/* Left: Encrypted Chat */}
        <div className="space-y-4 border border-[var(--border)] bg-[var(--surface)] p-5 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-3">
            <h2 className="font-mono text-xs font-semibold uppercase tracking-wider">
              Encrypted Prompt Gateway (AES-GCM Client-Side)
            </h2>
            <select
              aria-label="Active Subscription Agreement"
              value={selectedAgreementId}
              onChange={(e) => setSelectedAgreementId(Number(e.target.value))}
              className="border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-2.5 py-1 font-mono text-xs"
            >
              {agreements.map((ag) => (
                <option key={ag.agreementId} value={ag.agreementId}>
                  Agreement #{ag.agreementId} · {ag.productName}
                </option>
              ))}
            </select>
          </div>

          <form onSubmit={handleSendPrompt} className="space-y-3">
            <textarea
              rows={3}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Enter confidential prompt (encrypted in browser before leaving tab)…"
              className="w-full border border-[var(--border-strong)] bg-[var(--surface-subtle)] p-3 text-sm focus:border-[var(--ink)] focus:outline-none"
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
              {!enclaveOnline ? (
                <label className="flex cursor-pointer items-center gap-2 font-mono text-[11px] text-[var(--muted)]">
                  <input
                    type="checkbox"
                    checked={requireX402Confirm}
                    onChange={(e) => setRequireX402Confirm(e.target.checked)}
                  />
                  Trigger HTTP 402 x402 payment challenge preview
                </label>
              ) : (
                <span className="font-mono text-[11px] text-[var(--muted)]">
                  Live HTTP POST {DEFAULT_AGENT_URL}/v1/confidential/chat
                </span>
              )}

              <button
                type="submit"
                disabled={isSending || !prompt.trim()}
                className="cursor-pointer border border-[var(--ink)] bg-[var(--ink)] px-4 py-2 font-mono text-xs font-medium text-white transition hover:bg-[var(--accent)] disabled:opacity-50"
              >
                {isSending ? 'Encrypting & Sending…' : 'Encrypt & Run Inference →'}
              </button>
            </div>
          </form>

          {chatError ? (
            <div className="border border-red-700 bg-red-50 p-3 font-mono text-xs text-red-700">
              {chatError}
            </div>
          ) : null}

          {/* HTTP 402 x402 Payment Challenge Drawer */}
          {pendingChallenge ? (
            <div className="border-2 border-[var(--accent)] bg-[var(--accent-soft)] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-xs font-bold uppercase tracking-wider text-[var(--accent)]">
                  HTTP 402 · PAYMENT-REQUIRED (x402 Challenge)
                </span>
                <span className="border border-[var(--accent)] bg-white px-2 py-0.5 font-mono text-[11px] tabular-nums">
                  {(Number(pendingChallenge.challenge.maxAmountAtomic) / 1_000_000).toFixed(4)} USDC
                </span>
              </div>
              <p className="mt-2 text-xs text-[var(--ink)]">
                {pendingChallenge.challenge.reason}
              </p>
              <dl className="mt-3 grid gap-1.5 font-mono text-[11px] text-[var(--muted)] sm:grid-cols-2">
                <div>
                  Scheme: <span className="text-[var(--ink)]">{pendingChallenge.challenge.scheme}</span>
                </div>
                <div>
                  Network: <span className="text-[var(--ink)]">{pendingChallenge.challenge.network}</span>
                </div>
                <div className="truncate">
                  Asset Mint: <span className="text-[var(--ink)]">{pendingChallenge.challenge.assetMint}</span>
                </div>
                <div className="truncate">
                  Pay To: <span className="text-[var(--ink)]">{pendingChallenge.challenge.payTo}</span>
                </div>
              </dl>
              <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPendingChallenge(null)}
                  className="cursor-pointer border border-[var(--border-strong)] bg-white px-3 py-1.5 font-mono text-xs"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isSending}
                  onClick={() => void handleAuthorizeX402Retry()}
                  className="cursor-pointer border border-[var(--ink)] bg-[var(--accent)] px-4 py-1.5 font-mono text-xs font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
                >
                  Authorize PAYMENT-SIGNATURE &amp; Retry →
                </button>
              </div>
            </div>
          ) : null}

          {/* Transcript */}
          <div className="space-y-3 pt-2">
            {transcript.length === 0 ? (
              <div className="border border-dashed border-[var(--border-strong)] bg-[var(--surface-subtle)] p-6 text-center text-xs text-[var(--muted)]">
                Submit a prompt above to inspect client-side AES-GCM encryption, x402
                metering, and hardware-signed zero-training receipts.
              </div>
            ) : (
              transcript.map((item) => (
                <div
                  key={item.id}
                  onClick={() => setSelectedReceiptId(item.id)}
                  className={`cursor-pointer border p-3.5 transition ${
                    activeReceipt?.id === item.id
                      ? 'border-[var(--ink)] bg-[var(--surface-subtle)]'
                      : 'border-[var(--border)] bg-[var(--surface)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-wider">
                    <span className="text-[var(--muted)]">
                      {item.timestamp} · Agreement #{item.agreementId}
                    </span>
                    <span className="border border-[var(--verified)] bg-[var(--verified-soft)] px-1.5 py-0.5 text-[var(--verified)]">
                      {item.sourceMode} · Zero-Training
                    </span>
                  </div>
                  <p className="mt-2 text-xs font-medium text-[var(--ink)]">
                    Prompt: {item.promptPlaintext}
                  </p>
                  <p className="mt-1 font-mono text-[10px] text-[var(--muted)]">
                    Ciphertext: {item.encryptedPreview} · Nonce: {item.nonce.slice(0, 12)}…
                  </p>
                  <p className="mt-2 border-t border-[var(--border)] pt-2 text-xs leading-relaxed text-[var(--ink)]">
                    {item.replyText}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Right: x402 Metering Ledger & Signed Receipt Inspector */}
        <div className="space-y-4 lg:col-span-5">
          <div className="border border-[var(--border)] bg-[var(--surface)] p-5">
            <div className="flex items-baseline justify-between border-b border-[var(--border)] pb-3">
              <h2 className="font-mono text-xs font-semibold uppercase tracking-wider">
                x402 / Payment Channel Ledger
              </h2>
              <span className="font-mono text-xs font-semibold tabular-nums">
                {(Number(totalCostAtomic) / 1_000_000).toFixed(4)} USDC
              </span>
            </div>

            {transcript.length === 0 ? (
              <p className="mt-3 text-xs text-[var(--muted)]">
                No metered calls yet in this session.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-[var(--border)] font-mono text-[11px]">
                {transcript.map((item) => (
                  <li key={item.id} className="flex items-center justify-between py-2">
                    <div>
                      <p className="font-medium text-[var(--ink)]">
                        {item.receipt.settlementChannelId}
                      </p>
                      <p className="text-[10px] text-[var(--muted)]">
                        {item.receipt.tokensUsed} tokens · {item.timestamp}
                      </p>
                    </div>
                    <span className="tabular-nums text-[var(--ink)]">
                      {(Number(item.receipt.costUsdcAtomic) / 1_000_000).toFixed(4)} USDC
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="border border-[var(--border)] bg-[var(--surface)] p-5">
            <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
              <h2 className="font-mono text-xs font-semibold uppercase tracking-wider">
                Signed Execution Receipt
              </h2>
              {activeReceipt?.receipt.zeroTrainingCertified ? (
                <span className="border border-[var(--verified)] bg-[var(--verified-soft)] px-2 py-0.5 font-mono text-[10px] text-[var(--verified)]">
                  zeroTrainingCertified: true
                </span>
              ) : null}
            </div>

            {activeReceipt ? (
              <dl className="mt-3 space-y-2.5 font-mono text-[11px]">
                <div>
                  <dt className="text-[10px] uppercase text-[var(--muted)]">Receipt SHA-256</dt>
                  <dd className="mt-0.5 break-all border border-[var(--border)] bg-[var(--surface-subtle)] p-2">
                    {activeReceipt.receipt.receiptHash}
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] uppercase text-[var(--muted)]">Enclave Signature</dt>
                  <dd className="mt-0.5 break-all border border-[var(--border)] bg-[var(--surface-subtle)] p-2">
                    {activeReceipt.receipt.signature}
                  </dd>
                </div>
                <div className="flex justify-between border-t border-[var(--border)] pt-2">
                  <dt className="text-[var(--muted)]">Channel / Mode</dt>
                  <dd>{activeReceipt.sourceMode}</dd>
                </div>
              </dl>
            ) : (
              <p className="mt-3 text-xs text-[var(--muted)]">
                Send an encrypted inference request to inspect its SHA-256 execution receipt.
              </p>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}
