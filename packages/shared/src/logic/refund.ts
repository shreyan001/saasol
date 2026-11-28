import { deriveHealth, type HealthCheckableProduct } from './health.js';

export interface RefundCheckableAgreement {
  refunded: boolean;
  escrowBalance: string;
  contingencyContributed: string;
}

export function isRefundEligible(
  product: HealthCheckableProduct,
  agreement: RefundCheckableAgreement,
  nowSecs: number
): boolean {
  if (agreement.refunded) {
    return false;
  }
  if (BigInt(agreement.escrowBalance) <= 0n) {
    return false;
  }

  if (product.status === 'Abandoned') {
    return true;
  }

  const launchDeadline = Number(product.launchDeadlineTs);
  if (product.status === 'Pending' && nowSecs > launchDeadline) {
    return true;
  }

  if (product.status === 'Active' && deriveHealth(product, nowSecs) === 'missed') {
    return true;
  }

  return false;
}

export function computeRefund(
  product: HealthCheckableProduct,
  agreement: RefundCheckableAgreement
): { escrow: string; contingency: string } {
  const escrow = agreement.escrowBalance;

  // ADR-0005 & SPEC §1.4:
  // If product Abandoned or missed launch deadline before launch: 100% contingency refunded.
  // If active product missed heartbeat: contingency stays in reserve for Waterfall contingency fixes.
  const isPrelaunchMiss = product.status === 'Pending';
  const isAbandoned = product.status === 'Abandoned';

  const contingency =
    isAbandoned || isPrelaunchMiss ? agreement.contingencyContributed : '0';

  return { escrow, contingency };
}
