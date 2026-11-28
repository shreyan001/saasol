# Design

- `contingency_refundable(product, now)` is a pure function used by `compute_refund_amounts`; heartbeat-missed refunds return escrow only and leave `agreement.contingency_contributed` untouched (it stays recorded, the tokens stay in the vault).
- Peer program IDs live in `constants.rs` (`BUDGET_PROGRAM_ID`, `REGISTRY_PROGRAM_ID`). After `anchor keys sync`, update them to the new budget/registry IDs before building.
- Budget vault address = PDA(["budget_vault", product_id_le], BUDGET_PROGRAM_ID). Governance address = PDA(["governance", product_id_le], REGISTRY_PROGRAM_ID).
- Grants reduce `contingency_reserve_balance`; refunds are therefore capped at the remaining reserve (first come, first served). Pro-rata is an open question.
