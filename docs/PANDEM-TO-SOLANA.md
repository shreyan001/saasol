# PANDEM-TO-SOLANA.md — Migration Map & Pandem UX Postmortem

This document maps every core concept, contract, and lesson from Shreyan's prior NEAR build ([`shreyan001/pandem`](https://github.com/shreyan001/pandem)) into **SASSOL (`shreyan001/saasol`)**.

> **Rule:** We port the **economic invariants, intentions, and battle-tested conclusions** — NOT the NEAR async boilerplate or the old Pandem UI.

---

## 1. Why Pandem Failed on UX (What We Fix From Day 1)

| Pandem Failure Mode | Root Cause in Pandem | SASSOL Fix |
|---|---|---|
| **Cluttered, developer-heavy UI** | Too many disconnected routes (`/components`, `/onramp`, raw JSON dumps) with inconsistent visual hierarchy. | Unified **Braun / Teenage Engineering minimalist design system** with 5 focused views (`/`, `/agent`, `/me`, `/steward`, `/governance`), crisp visual money-flow bars, and zero dead demo pages. |
| **Wallet extension noise & hydration errors** | Fragile `@hot-labs/near-connect` extension disconnects and raw script hydration mismatches. | Modern **Wallet Standard** via `@solana/kit-plugin-wallet` + `@solana/react`, clean client-only wallet boundary, graceful Devnet switcher, and built-in Devnet faucet helper. |
| **Mock-only cross-chain on-ramp** | NEAR Intents 1Click had no testnet, forcing `/onramp` to be a dry-quote simulation. | **Real Devnet execution everywhere:** Native SPL/Token-2022 atomic deposits, live `Solana Confidential Compute` Devnet verifier, and live Devnet `x402` / Payment Channel settlement. |
| **Off-chain-only TEE trust** | NEAR contract trusted an account ID without verifying hardware attestation on-chain. | **`sassol_escrow` verifies the `solana-foundation/confidential-compute` PDA on-chain** in ≤1,500 CU during `heartbeat`. |

---

## 2. 1-to-1 Technical Migration Matrix (NEAR → Solana)

| Domain | NEAR Pandem (`shreyan001/pandem`) | Solana SASSOL (`shreyan001/saasol`) |
|---|---|---|
| **Smart Contract Framework** | `near-sdk 5.30.1` (`cargo-near`) compiled to Wasm | **Anchor 1.2.x** (default) / **Pinocchio 0.11+** compiled to SBF |
| **Escrow Contract** | `contracts/escrow` (`ft_on_transfer`, `heartbeat`, `release_period`, `declare_abandoned`, `claim_refund`) | `programs/sassol_escrow` (PDAs: `ProtocolConfig`, `Product`, `Agreement`, `AgreementVault`, `OpsVault`, `ContingencyVault`) |
| **Token Standard** | NEP-141 (`wrap.testnet` / USDC) + manual `0.0125 NEAR` `storage_deposit` | **SPL Token + Token-2022 (`token_interface`)** with atomic ATA creation + Confidential Balances compatibility |
| **4-Way Split Engine** | 47.5% Steward / 30% Ops / 20% Contingency / 2.5% Treasury (async promise + `#[private]` rollback callback) | Identical zero-leak integer math (`250 / 3000 / 2000 / remainder bps`) executed **atomically in 1 Solana transaction** |
| **Ops Budget Contract** | `contracts/budget` (120% burst cap, ±15% dampener, 7-day review lock) | `programs/sassol_budget` + **`solana-foundation/payment-channels`** & **`pay-kit` (x402/MPP)** settlement drawer |
| **Registry & Governance** | `contracts/registry` (Product Hunt leaderboard, TEE 2x score, Waterfall Contingency Hub: 50% quorum, 3d vote, 20% cap) | `programs/sassol_registry` (PDA proposals & subscriber agreement-weighted voting) |
| **Scoped Agent Keys** | NEAR Function-Call Access Key (whitelisted to `heartbeat`, `release_period`, `claim_refund`) | **Hardware-sealed `enclave_signer` Ed25519 key** scoped in Rust program access control + verified via `solana-foundation/confidential-compute` PDA (optionally gas-sponsored via **Kora**) |
| **Private AI / TEE** | NEAR AI Cloud (`Qwen/Qwen3.8-27B`, Intel TDX + NVIDIA NRAS) | **Docker Confidential Enclave** verified on-chain via **`solana-foundation/confidential-compute`** (Intel TDX / AMD SEV-SNP) + **Phala Cloud GPU TEE** / **Nito/Tinfoil** / **Akash** |
| **Privacy & Intents Rail** | NEAR Intents 1Click Defuser | **x402 / MPP (`pay-kit`) + Payment Channels** for metered machine payments; **Token-2022 Confidential Balances & Helius Solana Privacy Rings** for payment privacy; **Jupiter Ultra / Mayan** for cross-chain USDC swaps |
| **Testing Harness** | `near-sdk` VMContextBuilder unit tests | **LiteSVM / Mollusk** (fast Rust unit tests) + **Surfpool** (local mainnet/devnet fork integration tests) |
| **Frontend SDK** | `near-api-js 7.5.3` + `@hot-labs/near-connect` | **`@solana/kit` (v8)** + **`@solana/react`** + **`@solana/kit-plugin-wallet`** + **Codama** typed client |
| **Parallel Orchestration** | `kunchenguid/firstmate` (`FIRSTMATE_PROMPT.md`) | `kunchenguid/firstmate` + **`Fission-AI/openspec`** + **`kunchenguid/vision`** + **`solana-foundation/solana-dev-skill`** |
