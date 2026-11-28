# ADR-0004: A subscription has at most 12 periods

- **Status:** Accepted
- **Date:** 2026-11-28 13:45 IST
- **Source:** Pandem S1-3, applied 28-11-2026

## Context
SPEC v1.0 allowed 120; Pandem decided 12.

## Decision
`subscribe` rejects `periods > 12` with the appended error `PeriodsTooLarge`. Demo defaults from Pandem S1-3: 1 USDC, 5 minute period, 2 minute grace.

## Consequences
Fuzz tests use 1 to 12. Lane L1 applies it without changing account layout or instruction arguments.
