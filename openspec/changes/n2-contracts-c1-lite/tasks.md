# Tasks: Build, fix and deploy sassol_escrow (C1-lite)

Node: N2

Tick a task only with `evidence: <command> @ <sha>` on the same line.

- [ ] 1 Build sassol_escrow for SBF with Anchor 1.2.2 - evidence: `anchor build` @ 
- [ ] 2 Fix claim_refund per ADR-0005 (test first) - evidence: `REQUIRE_SO=1 cargo test --manifest-path tests/litesvm/Cargo.toml` @ 
- [ ] 3 Add MAX_PERIODS = 12 and error PeriodsTooLarge (no layout or argument change) - evidence: `cargo test (periods 13 rejected)` @ 
- [ ] 4 LiteSVM loads target/deploy/sassol_escrow.so and fails when REQUIRE_SO=1 and it is missing - evidence: `REQUIRE_SO=1 cargo test ...` @ 
- [ ] 5 Run fixtures/lifecycle.v1.json steps; write fixtures/out/lifecycle.events.json - evidence: `cargo test lifecycle` @ 
- [ ] 6 Root scripts test, sync-idl, e2e:local steps 1-3 - evidence: `npm run sync-idl && git diff --exit-code idl/` @ 
- [ ] 7 Deploy to devnet with a throwaway key stored outside the repo; run the lifecycle; save signatures - evidence: `docs/E2E-DEVNET.md` @ 
- [ ] 8 Gate: anchor build; clippy -D warnings; litesvm; anchor test; secrets scan; consensus check; evidence file - evidence: `docs/evidence/wave-0/N2.md` @ 
