# Tasks: Wire steward onboarding (06) to register_product then activate_product

Node: N3

Tick a task only with `evidence: <command> @ <sha>` on the same line.

- [ ] 1 /developer/onboarding sends register_product then activate_product via Codama - evidence: `node --test web/test/*.test.ts` @ 
- [ ] 2 Manifest hash test (canonical JSON to SHA-256) - evidence: `node --test web/test/manifest.test.ts` @ 
- [ ] 3 Gate: typecheck, build, tests, secrets scan, consensus check, evidence file - evidence: `docs/evidence/wave-0/N3.md` @ 
