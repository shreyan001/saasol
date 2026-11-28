'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { WalletBar } from './WalletBar';

const NAV_ITEMS = [
  { href: '/', label: 'Catalog' },
  { href: '/agent', label: 'Private AI' },
  { href: '/me', label: 'Vault' },
  { href: '/steward', label: 'Steward' },
  { href: '/governance', label: 'Contingency' },
] as const;

export function TopNav() {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--border)] bg-[var(--bg)]/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-3">
        <div className="flex flex-wrap items-center gap-6">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="inline-flex h-6 w-6 items-center justify-center border border-[var(--ink)] bg-[var(--accent)] font-mono text-[11px] font-bold text-white">
              S
            </span>
            <div className="leading-none">
              <span className="block font-mono text-xs font-semibold tracking-wider text-[var(--ink)]">
                SASSOL
              </span>
              <span className="block font-mono text-[10px] uppercase tracking-widest text-[var(--muted)]">
                Private SaaS Store
              </span>
            </div>
          </Link>

          <nav aria-label="Primary" className="flex flex-wrap items-center gap-1">
            {NAV_ITEMS.map((item) => {
              const active =
                item.href === '/'
                  ? pathname === '/'
                  : pathname.startsWith(item.href);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`border px-2.5 py-1 font-mono text-xs transition ${
                    active
                      ? 'border-[var(--ink)] bg-[var(--ink)] text-[var(--surface)]'
                      : 'border-transparent text-[var(--muted)] hover:border-[var(--border)] hover:bg-[var(--surface)] hover:text-[var(--ink)]'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span
            title="Cluster: Solana Devnet"
            className="inline-flex items-center gap-1.5 border border-[var(--border)] bg-[var(--surface)] px-2 py-1 font-mono text-[11px] font-medium tracking-wider"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--verified)]" />
            DEVNET
          </span>
          <WalletBar />
        </div>
      </div>
    </header>
  );
}
