# Proposal: escrow I-6 refund fix, MAX_PERIODS 12, budget/registry bridge

Node: N2a (sassol_escrow). ADRs: ADR-0004 (max periods), ADR-0005 (contingency refund).

## Why
- The C1 code refunded contingency on a missed heartbeat; ADR-0005 limits it to Abandoned or a missed launch deadline.
- `subscribe` had no period cap; Pandem S1-3 and ADR-0004 set 12.
- The OpsVault and ContingencyVault had no way out except refunds, so budget and registry could not work.
- `release_period` overflowed the SBF 4 KB stack frame by 512 bytes (build warning).

## What changes
- `claim_refund`: contingency refunded only when `contingency_refundable` (Abandoned, or PreLaunch past `launch_deadline_ts`); capped at the reserve balance.
- `subscribe`: rejects `periods > 12` with appended error `PeriodsTooLarge`.
- Additive instruction `sweep_ops_to_budget` (permissionless): OpsVault -> budget vault PDA of sassol_budget.
- Additive instruction `release_contingency_grant(amount)`: only the sassol_registry governance PDA may sign; max 20% of the reserve; blocked once Abandoned.
- `ReleasePeriod` token accounts boxed (heap) to fix the stack overflow.
- Test harness: fresh blockhash per tx, `REQUIRE_SO=1` fails when the .so is missing, token-2022 feature for litesvm-token.

## Not changed
No stored account layout and no existing instruction argument changed (sprint freeze). Errors are appended at the end.
