# Spec: registry
### Requirement: 3 points per round
#### Scenario: R-01
- GIVEN a subscribed user WHEN they spend 2 then 1 points THEN both succeed; WHEN they spend 1 more THEN PointsExceeded
- GIVEN a wallet without a live agreement THEN NotSubscribed
### Requirement: Trust score
#### Scenario: R-03
- 100/100/100/100 -> 10000 bps; uptime only -> 3500; unverified TEE halves the passport score
### Requirement: Fix proposal limits
#### Scenario: R-05
- GIVEN reserve 199 WHEN proposing 40 THEN ProposalTooLarge; 39 succeeds; a second proposal within 7 days fails with ProposalCooldown
### Requirement: Vote and execute
#### Scenario: R-06 (LiteSVM bridge)
- WHEN the same agreement votes twice THEN it fails
- WHEN execute is called before the 3 days end THEN VotingOpen
- WHEN it passed THEN escrow pays 39 to the recipient and the ContingencyVault drops 199 -> 160
