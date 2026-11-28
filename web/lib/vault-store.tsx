'use client';

import React, { createContext, useContext, useState } from 'react';
import { ContractMode, ProductStatus, computePeriodSplit } from '@sassol/shared';
import {
  SEEDED_AGREEMENTS,
  SEEDED_CATALOG,
  SEEDED_OPERATOR_BIDS,
  SEEDED_PROPOSALS,
  type CatalogProduct,
  type ContingencyProposal,
  type OperatorBid,
  type UserAgreement,
} from './catalog';

export interface SubscribeActionInput {
  readonly product: CatalogProduct;
  readonly periods: number;
  readonly mode: ContractMode;
  readonly subscriber: string;
  readonly refundTo: string;
  readonly txSignature: string | null;
}

interface VaultStoreContextValue {
  readonly products: readonly CatalogProduct[];
  readonly agreements: readonly UserAgreement[];
  readonly proposals: readonly ContingencyProposal[];
  readonly operatorBids: readonly OperatorBid[];
  readonly upvotedProductIds: readonly number[];
  readonly toggleUpvote: (productId: number) => void;
  readonly addAgreement: (input: SubscribeActionInput) => UserAgreement;
  readonly releaseAgreementPeriod: (agreementId: number) => void;
  readonly pulseProductHeartbeat: (productId: number) => void;
  readonly claimAgreementRefund: (agreementId: number) => void;
  readonly registerProduct: (product: Omit<CatalogProduct, 'productId'>) => CatalogProduct;
  readonly declareProductAbandoned: (productId: number) => void;
  readonly voteProposal: (proposalId: number, approve: boolean, weightUsdc: number) => void;
  readonly selectOperatorBid: (bidId: number) => void;
}

const VaultStoreContext = createContext<VaultStoreContextValue | null>(null);

export function VaultStoreProvider({ children }: { children: React.ReactNode }) {
  const [products, setProducts] = useState<CatalogProduct[]>([...SEEDED_CATALOG]);
  const [agreements, setAgreements] = useState<UserAgreement[]>([...SEEDED_AGREEMENTS]);
  const [proposals, setProposals] = useState<ContingencyProposal[]>([...SEEDED_PROPOSALS]);
  const [operatorBids, setOperatorBids] = useState<OperatorBid[]>([...SEEDED_OPERATOR_BIDS]);
  const [upvotedProductIds, setUpvotedProductIds] = useState<number[]>([]);

  const toggleUpvote = (productId: number) => {
    const already = upvotedProductIds.includes(productId);
    setUpvotedProductIds((prev) =>
      already ? prev.filter((id) => id !== productId) : [...prev, productId]
    );
    setProducts((prev) =>
      prev.map((p) =>
        p.productId === productId
          ? { ...p, upvotes: Math.max(0, p.upvotes + (already ? -1 : 1)) }
          : p
      )
    );
  };

  const addAgreement = (input: SubscribeActionInput): UserAgreement => {
    const now = Math.floor(Date.now() / 1000);
    const nextId =
      agreements.reduce((max, a) => Math.max(max, a.agreementId), 100) + 1;
    const totalAtomic = input.product.pricePerPeriodAtomic * BigInt(input.periods);
    const created: UserAgreement = {
      agreementId: nextId,
      productId: input.product.productId,
      productName: input.product.name,
      archetype: input.product.archetype,
      mode: input.mode,
      subscriber: input.subscriber,
      refundTo: input.refundTo,
      pricePerPeriodAtomic: input.product.pricePerPeriodAtomic,
      periodSecs: input.product.periodSecs,
      graceSecs: input.product.graceSecs,
      startTs: now,
      startProductPeriod: input.product.heartbeatStreak + 1,
      fundedPeriods: input.periods,
      releasedPeriods: 0,
      escrowBalanceAtomic: totalAtomic,
      contingencyContributedAtomic: 0n,
      dataFlowHash: input.product.dataFlow.sha256Hash,
      lastHeartbeatTs: now,
      productStatus: input.product.status,
      refunded: false,
      walkawayBundleUri: input.product.walkawayBundleUri,
      walkawayComposeYaml: input.product.walkawayComposeYaml,
      txSignature: input.txSignature,
      isLocalDemo: input.txSignature === null,
    };

    setAgreements((prev) => [created, ...prev]);
    setProducts((prev) =>
      prev.map((p) =>
        p.productId === input.product.productId
          ? {
              ...p,
              committedSubscriptions: p.committedSubscriptions + 1,
              tvlUsdc: p.tvlUsdc + Math.round(Number(totalAtomic) / 1_000_000),
            }
          : p
      )
    );
    return created;
  };

  const releaseAgreementPeriod = (agreementId: number) => {
    const target = agreements.find((a) => a.agreementId === agreementId);
    if (!target || target.refunded || target.releasedPeriods >= target.fundedPeriods) {
      return;
    }
    const split = computePeriodSplit(target.pricePerPeriodAtomic);
    setAgreements((prev) =>
      prev.map((a) =>
        a.agreementId === agreementId
          ? {
              ...a,
              releasedPeriods: a.releasedPeriods + 1,
              escrowBalanceAtomic:
                a.escrowBalanceAtomic > a.pricePerPeriodAtomic
                  ? a.escrowBalanceAtomic - a.pricePerPeriodAtomic
                  : 0n,
              contingencyContributedAtomic:
                a.contingencyContributedAtomic + split.contingency,
            }
          : a
      )
    );
    setProducts((prev) =>
      prev.map((p) =>
        p.productId === target.productId
          ? {
              ...p,
              opsReserveUsdc: p.opsReserveUsdc + Number(split.ops) / 1_000_000,
              contingencyReserveUsdc:
                p.contingencyReserveUsdc + Number(split.contingency) / 1_000_000,
            }
          : p
      )
    );
  };

  const pulseProductHeartbeat = (productId: number) => {
    const now = Math.floor(Date.now() / 1000);
    setProducts((prev) =>
      prev.map((p) =>
        p.productId === productId && p.status !== ProductStatus.Abandoned
          ? {
              ...p,
              status: ProductStatus.Active,
              heartbeatStreak: p.heartbeatStreak + 1,
            }
          : p
      )
    );
    setAgreements((prev) =>
      prev.map((a) =>
        a.productId === productId && a.productStatus !== ProductStatus.Abandoned
          ? {
              ...a,
              productStatus: ProductStatus.Active,
              lastHeartbeatTs: now,
            }
          : a
      )
    );
  };

  const claimAgreementRefund = (agreementId: number) => {
    setAgreements((prev) =>
      prev.map((a) =>
        a.agreementId === agreementId
          ? {
              ...a,
              refunded: true,
              escrowBalanceAtomic: 0n,
            }
          : a
      )
    );
  };

  const registerProduct = (product: Omit<CatalogProduct, 'productId'>): CatalogProduct => {
    const nextId = products.reduce((max, p) => Math.max(max, p.productId), 0) + 1;
    const created: CatalogProduct = {
      ...product,
      productId: nextId,
    };
    setProducts((prev) => [created, ...prev]);
    return created;
  };

  const declareProductAbandoned = (productId: number) => {
    setProducts((prev) =>
      prev.map((p) =>
        p.productId === productId ? { ...p, status: ProductStatus.Abandoned } : p
      )
    );
    setAgreements((prev) =>
      prev.map((a) =>
        a.productId === productId ? { ...a, productStatus: ProductStatus.Abandoned } : a
      )
    );
  };

  const voteProposal = (proposalId: number, approve: boolean, weightUsdc: number) => {
    setProposals((prev) =>
      prev.map((prop) =>
        prop.proposalId === proposalId
          ? {
              ...prop,
              yesStakeUsdc: approve ? prop.yesStakeUsdc + weightUsdc : prop.yesStakeUsdc,
              noStakeUsdc: !approve ? prop.noStakeUsdc + weightUsdc : prop.noStakeUsdc,
            }
          : prop
      )
    );
  };

  const selectOperatorBid = (bidId: number) => {
    const target = operatorBids.find((b) => b.bidId === bidId);
    if (!target) return;
    setOperatorBids((prev) =>
      prev.map((b) => {
        if (b.productId !== target.productId) return b;
        if (b.bidId === bidId) return { ...b, status: 'Active Operator' };
        return b.status === 'Active Operator' ? { ...b, status: 'Shortlisted' } : b;
      })
    );
  };

  return (
    <VaultStoreContext.Provider
      value={{
        products,
        agreements,
        proposals,
        operatorBids,
        upvotedProductIds,
        toggleUpvote,
        addAgreement,
        releaseAgreementPeriod,
        pulseProductHeartbeat,
        claimAgreementRefund,
        registerProduct,
        declareProductAbandoned,
        voteProposal,
        selectOperatorBid,
      }}
    >
      {children}
    </VaultStoreContext.Provider>
  );
}

export function useVaultStore(): VaultStoreContextValue {
  const ctx = useContext(VaultStoreContext);
  if (!ctx) {
    throw new Error('useVaultStore must be used inside VaultStoreProvider');
  }
  return ctx;
}
