# Tasks: Own the schema, migrations, RLS views and ingest idempotency

Node: N10

Tick a task only with `evidence: <command> @ <sha>` on the same line.

- [ ] 1 Migration 0001 from the tables lane L2 built - evidence: `node --test api/test/migrations.test.ts` @ 
- [ ] 2 RLS on all tables; public read-only views - evidence: `node --test api/test/rls.test.ts` @ 
- [ ] 3 Unique ingest index; duplicate-delivery fixture inserts once - evidence: `npm test -w @sassol/api` @ 
- [ ] 4 New tables per RP-001..RP-005 once accepted - evidence: `migrations test` @ 
- [ ] 5 Gate and evidence file - evidence: `docs/evidence/wave-N/N10.md` @ 
