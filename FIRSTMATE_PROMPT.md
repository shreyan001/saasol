# FIRSTMATE_PROMPT.md — Kickoff Prompt for `kunchenguid/firstmate` in `agy`

> **Updated 28-11-2026 14:00 IST:** branch names for the sprint are `fm/l1-contracts`, `fm/l2-api`, `fm/l3-web` (nodes N2, N1, N3/N4); `fm/m3-web-ux` below is historical. At most 3 lanes, one agy agent each, no timers or polling. Binding: `openspec/STANDARD.md` and ADR-0006.

Paste this prompt into your primary First Mate session (`cd firstmate && agy`) to orchestrate parallel agents across isolated worktrees on `shreyan001/saasol`.

---

```text
Ahoy First Mate. We are building SASSOL (Solana Stash / Sol Privos) in repo `shreyan001/saasol` for the Dev3Pack Global Solana Hackathon (Nov 27–29, 2026), targeting:
1. Best App Overall on Solana ($5,000 USDC)
2. Best Agentic App on Solana — AI ($250 USDC)

Before dispatching any workers, read these files in `shreyan001/saasol` in order:
1. `AGENTS.md`
2. `VISION.md`
3. `docs/PRD.md`
4. `docs/ARCHITECTURE.md`
5. `docs/PANDEM-TO-SOLANA.md`
6. `docs/INFERENCE-AND-PAYMENTS-RESEARCH.md`
7. `docs/MILESTONES.md`
8. `docs/WORK-SPLIT.md`
9. `context/RESOURCES-AND-SKILLS.md`
10. `openspec/specs/escrow-core.md`

Ensure these skills are available to all worker harnesses:
- `solana-foundation/solana-dev-skill` (`npx skills add solana-foundation/solana-dev-skill`)
- `ColosseumOrg/colosseum-resources` (`npx skills add ColosseumOrg/colosseum-resources`)
- `sendaifun/skills` (`npx skills add sendaifun/skills`)
- `kunchenguid/vision` (`npx skills add kunchenguid/vision -g`)
- `Fission-AI/openspec` (`openspec` CLI / specs in `openspec/`)

Execution Plan:
1. Run **M1 (Scaffold & Toolchain)** on branch `fm/m1-scaffold` first:
   - Initialize Anchor 1.2.x Rust workspace (`programs/sassol_escrow`, `programs/sassol_budget`, `programs/sassol_registry`), Codama client pipeline (`packages/shared`), `agent/` TS workspace, and Next.js 16 + Tailwind v4 + `@solana/kit` + `@solana/react` workspace (`web/`).
   - Verify `cargo check`, `npm run typecheck`, and `docker build` baseline pass cleanly.
   - STOP at **Decision Point DP-1** and ask Captain to confirm:
     a) Devnet USDC / Token-2022 mint address & demo period length (default: 3 periods × 60s for live demo, configurable up to 14d/30d).
     b) Primary TEE inference provider key/endpoint (Nito/Solana Confidential Compute Devnet verifier + Phala Cloud CVM / OpenAI-compatible confidential fallback).
     c) UI theme tokens (Braun / Teenage Engineering minimalist light/dark industrial spec).

2. Immediately after DP-1 approval, fan out **4 parallel worker lanes** in separate git worktrees strictly obeying `docs/WORK-SPLIT.md` file boundaries:
   - **Lane C (`fm/m2-programs`)**: Implement `sassol_escrow` (TDD via LiteSVM/Mollusk against `openspec/specs/escrow-core.md`), integrate `solana-foundation/confidential-compute` PDA attestation check (`<= 1,500 CU`), then build `sassol_budget` (30% ops stream + Payment Channel settlement) & `sassol_registry` (TEE 2x Product Hunt leaderboard + Waterfall Contingency Hub). Generate Codama TS client into `packages/shared`.
   - **Lane I (`fm/m3-tee-inference`)**: Build Dockerized Private Inference Enclave (`docker/inference-enclave/` + `agent/`), hardware quote fetcher / Devnet verifier integration, autonomous heartbeat signer, and `solana-foundation/pay-kit` (x402 / MPP) + `payment-channels` metered inference billing.
   - **Lane W (`fm/m3-web-ux`)**: Build the high-craft Next.js 16 frontend (`web/`) using `@solana/kit` + `@solana/react` + `@solana/kit-plugin-wallet`. Complete UX overhaul vs Pandem: Storefront + TEE Leaderboard (`/`), 1-tx Atomic Subscribe Modal with live 4-way split visualization, Subscriber Vault & Instant Refund (`/me`), Steward Killswitch & Reserve Console (`/steward`), Private Attested AI Chat & x402 Metering (`/agent`), and Contingency Governance (`/governance`).
   - **Lane Q (`fm/m4-deploy-verify`)**: Write Surfpool integration tests, Devnet deployment scripts (`scripts/deploy-devnet.ts` / `.ps1`), verify full live Devnet lifecycle (Register → Approve → Subscribe → Attested Heartbeat → Atomic 4-Way Release → Killswitch → Pro-Rata Refund), populate Devnet program IDs + Explorer tx links into `README.md`, and draft the <3-minute demo script.

Rules:
- Each worker opens a clean PR per milestone with passing tests (`cargo test`, `npm run typecheck`, `npm run build`).
- Never use legacy `@solana/web3.js` v1.
- Never silently fake a TEE verification pass; clearly distinguish live Devnet attestation from local simulator mode.
- Report compact bearings at each milestone gate and pause for Captain merge approval.
```
