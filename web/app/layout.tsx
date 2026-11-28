import type { Metadata } from 'next';
import { PLACEHOLDER_PROGRAM_IDS } from '@sassol/shared';
import './globals.css';
import { Providers } from './providers';
import { TopNav } from './components/TopNav';

export const metadata: Metadata = {
  title: 'SASSOL — Sovereign Private SaaS & Inference Storefront',
  description:
    'Contract-verified data trails, attested TEE heartbeats, and non-custodial subscription escrow on Solana.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="flex min-h-screen flex-col antialiased">
        <Providers>
          <TopNav />
          <div className="flex-1">{children}</div>
          <footer className="mt-12 border-t border-[var(--border)] bg-[var(--surface-subtle)]">
            <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-5 font-mono text-[11px] text-[var(--muted)]">
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-semibold text-[var(--ink)]">SASSOL · SOLANA DEVNET</span>
                <span>·</span>
                <span>Solana Confidential Compute (Devnet Beta)</span>
                <span>·</span>
                <span>Escrow: {PLACEHOLDER_PROGRAM_IDS.sassolEscrow.slice(0, 8)}…</span>
              </div>
              <div>
                Token-2022 encrypts amounts; wallet addresses remain public without Privacy Rings.
              </div>
            </div>
          </footer>
        </Providers>
      </body>
    </html>
  );
}
