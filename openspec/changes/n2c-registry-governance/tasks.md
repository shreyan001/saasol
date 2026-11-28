# Tasks: N2c registry

Node: N2c. Tick a task only with `evidence: <command> @ <sha>`.

- [x] 1 Red: R-01..R-06 unit tests and the LiteSVM bridge test encoded from the spec (same pass as the logic, not strictly before it) - evidence: `cargo test -p sassol_registry` @ box c01aeb7+patch
- [x] 2 Green: logic.rs + 8 instructions - evidence: `cargo test -p sassol_registry` 6/6 @ box c01aeb7+patch
- [x] 3 Bridge: listing, 3 points, propose 39, vote, execute via CPI on the real .so - evidence: `REQUIRE_SO=1 cargo test --manifest-path tests/litesvm/Cargo.toml` @ box c01aeb7+patch
- [ ] 4 Steward succession proposals (Pandem S4-3) - evidence: @
- [ ] 5 WSL anchor build + devnet deploy - evidence: @
- [ ] 6 Vision re-check against N2c-registry/VISION.md - evidence: @
