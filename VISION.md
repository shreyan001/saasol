# VISION.md — SASSOL (Solana Stash / Sol Privos)

> *Draft baseline prepared for stress-testing via `kunchenguid/vision` (`/vision`). Once initial PRs land, run `/vision` to replace speculative statements with commit-evidenced principles.*

## 1. Identity

**SASSOL** is the atomic, hardware-attested billing and private inference escrow layer for SaaS and autonomous AI agents on Solana.

Users lock stablecoins into a non-custodial Solana PDA vault once. Funds stream to creators and GPU TEE inference budgets only while a hardware-verified enclave proves liveness on-chain. If the service dies, stops attesting, or triggers its killswitch, every subscriber recovers 100% of unspent periods plus their 20% contingency buffer in a single atomic transaction.

---

## 2. Core Principles

1. **Contract-First, Atomic-First.** Every dollar split (47.5% Steward / 30% Ops Reserve / 20% Contingency / 2.5% Protocol Fee), heartbeat check, and refund invariant lives in Rust on Solana — never in a trusted backend database. If any leg of a split fails, the entire transaction reverts.
2. **Hardware Proof Over Trust-Me Badges.** "Private AI" without verifiable silicon is marketing theater. Every confidential agent heartbeat and inference receipt binds to an on-chain TEE attestation PDA (`solana-foundation/confidential-compute`, checked in ≤1,500 CU) or an inspectable Intel TDX / AMD SEV-SNP quote.
3. **Latest-Generation Solana Ergonomics.** Build exclusively on `@solana/kit`, `@solana/react`, Codama, Anchor 1.2.x / Pinocchio, LiteSVM/Surfpool, Token-2022 interfaces, and x402/Payment Channels. Legacy `@solana/web3.js` v1 debt is forbidden.
4. **Consumer Protection as Default UX.** The primary user action is not "read smart contract hex" — it is *Subscribe with Downside Protection*, *Verify Enclave*, and *1-Click Pro-Rata Refund*. A non-technical user must understand where every cent goes in under 5 seconds.
5. **Zero-Friction Machine Economy.** Autonomous agents must be able to pay for Dockerized confidential inference per token from the 30% Ops Reserve via x402 / Payment Channels without human checkout screens or exposed root wallets.

---

## 3. What SASSOL Refuses to Become

- **Not a Cluttered Hackathon Dashboard (Pandem Postmortem):** SASSOL refuses to repeat Pandem's fragmented UX, noisy wallet-extension popups, unstyled multi-tab forms, or mock-only on-ramp pages that break immersion. Every screen must look like a shipped consumer fintech + developer tool.
- **Not Custodial SaaS Billing:** No platform admin key can ever sweep subscriber escrow vaults or block a valid `claim_refund` after grace expiry or killswitch.
- **Not Fake "AI Wrapper" Crypto:** AI and Solana must each do irreplaceable work — Solana enforces escrow, attestation verification, and metered machine settlement; the Docker TEE enclave executes private inference and signs verifiable receipts.
- **Not Over-Engineered Before Shipping Devnet:** Stage 1 (`sassol_escrow` + Attested Heartbeat + Private Docker Inference + Minimalist UI) ships end-to-end on Devnet first. Governance (`sassol_registry`) and Payment Channel batch settlement (`sassol_budget`) layer cleanly on top without blocking the core demo.

---

## 4. Hard Fault-Lines (For `/vision` Stress-Testing)

1. **Privacy vs. Devnet Demo Reliability:** Should Stage 1 use standard SPL USDC + Token-2022 interface (works in every Devnet wallet today) while keeping Token-2022 Confidential Balances & Solana Privacy Rings as an opt-in privacy toggle, OR block the demo waiting for wallet support of encrypted balances? *(Default stance: SPL + Token-2022 `token_interface` on Devnet for universal wallet UX + live Privacy Mode toggle showcasing Confidential Balances / Privacy Rings architecture.)*
2. **On-Chain Enclave Verification vs. Local Dev Mode:** When judges run the repo locally without an AMD SEV-SNP / Intel TDX bare-metal server, how should attestation behave? *(Default stance: Live Devnet integration with `solana-foundation/confidential-compute` verifier PDA + Phala/Nito real quote verification when deployed, with a clearly badged deterministic Devnet simulator fallback for local judge testing — never silently faking a pass.)*
3. **Single Monolithic Program vs. 3 Modular Programs:** Should we deploy 1 unified Anchor program for speed or 3 modular programs (`sassol_escrow`, `sassol_budget`, `sassol_registry`)? *(Default stance: Build `sassol_escrow` first to 100% Devnet completion in M2–M4, then expand cleanly into `sassol_budget` and `sassol_registry` in parallel lanes via M5 so the hackathon submission is guaranteed rock-solid even under tight deadlines.)*
