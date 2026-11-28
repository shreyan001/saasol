# Spec: budget
### Requirement: Burst cap
#### Scenario: B-01
- GIVEN allowance 200 WHEN the agent draws 240 in one period THEN it succeeds; WHEN it draws 1 more THEN BurstCapExceeded
### Requirement: Period roll
#### Scenario: B-02
- WHEN a period has passed THEN drawn_this_period resets to 0 at the current period boundary
### Requirement: Dampener
#### Scenario: B-03
- GIVEN allowance 1,000,000 WHEN the agent asks for 2,000,000 THEN 1,150,000 is applied
### Requirement: Surplus with review lock
#### Scenario: B-04
- GIVEN vault 5,000,000 and allowance 1,000,000 THEN at most 3,000,000 is surplus; release only after 7 days
### Requirement: Sweep from escrow
#### Scenario: B-05 (LiteSVM bridge)
- WHEN escrow sweeps 299 THEN the budget vault holds 299 and the agent can draw within the cap
