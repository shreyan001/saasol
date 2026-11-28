export interface MrrAgreement {
  refunded: boolean;
  escrowBalance: string;
  pricePerPeriod: string;
  periodSecs: string;
}

const SECONDS_PER_MONTH = 2_592_000n; // 30 days * 86,400

export function computeNormalisedMrr(agreements: MrrAgreement[]): string {
  let total = 0n;

  for (const ag of agreements) {
    if (ag.refunded || BigInt(ag.escrowBalance) <= 0n) {
      continue;
    }
    const period = BigInt(ag.periodSecs);
    if (period <= 0n) continue;

    const price = BigInt(ag.pricePerPeriod);
    const mrr = (price * SECONDS_PER_MONTH) / period;
    total += mrr;
  }

  return total.toString();
}
