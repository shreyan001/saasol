# ARCHITECTURE.md — SASSOL System Architecture (Solana 2026 Stack)

> **Routes updated 28-11-2026 (shreyan, ADR-0007):** `/catalog` is now `/listings` (alias `/app`); `/p/[id]` is `/listings/<slug>`; `/me` is `/user/dashboard`; `/steward` is `/developer/dashboard` (onboarding `/developer/onboarding`); `/agent` is `/developer/dashboard/agent` (proposed); `/governance` is `/listings/<slug>/vote`; new `/data` and `/docs`. Voting is 3 points per platform per subscribed user. At most 12 periods per subscription. Any route named below is the old one.

## 1. End-to-End Architecture Diagram

```text
+------------------------------------------------------------------------------------------------------+
|                                     SASSOL ON SOLANA ARCHITECTURE                                    |
+------------------------------------------------------------------------------------------------------+

   [Cross-Chain / Solana User]  (USDC / Token-2022 via Jupiter Ultra / Mayan / Wallet Standard)
               |
               | 1. Single Atomic Tx: subscribe(product_id, periods)
               v
+----------------------------------- [sassol_escrow (Anchor 1.2.x)] -----------------------------------+
|  PDAs: ProtocolConfig | Product | Agreement | AgreementVault | OpsVault | ContingencyVault           |
|                                                                                                      |
|  - Token Interface: SPL Token + Token-2022 (Confidential Balances ready)                             |
|  - Attestation-Gated Heartbeat: Reads solana-foundation/confidential-compute PDA (<= 1,500 CU!)      |
|  - ATOMIC 4-Way Split on release_period (single tx, zero rollback bugs, zero rounding dust):         |
|       * 47.5% -> Steward ATA (direct revenue)                                                        |
|       * 30.0% -> OpsVault PDA (managed by sassol_budget for Docker TEE inference)                    |
|       * 20.0% -> ContingencyVault PDA (governed by sassol_registry OR refunded on abandon)           |
|       *  2.5% -> Protocol Treasury ATA                                                               |
|  - Killswitch (declare_abandoned) & Permissionless Pro-Rata + Contingency Refund (claim_refund)      |
+------------------------------------------------------------------------------------------------------+
        ^                               |                                 |                       |
        | 2. Attested Heartbeat         | 30% Ops Compute Stream          | 20% Contingency       | Instant
        |    (enclave_signer + CC PDA)  v                                 v                       v Refund
+-----------------------------+ +---------------------------------+ +---------------------------+ [Subscriber]
| [Docker Inference Enclave]  | | [sassol_budget]                 | | [sassol_registry]         | Unreleased
| (Intel TDX / AMD SEV-SNP)   | | - 120% Burst Draw Cap           | | - Product Hunt Directory  | + 20% Buf
| - Solana CC Sidecar Daemon  | | - +/-15% Cost Dampener          | | - TEE 2.0x Composite Score|
| - Phala / Nito / Akash GPU  | | - 7-Day Review Lock             | | - Waterfall Contingency   |
| - Hardware-Sealed Ed25519   | | - x402 / Payment Channel Bridge | |   * 50% Quorum / 3d Vote  |
| - Encrypted Prompt Gateway  | |   (solana-foundation/pay-kit)   | |   * 20% Max Grant Cap     |
+-----------------------------+ +---------------------------------+ +---------------------------+
        |
        v (Verifies hardware quote once on Devnet)
+------------------------------------------------------------------------------------------------------+
|   [solana-foundation/confidential-compute] Verifier Program (Live on Solana Devnet, Nov 2026)        |
|   - Verifies Intel TDX / AMD SEV-SNP / AWS Nitro / GCP hardware quotes                               |
|   - Writes public Enclave Attestation PDA bound to enclave_signer pubkey + slot + expiry             |
|   - Any Solana program (sassol_escrow) validates enclave trust in <= 1,500 Compute Units             |
+------------------------------------------------------------------------------------------------------+
```

---

## 2. Why Solana Strictly Upgrades Pandem's Design

| Architectural Dimension | NEAR Pandem (Legacy) | SASSOL on Solana (2026) |
|---|---|---|
| **Multi-Split Atomicity** | Async cross-contract promises required manual `#[private]` rollback callbacks (`on_release_period`) if any transfer failed. | **100% Atomic Single Transaction.** All 4 CPI token transfers (`steward`, `ops`, `contingency`, `treasury`) succeed together or revert completely with zero partial state divergence. |
| **Token Transfer UX** | Required explicit NEP-141 `storage_deposit` (0.0125 NEAR) registration before every receiver could accept tokens. | **Atomic `init_if_needed` / ATA creation** bundled directly in the user's transaction via Anchor / `@solana/kit`. |
| **On-Chain TEE Verification** | Off-chain quote fetched from NEAR AI Cloud API and displayed in UI; contract only checked an account ID. | **True On-Chain Hardware Verification:** `sassol_escrow::heartbeat` reads the live PDA from `solana-foundation/confidential-compute` in **≤1,500 CU**, proving the heartbeat signer key lives inside attested Intel TDX / AMD SEV-SNP silicon! |
| **Inference Metering & Billing** | Custom off-chain script calling a contract draw method per request (high latency/gas per call). | **`solana-foundation/payment-channels` + `pay-kit` (x402 / MPP):** Authorize a spending cap once from the 30% Ops Reserve, stream metered per-token vouchers off-chain at zero latency, and settle in a single ~200ms Solana transaction. |
| **Privacy Payment Rails** | NEAR Intents 1Click (mainnet only, had to be mocked on testnet). | **Devnet-Testable Native Privacy:** SPL `token_interface` supports **Token-2022 Confidential Balances** (encrypted amounts + auditor key) today, plus **Solana Privacy Rings** (Helius, mainnet Nov 10, 2026) for shielded pools and **Jupiter Ultra / Mayan** for cross-chain USDC on-ramping. |

---

## 3. On-Chain Program Suite (`programs/`)

### Program 1: `sassol_escrow` (Priority 1 — Shipped in M2)
- Written in Rust using **Anchor 1.2.x** with `anchor-spl::token_interface` (SPL + Token-2022 agnostic).
- **Instructions:**
  - `initialize_config(treasury, cc_verifier_program, fee_bps, ops_bps, contingency_bps)`
  - `register_product(steward, enclave_signer, enclave_attestation_pda, price_per_period, period_secs, grace_secs, metadata_uri)`
  - `approve_product(product_id)`
  - `subscribe(product_id, periods, refund_to)` — single atomic deposit into `AgreementVault` PDA
  - `heartbeat(product_id, period, attestation_hash)` — validates `enclave_signer` + checks `solana-foundation/confidential-compute` PDA when attached
  - `release_period(agreement_id)` — permissionless crank executing atomic 4-way zero-leak split
  - `declare_abandoned(product_id, reason_code)` — steward killswitch
  - `claim_refund(agreement_id)` — permissionless crank returning unreleased periods (+ 20% contingency if abandoned)

### Program 2: `sassol_budget` (Priority 2 — Parallel Lane in M5)
- Manages the 30% `OpsVault` operational compute reserve per product.
- Enforces:
  - **120% Burst Period Draw Cap** (prevents sudden drain during traffic spikes)
  - **±15% Inference Cost Dampener** (smooths per-epoch cost volatility)
  - **7-Day Review Lock** on excess steward withdrawals
  - **Payment Channel / x402 Settlement Drawer:** Allows the attested `enclave_signer` to draw verified SHA-256 inference batch receipts directly to the inference provider's USDC ATA or settle a `solana-foundation/payment-channels` session.

### Program 3: `sassol_registry` (Priority 2 — Parallel Lane in M5)
- On-chain Product Hunt directory + Waterfall Contingency Hub governing the 20% `ContingencyVault`:
  - `upvote_product(product_id)` + deterministic composite score (`Upvotes * (tee_verified ? 2 : 1) + Heartbeat_Streak * 10 + TVL_Bonus`)
  - `create_contingency_proposal(product_id, amount, recipient, description_hash)` — enforces **≤20% max pool cap** per proposal
  - `vote_proposal(proposal_id, approve)` — weighted by active subscriber agreements; requires **50% quorum** within a **3-day window**
  - `execute_proposal(proposal_id)` — releases approved emergency failover / bug-bounty grant from `ContingencyVault`.

---

## 4. Docker Confidential Inference & Agent Stack (`docker/` + `agent/`)

1. **Containerized Runtime (`docker/inference-enclave/Dockerfile`):**
   - Runs a lightweight Node.js / TypeScript enclave daemon (`agent/`) alongside an OpenAI-compatible private inference proxy.
   - Supports two deployment targets from the **same Docker image**:
     - **Target A (Solana Confidential Compute / GCP Confidential Space / Intel TDX / AMD SEV-SNP):** Sidecar generates hardware quote → submits to `solana-foundation/confidential-compute` Devnet verifier → publishes `enclave_attestation_pda`.
     - **Target B (Phala Cloud GPU/CPU TEE):** Deploy with `phala deploy -c docker/docker-compose.yml` for instant Intel TDX + NVIDIA GPU TEE (H200/B300) attestation and OpenAI-compatible confidential LLM endpoints (DeepSeek V4.1, GLM 5.3, Qwen).
2. **Payment Interface (`x402` / Payment Channels):**
   - Inference endpoint (`POST /v1/confidential/chat`) uses `solana-foundation/pay-kit` middleware:
     - Active SASSOL subscribers authenticate with a signed wallet session (checked against on-chain `Agreement` PDA) → inference cost is metered against the product's 30% `OpsVault` via cumulative signed vouchers (`payment-channels`).
     - External autonomous agents without a subscription receive HTTP `402 Payment Required` and pay per-call in USDC via `pay.sh` / `x402` (~200ms settlement).
3. **End-to-End Encryption (E2EE):**
   - Browser fetches the enclave's verified public encryption key (bound to the on-chain attestation PDA) and encrypts prompts client-side before sending; responses return encrypted + signed by `enclave_signer` with a verifiable SHA-256 receipt.

---

## 5. Frontend Architecture (`web/`)

- **Framework:** Next.js 16 (App Router) + React 19 + TypeScript + Tailwind CSS v4.
- **Solana Client:** `@solana/kit` (v8 plugin clients) + `@solana/react` + `@solana/kit-plugin-wallet` (Wallet Standard) + **Codama-generated typed program client** in `packages/shared`.
- **Pages (Minimalist, High-Craft Layout):**
  - `/` — **Discovery & Leaderboard:** Top TEE-verified SaaS/AI services, live 4-way split calculator, 1-click atomic Subscribe drawer.
  - `/agent` — **Confidential Inference Workspace:** Live on-chain Solana Confidential Compute PDA badge (`Verified · Intel TDX / AMD SEV-SNP · <= 1,500 CU`), encrypted prompt chat, real-time x402 / Payment Channel token cost ledger.
  - `/me` — **Subscriber Vault:** Active agreements, visual period-release timeline, countdown to next heartbeat, 1-click Pro-Rata Refund button.
  - `/steward` — **Provider Console:** Product registration, live revenue/ops/contingency vault balances, heartbeat health, and emergency `declare_abandoned` killswitch.
  - `/governance` — **Waterfall Contingency Hub:** Active emergency proposals, quorum progress bars, subscriber voting.
