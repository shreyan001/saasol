# Vision: N2c sassol_registry
<!-- vision: derived-draft 2026-11-28 from VISION.md, SPEC/escrow-core, ADR-0004/0005, Pandem answers; NOT author-approved. Lane agents run /vision in delta mode with this file as baseline and propose lines to Shreyan; they never approve. -->

`sassol_registry` exists so that people find trustworthy products by proof, and the community can pay for fixes from the reserve.
It owns exactly one thing: listings, the trust score, the 3-point voting round and the Waterfall Contingency Hub.
## What it is for
A steward lists a product that already exists in escrow.
The trust score is 0.35 uptime, 0.35 privacy passport, 0.15 replaceability and 0.15 SLA, from on-chain state where it exists.
Each subscribed user gets 3 points per platform per round, split across listings.
Anyone may propose a paid fix, at most one per product per week and at most 20% of the contingency reserve.
Subscribers with a live agreement vote for 3 days, and a passed vote pays the proposer through escrow.
## What it refuses to become
It is not a paid placement or an upvote board where non-subscribers count.
It never moves money itself; escrow pays, and only when the registry governance address signs.
It never accepts a fix proposal for an Abandoned product.
## Acceptance policy
A change aligns when it ties ranking or votes more tightly to paid, live subscriptions and on-chain proof.
A change should be resisted when it lets a wallet without a live agreement vote, raises the 20% cap or the weekly limit without a decision, or adds admin-only payouts.
