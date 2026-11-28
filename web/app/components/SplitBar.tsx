import { BPS_SPLITS, computePeriodSplit } from '@sassol/shared';
import { formatUsdcFromAtomic } from '@/lib/catalog';

interface SplitBarProps {
  readonly amountAtomic: bigint;
  readonly label?: string;
  readonly compact?: boolean;
}

export function SplitBar({
  amountAtomic,
  label = 'Atomic 4-Way Escrow Split',
  compact = false,
}: SplitBarProps) {
  const safeAmount = amountAtomic > 0n ? amountAtomic : 1_000_000n;
  const split = computePeriodSplit(safeAmount);

  const segments = [
    {
      key: 'steward',
      label: 'Steward',
      pct: (BPS_SPLITS.stewardShare / 100).toFixed(1),
      atomic: split.stewardShare,
      colorClass: 'bg-[#111111]',
      dotClass: 'bg-[#111111]',
    },
    {
      key: 'ops',
      label: 'OpsVault',
      pct: (BPS_SPLITS.opsReserve / 100).toFixed(1),
      atomic: split.ops,
      colorClass: 'bg-[#FF4D00]',
      dotClass: 'bg-[#FF4D00]',
    },
    {
      key: 'contingency',
      label: 'Contingency',
      pct: (BPS_SPLITS.contingency / 100).toFixed(1),
      atomic: split.contingency,
      colorClass: 'bg-[#0E7C47]',
      dotClass: 'bg-[#0E7C47]',
    },
    {
      key: 'treasury',
      label: 'Treasury',
      pct: (BPS_SPLITS.protocolFee / 100).toFixed(1),
      atomic: split.fee,
      colorClass: 'bg-[#B8B4AA]',
      dotClass: 'bg-[#B8B4AA]',
    },
  ];

  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <span className="font-mono text-[11px] uppercase tracking-wider text-[var(--muted)]">
          {label}
        </span>
        <span className="font-mono text-xs font-medium tabular-nums text-[var(--ink)]">
          {formatUsdcFromAtomic(safeAmount)} USDC
        </span>
      </div>

      <div className="flex h-2.5 w-full overflow-hidden border border-[var(--ink)] bg-[var(--surface-subtle)]">
        {segments.map((seg) => (
          <div
            key={seg.key}
            style={{ width: `${seg.pct}%` }}
            className={`${seg.colorClass} h-full border-r border-white/40 last:border-r-0`}
            title={`${seg.label}: ${seg.pct}% (${formatUsdcFromAtomic(seg.atomic)} USDC)`}
          />
        ))}
      </div>

      {!compact ? (
        <div className="grid grid-cols-2 gap-2 pt-1 sm:grid-cols-4">
          {segments.map((seg) => (
            <div
              key={seg.key}
              className="border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-1.5"
            >
              <div className="flex items-center gap-1.5">
                <span className={`inline-block h-2 w-2 ${seg.dotClass}`} />
                <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--muted)]">
                  {seg.label}
                </span>
              </div>
              <p className="mt-0.5 font-mono text-xs font-semibold tabular-nums">
                {seg.pct}% · {formatUsdcFromAtomic(seg.atomic)}
              </p>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
