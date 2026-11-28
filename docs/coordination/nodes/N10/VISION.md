# Vision: N10 supabase-data
<!-- vision: derived-draft 2026-11-28 from VISION.md, INTEGRATION-CONTRACT; NOT author-approved. Lane agents run /vision in delta mode with this file as baseline and propose lines to Shreyan; they never approve. -->

`N10 supabase-data` exists so that historical on-chain events, metrics, and listing data are queryable with high performance and strong isolation.
It owns exactly one thing: SQL migrations, tables, and public read-only views with RLS.
## What it is for
It defines relational tables for products, agreements, events, and metrics.
It enforces unique constraints on (signature, ix_index, event_index) to prevent duplicate ingest.
It provides read-only public views with Row Level Security (RLS) for public dashboards.
## What it refuses to become
It is not a mutable source of truth: truth is on-chain Solana state; the database is a pure materialized index.
It never stores real secrets, private keys, or unhashed sensitive user payloads.
## Acceptance policy
A change aligns when it improves query indexing, guarantees idempotency, or tightens access control.
A change should be resisted when it stores mutable state not rooted in on-chain events.
