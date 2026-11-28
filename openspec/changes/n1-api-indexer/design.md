# Design: Fixture, generated schemas, shared logic, api and indexer

## Context
Node N1, lane L2. Standard: `openspec/STANDARD.md`. Integration chain: ADR-0001 and `docs/INTEGRATION-CONTRACT.md`.

## Decisions relied on
ADR-0001, ADR-0002, ADR-0003. Link each ADR as `openspec/adr/NNNN-*.md`.

## Interfaces
PROVIDES and REQUIRES of N1: `stillworks-solana/docs/coordination/nodes/N1/`. A change to an interface is a requirement patch, not an edit here.

## Risks
Time (the sprint is 2 hours), the Linux toolchain for L1, and a stale DTO stub in L3 until merge point M1.

## Test plan
Tier 1: the node's gate command. Tier 2: `npm run e2e:local` on `int/sprint`. Evidence committed with `tested-sha`.
