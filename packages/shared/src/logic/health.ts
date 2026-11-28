import type { HealthStatus } from '../schemas/dtos.js';

export interface HealthCheckableProduct {
  status: string;
  launchDeadlineTs: string | number;
  lastHeartbeatTs: string | number;
  periodSecs: string | number;
  graceSecs: string | number;
}

export function deriveHealth(
  product: HealthCheckableProduct,
  nowSecs: number
): HealthStatus {
  if (product.status === 'Abandoned') {
    return 'abandoned';
  }

  const launchDeadline = Number(product.launchDeadlineTs);
  if (product.status === 'Pending') {
    return nowSecs > launchDeadline ? 'missed' : 'pending';
  }

  // Active status
  const lastHeartbeat = Number(product.lastHeartbeatTs);
  const period = Number(product.periodSecs);
  const grace = Number(product.graceSecs);

  if (lastHeartbeat === 0) {
    return nowSecs > launchDeadline ? 'missed' : 'prelaunch';
  }

  if (nowSecs <= lastHeartbeat + period) {
    return 'live';
  }

  if (nowSecs <= lastHeartbeat + period + grace) {
    return 'grace';
  }

  return 'missed';
}
