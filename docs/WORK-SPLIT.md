# WORK-SPLIT.md — Parallel Agent Worktree Lanes (`kunchenguid/firstmate`)

> **Superseded for the sprint (28-11-2026 14:00 IST).** Lanes are now L1 to L3, at most 3 at once, and map to nodes: Lane C = L1 = N2 (`fm/l1-contracts`); Lane W = L3 = N3 and N4 (`fm/l3-web`); the api and indexer is L2 = N1 (`fm/l2-api`, owns `api/`, `packages/shared/src/schemas` and `logic`). Lane I (`docker/`, `agent/`) is N8 and N9, queued. Lane Q is the coordinator. The file ownership below still applies inside each lane. Rules: `openspec/STANDARD.md`, ADR-0006.

To prevent git merge conflicts when running 3–4 coding agents simultaneously via **First Mate (`kunchenguid/firstmate`)** in Antigravity CLI (`agy`), every worker lane owns an exclusive directory slice.

---

## Strict Lane Ownership Table

| Lane | Branch Prefix | Exclusive File Ownership | Forbidden Edits |
|---|---|---|---|
| **Lane C (Solana Programs & Codama)** | `fm/c-*` | `programs/**`, `Anchor.toml`, `Cargo.toml`, `packages/shared/src/generated/**`, `tests/litesvm/**` | Do NOT edit `web/`, `docker/`, or `agent/src/inference*` |
| **Lane I (Docker TEE Inference & x402)** | `fm/i-*` | `docker/**`, `agent/**` | Do NOT edit `programs/**` or `web/**` |
| **Lane W (Next.js + `@solana/kit` UI)** | `fm/w-*` | `web/**` | Do NOT edit `programs/**`, `docker/**`, or `agent/**` |
| **Lane Q (Surfpool, Devnet Deploy & Docs)** | `fm/q-*` | `scripts/**`, `tests/surfpool/**`, `reports/**`, `README.md` (Deployment Table) | Do NOT edit program logic or UI components directly; file issues/PR comments instead |

---

## Cross-Lane Contract Interface Rules

1. **Single Source of Truth for Types (`packages/shared`):**
   - `Lane C` owns IDL → Codama generation into `packages/shared/src/generated/`.
   - Until `Lane C` merges M2, `Lane I` and `Lane W` code against the normative schema frozen in `openspec/specs/escrow-core.md` and `packages/shared/src/constants.ts`.
   - Once `Lane C` merges M2 to `main`, First Mate rebases `Lane I` and `Lane W` worktrees onto `main` so they immediately pick up the real Codama client.
2. **Enclave HTTP / x402 API Contract (`agent` ↔ `web`):**
   - `GET /health` → `{ status, enclavePubkey, attestationPda, hardwareType, ccVerified, mode: "live" | "devnet-sim" }`
   - `GET /v1/attestation` → `{ quote, measurement, enclavePubkey, attestationPda, slot, expiresAt, verifierProgram }`
   - `POST /v1/confidential/chat` → Accepts `{ agreementId, subscriberPubkey, encryptedPrompt, nonce }` (or x402 `PAYMENT-SIGNATURE` header) → Returns `{ encryptedReply, receiptHash, signature, tokensUsed, costUsdcAtomic, settlementChannelId }`
3. **Commit & PR Discipline:**
   - Every PR MUST reference its Milestone (`M2`, `M3A`, `M3B`, etc.) and OpenSpec ID (`SPEC-ESCROW-001`).
   - Run verification commands before marking ready for Captain review.
