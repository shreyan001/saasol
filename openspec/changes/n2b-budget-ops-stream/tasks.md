# Tasks: N2b budget

Node: N2b. Tick a task only with `evidence: <command> @ <sha>`.

- [x] 1 Red: B-01..B-04 unit tests and the LiteSVM bridge test encoded from the spec (same pass as the logic, not strictly before it) - evidence: `cargo test -p sassol_budget` @ box c01aeb7+patch
- [x] 2 Green: logic.rs + 6 instructions - evidence: `cargo test -p sassol_budget` 4/4 @ box c01aeb7+patch
- [x] 3 Bridge: sweep + draw + burst cap on the real .so - evidence: `REQUIRE_SO=1 cargo test --manifest-path tests/litesvm/Cargo.toml` (litesvm_bridge_budget_and_registry) @ box c01aeb7+patch
- [ ] 4 LiteSVM: excess request -> 7-day lock -> release - evidence: @
- [ ] 5 WSL anchor build + devnet deploy - evidence: @
- [ ] 6 Vision re-check against N2b-budget/VISION.md - evidence: @
