# Tasks: Wire subscribe (04) and dashboard (05) to real transactions

Node: N4

Tick a task only with `evidence: <command> @ <sha>` on the same line.

- [ ] 1 web/lib/chain.ts, send-tx.ts, api.ts (DTO stub until M1) - evidence: `npm run typecheck -w @sassol/web` @ 
- [ ] 2 Subscribe panel on /listings/<slug> sends subscribe via Codama - evidence: `node --test web/test/*.test.ts` @ 
- [ ] 3 /user/dashboard sends release_period and claim_refund; close_agreement hidden - evidence: `node --test web/test/*.test.ts` @ 
- [ ] 4 Smoke test: every page loader parses its DTO (mocked fetch) - evidence: `node --test web/test/smoke.test.ts` @ 
- [ ] 5 No @solana/web3.js or wallet-adapter imports - evidence: `git grep check` @ 
- [ ] 6 Gate: typecheck, build, tests, secrets scan, consensus check, evidence file - evidence: `docs/evidence/wave-0/N4.md` @ 
