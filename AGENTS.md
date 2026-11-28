# AGENTS.md — SASSOL (Solana Stash / Sol Privos)

This file is the single source of truth for every coding agent (`agy` / Antigravity CLI, First Mate workers, Claude Code, Codex, OpenCode, Gemini CLI) working inside `shreyan001/saasol`.

---

## 1. Mission & Non-Negotiable Architecture Rules

SASSOL is a ground-up Solana rebuild of [`shreyan001/pandem`](https://github.com/shreyan001/pandem) (previously built on NEAR) for the **Dev3Pack Global Solana Hackathon (Nov 27–29, 2026)**.

### Hard Stack Constraints (November 2026 Latest Solana Stack ONLY)
1. **On-Chain Programs (`programs/`):**
   - Use **Anchor 1.2.x** (default) or **Pinocchio 0.11+** (for zero-dep CU-critical paths).
   - Target **SPL Token & Token-2022** (`anchor-spl::token_interface` so the exact same program supports standard USDC SPL AND Token-2022 Confidential Balances).
   - Enforce **zero-leak integer math** on the 4-way split (`250 / 10000` protocol fee, `3000 / 10000` ops reserve, `2000 / 10000` contingency, remainder `steward_share = price - fee - ops - contingency`).
   - All escrow state and token custody MUST live in **Program Derived Addresses (PDAs)** with checked bump seeds, strict signer/owner checks, and `checked_*` arithmetic.
   - **Never copy NEAR async callback patterns.** On Solana, CPI token transfers within a single transaction are **atomic** — if any split transfer fails, the entire instruction reverts cleanly.
2. **Client SDK & Frontend (`web/`, `packages/shared/`):**
   - Use **`@solana/kit` (v8 plugin clients, Transaction v1 default)**, **`@solana/kit-plugin-wallet`**, and **`@solana/react`** (Wallet Standard).
   - Generate typed TypeScript clients via **Codama** from Anchor IDL.
   - **BANNED:** Do NOT use legacy `@solana/web3.js` v1 (`Connection`, `PublicKey`, `Transaction` from v1) or outdated `@solana/wallet-adapter-react` boilerplate unless explicitly required by a third-party adapter shim isolated in a single wrapper file.
   - **UI/UX Mandate (Fixing Pandem's Failure Mode):** Pandem failed because its UI felt cluttered, bolted-on, and fragile with wallet overlays. SASSOL's UI MUST be **minimalist, high-craft industrial design** (inspired by Braun / Teenage Engineering / Linear): crisp typography, zero broken extension error overlays, 1-click Devnet wallet connect + local Devnet faucet helper, clear visual money-flow telemetry, and a 3-minute hackathon demo path.
3. **Testing (`tests/`):**
   - Rust unit tests via **LiteSVM** or **Mollusk** (fast, deterministic, zero-flakiness).
   - Integration tests via **Surfpool** (local mainnet/devnet fork + cheatcodes).
   - **TDD First:** Never write program logic before adding the corresponding test case from `openspec/specs/`.
4. **Confidential Compute & Private Inference (`docker/`, `agent/`):**
   - Integrate **`solana-foundation/confidential-compute`** (Devnet attestation verifier program; ≤1,500 CU verification check).
   - Support Dockerized private inference runnable both locally (dev simulation with explicit dev-mode banner) AND inside Intel TDX / AMD SEV-SNP CVMs (Solana Confidential Compute sidecar / Phala Cloud `docker-compose.yml` / Akash Confidential Compute).
   - Meter inference usage via **`solana-foundation/pay-kit`** (x402 / MPP) and **`solana-foundation/payment-channels`**.

---

## 2. Mandatory Skills & Spec Workflow

Before writing code, every agent MUST load and follow these skills/specs:
1. **Solana Dev Skill:** `solana-foundation/solana-dev-skill` (`npx skills add solana-foundation/solana-dev-skill`)
2. **Colosseum Resources:** `ColosseumOrg/colosseum-resources` (`npx skills add ColosseumOrg/colosseum-resources`)
3. **OpenSpec (Code-Spec):** `openspec/` (`Fission-AI/openspec`) — read `openspec/specs/*.md` before editing code; propose changes cleanly before touching cross-lane interfaces.
4. **Vision Alignment:** `VISION.md` (`kunchenguid/vision`) — reject any feature or UI widget that violates the Vision's "Refuses to Become" list.
5. **Parallel Execution:** `docs/WORK-SPLIT.md` — respect lane file boundaries strictly so `kunchenguid/firstmate` worktrees merge cleanly with zero conflicts.

See [`context/RESOURCES-AND-SKILLS.md`](context/RESOURCES-AND-SKILLS.md) for all direct URLs, upstream repos, and extraction pointers.

---

## 3. Code Quality & Security Invariants

- **No Secrets in Git:** Never commit keypair JSONs (`*-keypair.json`), `.env`, or API keys.
- **Explicit Devnet vs Mainnet Honesty:** Label Devnet-beta components clearly (e.g., `solana-foundation/confidential-compute` is unaudited Devnet beta; never claim mainnet audit status).
- **Atomic Verification Before PR:** Every worker branch (`fm/<task>`) MUST pass:
  - `cargo test` / `anchor test` (or LiteSVM suite) for Rust changes
  - `npm run typecheck && npm run build` for TypeScript/Next.js changes
  - `docker build` check for `docker/` changes
- **Hackathon Reminder:** Dev3Pack requires a **public GitHub repo**, **Devnet deployment addresses in `README.md`**, and a **<3-minute demo video**.


---

## 4. Coordination standard (added 28-11-2026 14:00 IST; supersedes any "one task at a time" wording)
- **Ids:** nodes N1..N10 and N6a..N6f, lanes L1..L3 (at most 3 at once, one agy agent each), requirement patches RP-NNN, waves. Mapping: L1 = N2, L2 = N1, L3 = N3 and N4.
- **Standard:** `openspec/STANDARD.md` (changes with design.md and evidence-ticked tasks, ADRs in `openspec/adr/`). Comms and waves: `stillworks-solana/docs/coordination/` (PROVIDES, REQUIRES, CHANGELOG, ACK per node; consensus check before every merge gate).
- **Missing element found while building:** file a requirement patch (`docs/coordination/requirements/RP-NNN-<slug>.md`); do not work around it.
- **Evidence:** every gate result is committed under `docs/evidence/wave-<N>/` with the tested commit SHA.
- **Behaviour decisions already made** (see ADRs): split 2.5/30/20/47.5; max 12 periods; release and refund permissionless; contingency refunded only on Abandoned or a missed launch deadline; voting 3 points per platform per subscribed user; backend Supabase + Helius; routes per ADR-0007.
- Integration rule: `docs/INTEGRATION-CONTRACT.md` (kept in `stillworks-solana/docs/`): IDL, Codama, zod/Drizzle, api, web, one fixture, `npm run e2e:local`.
