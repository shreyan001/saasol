# MOTIVATION-AND-CONTRACTS.md — Why SASSOL Exists & How the Solana Contracts Work Together

> Synthesizes [`research/01–04`](../research/README.md) into a single contract-first blueprint for engineers, auditors, and hackathon judges.

---

## 1. The Motivation: Fixing SaaS Trust, Portability, and Funding Together

Modern SaaS and AI products suffer from four interlocking failures:
1. **Opaque Data Handling:** Users have no certified trail proving where their notes, posts, or prompts go, whether they are trained on, or how to hold a provider accountable if mishandled.
2. **Loss of Portability & Self-Hosting:** Traditional SaaS locks users into centralized clouds, while open-source alternatives require deep DevOps/YAML/Docker expertise most users lack.
3. **Broken Builder Funding:** Independent builders either dilute via VC, launch speculative tokens, or starve on donations — with no safe way to raise retail capital via pre-launch yearly or lifetime contracts without asking buyers to take 100% rug risk.
4. **Rigid Open-Source Dogmatism:** Aggressive frameworks (like pure CROPS) demand Day-1 open-sourcing, alienating serious proprietary builders who *would* happily offer verified private editions if they could keep their IP.

**SASSOL solves all four in one synergistic system:**
- **Consumer-First Storefront & Catalog** on Solana for both **Proprietary Attested SaaS** and **Steward-Operated Open-Source SaaS**.
- **Contract-Verified Data-Flow Certification** ("Agreements-as-Proofs") + **Hardware TEE Verification** (`solana-foundation/confidential-compute`).
- **Protected Retail Fundraising** via escrow-locked Pre-Launch Yearly Contracts & Lifetime Deals (LTDs).
- **Turnkey Stewardship & BYO Server Scripts:** Stewards manage backend YAML, Docker inference/apps, and enterprise private clouds for a cut — while users can always export deployment scripts to run on personal servers.
- **Optional Decentralization Pathways:** Founders can pledge to open-source at $N$ committed subscriptions; Stewards can open maintenance, deployments, and model operations to competitive OSS bidding.

---

## 2. Synergistic Multi-Contract Architecture on Solana

Rather than building isolated contracts or reinventing audited primitives, SASSOL composes **three custom Anchor 1.2.x programs** with **three official Solana Foundation protocols**:

```text
+------------------------------------------------------------------------------------------------------+
|                                    SASSOL HYBRID CONTRACT SUITE                                      |
+------------------------------------------------------------------------------------------------------+

   CUSTOM SASSOL PROGRAMS (Anchor 1.2.x, SPL + Token-2022 token_interface)
   -----------------------------------------------------------------------
   1. sassol_escrow        -> Pre-launch yearly bets, LTD vesting, protected subscriptions,
                              DataFlowAgreement hash certification, atomic 4-way split (47.5/30/20/2.5),
                              attestation-gated heartbeats, launch deadline & killswitch refunds.
   2. sassol_budget        -> 30% OpsVault streaming: autonomous cloud/Docker/inference OpEx draws,
                              120% burst cap, +/-15% cost dampener, 7-day review lock.
   3. sassol_registry      -> Product catalog, non-gameable Trust Score, Waterfall Contingency Hub (20%),
                              Subscription-Milestone Open-Source Pledges, Steward Open-Bidding & Succession.

   NATIVE SOLANA COMPOSABILITY (2026 Ecosystem Primitives)
   -----------------------------------------------------------------------
   4. Solana Confidential Compute (Devnet Beta) -> On-chain Intel TDX / AMD SEV-SNP verification (<= 1,500 CU).
   5. Solana Subscriptions & Allowances (Audited) -> Pay-as-you-go recurring renewals & capped Steward/Agent
                                                     Fixed Delegation OpEx allowances (no 1-delegate limit).
   6. Solana Pay Kit (x402/MPP) & Payment Channels -> Metered per-request private inference & API billing
                                                      settled from OpsVault in single atomic transactions.
   7. Token-2022 Confidential Balances & Helius Privacy Rings -> Encrypted payment amounts + viewing keys.
```

---

## 3. Contract-by-Contract Motivation & Responsibilities

### A. `sassol_escrow` (Core Consumer Protection & Fundraising Engine)
- **Why custom Rust is required:** Official pull-based recurring programs (`Subscriptions & Allowances`) cannot lock upfront capital for **Pre-Launch Bets** or **Lifetime Deals**, cannot enforce a **launch deadline auto-refund**, and cannot execute an **atomic 4-way stewardship split** gated by TEE heartbeats.
- **Key On-Chain Commitments:**
  - `ListingArchetype`: `ProprietaryAttested` (keeps IP closed; relies on on-chain `DataFlowAgreement` + TEE proof) or `StewardManagedOSS` (OSS repo + license + steward DevOps cut).
  - `ContractMode`: `PreLaunchBet` (locked until `launch_deadline_ts` + first attested heartbeat), `YearlyEscrow` (12 periods), `LifetimeDeal` (multi-year anti-rug vesting), or `RecurringEscrow`.
  - `data_flow_agreement_hash` + `agreement_uri`: Immutable SHA-256 anchor of collected data, deployment target, zero-training guarantee, and breach remedy.
  - `open_source_pledge_subs`: Optional threshold of committed subscriptions that triggers the founder's open-source pledge.
  - `walkaway_bundle_uri`: Pinned Docker/YAML self-hosting & personal-server deployment bundle.
  - **Atomic 4-Way Split (Zero Dust):** `47.5%` Steward/Builder, `30.0%` `OpsVault`, `20.0%` `ContingencyVault`, `2.5%` Treasury.

### B. `sassol_budget` (Self-Funding Autonomous Operations)
- **Motivation:** Serious SaaS apps and private inference clouds die when founders forget to pay cloud bills or run out of working capital.
- **Mechanics:** Receives the `30%` operational share into `OpsVault`. Enforces 120% burst draw caps, ±15% inference cost dampeners, and integrates with **`solana-foundation/payment-channels` (`x402`/`MPP`)** and **`Subscriptions & Allowances` Fixed Delegations** so the app's enclave/operator autonomously pays Docker hosting, storage, and private inference providers without human intervention.

### C. `sassol_registry` (Catalog, Open-Bidding & Contingency Governance)
- **Motivation:** Prevents bad actors, enables community maintenance, and provides a clear path to decentralization without forcing Day-1 open-sourcing.
- **Mechanics:**
  - Tracks verified on-chain subscriptions, heartbeat uptime, TEE attestation status, and SLA resolution into a transparent catalog ranking.
  - **Waterfall Contingency Hub (`20%` pool):** External OSS contributors submit bug-fix or deployment-script proposals (≤20% tranche cap, 1/week cooldown, 50% subscriber quorum, 3-day window).
  - **Steward Open-Bidding:** When `open_bidding_enabled == true`, external operators bid to host regional instances, run alternative private AI models, or assume Steward succession if the original steward goes dark.

---

## 4. How Every Party Wins (Synergy Matrix)

- **Consumer:** Gets centralized-store simplicity + certified data-flow proof + zero-training assurance + personal-server exit scripts + automatic escrow refund on failure.
- **Proprietary Builder:** Raises early-adopter capital (yearly/LTD bets) with zero token speculation and zero forced IP surrender; earns guaranteed locked revenue as long as the service stays live and compliant.
- **Open-Source Steward:** Monetizes DevOps/Docker/YAML/TEE deployment skill cleanly on Solana without having to invent every app from scratch.
- **Open-Source Contributor:** Earns real USDC bounties and bidding shares from active SaaS revenue streams instead of unpaid GitHub issues.
- **Bad Actor:** Locked out of upfront cash extraction; missed launch deadline, failed attestation, or abandoned heartbeats trigger permissionless on-chain refunds.
