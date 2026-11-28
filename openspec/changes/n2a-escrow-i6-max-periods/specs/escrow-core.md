# Delta: escrow-core

## MODIFIED Requirements
### Requirement: Refund rule (I-6)
Contingency SHALL be refunded only when the product is Abandoned or missed its launch deadline.
#### Scenario: T-26 missed heartbeat
- GIVEN an Active product, one released period, and period 2's heartbeat missed past grace
- WHEN anyone calls claim_refund
- THEN the subscriber receives the unreleased escrow only, and the ContingencyVault balance is unchanged
#### Scenario: T-27 abandoned
- GIVEN a product declared Abandoned
- WHEN anyone calls claim_refund
- THEN the subscriber receives the unreleased escrow plus their contingency share

### Requirement: MAX_PERIODS (T-03 amended)
#### Scenario: T-25
- WHEN subscribe is called with 12 periods THEN it succeeds
- WHEN subscribe is called with 13 periods THEN it fails with PeriodsTooLarge

## ADDED Requirements
### Requirement: Ops sweep
#### Scenario: sweep to budget
- WHEN anyone calls sweep_ops_to_budget with the product's budget vault THEN the ops reserve moves there and `ops_reserve_balance` becomes 0
- WHEN the destination is any other account THEN it fails with InvalidBudgetVault
### Requirement: Contingency grant
#### Scenario: registry-signed grant
- WHEN the registry governance PDA signs for <= 20% of the reserve THEN the recipient is paid
- WHEN any other signer calls THEN it fails with InvalidGovernanceAuthority
- WHEN the amount is over 20% THEN GrantTooLarge; WHEN the product is Abandoned THEN ContingencyLocked
