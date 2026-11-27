# VISION.md — SASSOL (Solana Stash / Sol Privos)

> *Baseline vision aligned with `research/01–04`. Ready for stress-testing via `kunchenguid/vision` (`/vision`).*

## 1. Identity

**SASSOL** is a consumer-first private SaaS & private inference platform, product catalog, and non-token retail fundraising protocol on Solana.

It combines the polish and discoverability of a modern software store with **contract-verified privacy, auditable information-flow trails, and escrow-protected economics**:
- **Consumers** pay privately (even at a modest privacy premium) for everyday SaaS and AI applications — notes, social tools, research agents, enterprise clouds — and receive on-chain certification of what data is collected, where it runs, that **zero data is used for training**, and automatic pro-rata refunds if anything is mishandled or abandoned. They can also deploy the software on their own personal servers with their own stack.
- **Proprietary Builders** host traditional SaaS and raise non-dilutive retail capital via **pre-launch yearly bets** and **escrow-protected lifetime-deal (LTD) contracts** — **without launching speculative tokens or being forced to open-source their proprietary code**.
- **Open-Source Stewards** take properly licensed open-source repositories that normal users cannot self-host, handle all backend YAML, Docker inference/app containers, deployments, and future migration scripts, and earn a transparent cut while operating private subscriptions on Solana.

---

## 2. Core Principles

1. **Consumer-First Clarity & Safety Over Ideology.** SASSOL is **not** aggressive CROPS purism. Users do not want to compile source code to take private notes; founders do not want to give away proprietary IP on Day 1. Instead, on-chain **Service & Data-Flow Agreements (Agreements-as-Proofs)** paired with hardware TEE / ZK verification provide clear, enforceable proof of safety and automatic financial recourse.
2. **Contract-Verified Data Trails, Zero-Training By Default.** Every listed service anchors a hashed `DataFlowAgreement` on Solana declaring data boundaries, deployment topology, zero-training guarantees, and mishandling remedies — reinforced by `solana-foundation/confidential-compute` hardware attestation (≤1,500 CU lookup) and signed execution receipts.
3. **Guaranteed Developer Revenue, Deterred Bad Actors.** Subscribers fund escrows upfront (yearly bets, LTDs, or recurring periods), giving good builders and stewards guaranteed, locked future cash flow. Funds unlock only on verified launch and ongoing liveness — making rug pulls economically impossible.
4. **Stewardship Unlocks Open Source for Everyone.** Great open-source tools fail to reach everyday users because DevOps, YAML, Docker inference, and private cloud ops are hard. Stewards bridge that gap professionally, and can optionally open maintenance and model hosting to **open bidding** so external open-source contributors earn from the same rail.
5. **Optional, Incentive-Aligned Decentralization.** Founders keep their IP by default — or set an on-chain **Subscription-Milestone Open-Source Pledge** (open-sourcing the project once $N$ future subscriptions are committed) so early adopters literally crowd-fund open public software.
6. **Best-of-Solana Contract Composability.** Pair custom `sassol_escrow` (locked pre-launch bets, LTD vesting, atomic 4-way splits, TEE heartbeat gating, pro-rata refunds) with Solana Foundation's audited **`Subscriptions & Allowances`** (recurring renewals + capped AI agent allowances), **`pay-kit` (`x402`/`MPP`) + `Payment Channels`** (metered private inference), and **Token-2022 Confidential Balances / Helius Privacy Rings**.

---

## 3. What SASSOL Refuses to Become

- **Not Aggressive CROPS:** We never reject great proprietary SaaS solely because its repo is closed, as long as it commits to an auditable on-chain `DataFlowAgreement`, verified execution/TEE proofs, and escrow protection.
- **Not a Speculative Token Launchpad:** Funding comes from real customers buying future yearly contracts or protected lifetime deals — never pump-and-dump coins.
- **Not Just a GPU Wrapper:** Private inference is one pillar; the platform hosts full, serious SaaS applications (proprietary and steward-operated open source) plus BYO personal-server deployment scripts.
- **Not a Cluttered Hackathon Dashboard (Pandem Postmortem):** Every screen must feel like a high-craft consumer product store (Braun / Teenage Engineering / Linear clarity) with zero fragile wallet overlays or unreadable raw hex dumps.

---

## 4. Fault-Lines to Stress-Test via `/vision`

1. **Proprietary Proof Rigor vs. Builder Friction:** What is the minimum verifiable proof required to earn the **"Certified Private"** badge on a proprietary app — `DataFlowAgreement` hash + `Solana Confidential Compute` Devnet PDA attestation, or also signed per-request trace logs?
2. **Pre-Launch Bet Escrow Deadlines:** If a builder raises 100 yearly contracts pre-launch and slips by 2 weeks, should `launch_deadline_ts` auto-unlock 100% refunds immediately, or allow a single subscriber-voted extension?
3. **Payment Privacy Honesty:** How prominently should the checkout UI explain the distinction between **amount confidentiality** (Token-2022 Confidential Balances / Default Privacy Ring) vs. **full address anonymity** (Enterprise Custom Rings) so users never hold false privacy assumptions?
