# Design
- Trust score S = 35*L + 35*P + 15*R + 15*E (bps, 0-10000). L = 100 if Active and last heartbeat within period+grace, 50 if Active but late, else 0. P = attested passport score, halved if `tee_verified` is false (Pandem "TEE 2x"). R = 25 per open stack slot (max 4). E = attested SLA score.
- 3 points per platform per subscribed user per round: VoterRound PDA [round, voter]; any live agreement proves subscription.
- Fix proposals: 1 per product per 7 days, amount <= 20% of reserve, 3-day vote, one vote per live agreement on that product, pass = turnout >= 50% of `committed_subscriptions` at proposal time and yes > no. Execution CPIs escrow `release_contingency_grant`.
