# Proposal: sassol_budget ops stream (30% OpsVault)

Node: N2b. Replaces the M1 stub.

## Why
The 30% ops share must pay hosting and inference automatically, bounded, and auditable, as in Pandem `contracts/budget`.

## What changes
Instructions: `init_budget(allowance_per_period)` (steward), `draw(amount, receipt_hash)` (agent key), `update_cost(requested)` (agent key, +/-15% dampener), `request_excess_withdrawal(amount)` (steward, 7-day lock), `release_review_funds()` (anyone after the lock), `cancel_excess_withdrawal()` (steward).
Accounts: `Budget` PDA ["budget", product_id], vault token account PDA ["budget_vault", product_id] owned by the Budget PDA.
Funding: escrow `sweep_ops_to_budget`, or any plain token transfer to the vault.
