# MILESTONES.md — Parallel-Agent Execution Plan (48-Hour Dev3Pack Sprint)

> **Routes updated 28-11-2026 (shreyan, ADR-0007):** `/catalog` is now `/listings` (alias `/app`); `/p/[id]` is `/listings/<slug>`; `/me` is `/user/dashboard`; `/steward` is `/developer/dashboard` (onboarding `/developer/onboarding`); `/agent` is `/developer/dashboard/agent` (proposed); `/governance` is `/listings/<slug>/vote`; new `/data` and `/docs`. Voting is 3 points per platform per subscribed user. At most 12 periods per subscription. Any route named below is the old one.
>
> **Also:** the `sassol_budget` parameters named below (burst cap, cost dampener, 7-day review lock) are Stage 2 and undecided; do not build them yet. Lane names C/I/W/Q are mapped in `docs/WORK-SPLIT.md`.

Structured for **Antigravity CLI (`agy`) + `kunchenguid/firstmate` + `Fission-AI/openspec` + TDD**.

---

## Dependency Graph & Parallel Fan-Out

```text
   [M1: Scaffold & Toolchain]  (Sequential — ~1.5h)
                |
        ⛔ [DP-1 Gate]  (Captain confirms Devnet mint, demo period length, TEE key, UI tokens)
                |
    +-----------+---------------+---------------+
    |                           |               |
    v                           v               v
[Lane C: M2]               [Lane I: M3A]    [Lane W: M3B]      <-- RUN IN PARALLEL (Isolated Worktrees!)
Rust Programs              Docker TEE +     Next.js 16 +
(sassol_escrow +           CC Sidecar +     @solana/kit UI
LiteSVM TDD +              x402/Channels    (Minimalist UX)
Codama TS Client)
    |                           |               |
    +-------------+-------------+---------------+
                  |
                  v
    [Lane Q: M4 — Devnet Deploy & Full E2E Lifecycle Verification]
                  |
        +---------+---------+
        |                   |
        v                   v
[Lane C+I: M5A]        [Lane W+Q: M5B]                         <-- RUN IN PARALLEL
sassol_budget +        Governance UI +
sassol_registry +      Live Payment Channel Metering +
Payment Channels       Public Repo Flip + <3m Demo Video
```

---

## Milestone Definitions & TDD Exit Gates

### M0 — Baseline Handoff Pack (**DONE**)
- Repo `shreyan001/saasol` initialized with `AGENTS.md`, `VISION.md`, `FIRSTMATE_PROMPT.md`, `docs/*`, `context/RESOURCES-AND-SKILLS.md`, `openspec/specs/escrow-core.md`, and `docker/` scaffold.

### M1 — Monorepo Scaffold & Toolchain Verification (`fm/m1-scaffold`)
- **Owner:** Lead Worker (sequential prerequisite)
- **Deliverables:**
  - Anchor 1.2.x workspace (`Anchor.toml`, `Cargo.toml`, `programs/sassol_escrow`, `programs/sassol_budget`, `programs/sassol_registry`).
  - TypeScript workspaces (`package.json`, `packages/shared`, `agent`, `web`) pinned to `@solana/kit`, `@solana/react`, `@solana/kit-plugin-wallet`, Codama, Next.js 16, Tailwind v4.
  - `.env.example` & `.gitignore` protecting all keypairs and secrets.
- **Exit Gate:** `cargo check` succeeds, `npm run typecheck` returns 0 errors, `docker build ./docker/inference-enclave` builds cleanly.
- **⛔ Decision Point DP-1:** Pause and confirm with Captain before launching parallel workers:
  1. Devnet USDC mint (or custom Devnet SPL + Token-2022 test mint created by deploy script).
  2. Demo period duration (`60s` period + `30s` grace for crisp <3-min video demo, configurable to 14d/30d).
  3. Primary TEE inference endpoint (Phala Cloud API key / Nito Confidential Chat / local Ollama devnet fallback).

### M2 — `sassol_escrow` Core Program & Codama Client (`fm/m2-programs` — Lane C)
- **Deliverables:**
  - Full Rust implementation of `programs/sassol_escrow` satisfying every requirement in `openspec/specs/escrow-core.md`.
  - Integration with `solana-foundation/confidential-compute` PDA attestation check (`<= 1,500 CU`) inside `heartbeat`.
  - **11/11 LiteSVM / Mollusk TDD tests (`T-01` through `T-11`)** passing (including prime-number zero-dust math & Token-2022 compatibility).
  - Codama-generated typed TypeScript SDK exported from `packages/shared`.
- **Exit Gate:** `cargo test` & LiteSVM suite 100% green; `anchor build` produces `.so` + IDL cleanly; Codama TS client typechecks with 0 errors.

### M3A — Docker Confidential Inference Enclave & x402 / Payment Channels (`fm/m3-tee-inference` — Lane I)
- **Deliverables:**
  - Runnable Docker container (`docker/inference-enclave/` + `agent/`) with:
    - Enclave Ed25519 key generator & `solana-foundation/confidential-compute` Devnet quote submitter/verifier.
    - Autonomous heartbeat scheduler & permissionless `release_period` crank.
    - Private inference gateway (`POST /v1/confidential/chat`) backed by Phala Cloud GPU TEE (or configured confidential router) with E2EE prompt handling and SHA-256 signed response receipts.
    - `solana-foundation/pay-kit` (`x402` / `MPP`) + `payment-channels` per-token cost meter & session voucher generator.
- **Exit Gate:** `docker compose up` starts cleanly; health endpoint returns verified attestation metadata; unit tests pass for x402 402-challenge → payment → 200 receipt flow.

### M3B — High-Craft Minimalist Web App (`fm/m3-web-ux` — Lane W)
- **Deliverables:**
  - Ground-up UI overhaul in `web/` (Braun / Teenage Engineering minimalist aesthetic, zero Pandem UI debt).
  - Wallet Standard integration via `@solana/kit-plugin-wallet` + `@solana/react` + Devnet faucet helper.
  - Pages wired to Codama client in `packages/shared`:
    - `/` Storefront Leaderboard + live 4-way split visualizer + 1-tx Atomic Subscribe Modal.
    - `/agent` Confidential AI Workspace (enclave PDA verification badge, encrypted chat, live x402 token meter).
    - `/me` Subscriber Vault (agreement progress bar, heartbeat countdown, 1-click Pro-Rata Refund).
    - `/steward` Provider Console (register/approve product, reserve telemetry, `declare_abandoned` killswitch).
- **Exit Gate:** `npm run typecheck && npm run build` pass with 0 errors; responsive on desktop & mobile; zero wallet console errors.

### M4 — Solana Devnet Deployment & Scripted E2E Proof (`fm/m4-deploy-verify` — Lane Q)
- **Deliverables:**
  - Surfpool integration test suite covering the full lifecycle.
  - Automated Devnet deploy + lifecycle verification script (`scripts/deploy-devnet.ts`).
  - Live Solana Devnet Explorer transaction receipts proving:
    1. Program Deploy + `initialize_config`
    2. `register_product` + `approve_product`
    3. `subscribe` (atomic USDC deposit into PDA vault)
    4. Attested `heartbeat` (verified enclave key)
    5. `release_period` (atomic 4-way split)
    6. `declare_abandoned` (killswitch)
    7. `claim_refund` (unreleased periods + 20% contingency returned)
  - Update `README.md` §3 with live Devnet Program IDs & Explorer links.
- **Exit Gate:** Every tx verifiable on Solana Explorer (Devnet); frontend connected live to deployed Devnet program.

### M5 — Expansion: `sassol_budget`, `sassol_registry` & Governance (`fm/m5-budget-registry` + `fm/m5-governance-ui`)
- **Lane C + I (Parallel):** Implement & deploy `sassol_budget` (30% Ops Reserve, 120% burst cap, ±15% dampener, 7d review lock, x402/Payment Channel draw) and `sassol_registry` (Product Hunt TEE 2.0× composite score + Waterfall Contingency Hub voting: 50% quorum, 3d window, 20% max grant).
- **Lane W (Parallel):** Wire `/governance` UI and live Ops Reserve x402 settlement telemetry into `/agent` and `/steward`.

### M6 — Final Polish, Public Repo Flip & Hackathon Submission (`fm/m6-submit`)
- Run `/vision` (`kunchenguid/vision`) to validate alignment against commits.
- Deploy live web frontend (Vercel) + Docker enclave endpoint.
- **CRITICAL:** Flip `https://github.com/shreyan001/saasol` from **Private → Public** (mandatory Dev3Pack requirement).
- Record **<3-minute demo video** following `reports/DEMO-VIDEO-SCRIPT.md` and submit to `https://app.dev3pack.xyz/`.
