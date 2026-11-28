# ADR-0002: Backend is Supabase Postgres plus a Helius webhook

- **Status:** Accepted
- **Date:** 2026-11-28 13:45 IST
- **Source:** shreyan 28-11-2026 13:45

## Context
The pages need history (metrics, votes, leaderboard). Helius free plan covers webhooks; LaserStream gRPC is paid only.

## Decision
Supabase Postgres (PGlite in tests) fed by a Helius webhook at `POST /v1/ingest/helius`, idempotent on (signature, ix_index, event_index), with an RPC replay adapter for localnet. The chain stays the truth; the DB is a rebuildable cache.

## Consequences
Secrets (database URL, webhook secret) live in the host environment only. Swapping the ingest to LaserStream later does not change `/v1`.
