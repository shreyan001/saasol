import {
  type ProductDTO,
  type AgreementDTO,
  type EventDTO,
  type MetricsOverviewDTO,
  type VoteDTO,
  type VoteTallyDTO,
  type ProfileDTO,
  deriveHealth,
  isRefundEligible,
  computeRefund,
  computePeriodSplit,
  computeNormalisedMrr,
} from '@sassol/shared';

export class MemoryStore {
  private products = new Map<string, ProductDTO>();
  private agreements = new Map<string, AgreementDTO>();
  private events: EventDTO[] = [];
  private eventDedup = new Set<string>();
  private votes: { wallet: string; vote: VoteDTO }[] = [];
  private usedNonces = new Set<string>();
  private profiles = new Map<string, ProfileDTO>();
  private totalRefundsPaid = 0n;
  private currentSlot = '1000';

  constructor() {
    this.reset();
  }

  public reset(): void {
    this.products.clear();
    this.agreements.clear();
    this.events = [];
    this.eventDedup.clear();
    this.votes = [];
    this.usedNonces.clear();
    this.profiles.clear();
    this.totalRefundsPaid = 0n;
    this.currentSlot = '1000';
  }

  public ingestEvent(event: EventDTO): { ingested: boolean; duplicate: boolean } {
    const dedupKey = `${event.signature}:${event.ixIndex}:${event.eventIndex}`;
    if (this.eventDedup.has(dedupKey)) {
      return { ingested: false, duplicate: true };
    }
    this.eventDedup.add(dedupKey);
    this.events.push(event);
    this.currentSlot = event.slot;

    const data = event.data as Record<string, unknown>;
    const nowSecs = event.blockTime ?? Math.floor(Date.now() / 1000);

    switch (event.name) {
      case 'ProductRegistered': {
        const productId = String(data.productId ?? '1');
        const p: ProductDTO = {
          address: `Prod${productId.padStart(40, '0')}`,
          productId,
          archetype: (data.archetype as any) ?? 'EverydaySaas',
          mode: (data.mode as any) ?? 'ProprietaryAttested',
          steward: String(data.steward ?? ''),
          enclaveSigner: null,
          enclaveAttestationPda: null,
          teeVerified: false,
          dataFlowAgreementHash: String(data.dataFlowAgreementHash ?? '00'.repeat(32)),
          agreementUri: String(data.agreementUri ?? ''),
          walkawayBundleUri: String(data.walkawayBundleUri ?? ''),
          pricePerPeriod: String(data.pricePerPeriod ?? '1000000'),
          periodSecs: String(data.periodSecs ?? '60'),
          graceSecs: String(data.graceSecs ?? '30'),
          launchDeadlineTs: String(data.launchDeadlineTs ?? '2000'),
          openSourcePledgeSubs: Number(data.openSourcePledgeSubs ?? 100),
          committedSubscriptions: 0,
          openBiddingEnabled: true,
          status: 'Pending',
          lastHeartbeatPeriod: '0',
          lastHeartbeatTs: '0',
          latestTraceRoot: '00'.repeat(32),
          opsReserveBalance: '0',
          contingencyReserveBalance: '0',
          health: 'pending',
          slot: event.slot,
        };
        p.health = deriveHealth(p, nowSecs);
        this.products.set(productId, p);
        break;
      }

      case 'ProductActivated': {
        const productId = String(data.productId ?? '1');
        const p = this.products.get(productId);
        if (p) {
          p.status = 'Active';
          p.health = deriveHealth(p, nowSecs);
          p.slot = event.slot;
        }
        break;
      }

      case 'Subscribed': {
        const productId = String(data.productId ?? '1');
        const agreementId = String(data.agreementId ?? '101');
        const p = this.products.get(productId);
        const fundedPeriods = Number(data.fundedPeriods ?? 1);
        const pricePerPeriod = p ? p.pricePerPeriod : '1000000';
        const periodSecs = p ? p.periodSecs : '60';
        const graceSecs = p ? p.graceSecs : '30';

        const totalPaid = BigInt(pricePerPeriod) * BigInt(fundedPeriods);
        const firstSplit = computePeriodSplit(BigInt(pricePerPeriod));
        const remainingEscrow = totalPaid - BigInt(pricePerPeriod);

        if (p) {
          p.committedSubscriptions += 1;
          p.opsReserveBalance = (BigInt(p.opsReserveBalance) + firstSplit.ops).toString();
          p.contingencyReserveBalance = (
            BigInt(p.contingencyReserveBalance) + firstSplit.contingency
          ).toString();
          p.slot = event.slot;
        }

        const ag: AgreementDTO = {
          address: `Agr${agreementId.padStart(41, '0')}`,
          agreementId,
          productId,
          mode: p ? p.mode : 'ProprietaryAttested',
          subscriber: String(data.subscriber ?? ''),
          refundTo: String(data.subscriber ?? ''),
          pricePerPeriod,
          periodSecs,
          graceSecs,
          startTs: String(nowSecs),
          startProductPeriod: '1',
          fundedPeriods,
          releasedPeriods: 1,
          escrowBalance: remainingEscrow.toString(),
          contingencyContributed: firstSplit.contingency.toString(),
          dataFlowAgreementHash: p ? p.dataFlowAgreementHash : '00'.repeat(32),
          refunded: false,
          nextReleaseDue: false,
          refundEligible: false,
          refundAmount: { escrow: '0', contingency: '0' },
          slot: event.slot,
        };
        this.agreements.set(agreementId, ag);
        break;
      }

      case 'HeartbeatRecorded': {
        const productId = String(data.productId ?? '1');
        const p = this.products.get(productId);
        if (p) {
          p.lastHeartbeatPeriod = String(data.period ?? '1');
          p.lastHeartbeatTs = String(data.timestamp ?? nowSecs);
          p.latestTraceRoot = String(data.traceRoot ?? '00'.repeat(32));
          p.health = deriveHealth(p, nowSecs);
          p.slot = event.slot;
        }
        break;
      }

      case 'PeriodReleased': {
        const agreementId = String(data.agreementId ?? '101');
        const productId = String(data.productId ?? '1');
        const ag = this.agreements.get(agreementId);
        const p = this.products.get(productId);

        if (ag && BigInt(ag.escrowBalance) >= BigInt(ag.pricePerPeriod)) {
          ag.escrowBalance = (
            BigInt(ag.escrowBalance) - BigInt(ag.pricePerPeriod)
          ).toString();
          ag.releasedPeriods += 1;
          ag.slot = event.slot;

          const split = computePeriodSplit(BigInt(ag.pricePerPeriod));
          ag.contingencyContributed = (
            BigInt(ag.contingencyContributed) + split.contingency
          ).toString();

          if (p) {
            p.opsReserveBalance = (BigInt(p.opsReserveBalance) + split.ops).toString();
            p.contingencyReserveBalance = (
              BigInt(p.contingencyReserveBalance) + split.contingency
            ).toString();
            p.slot = event.slot;
          }
        }
        break;
      }

      case 'ProductAbandoned': {
        const productId = String(data.productId ?? '1');
        const p = this.products.get(productId);
        if (p) {
          p.status = 'Abandoned';
          p.health = 'abandoned';
          p.slot = event.slot;
        }
        break;
      }

      case 'RefundClaimed': {
        const agreementId = String(data.agreementId ?? '101');
        const ag = this.agreements.get(agreementId);
        if (ag && !ag.refunded) {
          const escrowPaid = BigInt(String(data.escrowAmount ?? ag.escrowBalance));
          const contingencyPaid = BigInt(String(data.contingencyAmount ?? '0'));
          this.totalRefundsPaid += escrowPaid + contingencyPaid;

          ag.refunded = true;
          ag.escrowBalance = '0';
          ag.contingencyContributed = '0';
          ag.slot = event.slot;
        }
        break;
      }
    }

    return { ingested: true, duplicate: false };
  }

  public getProducts(nowSecs = Math.floor(Date.now() / 1000)): ProductDTO[] {
    return Array.from(this.products.values()).map((p) => ({
      ...p,
      health: deriveHealth(p, nowSecs),
    }));
  }

  public getProduct(idOrSlug: string, nowSecs = Math.floor(Date.now() / 1000)): ProductDTO | null {
    const p = this.products.get(idOrSlug);
    if (!p) return null;
    return { ...p, health: deriveHealth(p, nowSecs) };
  }

  public getAgreements(
    subscriber?: string,
    productId?: string,
    nowSecs = Math.floor(Date.now() / 1000)
  ): AgreementDTO[] {
    let list = Array.from(this.agreements.values());
    if (subscriber) {
      list = list.filter((a) => a.subscriber === subscriber);
    }
    if (productId) {
      list = list.filter((a) => a.productId === productId);
    }
    return list.map((a) => {
      const p = this.products.get(a.productId);
      const eligible = p ? isRefundEligible(p, a, nowSecs) : false;
      const refAmount = p ? computeRefund(p, a) : { escrow: '0', contingency: '0' };
      return {
        ...a,
        refundEligible: eligible,
        refundAmount: refAmount,
      };
    });
  }

  public getEvents(): EventDTO[] {
    return [...this.events];
  }

  public getMetricsOverview(nowSecs = Math.floor(Date.now() / 1000)): MetricsOverviewDTO {
    const prods = this.getProducts(nowSecs);
    const ags = this.getAgreements(undefined, undefined, nowSecs);

    let tvl = 0n;
    let ops = 0n;
    let contingency = 0n;
    let liveAgreements = 0;

    for (const p of prods) {
      ops += BigInt(p.opsReserveBalance);
      contingency += BigInt(p.contingencyReserveBalance);
    }

    for (const a of ags) {
      tvl += BigInt(a.escrowBalance);
      if (!a.refunded && BigInt(a.escrowBalance) > 0n) {
        liveAgreements++;
      }
    }

    const stewards = new Set(prods.map((p) => p.steward)).size;
    const activeProducts = prods.filter((p) => p.status === 'Active').length;
    const normalisedMrr = computeNormalisedMrr(ags);

    return {
      escrowTvl: tvl.toString(),
      opsReserves: ops.toString(),
      contingencyReserves: contingency.toString(),
      liveAgreements,
      products: prods.length,
      activeProducts,
      stewards,
      activations: activeProducts,
      refundsPaid: this.totalRefundsPaid.toString(),
      normalisedMrr,
      newAgreements7d: ags.length,
      asOfSlot: this.currentSlot,
    };
  }

  public recordVote(
    wallet: string,
    vote: VoteDTO
  ): { ok: true } | { ok: false; error: string } {
    if (this.usedNonces.has(vote.nonce)) {
      return { ok: false, error: 'Nonce already used' };
    }

    // Must have at least one live agreement
    const ags = this.getAgreements(wallet);
    const hasLive = ags.some((a) => !a.refunded && BigInt(a.escrowBalance) > 0n);
    if (!hasLive) {
      return { ok: false, error: 'Must hold at least one live agreement to vote' };
    }

    // Sum of points <= 3
    const sumPoints = vote.allocations.reduce((acc, a) => acc + a.points, 0);
    if (sumPoints > 3 || sumPoints < 1) {
      return { ok: false, error: 'Total allocated points must be between 1 and 3' };
    }

    this.usedNonces.add(vote.nonce);
    this.votes.push({ wallet, vote });
    return { ok: true };
  }

  public getVoteTally(round?: string): VoteTallyDTO[] {
    const tallies = new Map<string, { points: number; voters: Set<string> }>();

    for (const item of this.votes) {
      if (round && item.vote.round !== round) continue;
      for (const alloc of item.vote.allocations) {
        const key = `${item.vote.round}:${alloc.productId}:${alloc.topic}`;
        const existing = tallies.get(key) ?? { points: 0, voters: new Set<string>() };
        existing.points += alloc.points;
        existing.voters.add(item.wallet);
        tallies.set(key, existing);
      }
    }

    return Array.from(tallies.entries()).map(([k, v]) => {
      const [r, p, t] = k.split(':') as [string, string, string];
      return {
        round: r,
        productId: p,
        topic: t,
        points: v.points,
        voters: v.voters.size,
      };
    });
  }

  public setProfile(profile: ProfileDTO): void {
    this.profiles.set(profile.wallet, profile);
  }

  public getProfile(wallet: string): ProfileDTO | null {
    return this.profiles.get(wallet) ?? null;
  }
}

export const db = new MemoryStore();
