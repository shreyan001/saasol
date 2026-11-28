'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ContractMode } from '@sassol/shared';
import { useConnectedWallet } from '@solana/kit-plugin-wallet/react';
import { useClient } from '@solana/react';
import type { AppClient } from '@/app/providers';
import {
  DEVNET_USDC_MINT,
  formatUsdcFromAtomic,
  type CatalogProduct,
} from '@/lib/catalog';
import {
  buildSubscribeTxPreview,
  type TxPreviewResult,
} from '@/lib/escrow-tx';
import { useVaultStore } from '@/lib/vault-store';
import { SplitBar } from './SplitBar';

interface SubscribeModalProps {
  readonly product: CatalogProduct | null;
  readonly onClose: () => void;
}

const MODE_LABELS: Record<ContractMode, string> = {
  [ContractMode.PreLaunchBet]: 'Pre-Launch Bet (100% Refund if Missed)',
  [ContractMode.YearlyEscrow]: 'Yearly Escrow (Period-Released)',
  [ContractMode.LifetimeDeal]: 'Protected Lifetime Deal (LTD)',
  [ContractMode.RecurringEscrow]: 'Recurring Heartbeat Escrow',
};

export function SubscribeModal({ product, onClose }: SubscribeModalProps) {
  const client = useClient<AppClient>();
  const connected = useConnectedWallet(client);
  const { agreements, addAgreement } = useVaultStore();

  const [mode, setMode] = useState<ContractMode>(
    product?.defaultMode ?? ContractMode.RecurringEscrow
  );
  const [periods, setPeriods] = useState<number>(product?.defaultPeriods ?? 6);
  const [txPreview, setTxPreview] = useState<TxPreviewResult | null>(null);
  const [rpcProgramDeployed, setRpcProgramDeployed] = useState<boolean | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [confirmedAgreementId, setConfirmedAgreementId] = useState<number | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!product) return;
    setMode(product.defaultMode);
    setPeriods(product.defaultPeriods);
    setStatusMessage(null);
    setConfirmedAgreementId(null);
  }, [product]);

  const supportsV1 = connected?.supportedTransactionVersions.has(1) ?? true;
  const subscriberAddress = connected ? String(connected.account.address) : null;
  const nextAgreementId = useMemo(
    () => agreements.reduce((max, a) => Math.max(max, a.agreementId), 100) + 1,
    [agreements]
  );

  useEffect(() => {
    if (!product) return;
    let cancelled = false;
    void (async () => {
      const preview = await buildSubscribeTxPreview({
        productId: product.productId,
        agreementId: nextAgreementId,
        periods,
        mode,
        subscriberAddress,
        supportsV1,
      });
      if (!cancelled) {
        setTxPreview(preview);
      }
      try {
        const accountResp = await client.rpc
          .getAccountInfo(preview.programId, { encoding: 'base64' })
          .send();
        if (!cancelled) {
          setRpcProgramDeployed(accountResp.value !== null);
        }
      } catch {
        if (!cancelled) {
          setRpcProgramDeployed(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [product, nextAgreementId, periods, mode, subscriberAddress, supportsV1, client.rpc]);

  if (!product) return null;

  const totalAtomic = product.pricePerPeriodAtomic * BigInt(periods);

  const handleConfirmSubscribe = async () => {
    setIsSubmitting(true);
    setStatusMessage(null);
    try {
      let txSignature: string | null = null;

      if (connected && !connected.supportedTransactionVersions.has(1)) {
        setStatusMessage(
          'Wallet does not advertise v1 (4096-byte) support — transaction compiled using v0 fallback.'
        );
      }

      if (connected && rpcProgramDeployed && txPreview) {
        // Attempt real Devnet RPC simulation when M4 program is live
        const sim = await client.rpc
          .simulateTransaction(
            txPreview.wireBase64 as Parameters<typeof client.rpc.simulateTransaction>[0],
            { encoding: 'base64' }
          )
          .send();
        if (sim.value.err) {
          setStatusMessage(
            `Devnet simulation returned ${JSON.stringify(sim.value.err)}. Recorded in local Vault preview.`
          );
        } else {
          txSignature = `sim-${Date.now().toString(36)}`;
        }
      }

      const created = addAgreement({
        product,
        periods,
        mode,
        subscriber:
          subscriberAddress ?? 'DemoSubscriber11111111111111111111111111111',
        refundTo:
          subscriberAddress ?? 'DemoSubscriber11111111111111111111111111111',
        txSignature,
      });

      setConfirmedAgreementId(created.agreementId);
      setStatusMessage(
        rpcProgramDeployed
          ? `Agreement #${created.agreementId} simulated on Devnet & added to Vault.`
          : `Devnet Preview: Agreement #${created.agreementId} created in Vault (M4 program deployment pending).`
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Subscribe to ${product.name}`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
    >
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto border border-[var(--ink)] bg-[var(--surface)] shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-[var(--border)] bg-[var(--surface-subtle)] px-5 py-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] uppercase tracking-wider">
              <span className="border border-[var(--border-strong)] bg-[var(--surface)] px-1.5 py-0.5">
                {product.previewStage}
              </span>
              <span className="border border-[var(--border-strong)] bg-[var(--surface)] px-1.5 py-0.5">
                {product.archetype}
              </span>
              {product.teeVerified ? (
                <span className="border border-[var(--verified)] bg-[var(--verified-soft)] px-1.5 py-0.5 text-[var(--verified)]">
                  Solana CC Verified (Devnet Beta)
                </span>
              ) : null}
            </div>
            <h2 className="mt-2 text-lg font-semibold tracking-tight">{product.name}</h2>
            <p className="text-xs text-[var(--muted)]">{product.tagline}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 font-mono text-xs hover:border-[var(--ink)]"
          >
            Close
          </button>
        </div>

        <div className="space-y-5 p-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="contract-mode-select"
                className="block font-mono text-[11px] uppercase tracking-wider text-[var(--muted)]"
              >
                Contract Mode
              </label>
              <select
                id="contract-mode-select"
                value={mode}
                onChange={(e) => setMode(e.target.value as ContractMode)}
                className="mt-1.5 w-full border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 font-mono text-xs focus:border-[var(--ink)] focus:outline-none"
              >
                {product.supportedModes.map((m) => (
                  <option key={m} value={m}>
                    {MODE_LABELS[m]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <span className="block font-mono text-[11px] uppercase tracking-wider text-[var(--muted)]">
                Escrowed Periods ({product.periodSecs}s demo window)
              </span>
              <div className="mt-1.5 grid grid-cols-4 gap-1.5">
                {[1, 3, 6, 12].map((count) => (
                  <button
                    key={count}
                    type="button"
                    onClick={() => setPeriods(count)}
                    className={`cursor-pointer border py-2 font-mono text-xs tabular-nums transition ${
                      periods === count
                        ? 'border-[var(--ink)] bg-[var(--ink)] text-white'
                        : 'border-[var(--border)] bg-[var(--surface-subtle)] hover:border-[var(--ink)]'
                    }`}
                  >
                    {count}×
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="border border-[var(--border)] bg-[var(--surface-subtle)] p-4">
            <SplitBar
              amountAtomic={totalAtomic}
              label={`Total Escrow Deposit (${periods} × ${formatUsdcFromAtomic(product.pricePerPeriodAtomic)} USDC)`}
            />
          </div>

          <div className="border border-[var(--border)] bg-[var(--surface)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-mono text-[11px] uppercase tracking-wider text-[var(--muted)]">
                Certified Data-Flow Agreement
              </p>
              <span className="border border-[var(--verified)] bg-[var(--verified-soft)] px-2 py-0.5 font-mono text-[10px] text-[var(--verified)]">
                Zero-Training Guaranteed
              </span>
            </div>
            <dl className="mt-3 space-y-1.5 text-xs">
              <div className="flex flex-col gap-0.5 sm:flex-row sm:justify-between">
                <dt className="text-[var(--muted)]">Data Collected:</dt>
                <dd className="text-right font-medium">{product.dataFlow.dataCollected}</dd>
              </div>
              <div className="flex flex-col gap-0.5 sm:flex-row sm:justify-between">
                <dt className="text-[var(--muted)]">Execution Target:</dt>
                <dd className="text-right font-medium">{product.dataFlow.deploymentTarget}</dd>
              </div>
              <div className="flex flex-col gap-0.5 sm:flex-row sm:justify-between">
                <dt className="text-[var(--muted)]">Breach Remedy:</dt>
                <dd className="text-right font-medium">{product.dataFlow.breachRemedy}</dd>
              </div>
              <div className="flex items-center justify-between border-t border-[var(--border)] pt-2 font-mono text-[11px]">
                <dt className="text-[var(--muted)]">Agreement SHA-256:</dt>
                <dd className="truncate pl-4 text-[var(--ink)]">
                  {product.dataFlow.sha256Hash.slice(0, 20)}…
                  {product.dataFlow.sha256Hash.slice(-8)}
                </dd>
              </div>
            </dl>
          </div>

          <div className="border border-[var(--border)] bg-[var(--warning-soft)] p-3.5 text-xs">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--warning)]">
              Payment Privacy Honesty Notice
            </p>
            <p className="mt-1 text-[var(--ink)]">
              <strong>Token-2022 Confidential Balances</strong> encrypts transfer amounts
              (with optional compliance auditor key), while <strong>wallet addresses remain public</strong> on
              Solana ledger lookups. Full address unlinkability requires shielded Privacy Rings.
            </p>
          </div>

          {txPreview ? (
            <div className="border border-[var(--border)] bg-[var(--surface-subtle)] p-3.5 font-mono text-[11px]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="uppercase tracking-wider text-[var(--muted)]">
                  @solana/kit Transaction Preview ({txPreview.txVersion === 1 ? 'v1 · 4096B' : 'v0 · 1232B'})
                </span>
                <span className="tabular-nums text-[var(--muted)]">
                  {txPreview.byteSize} / {txPreview.maxBytes} bytes · {txPreview.accountCount} accounts
                </span>
              </div>
              <div className="mt-2 grid gap-1 text-[10px] text-[var(--muted)] sm:grid-cols-2">
                <div className="truncate">
                  Program: <span className="text-[var(--ink)]">{txPreview.programId}</span>
                </div>
                <div className="truncate">
                  USDC Mint: <span className="text-[var(--ink)]">{DEVNET_USDC_MINT}</span>
                </div>
                <div className="truncate">
                  Agreement PDA: <span className="text-[var(--ink)]">{txPreview.pdas.agreement}</span>
                </div>
                <div className="truncate">
                  Vault PDA: <span className="text-[var(--ink)]">{txPreview.pdas.agreementVault}</span>
                </div>
              </div>
            </div>
          ) : null}

          {statusMessage ? (
            <div className="border border-[var(--verified)] bg-[var(--verified-soft)] px-3.5 py-2.5 text-xs text-[var(--verified)]">
              <p className="font-medium">{statusMessage}</p>
              {confirmedAgreementId ? (
                <Link
                  href="/me"
                  onClick={onClose}
                  className="mt-1 inline-block font-mono text-[11px] underline"
                >
                  Open Subscriber Vault (/me) →
                </Link>
              ) : null}
            </div>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-4">
            <div className="font-mono text-xs text-[var(--muted)]">
              {connected
                ? `Signer: ${String(connected.account.address).slice(0, 6)}…${String(connected.account.address).slice(-4)}`
                : 'No wallet connected — runs in Devnet Preview mode'}
            </div>
            <button
              type="button"
              disabled={isSubmitting || confirmedAgreementId !== null}
              onClick={handleConfirmSubscribe}
              className="cursor-pointer border border-[var(--ink)] bg-[var(--accent)] px-5 py-2.5 font-mono text-xs font-semibold uppercase tracking-wider text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-55"
            >
              {confirmedAgreementId !== null
                ? 'Escrow Funded ✓'
                : isSubmitting
                  ? 'Building Atomic Tx…'
                  : `Fund ${formatUsdcFromAtomic(totalAtomic)} USDC Escrow`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
