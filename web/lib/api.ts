import {
  ProductDTOSchema,
  AgreementDTOSchema,
  EventDTOSchema,
  MetricsOverviewDTOSchema,
  VoteTallyDTOSchema,
  type ProductDTO,
  type AgreementDTO,
  type EventDTO,
  type MetricsOverviewDTO,
  type VoteDTO,
  type VoteTallyDTO,
  type ProfileDTO,
} from '@sassol/shared';
import { z } from 'zod';

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://127.0.0.1:8788';

export async function fetchProducts(): Promise<ProductDTO[]> {
  const res = await fetch(`${API_BASE}/v1/products`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`API error ${res.status}: ${await res.text()}`);
  const data = await res.json();
  return z.array(ProductDTOSchema).parse(data);
}

export async function fetchProduct(idOrSlug: string): Promise<ProductDTO> {
  const res = await fetch(`${API_BASE}/v1/products/${idOrSlug}`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`Product not found (${res.status})`);
  const data = await res.json();
  return ProductDTOSchema.parse(data);
}

export async function fetchAgreements(
  subscriber?: string,
  productId?: string
): Promise<AgreementDTO[]> {
  const params = new URLSearchParams();
  if (subscriber) params.set('subscriber', subscriber);
  if (productId) params.set('productId', productId);

  const res = await fetch(`${API_BASE}/v1/agreements?${params.toString()}`, {
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`Failed to fetch agreements (${res.status})`);
  const data = await res.json();
  return z.array(AgreementDTOSchema).parse(data);
}

export async function fetchMetricsOverview(): Promise<MetricsOverviewDTO> {
  const res = await fetch(`${API_BASE}/v1/metrics/overview`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`Failed to fetch metrics (${res.status})`);
  const data = await res.json();
  return MetricsOverviewDTOSchema.parse(data);
}

export async function fetchEvents(): Promise<EventDTO[]> {
  const res = await fetch(`${API_BASE}/v1/events`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`Failed to fetch events (${res.status})`);
  const data = await res.json();
  return z.array(EventDTOSchema).parse(data);
}

export async function fetchVoteTally(round?: string): Promise<VoteTallyDTO[]> {
  const url = round
    ? `${API_BASE}/v1/votes/tally?round=${encodeURIComponent(round)}`
    : `${API_BASE}/v1/votes/tally`;
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) throw new Error(`Failed to fetch vote tally (${res.status})`);
  const data = await res.json();
  return z.array(VoteTallyDTOSchema).parse(data);
}

export async function submitVote(wallet: string, vote: VoteDTO): Promise<{ ok: boolean }> {
  const res = await fetch(`${API_BASE}/v1/votes`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ wallet, vote }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ message: res.statusText }));
    throw new Error(err.message || 'Vote failed');
  }
  return res.json();
}

export async function submitProfile(profile: ProfileDTO): Promise<{ ok: boolean }> {
  const res = await fetch(`${API_BASE}/v1/profile`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(profile),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ message: res.statusText }));
    throw new Error(err.message || 'Profile submit failed');
  }
  return res.json();
}
