# PRD.md — SASSOL (Solana Stash / Sol Privos)

## 1. Product Summary

**SASSOL** is a decentralized storefront, atomic subscription escrow, and hardware-attested confidential inference billing protocol on Solana. It rebuilds the economic primitives pioneered in `shreyan001/pandem` (NEAR) natively for the November 2026 Solana stack, eliminating Pandem's UX debt while unlocking capabilities unique to Solana: **atomic single-tx 4-way splits**, **≤1,500 CU on-chain TEE verification (`Solana Confidential Compute`)**, and **per-token agentic machine payments (`x402` / `Solana Payment Channels`)**.

---

## 2. Target Hackathon Tracks (Dev3Pack Global Solana Hackathon, Nov 27–29, 2026)

### Track 1: Best App Overall on Solana ($5,000 USDC)
- **Why SASSOL wins:** Solves a real $300B+ recurring-commerce problem (SaaS & AI subscriptions) with a genuinely novel Rust Anchor program deployed on Devnet, atomic consumer protection, and consumer-grade minimalist UX.
- **Hard Requirements Checked:**
  - Unique Rust Solana program (Anchor 1.2.x) deployed to Devnet
  - Contract addresses documented in `README.md`
  - Public GitHub repository (flip `shreyan001/saasol` from private → public prior to submission!)
  - Live deployed demo link + <3-minute demo video
  - Bonus points: deep native use of `@solana/kit`, `@solana/react`, Codama, Token-2022 `token_interface`, `solana-foundation/confidential-compute`, `pay-kit` (x402/MPP), and `payment-channels`.

### Track 2: Best Agentic App on Solana — AI ($250 USDC)
- **Why SASSOL wins:** Both AI and Solana perform real, irreplaceable work:
  1. **Autonomous Wallet Agent:** Enclave daemon signs on-chain heartbeats, cranks permissionless period releases, and settles inference compute bills from the 30% Ops Reserve.
  2. **Machine Payments (x402 / Payment Channels):** Private LLM inference endpoints return `402 Payment Required` / session vouchers settled in USDC micro-amounts directly from the product's Ops Reserve PDA.
  3. **Verifiable AI Provenance:** Every chat/inference output carries a hardware-signed quote bound to an on-chain `Solana Confidential Compute` attestation PDA.

---

## 3. Core User Personas & Flows

### A. Subscriber (Consumer / Developer)
1. Discovers AI/SaaS services ranked on the minimalist **Storefront Leaderboard (`/`)** (composite score = `Upvotes × TEE_2x_Multiplier + Heartbeat_Streak × 10 + TVL_Bonus`).
2. Clicks **Subscribe**, selects period count (e.g., 3 periods), inspects the **live 4-way split bar** (47.5% Steward / 30% Ops / 20% Contingency / 2.5% Treasury), and signs **1 atomic Solana transaction** via Wallet Standard (`@solana/kit-plugin-wallet`).
3. Uses the service's **Confidential AI Workspace (`/agent`)** — browser verifies the enclave's hardware attestation PDA on Solana Devnet, encrypts prompts to the enclave key, and inspects signed SHA-256 inference receipts + x402 token metering.
4. Monitors active subscriptions on **`/me`**; if heartbeats miss past grace or steward pulls killswitch, clicks **Claim Instant Refund** to receive 100% of unreleased periods + 20% contingency buffer in 1 atomic tx.

### B. Service Steward (SaaS / AI Builder)
1. Registers product on-chain (`register_product` + `approve_product`) with pricing, period duration, grace window, and attested enclave pubkey.
2. Deploys their Dockerized inference service (`docker/docker-compose.yml`) to a Confidential VM (Solana Confidential Compute sidecar / Phala Cloud GPU TEE / Akash).
3. Monitors revenue (47.5%), Ops Compute Reserve (30% streaming to inference bills), Contingency Pool (20%), and heartbeat streak on **`/steward`**.
4. Can trigger emergency shutdown (`declare_abandoned`) at any time, cleanly winding down and unlocking instant subscriber refunds without reputation destruction or legal chargebacks.

### C. Autonomous Enclave Agent (Docker TEE)
1. Boots inside confidential hardware (Intel TDX / AMD SEV-SNP), generates a sealed Ed25519 key inside the enclave, and registers attestation on Solana Devnet (`solana-foundation/confidential-compute`).
2. Serves private inference requests metered via `x402` / `Solana Payment Channels`.
3. Posts periodic on-chain `heartbeat` transactions proving liveness and hardware integrity, automatically unlocking `release_period` and settling operational compute draws from `sassol_budget`.

---

## 4. Non-Functional UX Requirements (Fixing Pandem's Failure Mode)

- **First-Impression Clarity:** Landing page communicates value prop + live Devnet catalog in < 3 seconds without walls of jargon.
- **Minimalist Industrial Aesthetic:** High-contrast light/dark design language (inspired by Braun / Teenage Engineering / Linear) with monospace telemetry for live Devnet tx links, CU usage (`<= 1,500 CU` attestation check), and split math.
- **Bulletproof Wallet UX:** Wallet Standard via `@solana/kit-plugin-wallet` + `@solana/react`; clean Devnet network guard + built-in Devnet SOL/USDC test faucet helper for judges. Zero raw browser-extension exception overlays.
- **3-Minute Demo Path:** Every core action (Subscribe → Attested Heartbeat → Atomic 4-Way Split → Confidential Chat + x402 Metering → Killswitch → Instant Refund) executable cleanly in under 180 seconds on Solana Devnet.
