'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ContractMode,
  DEFAULT_DEMO_GRACE_SECS,
  DEFAULT_DEMO_PERIOD_SECS,
  ListingArchetype,
  ProductStatus,
} from '@sassol/shared';
import {
  computeCompositeScore,
  formatUsdcFromAtomic,
  type CatalogProduct,
} from '@/lib/catalog';
import { useVaultStore } from '@/lib/vault-store';
import { SplitBar } from './SplitBar';
import { SubscribeModal } from './SubscribeModal';

const ARCHETYPE_FILTER_OPTIONS: readonly {
  readonly value: 'ALL' | ListingArchetype;
  readonly label: string;
}[] = [
  { value: 'ALL', label: 'All Listings' },
  { value: ListingArchetype.ProprietaryAttested, label: 'Proprietary Attested' },
  { value: ListingArchetype.StewardManagedOSS, label: 'Steward OSS' },
];

const MODE_FILTER_OPTIONS: readonly {
  readonly value: 'ALL' | ContractMode;
  readonly label: string;
}[] = [
  { value: 'ALL', label: 'All Modes' },
  { value: ContractMode.PreLaunchBet, label: 'Pre-Launch Bet' },
  { value: ContractMode.YearlyEscrow, label: 'Yearly Escrow' },
  { value: ContractMode.LifetimeDeal, label: 'Lifetime Deal' },
  { value: ContractMode.RecurringEscrow, label: 'Recurring' },
];

export function CatalogClient() {
  const { products, upvotedProductIds, toggleUpvote } = useVaultStore();
  const [archetypeFilter, setArchetypeFilter] = useState<'ALL' | ListingArchetype>('ALL');
  const [modeFilter, setModeFilter] = useState<'ALL' | ContractMode>('ALL');
  const [selectedProduct, setSelectedProduct] = useState<CatalogProduct | null>(null);

  const rankedProducts = useMemo(() => {
    return [...products]
      .filter((p) => (archetypeFilter === 'ALL' ? true : p.archetype === archetypeFilter))
      .filter((p) => (modeFilter === 'ALL' ? true : p.supportedModes.includes(modeFilter)))
      .sort((a, b) => computeCompositeScore(b) - computeCompositeScore(a));
  }, [products, archetypeFilter, modeFilter]);

  const totalTvl = useMemo(
    () => products.reduce((sum, p) => sum + p.tvlUsdc, 0),
    [products]
  );

  return (
    <main className="mx-auto max-w-6xl px-5 py-8">
      {/* Storefront Hero */}
      <section className="grid gap-6 border border-[var(--border)] bg-[var(--surface)] p-6 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-7">
          <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] uppercase tracking-wider">
            <span className="border border-[var(--ink)] bg-[var(--accent)] px-2 py-0.5 font-semibold text-white">
              Devnet Preview
            </span>
            <span className="border border-[var(--verified)] bg-[var(--verified-soft)] px-2 py-0.5 text-[var(--verified)]">
              Solana Confidential Compute (Devnet Beta)
            </span>
          </div>

          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            Private SaaS &amp; AI Inference, Backed by Escrowed Economics.
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-[var(--muted)]">
            Subscribe to proprietary attested software or steward-operated open-source stacks
            without speculative tokens. Every listing anchors a SHA-256{' '}
            <code className="border border-[var(--border)] bg-[var(--surface-subtle)] px-1 font-mono text-xs text-[var(--ink)]">
              DataFlowAgreement
            </code>
            , streams revenue only on verified heartbeats, and unlocks automatic pro-rata + 20%
            contingency refunds on abandonment.
          </p>

          <div className="grid grid-cols-3 gap-3 pt-1">
            <div className="border border-[var(--border)] bg-[var(--surface-subtle)] p-3">
              <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--muted)]">
                Escrow TVL (Preview)
              </p>
              <p className="mt-1 font-mono text-lg font-semibold tabular-nums">
                ${totalTvl.toLocaleString('en-US')}
              </p>
            </div>
            <div className="border border-[var(--border)] bg-[var(--surface-subtle)] p-3">
              <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--muted)]">
                Demo Heartbeat
              </p>
              <p className="mt-1 font-mono text-lg font-semibold tabular-nums">
                {DEFAULT_DEMO_PERIOD_SECS}s / +{DEFAULT_DEMO_GRACE_SECS}s
              </p>
            </div>
            <div className="border border-[var(--border)] bg-[var(--surface-subtle)] p-3">
              <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--muted)]">
                TEE Multiplier
              </p>
              <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-[var(--verified)]">
                2.0× Score
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-col justify-between border border-[var(--border)] bg-[var(--surface-subtle)] p-5 lg:col-span-5">
          <SplitBar amountAtomic={10_000_000n} label="Benchmark 10.00 USDC Period Release" />
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-3 text-xs">
            <span className="text-[var(--muted)]">
              Zero rounding dust · single atomic Solana tx
            </span>
            <Link href="/agent" className="font-mono text-xs font-medium text-[var(--accent)] underline">
              Inspect Private AI →
            </Link>
          </div>
        </div>
      </section>

      {/* Filter Bar */}
      <section className="mt-6 flex flex-wrap items-center justify-between gap-3 border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {ARCHETYPE_FILTER_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setArchetypeFilter(opt.value)}
              className={`cursor-pointer border px-2.5 py-1 font-mono text-xs transition ${
                archetypeFilter === opt.value
                  ? 'border-[var(--ink)] bg-[var(--ink)] text-white'
                  : 'border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--muted)] hover:border-[var(--ink)] hover:text-[var(--ink)]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {MODE_FILTER_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setModeFilter(opt.value)}
              className={`cursor-pointer border px-2.5 py-1 font-mono text-[11px] transition ${
                modeFilter === opt.value
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:border-[var(--ink)]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </section>

      {/* Product Leaderboard & Catalog */}
      <section className="mt-6 space-y-4">
        <div className="flex items-baseline justify-between">
          <h2 className="font-mono text-xs font-semibold uppercase tracking-widest text-[var(--muted)]">
            TEE-Weighted Product Directory · Score = Upvotes × (TEE ? 2 : 1) + Streak × 10
          </h2>
          <span className="font-mono text-xs tabular-nums text-[var(--muted)]">
            {rankedProducts.length} listing{rankedProducts.length === 1 ? '' : 's'}
          </span>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {rankedProducts.map((product, idx) => {
            const score = computeCompositeScore(product);
            const hasUpvoted = upvotedProductIds.includes(product.productId);
            const pledgePct =
              product.openSourcePledgeSubs > 0
                ? Math.min(
                    100,
                    Math.round(
                      (product.committedSubscriptions / product.openSourcePledgeSubs) * 100
                    )
                  )
                : null;

            return (
              <article
                key={product.productId}
                className="flex flex-col justify-between border border-[var(--border)] bg-[var(--surface)] p-5 transition hover:border-[var(--border-strong)]"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider">
                      <span className="border border-[var(--ink)] bg-[var(--ink)] px-1.5 py-0.5 text-white tabular-nums">
                        #{idx + 1} · {score} PTS
                      </span>
                      <span className="border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-1.5 py-0.5">
                        {product.archetype === ListingArchetype.ProprietaryAttested
                          ? 'Proprietary Attested'
                          : 'Steward OSS'}
                      </span>
                      <span
                        className={`border px-1.5 py-0.5 ${
                          product.status === ProductStatus.PreLaunch
                            ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                            : product.status === ProductStatus.Abandoned
                              ? 'border-red-700 bg-red-50 text-red-700'
                              : 'border-[var(--verified)] bg-[var(--verified-soft)] text-[var(--verified)]'
                        }`}
                      >
                        {product.status}
                      </span>
                      <span className="border border-[var(--border)] px-1.5 py-0.5 text-[var(--muted)]">
                        {product.previewStage}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => toggleUpvote(product.productId)}
                      className={`cursor-pointer border px-2.5 py-1 font-mono text-xs tabular-nums transition ${
                        hasUpvoted
                          ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                          : 'border-[var(--border-strong)] bg-[var(--surface-subtle)] hover:border-[var(--ink)]'
                      }`}
                      title="Upvote listing (weighted 2.0× when TEE verified)"
                    >
                      ▲ {product.upvotes}
                    </button>
                  </div>

                  <h3 className="mt-3 text-lg font-semibold tracking-tight">{product.name}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--muted)]">
                    {product.tagline}
                  </p>

                  {/* Certification Badges */}
                  <div className="mt-3 flex flex-wrap gap-1.5 font-mono text-[10px]">
                    <span
                      className={`border px-2 py-0.5 ${
                        product.teeVerified
                          ? 'border-[var(--verified)] bg-[var(--verified-soft)] text-[var(--verified)]'
                          : 'border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--muted)]'
                      }`}
                    >
                      {product.teeVerified
                        ? `TEE 2.0× · ${product.hardwareLabel}`
                        : `1.0× · ${product.hardwareLabel}`}
                    </span>
                    {product.dataFlow.zeroTrainingGuaranteed ? (
                      <span className="border border-[var(--border)] bg-[var(--surface-subtle)] px-2 py-0.5 text-[var(--ink)]">
                        Zero-Training Certified
                      </span>
                    ) : null}
                    {product.openBiddingEnabled ? (
                      <span className="border border-[var(--border)] bg-[var(--surface-subtle)] px-2 py-0.5 text-[var(--ink)]">
                        Open-Bidding Enabled
                      </span>
                    ) : null}
                  </div>

                  {/* Data-Flow Agreement Summary */}
                  <div className="mt-4 border border-[var(--border)] bg-[var(--surface-subtle)] p-3 text-xs">
                    <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-[var(--muted)]">
                      <span>Data-Flow Boundary</span>
                      <span>
                        SHA-256 {product.dataFlow.sha256Hash.slice(0, 8)}…
                        {product.dataFlow.sha256Hash.slice(-6)}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-[var(--ink)]">
                      {product.dataFlow.dataCollected}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[var(--muted)]">
                      Target: {product.dataFlow.deploymentTarget}
                    </p>
                  </div>

                  {/* Open-Source Pledge Progress */}
                  {pledgePct !== null ? (
                    <div className="mt-3">
                      <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-[var(--muted)]">
                        <span>Open-Source Milestone Pledge</span>
                        <span className="tabular-nums text-[var(--ink)]">
                          {product.committedSubscriptions} / {product.openSourcePledgeSubs} subs (
                          {pledgePct}%)
                        </span>
                      </div>
                      <div className="mt-1 h-1.5 w-full border border-[var(--border-strong)] bg-[var(--surface-subtle)]">
                        <div
                          style={{ width: `${pledgePct}%` }}
                          className="h-full bg-[var(--ink)]"
                        />
                      </div>
                    </div>
                  ) : null}
                </div>

                {/* Footer & Action */}
                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-3.5">
                  <div className="font-mono text-xs tabular-nums">
                    <span className="text-base font-semibold text-[var(--ink)]">
                      {formatUsdcFromAtomic(product.pricePerPeriodAtomic)} USDC
                    </span>
                    <span className="ml-1.5 text-[11px] text-[var(--muted)]">
                      / {product.periodSecs}s · Streak {product.heartbeatStreak}
                    </span>
                  </div>

                  <button
                    type="button"
                    disabled={product.status === ProductStatus.Abandoned}
                    onClick={() => setSelectedProduct(product)}
                    className="cursor-pointer border border-[var(--ink)] bg-[var(--ink)] px-3.5 py-2 font-mono text-xs font-medium text-white transition hover:bg-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    {product.status === ProductStatus.PreLaunch
                      ? 'Back Pre-Launch →'
                      : 'Atomic Subscribe →'}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <SubscribeModal
        product={selectedProduct}
        onClose={() => setSelectedProduct(null)}
      />
    </main>
  );
}
