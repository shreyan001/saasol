'use client';

import React from 'react';
import { createClient } from '@solana/kit';
import { solanaDevnetRpc } from '@solana/kit-plugin-rpc';
import { walletSigner } from '@solana/kit-plugin-wallet';
import { ClientProvider } from '@solana/react';
import { VaultStoreProvider } from '@/lib/vault-store';

const rpcUrl =
  process.env.NEXT_PUBLIC_SOLANA_RPC_URL ?? 'https://api.devnet.solana.com';

// Single Kit client: Wallet Standard signer + Devnet RPC (v1 tx + airdrop capability)
export const client = createClient()
  .use(walletSigner({ chain: 'solana:devnet' }))
  .use(solanaDevnetRpc({ rpcUrl, transactionConfig: { version: 1 } }));

export type AppClient = Awaited<typeof client>;

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ClientProvider client={client}>
      <VaultStoreProvider>{children}</VaultStoreProvider>
    </ClientProvider>
  );
}
