# ADR-0007: Routes follow shreyan's map

- **Status:** Accepted
- **Date:** 2026-11-28 13:55 IST
- **Source:** shreyan 28-11-2026 13:55; `stillworks-solana/docs/pages/README.md`

## Context
The old routes (`/catalog`, `/p/[id]`, `/me`, `/steward`, `/governance`) are superseded.

## Decision
`/`, `/listings` (alias `/app`), `/listings/<slug>`, `/listings/<slug>/vote`, `/user/onboarding`, `/user/dashboard`, `/developer/onboarding`, `/developer/dashboard`, `/data`, `/docs`. Component logic must not depend on the URL.

## Consequences
`/developer/dashboard/agent` and `/listings/<slug>/trail` are proposed, not decided.
