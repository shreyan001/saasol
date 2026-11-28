'use client';

import { useState } from 'react';
import { useVaultStore } from '@/lib/vault-store';

function formatCountdown(endsAtTs: number): string {
  const diff = Math.max(0, endsAtTs - Math.floor(Date.now() / 1000));
  const days = Math.floor(diff / 86400);
  const hours = Math.floor((diff % 86400) / 3600);
  return `${days}d ${hours}h left (3d window)`;
}

export default function GovernancePage() {
  const {
    proposals,
    operatorBids,
    agreements,
    voteProposal,
    selectOperatorBid,
  } = useVaultStore();

  const [votedIds, setVotedIds] = useState<Record<number, 'yes' | 'no'>>({});
  const [notice, setNotice] = useState<string | null>(null);

  const subscriberWeightUsdc = Math.max(
    100,
    agreements.reduce(
      (sum, a) =>
        a.refunded ? sum : sum + Math.round(Number(a.escrowBalanceAtomic) / 1_000_000),
      0
    )
  );

  const handleVote = (proposalId: number, approve: boolean) => {
    if (votedIds[proposalId]) return;
    voteProposal(proposalId, approve, subscriberWeightUsdc);
    setVotedIds((prev) => ({ ...prev, [proposalId]: approve ? 'yes' : 'no' }));
    setNotice(
      `Recorded ${approve ? 'APPROVE' : 'REJECT'} vote on Proposal #${proposalId} with ${subscriberWeightUsdc.toLocaleString('en-US')} USDC active escrow weight.`
    );
  };

  const handleSelectOperator = (bidId: number, label: string) => {
    selectOperatorBid(bidId);
    setNotice(
      `Designated "${label}" (Bid #${bidId}) as Active Operator for open-bidding deployment.`
    );
  };

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-5 py-8">
      {/* Header */}
      <section className="flex flex-wrap items-center justify-between gap-4 border border-[var(--border)] bg-[var(--surface)] p-6">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-widest text-[var(--muted)]">
            Waterfall Contingency &amp; Open-Bidding Hub · Devnet Preview
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">
            20% Contingency Pool Grants &amp; Steward Succession Bids
          </h1>
          <p className="mt-1 text-xs text-[var(--muted)]">
            Active subscribers govern the 20% ContingencyVault with a strict{' '}
            <strong>≤ 20% max tranche cap</strong>, <strong>50% quorum</strong>, and{' '}
            <strong>3-day voting window</strong>.
          </p>
        </div>

        <div className="border border-[var(--border)] bg-[var(--surface-subtle)] px-4 py-2.5 text-right font-mono">
          <span className="block text-[10px] uppercase tracking-wider text-[var(--muted)]">
            Your Voting Power
          </span>
          <span className="text-lg font-semibold tabular-nums">
            {subscriberWeightUsdc.toLocaleString('en-US')} USDC
          </span>
        </div>
      </section>

      {notice ? (
        <div className="border border-[var(--verified)] bg-[var(--verified-soft)] px-4 py-3 font-mono text-xs text-[var(--verified)]">
          {notice}
        </div>
      ) : null}

      {/* Emergency Contingency Proposals */}
      <section className="space-y-4">
        <h2 className="font-mono text-xs font-semibold uppercase tracking-widest text-[var(--muted)]">
          Emergency Bug-Fix &amp; Failover Proposals (≤ 20% Max Pool Cap)
        </h2>

        <div className="grid gap-4 md:grid-cols-2">
          {proposals.map((prop) => {
            const tranchePct = (prop.requestedUsdc / prop.poolBalanceUsdc) * 100;
            const withinCap = tranchePct <= 20;
            const totalVotes = prop.yesStakeUsdc + prop.noStakeUsdc;
            const quorumPct = Math.min(
              100,
              Math.round((totalVotes / prop.eligibleStakeUsdc) * 100)
            );
            const yesSharePct =
              totalVotes > 0 ? Math.round((prop.yesStakeUsdc / totalVotes) * 100) : 0;
            const userVote = votedIds[prop.proposalId];

            return (
              <article
                key={prop.proposalId}
                className="flex flex-col justify-between border border-[var(--border)] bg-[var(--surface)] p-5"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-wider">
                    <div className="flex items-center gap-1.5">
                      <span className="border border-[var(--ink)] bg-[var(--ink)] px-1.5 py-0.5 text-white">
                        Proposal #{prop.proposalId}
                      </span>
                      <span className="border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-1.5 py-0.5">
                        {prop.category}
                      </span>
                    </div>
                    <span className="text-[var(--muted)]">
                      {formatCountdown(prop.endsAtTs)}
                    </span>
                  </div>

                  <p className="mt-2 font-mono text-[11px] text-[var(--muted)]">
                    {prop.productName}
                  </p>
                  <h3 className="mt-1 text-base font-semibold tracking-tight">
                    {prop.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-[var(--muted)]">
                    {prop.summary}
                  </p>

                  {/* Tranche Cap Enforcement */}
                  <div className="mt-4 grid grid-cols-2 gap-2 font-mono text-xs">
                    <div className="border border-[var(--border)] bg-[var(--surface-subtle)] p-2.5">
                      <span className="block text-[10px] uppercase text-[var(--muted)]">
                        Requested Grant
                      </span>
                      <span className="mt-0.5 block font-semibold tabular-nums">
                        ${prop.requestedUsdc.toLocaleString('en-US')} USDC
                      </span>
                    </div>
                    <div className="border border-[var(--border)] bg-[var(--surface-subtle)] p-2.5">
                      <span className="block text-[10px] uppercase text-[var(--muted)]">
                        Pool Share (Cap ≤20%)
                      </span>
                      <span
                        className={`mt-0.5 block font-semibold tabular-nums ${
                          withinCap ? 'text-[var(--verified)]' : 'text-red-700'
                        }`}
                      >
                        {tranchePct.toFixed(1)}% · {withinCap ? 'CAP OK' : 'EXCEEDS'}
                      </span>
                    </div>
                  </div>

                  {/* 50% Quorum Bar */}
                  <div className="mt-4 space-y-2">
                    <div>
                      <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-[var(--muted)]">
                        <span>Quorum Progress (50% Required)</span>
                        <span className="tabular-nums text-[var(--ink)]">
                          ${totalVotes.toLocaleString('en-US')} / $
                          {prop.eligibleStakeUsdc.toLocaleString('en-US')} ({quorumPct}%)
                        </span>
                      </div>
                      <div className="relative mt-1 h-2.5 w-full border border-[var(--ink)] bg-[var(--surface-subtle)]">
                        <div
                          style={{ width: `${quorumPct}%` }}
                          className={`h-full ${
                            quorumPct >= 50 ? 'bg-[var(--verified)]' : 'bg-[var(--accent)]'
                          }`}
                        />
                        <div
                          title="50% Quorum Threshold"
                          className="absolute inset-y-0 left-1/2 w-0.5 bg-[var(--ink)]"
                        />
                      </div>
                    </div>

                    <div className="flex justify-between font-mono text-[11px] tabular-nums text-[var(--muted)]">
                      <span>Approve: {yesSharePct}% (${prop.yesStakeUsdc.toLocaleString('en-US')})</span>
                      <span>Reject: {100 - yesSharePct}% (${prop.noStakeUsdc.toLocaleString('en-US')})</span>
                    </div>
                  </div>
                </div>

                <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-3.5">
                  <span className="truncate font-mono text-[10px] text-[var(--muted)]">
                    Recipient: {prop.recipient.slice(0, 8)}…{prop.recipient.slice(-6)}
                  </span>

                  {userVote ? (
                    <span className="border border-[var(--verified)] bg-[var(--verified-soft)] px-3 py-1 font-mono text-[11px] text-[var(--verified)]">
                      Voted {userVote.toUpperCase()} ✓
                    </span>
                  ) : (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleVote(prop.proposalId, false)}
                        className="cursor-pointer border border-[var(--border-strong)] bg-white px-3 py-1.5 font-mono text-xs hover:border-[var(--ink)]"
                      >
                        Reject
                      </button>
                      <button
                        type="button"
                        onClick={() => handleVote(prop.proposalId, true)}
                        className="cursor-pointer border border-[var(--ink)] bg-[var(--ink)] px-3 py-1.5 font-mono text-xs text-white hover:bg-[var(--verified)]"
                      >
                        Approve ({subscriberWeightUsdc} USDC)
                      </button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Open-Bidding Operator Proposals */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-mono text-xs font-semibold uppercase tracking-widest text-[var(--muted)]">
            Open-Bidding Independent Operator Proposals (OSS Steward Succession)
          </h2>
          <span className="font-mono text-[11px] text-[var(--muted)]">
            Competing enclave deployments for openBiddingEnabled products
          </span>
        </div>

        <div className="overflow-x-auto border border-[var(--border)] bg-[var(--surface)]">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--border)] bg-[var(--surface-subtle)] font-mono text-[10px] uppercase tracking-wider text-[var(--muted)]">
                <th className="px-4 py-3">Product</th>
                <th className="px-4 py-3">Operator &amp; Region</th>
                <th className="px-4 py-3">Hardware &amp; CC PDA</th>
                <th className="px-4 py-3">Split / Monthly</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {operatorBids.map((bid) => (
                <tr key={bid.bidId}>
                  <td className="px-4 py-3 font-medium">{bid.productName}</td>
                  <td className="px-4 py-3">
                    <p className="font-medium">{bid.operatorLabel}</p>
                    <p className="font-mono text-[10px] text-[var(--muted)]">
                      {bid.region}
                    </p>
                  </td>
                  <td className="px-4 py-3 font-mono text-[11px]">
                    <p>{bid.hardwareSpec}</p>
                    <p className="text-[10px] text-[var(--muted)]">
                      PDA: {bid.attestationPda.slice(0, 12)}…
                    </p>
                  </td>
                  <td className="px-4 py-3 font-mono text-[11px] tabular-nums">
                    {(bid.proposedSplitBps / 100).toFixed(1)}% · ${bid.monthlyCostUsdc}/mo
                  </td>
                  <td className="px-4 py-3 text-right">
                    {bid.status === 'Active Operator' ? (
                      <span className="inline-block border border-[var(--verified)] bg-[var(--verified-soft)] px-2.5 py-1 font-mono text-[10px] uppercase text-[var(--verified)]">
                        Active Operator
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleSelectOperator(bid.bidId, bid.operatorLabel)}
                        className="cursor-pointer border border-[var(--ink)] bg-white px-2.5 py-1 font-mono text-[11px] transition hover:bg-[var(--ink)] hover:text-white"
                      >
                        Select Bid →
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
