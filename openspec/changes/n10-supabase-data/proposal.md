# Own the schema, migrations, RLS views and ingest idempotency

Node: N10
Lane: none
Branch: fm/n10-data
RPs: RP-001, RP-002, RP-003, RP-004, RP-005
Status: queued (not started)

## Why
Part of the node plan in `stillworks-solana/docs/NODES.md`. Comms: `docs/coordination/nodes/N10/`.

## What changes
Own the schema, migrations, RLS views and ingest idempotency. Scope and gate: the node's `PROVIDES.md`.

## Impact
Contract impact: none for the frozen sprint interfaces; additive changes only through requirement patches. Specs: `openspec/specs/escrow-core.md` where it applies.
