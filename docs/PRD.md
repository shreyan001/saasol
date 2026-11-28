# PRD.md — SASSOL (Solana Stash / Sol Privos)

> **Routes updated 28-11-2026 (shreyan, ADR-0007):** `/catalog` is now `/listings` (alias `/app`); `/p/[id]` is `/listings/<slug>`; `/me` is `/user/dashboard`; `/steward` is `/developer/dashboard` (onboarding `/developer/onboarding`); `/agent` is `/developer/dashboard/agent` (proposed); `/governance` is `/listings/<slug>/vote`; new `/data` and `/docs`. Voting is 3 points per platform per subscribed user. At most 12 periods per subscription. Any route named below is the old one.

## 1. Product Summary

**SASSOL** is a consumer-first private SaaS & private inference platform, product catalog, and contract-backed subscription fundraising engine on Solana.

It lets users pay privately for serious SaaS applications and private inference with **on-chain certified data-flow agreements**, **zero-training guarantees**, **self-hosting / BYO personal-server scripts**, and **automatic pro-rata escrow refunds** — while enabling both **Proprietary SaaS builders** (no forced Day-1 open-sourcing) and **Open-Source Stewards** (managing YAML, Docker, private inference, and deployments for a cut) to raise non-token retail funding via **pre-launch yearly bets** and **lifetime-deal (LTD) contracts**.

> Deep context & Solana contract audit: see [`research/README.md`](../research/README.md) and [`docs/MOTIVATION-AND-CONTRACTS.md`](MOTIVATION-AND-CONTRACTS.md).

---

## 2. Target Hackathon Tracks (Dev3Pack Global Solana Hackathon, Nov 27–29, 2026)

### Track 1: Best App Overall on Solana ($5,000 USDC)
- **Why SASSOL wins:** Solves recurring SaaS trust, data-privacy accountability, and non-token retail product fundraising with a genuinely novel Rust Anchor program on Devnet, atomic 4-way escrow protection, and minimalist consumer-grade UX.
- **Hard Requirements:**
  - Unique Rust Solana program (`sassol_escrow`, Anchor 1.2.x) deployed to **Solana Devnet**
  - Deployment addresses documented in `README.md`
  - **Public GitHub repository** (flip `shreyan001/saasol` from private → public before submission)
  - Live demo URL + **<3-minute demo video**
  - Bonus points: deep native use of `@solana/kit`, `@solana/react`, Codama, Token-2022 `token_interface`, `solana-foundation/confidential-compute`, `Subscriptions & Allowances`, `pay-kit` (`x402`/`MPP`), and `payment-channels`.

### Track 2: Best Agentic App on Solana — AI ($250 USDC)
- **Why SASSOL wins:**
  1. **Autonomous SaaS Enclave Agent:** Runs inside confidential hardware, verifies its attestation PDA on Solana (≤1,500 CU), posts heartbeats, cranks releases, and pays its own infra/inference bills from the 30% Ops Reserve.
  2. **Machine Payments (`x402` / `Payment Channels` / `Subscriptions & Allowances`):** Supports both capped standing allowances and per-call metered USDC inference settlement.
  3. **Verifiable Information Trail:** Every private inference or app action issues a hardware-signed execution receipt proving zero training and enclave integrity.

---

## 3. Core Product Capabilities

### 3.1 Two First-Class Listing Archetypes
1. **Proprietary Attested SaaS:** Founders keep proprietary code closed while anchoring a verifiable **`DataFlowAgreement`** hash on-chain (service terms, data collected, deployment target, zero-training guarantee, breach remedy) + TEE attestation.
2. **Steward-Operated Open-Source SaaS:** Stewards deploy licensed open-source repositories using managed backend YAML, Docker app/inference containers, enterprise private cloud configs, and exportable personal-server deployment scripts — earning a protocol-enforced cut.

### 3.2 Contract-Backed Fundraising & Subscription Modes
1. **Pre-Launch Bet (Future Yearly Contract):** Early adopters lock a discounted 1-year contract before launch. If the product fails to ship by `launch_deadline_ts`, backers claim an instant 100% refund.
2. **Escrow-Protected Lifetime Deal (LTD):** Multi-year vested escrow giving early adopters permanent access while preventing classic LTD rug pulls.
3. **Protected Recurring Subscription:** Period-by-period heartbeat-gated release via `sassol_escrow`, composable with Solana Foundation's audited `Subscriptions & Allowances` for seamless renewals.

### 3.3 Certified Data-Flow Trail & Personal Server Freedom
- **Certified Trail Viewer (`/agent` & Product Page):** Displays the exact on-chain `DataFlowAgreement` hash, `Solana Confidential Compute` PDA verification badge (≤1,500 CU), zero-training commitment, and signed per-request execution receipts.
- **BYO Server / Walkaway Export:** Every eligible listing exposes deployment YAML / Docker Compose scripts so users or enterprises can spin up the stack on their own personal servers at any time.

### 3.4 Optional Decentralization Pathways
- **Subscription-Milestone Open-Source Pledge:** Optional on-chain counter (e.g., *"Open-source under MIT at 500 committed yearly subscriptions"*).
- **Steward Open-Bidding & Contingency Hub (`/governance`):** Stewards can enable open bidding for external open-source contributors (bug fixes from the `20%` Contingency Vault) and independent operators (competing private model/server deployments).

---

## 4. User Flows & Minimalist UX Standard (Fixing Pandem's Failure Mode)

- **`/` — Consumer Product Catalog & Pre-Launch Bets:** High-craft Braun / Teenage Engineering minimalist storefront showing Proprietary Attested & Steward-Managed OSS listings, Data-Flow Certification badges, Pre-Launch / Yearly / LTD funding progress, and Open-Source Pledge trackers.
- **Subscribe / Back Modal:** Clear 1-tx atomic checkout showing contract mode (Pre-Launch Bet / Yearly / LTD), Data-Flow Agreement summary, Privacy Mode indicator (SPL / Token-2022 Confidential Balances / Privacy Rings roadmap), and live 4-way split bar (47.5 / 30 / 20 / 2.5).
- **`/agent` — Private Execution & Data-Trail Workspace:** Live hardware attestation PDA check (`Solana Confidential Compute`), encrypted private inference/app demo, inspectable signed information-flow trace receipts, and `x402` / Payment Channel cost meter.
- **`/me` — Subscriber Vault & Self-Host Portal:** Active agreements, pre-launch countdowns, period release progress, **1-Click Pro-Rata Refund**, and **Download Personal Server / Docker YAML Bundle**.
- **`/steward` — Builder & Steward Console:** Register Proprietary or Steward-Managed OSS product, attach `DataFlowAgreement` + Docker/YAML bundle URI, configure Open-Source Pledge or Open-Bidding rules, monitor 47.5% revenue / 30% OpsVault / 20% ContingencyVault, and emergency `declare_abandoned` killswitch.
- **`/governance` — Contingency & Open-Bidding Hub:** Bug-fix proposals, open operator bids, subscriber-weighted voting, and automated Steward succession.
