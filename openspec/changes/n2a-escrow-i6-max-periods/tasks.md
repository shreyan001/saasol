# Tasks: N2a escrow

Node: N2a. Tick a task only with `evidence: <command> @ <sha>` on the same line. Box ticks below are from the verification run on Engineering Lead's Linux box (28-11-2026 ~14:45 IST, tree = c01aeb7 + contracts.patch); agy re-runs them in WSL and adds the branch SHA.

- [x] 1 Red: spec scenarios T-25..T-29 encoded as unit tests + LiteSVM T-25/T-26; against c01aeb7 they fail (no PeriodsTooLarge; contingency refunded on missed heartbeat). Note: written in the same pass as the fix, not strictly before it - evidence: `cargo test -p sassol_escrow` @ box c01aeb7+patch
- [x] 2 Green: I-6 fix, MAX_PERIODS 12, PeriodsTooLarge - evidence: `cargo test -p sassol_escrow` 17/17 @ box c01aeb7+patch
- [x] 3 Green: sweep_ops_to_budget + release_contingency_grant - evidence: `REQUIRE_SO=1 cargo test --manifest-path tests/litesvm/Cargo.toml` 2/2 @ box c01aeb7+patch
- [x] 4 Fix SBF stack overflow in ReleasePeriod - evidence: `anchor build` no frame warning @ box c01aeb7+patch
- [x] 5 Clippy clean - evidence: `cargo clippy --workspace --all-targets -- -D warnings` @ box c01aeb7+patch
- [ ] 6 WSL: anchor build + LiteSVM REQUIRE_SO=1 + anchor test - evidence: @
- [ ] 7 Devnet deploy + lifecycle signatures in docs/E2E-DEVNET.md - evidence: @
- [ ] 8 Vision re-check against docs/coordination/nodes/N2a-escrow/VISION.md before merge request - evidence: @
