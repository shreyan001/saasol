# INFERENCE-AND-PAYMENTS-RESEARCH.md — Solana Privacy, Payments & Confidential Inference (Nov 2026)

This dossier answers SASSOL's three core strategic questions using live November 2026 Solana infrastructure.

---

## 1. What Functionalities Are Possible on Solana Today (Nov 2026)?

1. **On-Chain Hardware TEE Verification (`solana-foundation/confidential-compute`, launched Nov 13, 2026):**
   - Built by the Solana Foundation + **Nito (`TryNitoAI`)**; open-source and **live in beta on Solana Devnet**.
   - Supports **Intel TDX**, **AMD SEV-SNP**, **AWS Nitro**, and **GCP** hardware quotes (NVIDIA GPU attestation in progress).
   - **How it works:** A confidential VM generates an Ed25519 signing key sealed inside hardware, signs a quote bound to a recent Solana slot, and submits it to the on-chain verifier program. The verifier writes a public PDA record (`key`, `hardware_type`, `expiry`). Any Solana program (like `sassol_escrow`) validates that record in **≤1,500 Compute Units**.
   - **Included in the kit:** Devnet verifier program, `solana-confidential-compute-consumer-reference` Rust helper, TypeScript SDK, enclave sidecar daemon, CLI, and Docker image.
   - *Honest Caveat:* Currently **unaudited Devnet beta** — explicitly badge this in the UI and README.

2. **Atomic Escrow + Token-2022 Dual Support:**
   - Using `anchor-spl::token_interface`, one Solana program handles both standard SPL USDC and **Token-2022 Confidential Balances** (encrypted amounts/balances with optional auditor key) in a single atomic transaction (~200ms finality, ~$0.0013 median fee).

3. **Programmable Machine Payments at 1M+ TPS (`pay-kit` & `payment-channels`):**
   - Agents no longer need per-call wallet popups or custodial prepaid API credits. Solana's open **x402**, **MPP**, and **Payment Channels** stack settles metered per-token inference natively in USDC.

---

## 2. Alternatives to NEAR Intents for Privacy & Cross-Chain / Agentic Payments

NEAR Intents solved two separate jobs in Pandem: (A) privacy/confidential swaps & routing, and (B) 1-click cross-chain + agentic payments. On Solana (Nov 2026), we replace it with purpose-built, superior Solana-native primitives:

| Job | Recommended Solana Replacement | Status (Nov 2026) | Best Fit in SASSOL |
|---|---|---|---|
| **Agentic & Metered API Payments** | **`solana-foundation/pay-kit` (x402 & MPP)** + **`solana-foundation/payment-channels`** (`pay.sh`) | **Live (Mainnet & Devnet)** | **Primary Choice.** `x402` handles pay-per-call HTTP 402 inference; `MPP` supports multi-recipient splits + sponsored gas; `Payment Channels` lets the 30% Ops Reserve authorize a cap once, stream off-chain per-token vouchers, and settle in 1 tx. |
| **Private Payment Amounts (Same Mint)** | **Token-2022 Confidential Balances** (`solana-foundation/Confidential-Balances-Sample`) | **Live (Mainnet & Devnet)** | **Primary Privacy Toggle.** Encrypts transfer amounts & balances on-chain using ZK proofs + optional compliance auditor key. Directly compatible with `token_interface` in `sassol_escrow`. |
| **Shielded Pools & Sender/Asset Privacy** | **Solana Privacy Rings (by Helius)** (`solana.com/privacy`) | **Default Ring Mainnet (Nov 10, 2026)**; Custom Rings in audit | **Stage 2 Privacy Rail.** Programmable shielded pools supporting SOL, SPL, and Token-2022 with encrypted balances & conditional settlement. |
| **Cross-Chain 1-Click Deposit On-Ramp** | **Jupiter Ultra / Mayan Swift / deBridge DLN** | **Live (Mainnet)** | **Edge On-Ramp Replacement.** Intent-based cross-chain solvers converting ETH / Base / Arbitrum assets into Solana USDC in a single user signature. |
| **Gasless Agent / Subscriber UX** | **Kora** (Solana gasless/sponsored-fee relayer in `solana-dev-skill`) | **Live** | Allows the Docker enclave or new subscribers to pay fees in USDC or sponsor heartbeat gas cleanly. |

---

## 3. Private / Docker Inference Providers Compatible with Solana

SASSOL requires **Docker-deployable, privacy-preserving AI inference** paid via Solana contracts. Here is the verified November 2026 landscape:

| Provider | Hardware / Privacy Model | Docker Deployable? | Solana Integration Path | Recommended Role in SASSOL |
|---|---|---|---|---|
| **Solana Confidential Compute + Docker Enclave** (`solana-foundation/confidential-compute` + GCP Confidential Space / Nito / Tinfoil) | **Intel TDX / AMD SEV-SNP** (on-chain Solana Devnet attestation PDA checked in ≤1,500 CU) | **Yes** (ships sidecar Docker image + Terraform/GCP deploy) | **Native Solana Program Verification** (`consumer-reference` crate) | **PRIMARY ATTESTATION RAIL.** Run our `docker/inference-enclave` container with the CC sidecar so `sassol_escrow::heartbeat` verifies hardware directly on Solana Devnet. |
| **Phala Cloud (GPU & CPU TEE)** (`phala.com/confidential-vm`) | **Intel TDX + NVIDIA GPU TEE (H200 / B300)** with signed hardware quotes + compose-hash proof | **Yes — 1 command:** `phala deploy -c docker-compose.yml` | OpenAI-compatible confidential endpoints (DeepSeek V4.1, GLM 5.3, Qwen) + JSON attestation quotes verifiable alongside Solana settlement | **PRIMARY GPU TEE INFERENCE BACKEND.** Fastest path to real encrypted GPU inference during a 48-hour hackathon without provisioning bare-metal H100s. |
| **Akash Network (on Solana)** (`akash.network`) | Decentralized Docker GPU cloud + **Akash Confidential Compute** (launched Jul 2026; Solana integration Oct 2026) | **Yes** (SDL / Docker container deploy, ~$1.40–$2.20/hr H100) | Native Solana settlement ecosystem | **Secondary Decentralized GPU Fallback** for self-hosted open-weight Docker models (vLLM / Ollama). |
| **io.net / Nosana** | Decentralized Solana GPU compute marketplaces (~$1.50–$2.50/hr H100; PoW/reputation verification) | **Yes** (Docker / vLLM containers) | Solana-native tokens & billing | **Cost-Optimized Scale Tier** (non-TEE standard inference when privacy toggle is off). |
| **Arcium / MagicBlock** | **Arcium** (MPC confidential compute network on Solana); **MagicBlock** (TEE Ephemeral Rollups on Solana) | Specialized MXE / Ephemeral Rollup runtimes (not raw LLM Docker GPU) | Native Solana CPI / delegation | **Stage 2 Private On-Chain State** (confidential voting tallies in `sassol_registry` or private order routing). |

---

## 4. Recommended Winning Architecture for Dev3Pack (48-Hour Execution)

Combine **the three strongest Solana-native primitives** into one cohesive loop:
1. **Contract Layer:** `sassol_escrow` (+ `sassol_budget` & `sassol_registry`) in **Anchor 1.2.x** using `token_interface` (SPL + Token-2022).
2. **Attestation Layer:** **`solana-foundation/confidential-compute`** Devnet verifier PDA checked on-chain during `heartbeat` (≤1,500 CU).
3. **Inference + Machine Payment Layer:** Our **Dockerized Inference Enclave** (`docker/inference-enclave`) backed by **Phala GPU TEE** (or Nito/Tinfoil confidential router) and metered via **`solana-foundation/pay-kit` (x402 / Payment Channels)** drawing from the 30% Ops Reserve!
