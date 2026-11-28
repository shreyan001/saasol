'use client';

import {
  useConnect,
  useConnectedWallet,
  useDisconnect,
  useWallets,
  WalletReadyGate,
} from '@solana/kit-plugin-wallet/react';
import { useClient } from '@solana/react';
import type { AppClient } from '@/app/providers';

function WalletControls({ client }: { client: AppClient }) {
  const wallets = useWallets(client);
  const connected = useConnectedWallet(client);
  const { dispatch: connect, isRunning: isConnecting } = useConnect(client);
  const { dispatch: disconnect, isRunning: isDisconnecting } = useDisconnect(client);

  if (connected) {
    const addr = String(connected.account.address);
    const shortAddr = `${addr.slice(0, 4)}…${addr.slice(-4)}`;
    const supportsV1 = connected.supportedTransactionVersions.has(1);

    return (
      <div className="flex items-center gap-3 font-mono text-xs">
        <span className="border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5">
          {shortAddr}
        </span>
        {!supportsV1 ? (
          <span className="text-[var(--accent)]">v1 tx unsupported</span>
        ) : null}
        <button
          type="button"
          disabled={isDisconnecting}
          onClick={() => disconnect()}
          className="cursor-pointer border border-[var(--ink)] bg-[var(--ink)] px-3 py-1.5 text-[var(--surface)] transition hover:opacity-85 disabled:opacity-50"
        >
          Disconnect
        </button>
      </div>
    );
  }

  if (wallets.length === 0) {
    return (
      <span className="font-mono text-xs text-[var(--muted)]">
        No Wallet Standard extension detected
      </span>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {wallets.map((wallet) => (
        <button
          key={wallet.name}
          type="button"
          disabled={isConnecting}
          onClick={() => connect(wallet)}
          className="cursor-pointer border border-[var(--ink)] bg-[var(--surface)] px-3 py-1.5 font-mono text-xs transition hover:bg-[var(--ink)] hover:text-[var(--surface)] disabled:opacity-50"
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
        <span className="font-mono text-xs text-[var(--muted)]">
          Initializing Wallet Standard…
        </span>
      }
    >
      <WalletControls client={client} />
    </WalletReadyGate>
  );
}
