'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ProductStatus } from '@sassol/shared';
import { useConnectedWallet } from '@solana/kit-plugin-wallet/react';
import { useClient } from '@solana/react';
import type { AppClient } from '@/app/providers';
import { formatUsdcFromAtomic, type UserAgreement } from '@/lib/catalog';
import {
  buildClaimRefundTxPreview,
  buildReleasePeriodTxPreview,
  type TxPreviewResult,
} from '@/lib/escrow-tx';
import { useVaultStore } from '@/lib/vault-store';
import { SplitBar } from '../components/SplitBar';

function downloadYamlFile(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/yaml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export default function VaultPage() {
  const client = useClient<AppClient>();
  const connected = useConnectedWallet(client);
  const {
    agreements,
    products,
    releaseAgreementPeriod,
    pulseProductHeartbeat,
    claimAgreementRefund,
  } = useVaultStore();

  const [nowSec, setNowSec] = useState<number>(() => Math.floor(Date.now() / 1000));
  const [yamlPreviewAgreement, setYamlPreviewAgreement] = useState<UserAgreement | null>(null);
  const [lastTxPreview, setLastTxPreview] = useState<{
    readonly agreementId: number;
    readonly preview: TxPreviewResult;
  } | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  useEffect(() => {
    const timer = setInterval(() => {
      setNowSec(Math.floor(Date.now() / 1000));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const supportsV1 = connected?.supportedTransactionVersions.has(1) ?? true;
  const callerAddress = connected ? String(connected.account.address) : null;

  const totalEscrowAtomic = agreements.reduce(
    (sum, a) => (a.refunded ? sum : sum + a.escrowBalanceAtomic),
    0n
  );

  const handleReleasePeriod = async (ag: UserAgreement) => {
    const product = products.find((p) => p.productId === ag.productId);
    const preview = await buildReleasePeriodTxPreview({
      productId: ag.productId,
      agreementId: ag.agreementId,
      stewardAddress: product?.steward ?? ag.subscriber,
      crankSignerAddress: callerAddress,
      supportsV1,
    });
    setLastTxPreview({ agreementId: ag.agreementId, preview });
    releaseAgreementPeriod(ag.agreementId);
    setActionMessage(
      `Cranked release_period for Agreement #${ag.agreementId}: 47.5% Steward / 30% OpsVault / 20% Contingency / 2.5% Treasury.`
    );
  };

  const handleClaimRefund = async (ag: UserAgreement) => {
    const preview = await buildClaimRefundTxPreview({
      productId: ag.productId,
      agreementId: ag.agreementId,
      refundToAddress: callerAddress ?? ag.refundTo,
      callerAddress,
      supportsV1,
    });
    setLastTxPreview({ agreementId: ag.agreementId, preview });

    const totalRefundAtomic = ag.escrowBalanceAtomic + ag.contingencyContributedAtomic;
    claimAgreementRefund(ag.agreementId);
    setActionMessage(
      `Claimed pro-rata + contingency refund for Agreement #${ag.agreementId}: ${formatUsdcFromAtomic(totalRefundAtomic)} USDC returned.`
    );
  };

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-5 py-8">
      {/* Vault Header */}
      <section className="flex flex-wrap items-center justify-between gap-4 border border-[var(--border)] bg-[var(--surface)] p-6">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-widest text-[var(--muted)]">
            Subscriber Vault &amp; Self-Host Portal · Devnet Preview
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">
            Active Escrow Agreements &amp; Walkaway Bundles
          </h1>
          <p className="mt-1 text-xs text-[var(--muted)]">
            Monitor live 60s TEE heartbeats + 30s grace windows, crank permissionless period
            releases, claim pro-rata refunds, or export your personal Docker Compose stack.
          </p>
        </div>

        <div className="flex items-center gap-4">
          <div className="border border-[var(--border)] bg-[var(--surface-subtle)] px-4 py-2.5 text-right font-mono">
            <span className="block text-[10px] uppercase tracking-wider text-[var(--muted)]">
              Protected Escrow Balance
            </span>
            <span className="text-lg font-semibold tabular-nums">
              {formatUsdcFromAtomic(totalEscrowAtomic)} USDC
            </span>
          </div>
          <Link
            href="/"
            className="border border-[var(--ink)] bg-[var(--ink)] px-3.5 py-2.5 font-mono text-xs text-white transition hover:bg-[var(--accent)]"
          >
            + Browse Catalog
          </Link>
        </div>
      </section>

      {actionMessage ? (
        <div className="border border-[var(--verified)] bg-[var(--verified-soft)] px-4 py-3 font-mono text-xs text-[var(--verified)]">
          {actionMessage}
        </div>
      ) : null}

      {/* Agreement Cards */}
      <section className="space-y-4">
        {agreements.map((ag) => {
          const remainingPeriods = Math.max(0, ag.fundedPeriods - ag.releasedPeriods);
          const progressPct = Math.round((ag.releasedPeriods / ag.fundedPeriods) * 100);
          const elapsedSinceHb = Math.max(0, nowSec - ag.lastHeartbeatTs);
          const inNormalWindow = elapsedSinceHb <= ag.periodSecs;
          const inGraceWindow =
            elapsedSinceHb > ag.periodSecs &&
            elapsedSinceHb <= ag.periodSecs + ag.graceSecs;
          const heartbeatExpired = elapsedSinceHb > ag.periodSecs + ag.graceSecs;
          const isAbandoned = ag.productStatus === ProductStatus.Abandoned;
          const refundUnlocked = isAbandoned || heartbeatExpired || ag.productStatus === ProductStatus.PreLaunch;

          const periodSecondsLeft = Math.max(0, ag.periodSecs - elapsedSinceHb);
          const graceSecondsLeft = Math.max(
            0,
            ag.periodSecs + ag.graceSecs - elapsedSinceHb
          );
          const totalRefundAtomic =
            ag.escrowBalanceAtomic + ag.contingencyContributedAtomic;

          return (
            <article
              key={ag.agreementId}
              className="border border-[var(--border)] bg-[var(--surface)] p-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--border)] pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] uppercase tracking-wider">
                    <span className="border border-[var(--ink)] bg-[var(--ink)] px-1.5 py-0.5 text-white tabular-nums">
                      Agreement #{ag.agreementId}
                    </span>
                    <span className="border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-1.5 py-0.5">
                      {ag.mode}
                    </span>
                    <span
                      className={`border px-1.5 py-0.5 ${
                        ag.refunded
                          ? 'border-[var(--muted)] bg-[var(--surface-subtle)] text-[var(--muted)]'
                          : isAbandoned
                            ? 'border-red-700 bg-red-50 text-red-700'
                            : inGraceWindow
                              ? 'border-[var(--warning)] bg-[var(--warning-soft)] text-[var(--warning)]'
                              : heartbeatExpired
                                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                                : 'border-[var(--verified)] bg-[var(--verified-soft)] text-[var(--verified)]'
                      }`}
                    >
                      {ag.refunded
                        ? 'Refunded'
                        : isAbandoned
                          ? 'Abandoned · Refund Ready'
                          : inNormalWindow
                            ? `Heartbeat OK · ${periodSecondsLeft}s`
                            : inGraceWindow
                              ? `Grace Window · +${graceSecondsLeft}s`
                              : 'Grace Expired · Refund Unlocked'}
                    </span>
                  </div>
                  <h2 className="mt-2 text-lg font-semibold tracking-tight">
                    {ag.productName}
                  </h2>
                  <p className="font-mono text-[11px] text-[var(--muted)]">
                    Snapshotted DataFlow SHA-256: {ag.dataFlowHash.slice(0, 16)}…
                    {ag.dataFlowHash.slice(-8)}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setYamlPreviewAgreement(ag)}
                    className="cursor-pointer border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-3 py-1.5 font-mono text-xs transition hover:border-[var(--ink)]"
                  >
                    Preview Docker YAML
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadYamlFile(
                        `sassol-walkaway-product-${ag.productId}.yml`,
                        ag.walkawayComposeYaml
                      )
                    }
                    className="cursor-pointer border border-[var(--ink)] bg-[var(--surface)] px-3 py-1.5 font-mono text-xs font-medium transition hover:bg-[var(--ink)] hover:text-white"
                  >
                    Download Walkaway YAML ↓
                  </button>
                </div>
              </div>

              {/* Release Progress & Heartbeat Telemetry */}
              <div className="mt-4 grid gap-4 lg:grid-cols-12">
                <div className="space-y-3 lg:col-span-7">
                  <div>
                    <div className="flex items-center justify-between font-mono text-[11px] uppercase tracking-wider text-[var(--muted)]">
                      <span>Period Release Progress</span>
                      <span className="tabular-nums text-[var(--ink)]">
                        {ag.releasedPeriods} / {ag.fundedPeriods} periods released ({progressPct}%)
                      </span>
                    </div>
                    <div className="mt-1.5 h-2.5 w-full border border-[var(--ink)] bg-[var(--surface-subtle)]">
                      <div
                        style={{ width: `${progressPct}%` }}
                        className="h-full bg-[var(--verified)] transition-all"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 font-mono text-xs">
                    <div className="border border-[var(--border)] bg-[var(--surface-subtle)] p-2.5">
                      <span className="block text-[10px] uppercase text-[var(--muted)]">
                        Unreleased Escrow
                      </span>
                      <span className="mt-0.5 block font-semibold tabular-nums">
                        {formatUsdcFromAtomic(ag.escrowBalanceAtomic)} USDC
                      </span>
                    </div>
                    <div className="border border-[var(--border)] bg-[var(--surface-subtle)] p-2.5">
                      <span className="block text-[10px] uppercase text-[var(--muted)]">
                        20% Contingency
                      </span>
                      <span className="mt-0.5 block font-semibold tabular-nums">
                        {formatUsdcFromAtomic(ag.contingencyContributedAtomic)} USDC
                      </span>
                    </div>
                    <div className="border border-[var(--border)] bg-[var(--surface-subtle)] p-2.5">
                      <span className="block text-[10px] uppercase text-[var(--muted)]">
                        Max Refund Claim
                      </span>
                      <span className="mt-0.5 block font-semibold tabular-nums text-[var(--accent)]">
                        {ag.refunded
                          ? '0.00 USDC'
                          : `${formatUsdcFromAtomic(totalRefundAtomic)} USDC`}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-col justify-between border border-[var(--border)] bg-[var(--surface-subtle)] p-3.5 lg:col-span-5">
                  <SplitBar
                    amountAtomic={ag.pricePerPeriodAtomic}
                    label="Per-Period Release Split"
                    compact
                  />

                  <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-[var(--border)] pt-3">
                    {!ag.refunded && !isAbandoned ? (
                      <>
                        <button
                          type="button"
                          onClick={() => pulseProductHeartbeat(ag.productId)}
                          className="cursor-pointer border border-[var(--border-strong)] bg-white px-2.5 py-1.5 font-mono text-[11px] hover:border-[var(--ink)]"
                        >
                          Simulate Heartbeat
                        </button>
                        <button
                          type="button"
                          disabled={remainingPeriods === 0}
                          onClick={() => void handleReleasePeriod(ag)}
                          className="cursor-pointer border border-[var(--ink)] bg-[var(--ink)] px-3 py-1.5 font-mono text-[11px] text-white hover:opacity-90 disabled:opacity-40"
                        >
                          Release Period →
                        </button>
                      </>
                    ) : null}

                    <button
                      type="button"
                      disabled={ag.refunded}
                      onClick={() => void handleClaimRefund(ag)}
                      title={
                        refundUnlocked
                          ? 'Refund unlocked by missed heartbeat or abandon'
                          : 'Demonstrates 1-click pro-rata refund PDA flow (on-chain gated on grace expiry or abandon)'
                      }
                      className="cursor-pointer border border-[var(--ink)] bg-[var(--accent)] px-3 py-1.5 font-mono text-[11px] font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      {ag.refunded ? 'Refund Claimed ✓' : '1-Click Pro-Rata Refund'}
                    </button>
                  </div>
                </div>
              </div>

              {lastTxPreview && lastTxPreview.agreementId === ag.agreementId ? (
                <div className="mt-4 border border-[var(--border)] bg-[var(--surface-subtle)] p-3 font-mono text-[11px]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold uppercase">
                      @solana/kit {lastTxPreview.preview.instructionName} PDA Preview (
                      {lastTxPreview.preview.txVersion === 1 ? 'v1' : 'v0'})
                    </span>
                    <span className="tabular-nums text-[var(--muted)]">
                      {lastTxPreview.preview.byteSize} / {lastTxPreview.preview.maxBytes} bytes
                    </span>
                  </div>
                  <p className="mt-1 text-[10px] text-[var(--muted)]">
                    {lastTxPreview.preview.previewNote}
                  </p>
                  <p className="mt-1 truncate text-[10px] text-[var(--muted)]">
                    AgreementVault PDA: {lastTxPreview.preview.pdas.agreementVault} ·
                    ContingencyVault PDA: {lastTxPreview.preview.pdas.contingencyVault}
                  </p>
                </div>
              ) : null}
            </article>
          );
        })}
      </section>

      {/* YAML Preview Modal */}
      {yamlPreviewAgreement ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Walkaway Docker Compose Bundle"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
        >
          <div className="w-full max-w-2xl border border-[var(--ink)] bg-[var(--surface)] shadow-xl">
            <div className="flex items-center justify-between border-b border-[var(--border)] bg-[var(--surface-subtle)] px-5 py-3.5">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--muted)]">
                  Personal Server Walkaway Bundle · {yamlPreviewAgreement.walkawayBundleUri}
                </p>
                <h3 className="font-mono text-sm font-semibold">
                  docker-compose.yml — {yamlPreviewAgreement.productName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setYamlPreviewAgreement(null)}
                className="cursor-pointer border border-[var(--border)] bg-white px-2.5 py-1 font-mono text-xs"
              >
                Close
              </button>
            </div>
            <div className="p-5">
              <pre className="max-h-96 overflow-auto border border-[var(--border)] bg-[#141413] p-4 font-mono text-xs leading-relaxed text-[#f4f3ef]">
                {yamlPreviewAgreement.walkawayComposeYaml}
              </pre>
              <div className="mt-4 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() =>
                    downloadYamlFile(
                      `sassol-walkaway-product-${yamlPreviewAgreement.productId}.yml`,
                      yamlPreviewAgreement.walkawayComposeYaml
                    )
                  }
                  className="cursor-pointer border border-[var(--ink)] bg-[var(--accent)] px-4 py-2 font-mono text-xs font-semibold text-white"
                >
                  Download .yml File ↓
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </main>
  );
}
