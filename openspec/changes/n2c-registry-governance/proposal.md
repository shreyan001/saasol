# Proposal: sassol_registry listings, 3-point voting, trust score, Waterfall Contingency Hub

Node: N2c. Replaces the M1 stub.

## Why
Ranking must come from proof, not upvotes, and fixes must be fundable from the 20% reserve by subscriber vote (Stillworks WaterfallContingencyHub.sol, Pandem registry).

## What changes
Instructions: `init_registry(round_secs)`, `create_listing(uri, replaceability_slots)`, `set_attested_scores(passport, sla, suspended)` (admin), `refresh_trust_score()` (anyone), `cast_points(round, points)`, `propose_fix(amount, issue_ref_hash, patch_proof_hash)`, `vote_fix(approve)`, `execute_fix()`.
Accounts: RegistryConfig, Listing, VoterRound, FixProposal, FixVote; governance PDA ["governance", product_id] signs escrow grants.
