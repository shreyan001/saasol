# ADR-0006: One node-id scheme and at most three lanes

- **Status:** Accepted
- **Date:** 2026-11-28 14:00 IST
- **Source:** shreyan 28-11-2026 13:45 and 13:55

## Context
Ids drifted across docs (Lane C/I/W/Q, M1..M3B, C1..C3).

## Decision
Nodes N1..N10 and N6a..N6f; lanes L1..L3 map to nodes (L1 = N2, L2 = N1, L3 = N3 and N4); requirement patches RP-NNN; waves. At most 3 lanes at once, one agy agent each.

## Consequences
`docs/WORK-SPLIT.md` carries the mapping. Replaces "one task at a time".
