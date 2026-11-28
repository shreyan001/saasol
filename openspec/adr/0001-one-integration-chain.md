# ADR-0001: One generated chain from program to pixel

- **Status:** Accepted
- **Date:** 2026-11-28 13:45 IST
- **Source:** shreyan 28-11-2026 13:45

## Context
The first build failed on calibration: program, client, agent and web were each right but never checked against each other.

## Decision
IDL -> Codama -> zod DTOs and Drizzle (generated) -> api `/v1` -> `web/lib/api.ts`; one fixture `fixtures/lifecycle.v1.json`; one gate `npm run e2e:local`; no lane merges without passing it.

## Consequences
Logic (health, refund, split, MRR) exists once in `@sassol/shared/logic`. Hand-copied types are a defect. See `docs/INTEGRATION-CONTRACT.md`.
