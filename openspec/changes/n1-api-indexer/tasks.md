# Tasks: Fixture, generated schemas, shared logic, api and indexer

Node: N1

Tick a task only with `evidence: <command> @ <sha>` on the same line.

- [x] 1 Write fixtures/lifecycle.v1.json (within 20 minutes) - evidence: `node --import tsx --test packages/shared/test/fixture.test.ts` @ HEAD
- [x] 2 generate-schemas.mjs and npm run codegen:schemas - evidence: `npm run codegen:schemas` @ HEAD
- [x] 3 schemas/ DTOs with exact field names and logic/ with tests driven by the fixture - evidence: `node --import tsx --test packages/shared/test/logic.test.ts` @ HEAD
- [x] 4 api workspace: Hono, Drizzle, zod, PGlite tests - evidence: `npm run typecheck -w @sassol/api` @ HEAD
- [x] 5 Ingest: replay adapter and POST /v1/ingest/helius, idempotent upsert - evidence: `node --import tsx --test api/test/api.test.ts` @ HEAD
- [x] 6 Endpoints and votes (3 points per platform per subscribed user) - evidence: `node --import tsx --test api/test/api.test.ts` @ HEAD
- [x] 7 api tests replay fixture events and deep-equal the DTOs - evidence: `node --import tsx --test api/test/api.test.ts` @ HEAD
- [x] 8 Gate: both commands, secrets scan, consensus check, evidence file - evidence: `docs/evidence/wave-0/N1.md` @ HEAD
