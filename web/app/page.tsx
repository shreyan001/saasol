import {
  BPS_SPLITS,
  DEFAULT_DEMO_PERIOD_SECS,
  PLACEHOLDER_PROGRAM_IDS,
  computePeriodSplit,
} from '@sassol/shared';
import { WalletBar } from './components/WalletBar';

const EXAMPLE_PERIOD_USDC_ATOMIC = 10_000_000n; // 10.00 USDC (6 decimals)

export default function HomePage() {
  const split = computePeriodSplit(EXAMPLE_PERIOD_USDC_ATOMIC);

  const allocations = [
    {
      label: 'Steward Revenue',
      bps: BPS_SPLITS.stewardShare,
      atomic: split.stewardShare,
      note: 'Released only after verified TEE heartbeat',
    },
    {
      label: 'Ops Reserve (OpsVault)',
      bps: BPS_SPLITS.opsReserve,
      atomic: split.ops,
      note: 'Dedicated to hosting, storage & x402 inference',
    },
    {
      label: 'Contingency Buffer',
      bps: BPS_SPLITS.contingency,
      atomic: split.contingency,
      note: 'Returned on abandon or governed by subscriber vote',
    },
    {
      label: 'Protocol Upkeep',
      bps: BPS_SPLITS.protocolFee,
      atomic: split.fee,
      note: 'Treasury fee',
    },
  ];

  return (
    <main className="mx-auto max-w-5xl px-6 py-10">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border)] pb-6">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-[var(--muted)]">
            SASSOL · SOLANA DEVNET · M1 SCAFFOLD
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">
            Sovereign Private SaaS &amp; Inference Escrow
          </h1>
        </div>
        <WalletBar />
      </header>

      <section className="mt-8 grid gap-4 md:grid-cols-2">
        <div className="border border-[var(--border)] bg-[var(--surface)] p-5">
          <p className="font-mono text-xs uppercase tracking-wider text-[var(--muted)]">
            Atomic 4-Way Period Split (Zero-Leak Math)
          </p>
          <ul className="mt-4 divide-y divide-[var(--border)]">
            {allocations.map((row) => (
              <li key={row.label} className="flex items-baseline justify-between py-2.5">
                <div>
                  <p className="text-sm font-medium">{row.label}</p>
                  <p className="text-xs text-[var(--muted)]">{row.note}</p>
                </div>
                <div className="text-right font-mono text-sm tabular-nums">
                  <span>{(row.bps / 100).toFixed(1)}%</span>
                  <span className="ml-3 text-xs text-[var(--muted)]">
                    {(Number(row.atomic) / 1_000_000).toFixed(2)} USDC
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="border border-[var(--border)] bg-[var(--surface)] p-5">
          <p className="font-mono text-xs uppercase tracking-wider text-[var(--muted)]">
            Workspace Toolchain Baseline
          </p>
          <dl className="mt-4 space-y-3 font-mono text-xs">
            <div className="flex justify-between gap-4 border-b border-[var(--border)] pb-2">
              <dt className="text-[var(--muted)]">sassol_escrow (M1)</dt>
              <dd className="truncate">{PLACEHOLDER_PROGRAM_IDS.sassolEscrow}</dd>
            </div>
            <div className="flex justify-between gap-4 border-b border-[var(--border)] pb-2">
              <dt className="text-[var(--muted)]">sassol_budget (M1)</dt>
              <dd className="truncate">{PLACEHOLDER_PROGRAM_IDS.sassolBudget}</dd>
            </div>
            <div className="flex justify-between gap-4 border-b border-[var(--border)] pb-2">
              <dt className="text-[var(--muted)]">sassol_registry (M1)</dt>
              <dd className="truncate">{PLACEHOLDER_PROGRAM_IDS.sassolRegistry}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-[var(--muted)]">Demo Period Window</dt>
              <dd>{DEFAULT_DEMO_PERIOD_SECS}s</dd>
            </div>
          </dl>
        </div>
      </section>
    </main>
  );
}
