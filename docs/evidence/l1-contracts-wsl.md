# Gate Evidence: L1 Contracts (N2a, N2b, N2c)

tested-sha: b1e4fc2

## 1. anchor build
Toolchain: rustc 1.100.0, anchor-cli 1.2.2 (crates anchor-lang 1.2.1), agave/solana-cli 4.1.2, cargo-build-sbf 4.1.0 (platform-tools v1.54)
Status: OK, 3 .so generated, 0 stack-frame warnings.
Artifacts:
- target/deploy/sassol_escrow.so
- target/deploy/sassol_budget.so
- target/deploy/sassol_registry.so
- target/idl/sassol_escrow.json -> idl/sassol_escrow.json
- target/idl/sassol_budget.json -> idl/sassol_budget.json
- target/idl/sassol_registry.json -> idl/sassol_registry.json

## 2. cargo clippy --workspace --all-targets -- -D warnings
Status: 0 warnings, OK.

## 3. cargo test --workspace
Status: OK, 27/27 passed.
- sassol_budget: 4 passed
  - b01_burst_cap_is_120_percent
  - b02_period_roll_resets_drawn
  - b03_dampener_clamps_to_15_percent
  - b04_excess_keeps_two_periods_reserve
- sassol_escrow: 17 passed
  - t01_initialize_config_validation_and_pda
  - t02_register_and_activate_product
  - t03_subscribe_validation_and_snapshots
  - t04_heartbeat_and_cc_attestation_verification
  - t05_release_period_blocked_without_heartbeat
  - t06_release_period_atomic_four_way_zero_dust_split
  - t07_declare_abandoned_irreversible_killswitch
  - t08_claim_refund_killswitch_and_double_refund_guard
  - t09_claim_refund_missed_launch_deadline_and_missed_heartbeat
  - t10_claim_refund_premature_rejected
  - t11_token_2022_and_spl_token_interface_compatibility
  - t12_open_source_pledge_counter_and_event
  - t25_subscribe_max_periods_12
  - t26_missed_heartbeat_refunds_escrow_only
  - t27_abandoned_refunds_escrow_and_contingency
  - t28_contingency_grant_cap_and_lock
  - t29_refund_capped_by_reserve_after_grants
- sassol_registry: 6 passed
  - r01_three_points_per_round
  - r02_live_subscription
  - r03_trust_score_weights
  - r04_uptime_from_heartbeat
  - r05_fix_proposal_cooldown_and_cap
  - r06_quorum_and_majority

## 4. REQUIRE_SO=1 cargo test --manifest-path tests/litesvm/Cargo.toml
Status: OK, 2 passed.
- litesvm_bridge_budget_and_registry
- litesvm_t01_to_t12_full_suite

## 5. Secrets scan
Status: Clean. No tracked keypair files, no private keys.
