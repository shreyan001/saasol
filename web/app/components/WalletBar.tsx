'use client';

import { useMemo } from 'react';
import {
  address,
  formatDecimalFixedPoint,
  lamports,
  lamportsToSol,
  type Address,
  type Lamports,
} from '@solana/kit';
import {
  useConnect,
  useConnectedWallet,
  useDisconnect,
  useWallets,
  WalletReadyGate,
} from '@solana/kit-plugin-wallet/react';
import { useAirdrop, useClient } from '@solana/react';
import { useTrackedDataSWR } from '@solana/react/swr';
import type { AppClient } from '@/app/providers';

const solFormatter = new Intl.NumberFormat('en-US', { maximumFractionDigits: 3 });

function ConnectedBalance({
  client,
  accountAddress,
}: {
  readonly client: AppClient;
  readonly accountAddress: Address;
}) {
  const { rpc, rpcSubscriptions } = client;

  const spec = useMemo(
    () => ({
      initialValueSource: rpc.getBalance(accountAddress, { commitment: 'confirmed' }),
      initialValueMapper: (value: Lamports) => value,
      streamSource: rpcSubscriptions.accountNotifications(accountAddress, {
        commitment: 'confirmed',
      }),
      streamValueMapper: ({ lamports: nextLamports }: { lamports: Lamports }) =>
        nextLamports,
    }),
    [rpc, rpcSubscriptions, accountAddress]
  );

  const { data } = useTrackedDataSWR(['devnet-balance', accountAddress], spec);
  const value = data?.value;

  return (
    <span className="border border-[var(--border)] bg-[var(--surface-subtle)] px-2 py-1 font-mono text-[11px] tabular-nums text-[var(--muted)]">
      {value != null
        ? `${formatDecimalFixedPoint(solFormatter, lamportsToSol(value))} SOL`
        : '— SOL'}
    </span>
  );
}

function WalletControls({ client }: { readonly client: AppClient }) {
  const wallets = useWallets(client);
  const connected = useConnectedWallet(client);
  const { dispatch: connect, isRunning: isConnecting } = useConnect(client);
  const { dispatch: disconnect, isRunning: isDisconnecting } = useDisconnect(client);
  const {
    dispatch: requestAirdrop,
    isRunning: isAirdropping,
    error: airdropError,
    data: airdropSig,
  } = useAirdrop(client);

  if (connected) {
    const addr = address(connected.account.address);
    const shortAddr = `${String(addr).slice(0, 4)}…${String(addr).slice(-4)}`;
    const supportsV1 = connected.supportedTransactionVersions.has(1);

    return (
      <div className="flex flex-wrap items-center justify-end gap-2 font-mono text-xs">
        <ConnectedBalance client={client} accountAddress={addr} />

        <button
          type="button"
          disabled={isAirdropping}
          onClick={() => requestAirdrop(addr, lamports(1_000_000_000n))}
          title={
            airdropError
              ? String(airdropError)
              : airdropSig
                ? `Airdrop tx: ${String(airdropSig)}`
                : 'Request 1 Devnet SOL from faucet'
          }
          className="cursor-pointer border border-[var(--border-strong)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--ink)] transition hover:border-[var(--accent)] hover:text-[var(--accent)] disabled:opacity-50"
        >
          {isAirdropping ? 'Airdropping…' : airdropSig ? '1 SOL Sent ✓' : '+ 1 SOL Faucet'}
        </button>

        {!supportsV1 ? (
          <span
            title="Wallet does not advertise SIMD-0385 v1 transactions; falling back to v0."
            className="border border-[var(--warning)] bg-[var(--warning-soft)] px-2 py-1 text-[11px] text-[var(--warning)]"
          >
            v0 fallback
          </span>
        ) : (
          <span
            title="Wallet supports Solana v1 (4096-byte) transactions."
            className="border border-[var(--verified)] bg-[var(--verified-soft)] px-2 py-1 text-[11px] text-[var(--verified)]"
          >
            v1 tx
          </span>
        )}

        <span className="border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-[11px] tabular-nums">
          {shortAddr}
        </span>

        <button
          type="button"
          disabled={isDisconnecting}
          onClick={() => disconnect()}
          className="cursor-pointer border border-[var(--ink)] bg-[var(--ink)] px-2.5 py-1 text-[11px] text-[var(--surface)] transition hover:opacity-85 disabled:opacity-50"
        >
          Disconnect
        </button>
      </div>
    );
  }

  if (wallets.length === 0) {
    return (
      <div className="flex items-center gap-2 font-mono text-[11px] text-[var(--muted)]">
        <span className="border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-1">
          No Wallet Standard Extension
        </span>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      {wallets.map((wallet) => (
        <button
          key={wallet.name}
          type="button"
          disabled={isConnecting}
          onClick={() => connect(wallet)}
          className="cursor-pointer border border-[var(--ink)] bg-[var(--surface)] px-3 py-1 font-mono text-[11px] font-medium transition hover:bg-[var(--ink)] hover:text-[var(--surface)] disabled:opacity-50"
        >
          Connect {wallet.name}
        </button>
      ))}
    </div>
  );
}

export function WalletBar() {
  const client = useClient<AppClient>();

  return (
    <WalletReadyGate
      client={client}
      fallback={
        <span className="font-mono text-[11px] text-[var(--muted)]">
          Scanning Wallet Standard…
        </span>
      }
    >
      <WalletControls client={client} />
    </WalletReadyGate>
  );
}
