# Vision: N2b sassol_budget
<!-- vision: derived-draft 2026-11-28 from VISION.md, SPEC/escrow-core, ADR-0004/0005, Pandem answers; NOT author-approved. Lane agents run /vision in delta mode with this file as baseline and propose lines to Shreyan; they never approve. -->

`sassol_budget` exists so that the product keeps running on its own 30% operating share without anyone hand-holding the money.
It owns exactly one thing: the per-product ops wallet the agent key spends from.
## What it is for
It receives the 30% ops share swept from the escrow OpsVault.
The agent key pays hosting, storage and inference providers within 120% of the per-period allowance.
Each cost update moves the allowance by at most 15%.
The steward can take only surplus above two periods of allowance, and only after a public 7-day review lock.
Every draw emits a receipt hash so earnings and costs are auditable (RP-002).
## What it refuses to become
It is not the steward's salary; the steward's 47.5% is paid by escrow.
It never lets the agent drain more than the burst cap in one period.
It never releases surplus before the review lock ends.
It does not hold refund money; refunds stay in escrow.
## Acceptance policy
A change aligns when it makes spending more bounded, more auditable or more automatic.
A change should be resisted when it adds an unbounded draw, shortens the review lock without a decision, or mixes ops money with refund money.
