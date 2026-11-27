# Resources, Upstream Repos & Agent Skills Index

Direct extraction links for Antigravity (`agy`), First Mate workers, and OpenSpec agents. Always pull latest conventions from these primary sources instead of relying on outdated Solana v1 patterns.

---

## 1. Agent Skills to Install & Load

| Skill / Tool | Install Command | Source URL | Purpose in SASSOL |
|---|---|---|---|
| **Solana Dev Skill** | `npx skills add solana-foundation/solana-dev-skill` | https://github.com/solana-foundation/solana-dev-skill | Latest Solana stack: `@solana/kit` v8, `@solana/react`, `@solana/kit-plugin-wallet`, Anchor 1.2.x, Pinocchio 0.11+, Codama IDL codegen, LiteSVM/Mollusk/Surfpool testing, Kora gasless, security checklists. |
| **Colosseum Resources** | `npx skills add ColosseumOrg/colosseum-resources` | https://github.com/ColosseumOrg/colosseum-resources | Official Solana hackathon ecosystem tooling, RPCs, infrastructure picks, and sponsor/track guidance. |
| **Solana Skills Marketplace** | `npx skills add sendaifun/skills` | https://www.solanaskills.com/ | 100+ Solana DeFi, payments, and AI agent skills, MCPs, and CLIs by SendAI & Superteam. |
| **First Mate (Parallel Crew)** | `git clone https://github.com/kunchenguid/firstmate` | https://github.com/kunchenguid/firstmate | Parallel multi-agent orchestration across isolated git worktrees (`fm/<task>`) with Antigravity CLI (`agy`) supervision. |
| **Vision Skill** | `npx skills add kunchenguid/vision -g` | https://github.com/kunchenguid/vision | Evidence-based `VISION.md` drafting and fault-line hypothetical stress-testing via `lavish-axi`. |
| **OpenSpec (Code-Spec)** | `npm install -g @fission-ai/openspec` | https://github.com/Fission-AI/openspec | Spec-driven development (`proposal -> specs -> design -> tasks -> apply -> archive`) preventing drift across parallel agents. |

---

## 2. Core Solana AI, Confidential Compute & Payments Infrastructure (Nov 2026)

| Component | URL | Key Capabilities to Extract |
|---|---|---|
| **Solana Confidential Compute (Docs & Portal)** | https://solana.ai/confidential-compute | Overview of Devnet TEE verifier program, AMD SEV-SNP / Intel TDX attestation flow, ≤1,500 CU on-chain check, enclave sidecar daemon, Docker image. |
| **Solana Confidential Compute (GitHub)** | https://github.com/solana-foundation/confidential-compute | Source for `programs/solana-confidential-compute-verifier`, `programs/solana-confidential-compute-consumer-reference` (exact CPI/account check pattern!), `sdks/typescript`, and `deploy/gcp`. |
| **Solana AI Hub** | https://solana.ai/ | Hub for `pay.sh`, Payment Channels, x402, Confidential Compute, Solana MCP, Solana Agent Kit, Agent Registry (`8004-solana`). |
| **Awesome Solana AI** | https://github.com/solana-foundation/awesome-solana-ai | Curated directory of Solana AI frameworks, private compute providers (AgenC, Arcium, etc.), and agent tooling. |
| **Solana Pay Kit (x402 & MPP)** | https://github.com/solana-foundation/pay-kit | TypeScript & Rust SDKs for HTTP 402 agentic stablecoin payments: `x402` (single recipient) and `MPP` (multi-recipient splits + sponsored fee payer). |
| **Solana Payment Channels** | https://github.com/solana-foundation/payment-channels | Non-custodial off-chain metered vouchers + single on-chain settlement for per-token LLM inference (`x402 upto`, `MPP session`). |
| **Solana Privacy Hub & Rings** | https://solana.com/privacy | Comparison of Token-2022 Confidential Balances, Helius Solana Privacy Rings (mainnet Nov 10, 2026), and Solana Private Channels. |
| **Token-2022 Confidential Balances Sample** | https://github.com/solana-foundation/Confidential-Balances-Sample | Rust end-to-end reference for Token-2022 encrypted balances & confidential transfers. |
| **Solana MCP** | https://github.com/solana-foundation/solana-mcp | Official Solana Model Context Protocol server for agent RPC & program queries. |

---

## 3. Private Inference & Docker TEE Providers on Solana

| Provider | URL | Role in SASSOL |
|---|---|---|
| **Nito / Tinfoil (Solana Confidential Chat)** | https://solana.ai/blog/nito-solana-confidential-compute | Reference E2EE confidential inference architecture paired with `solana-foundation/confidential-compute`. |
| **Phala Cloud (Docker Compose GPU/CPU TEE)** | https://phala.com/confidential-vm | `phala deploy -c docker-compose.yml` deploys standard Docker inference containers into Intel TDX + NVIDIA GPU TEE (H200/B300) with hardware quotes & OpenAI-compatible confidential endpoints. |
| **Akash Network (Solana + Confidential Compute)** | https://akash.network/blog/why-we-selected-solana-for-akash/ | Decentralized containerized GPU inference with Confidential Compute and Solana settlement integration. |
| **Arcium / MagicBlock / Nosana / io.net** | https://solana.com/privacy | Ecosystem privacy compute (MPC/TEE Ephemeral Rollups) and decentralized GPU networks on Solana. |

---

## 4. Prior Work & Hackathon Context

| Reference | URL | Notes |
|---|---|---|
| **Prior NEAR Build (Pandem)** | https://github.com/shreyan001/pandem | Source of economic invariants (47.5/30/20/2.5 split, heartbeat gating, killswitch, Waterfall Contingency Hub, Product Hunt TEE 2x scoring). **Do NOT copy UI or NEAR async patterns verbatim.** |
| **Dev3Pack Global Hackathon** | https://app.dev3pack.xyz/ / https://hack.dev3pack.xyz/ | Nov 27–29, 2026. Requirements: Unique Rust Solana program on Devnet, deployment addresses in README, **Public GitHub repo**, <3-min demo video + live link. |
