# 04 — Solana Subscription, Allowance & Escrow Contract Research (Nov 2026)

One of SASSOL's explicit goals is to sit at the top of the Solana product ecosystem by integrating the **best deployable contracts on Solana** rather than reinventing weak primitives from scratch.

Below is an up-to-date November 2026 audit of Solana's subscription, recurring-payment, vesting, and agentic-billing standards — and the exact hybrid contract architecture SASSOL should deploy.

---

## 1. Landscape Audit: Best Subscription & Recurring Contracts on Solana (Nov 2026)

### 1. Solana Foundation `Subscriptions & Allowances` (Launched June 2, 2026 — MAJOR DISCOVERY)
- **What it is:** The official, open-source, shared on-chain recurring payment & delegated spending program built by the **Solana Foundation & Moonsong Labs**, audited by **Cantina and Spearbit** (latest verification July 30, 2026), live on **both Mainnet and Devnet**.
- **What problem it solves:** Native SPL Token accounts only allow **one delegate per token account** (approving a second SaaS overwrites the first). `Subscriptions & Allowances` derives a `SubscriptionAuthority` PDA (`["SubscriptionAuthority", user_pubkey, mint_pubkey]`) that acts as the single SPL delegate and multiplexes **unlimited simultaneous subscriptions and AI agent budgets** on-chain.
- **Three built-in models:**
  1. **Subscription Plans:** Merchant publishes immutable on-chain pricing tiers (token, price per period, period from 1 to 8,760 hours, optional end date, up to 4 payout destinations, up to 4 authorized pullers). Price is locked at subscribe time; merchants cannot silently raise prices on live subscribers; missed periods cannot be back-charged; customers cancel solo at any time.
  2. **Recurring Delegations:** Payer sets a resetting spend limit per period for a specific recipient.
  3. **Fixed Delegations (AI Agent Allowances):** Payer grants an AI agent or Steward keypair a capped, optionally time-limited budget; the agent signs its own payments against the cap and the program rejects any overspend (`AmountExceedsLimit`).
- **Token Support:** Supports **SPL Token AND Token-2022 (including confidential transfers)**, plus Squads multisig and Swig smart wallets.
- **Why it is NOT enough on its own for SASSOL:**
  - It is a **pull-based allowance model** (funds stay in the user's wallet until pulled each period).
  - It does **not** lock upfront capital for **Pre-Launch Yearly Bets** or **Lifetime-Deal (LTD) fundraising**.
  - It does **not** enforce **TEE attestation-gated releases**, **atomic 4-way stewardship splits (47.5 / 30 / 20 / 2.5)**, **20% Contingency Bug-Bounty Vaults**, or **automatic pro-rata + contingency refunds on abandonment**.

### 2. `solana-foundation/pay-kit` (`x402` & `MPP`) + `solana-foundation/payment-channels`
- **Status:** Live on Mainnet & Devnet (66M+ x402 transactions on Solana; 1M payments/sec benchmarked on Payment Channels).
- **Best use in SASSOL:**
  - **`x402`:** Pay-per-call HTTP 402 inference / API access for autonomous agents without accounts.
  - **`MPP` (Multi-Party Payments):** Native multi-recipient splits + sponsored fees for direct per-call checkout.
  - **`Payment Channels`:** Authorize a cap once from a product's `30% OpsVault`, meter every Docker inference call off-chain at zero latency, and settle net usage in 1 Solana tx.

### 3. Streamflow (+ Umbra Private Vesting, May 2026)
- **What it is:** Mature Solana token vesting/streaming protocol with private vesting via Umbra.
- **Fit assessment:** Excellent for linear team/investor token vesting, but closed-pricing SaaS model and lacks heartbeat-gated SaaS delivery proofs, data-flow agreement certification, and contingency voting. Better treated as an optional treasury payout rail than core SaaS escrow.

### 4. Helius Solana Privacy Rings (Launched Nov 10, 2026)
- **What it is:** Audited Groth16 ZK programmable shielded pools on Solana L1 supporting SOL, SPL, and Token-2022, composable with escrow programs in the same transaction.
- **Fit assessment:** Best-in-class Stage 2 privacy layer for hiding subscription & LTD amounts on-chain while preserving selective audit viewing keys.

---

## 2. The Winning Hybrid Contract Architecture for SASSOL

Instead of choosing between "custom escrow" and "official Solana primitives", **SASSOL composes all four into one synergistic protocol**:

| Use Case in SASSOL | Best Solana Contract / Primitive | Why It Wins |
|---|---|---|
| **Pre-Launch Yearly Bets, Protected LTDs, & Escrowed SaaS Subscriptions** | **Custom `sassol_escrow` (Anchor 1.2.x, SPL + Token-2022)** | Locks upfront capital in PDAs; enforces `DataFlowAgreement` hash; gates release on `Confidential Compute` TEE heartbeats; executes atomic 4-way split (47.5 / 30 / 20 / 2.5); guarantees instant pro-rata + contingency refund if launch fails or service dies. |
| **Pay-As-You-Go Monthly Renewals & Capped Steward/Agent OpEx Budgets** | **Solana Foundation `Subscriptions & Allowances`** (Native Integration) | Uses the audited shared Solana program for recurring wallet pulls (zero custom audit cost for standard renewals) and Fixed Delegations giving Steward/AI agents capped budgets from operational wallets. |
| **Per-Token Private Inference & API Metering** | **`solana-foundation/pay-kit` (`x402`/`MPP`) + `payment-channels`** | Eliminates per-call gas/signatures while letting the `30% OpsVault` autonomously pay private inference clouds and external APIs. |
| **Hardware Privacy & Execution Certification** | **`solana-foundation/confidential-compute`** (Devnet Verifier) | Proves on-chain (≤1,500 CU) that the SaaS Docker container & inference proxy run inside attested Intel TDX / AMD SEV-SNP silicon with zero data leakage. |
| **Steward Open-Bidding, Contingency Bounties & Open-Source Pledges** | **Custom `sassol_registry` + `sassol_budget` (Anchor 1.2.x)** | Governs the `20% ContingencyVault`, subscriber-weighted bug-fix & open-bidding proposals, subscription-milestone open-source pledges, and automated Steward succession. |

---

## 3. Why This Matters for the Dev3Pack Hackathon Judges

1. **Unique Rust Program Requirement Met with Substance:** `sassol_escrow` (+ `sassol_budget` / `sassol_registry`) is a genuinely novel Rust Anchor program on Devnet solving escrow-backed retail fundraising, TEE-gated liveness, and certified data-flow agreements — not a trivial wrapper.
2. **Ecosystem Mastery (Bonus Points):** Composing `Solana Confidential Compute`, `Subscriptions & Allowances`, `pay-kit` (`x402` / `Payment Channels`), `@solana/kit`, `@solana/react`, Codama, and Token-2022 `token_interface` demonstrates deep command of the **entire 2026 Solana developer stack**.
