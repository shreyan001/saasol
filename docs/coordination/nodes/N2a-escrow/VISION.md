# Vision: N2a sassol_escrow
<!-- vision: derived-draft 2026-11-28 from VISION.md, SPEC/escrow-core, ADR-0004/0005, Pandem answers; NOT author-approved. Lane agents run /vision in delta mode with this file as baseline and propose lines to Shreyan; they never approve. -->

`sassol_escrow` exists so that a subscriber's money is released only for service that was actually delivered.
It owns exactly one thing: the per-agreement escrow, the per-period 47.5/30/20/2.5 split and the refund rules.
## What it is for
A subscriber prepays up to 12 periods into a vault that no person controls.
Each period is released only after the agent key posted that period's heartbeat.
Release and refund are permissionless cranks, so no operator can block them.
A missed heartbeat refunds the unreleased escrow, and the contingency share stays in the reserve.
Abandonment or a missed launch deadline refunds the unreleased escrow and the subscriber's contingency share.
It pays the ops share to sassol_budget and approved grants to registry-chosen recipients, and nothing else.
## What it refuses to become
It is not a treasury that a steward or admin can withdraw from at will.
It never changes a stored account layout or an instruction argument during a sprint freeze.
It never pays a contingency grant once a product is Abandoned.
It never leaves rounding dust in a split or a refund.
## Acceptance policy
A change aligns when it makes a payout depend on more proof of delivery, makes a refund path simpler, or adds a test for a money path.
A change should be resisted when it adds a privileged withdrawal, weakens a refund, or touches a frozen layout.
