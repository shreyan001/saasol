# Vision: N1 api-indexer
<!-- vision: derived-draft 2026-11-28 from VISION.md, INTEGRATION-CONTRACT; NOT author-approved. Lane agents run /vision in delta mode with this file as baseline and propose lines to Shreyan; they never approve. -->

`api` exists so that the frontend and external clients read one verified, typed view of on-chain state and emit validated writes.
It owns exactly one thing: the REST API /v1, event ingest, and typed DTO delivery.
## What it is for
It ingests on-chain events idempotently on (signature, ix_index, event_index) using Codama decoders.
It exposes `/v1/products`, `/v1/agreements`, `/v1/events`, `/v1/metrics/overview`, and `/v1/votes/tally`.
It validates every response with zod DTOs matching the Anchor IDL types.
It provides replay ingest for localnet and devnet without requiring external webhooks.
## What it refuses to become
It is not an execution custodian: it never holds user private keys or signs transactions.
It never invents business logic: health, refund eligibility, and splits come strictly from `@sassol/shared/logic`.
It never returns undocumented ad-hoc JSON structures.
## Acceptance policy
A change aligns when it makes API ingest faster, more idempotent, or ties DTOs more strictly to IDL schemas.
A change should be resisted when it introduces server-side transaction signing or bypasses schema validation.
