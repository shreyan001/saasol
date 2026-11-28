# ADR-0005: Contingency is refunded only on Abandoned or a missed launch deadline

- **Status:** Accepted (implementation in lane L1)
- **Date:** 2026-11-28 13:45 IST
- **Source:** Pandem S1-5 and SPEC I-6; found by Engineering Lead 28-11-2026

## Context
`claim_refund` also returned contingency after a missed heartbeat, which contradicts the Pandem rule and SPEC I-6.

## Decision
Escrow for unreleased periods is refundable in every refund case; the contingency share is refunded only when the product is Abandoned (killswitch) or missed its launch deadline. A missed heartbeat alone returns escrow only.

## Consequences
`openspec/specs/escrow-core.md` T-09 is amended in the same commit as this ADR. L1 fixes the program and the test.
