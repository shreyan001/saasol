# SASSOL (Solana Stash / Sol Privos)

**Decentralized, Hardware-Attested SaaS & Private AI Agent Subscription Escrow on Solana**

> Built for the **Dev3Pack Global Solana Hackathon (Nov 27–29, 2026)**
> - **Target Track 1:** Best App Overall on Solana ($5,000 USDC)
> - **Target Track 2:** Best Agentic App on Solana — AI ($250 USDC)
> - **Successor to:** [`shreyan001/pandem`](https://github.com/shreyan001/pandem) (NEAR Protocol build, rebuilt from first principles for the latest 2026 Solana stack with a ground-up UX overhaul)

---

## 1. What SASSOL Solves

Recurring SaaS and AI agent subscriptions are broken in both Web2 and Web3:
- **Web2 (Stripe/Cards):** Chargeback penalties ($15–$25), 3–5% cross-border FX drag, unilateral account freezes, and zero privacy over user prompts or billing metadata.
- **Web3 (Upfront Transfers):** Irreversible lump-sum payments expose subscribers to 100% rug/abandonment risk, while AI agents operate as opaque black boxes with no proof of hardware confidentiality or liveness.

**SASSOL** replaces both with an **atomic, non-custodial Solana subscription escrow** paired with **on-chain TEE attestation (`Solana Confidential Compute`)** and **metered agentic payments (`x402` / `Solana Payment Channels`)**:

1. **Single-Tx Atomic Subscription:** Subscribers deposit USDC (SPL / Token-2022) directly into a Program Derived Address (PDA) escrow vault in one Solana transaction (~200ms finality, ~$0.0013 fee).
2. **Hardware-Attested Heartbeats (≤1,500 CU):** An autonomous Docker inference agent running inside a Confidential VM (Intel TDX / AMD SEV-SNP) verifies its enclave key on Solana via `solana-foundation/confidential-compute`. Each period release requires a valid heartbeat signed by the attested enclave key.
3. **Atomic 4-Way Deterministic Split (Zero Rounding Leak):**
   - `47.5%` → **Service Steward** (creator revenue, settled immediately)
   - `30.0%` → **Operational Reserve PDA (`sassol_budget`)** (funds Docker/GPU TEE inference via Payment Channels / x402 with ±15% dampener & 120% burst cap)
   - `20.0%` → **Contingency Buffer PDA (`sassol_registry`)** (subscriber-governed Waterfall Contingency Hub OR 100% refundable upon abandonment)
   - `2.5%` → **Protocol Treasury**
4. **Instant Killswitch & Pro-Rata Refunds:** If heartbeats stop past the grace window or the steward triggers `declare_abandoned`, any subscriber claims 100% of unreleased periods + their 20% contingency share in one atomic transaction.

---

## 2. Hackathon Qualification Checklist (Dev3Pack Nov 2026)

- [ ] **Unique Rust Solana Program** (Anchor 1.2.x / Pinocchio) deployed to **Solana Devnet**
- [ ] **Devnet Program Deployment Addresses** listed in this README (see §3 below — populate in M4)
- [ ] **Repository Visibility:** Currently **Private** during sprint — **FLIP TO PUBLIC** before Dev3Pack submission deadline (mandatory requirement)
- [ ] **Live Demo URL + Demo Video (< 3 minutes)** showing end-to-end Devnet tx receipts + TEE attestation + killswitch/refund
- [ ] **Deep Solana SDK Usage (Bonus Points):** `@solana/kit`, `@solana/react`, `@solana/kit-plugin-wallet`, Codama IDL client, `solana-foundation/confidential-compute`, `solana-foundation/pay-kit` (x402/MPP), `solana-foundation/payment-channels`

---

## 3. Deployed Program Addresses (Solana Devnet)

> *Populated automatically upon Milestone M4 deployment.*

| Program | Framework | Devnet Program ID | Explorer Link |
|---|---|---|---|
| `sassol_escrow` | Anchor 1.2.x | `TBD (M4)` | — |
| `sassol_budget` | Anchor 1.2.x | `TBD (M4)` | — |
| `sassol_registry` | Anchor 1.2.x | `TBD (M4)` | — |
| `confidential_compute_verifier` | Upstream (`solana-foundation/confidential-compute`) | Verify from upstream devnet config | `https://solana.ai/confidential-compute` |

---

## 4. Repository Layout (Baseline Handoff Pack)

```text
saasol/
├── AGENTS.md                           # Master engineering & architecture contract for all AI agents
├── CLAUDE.md                           # Points to AGENTS.md
├── GEMINI.md                           # Points to AGENTS.md
├── VISION.md                           # Project vision baseline (stress-test via kunchenguid/vision)
├── FIRSTMATE_PROMPT.md                 # Paste-ready parallel crew kickoff for kunchenguid/firstmate in agy
├── docs/
│   ├── PRD.md                          # Product requirements & hackathon track alignment
│   ├── ARCHITECTURE.md                 # Solana PDAs, Confidential Compute, Payment Channels & Docker TEE
│   ├── PANDEM-TO-SOLANA.md             # 1-to-1 migration map from NEAR Pandem + UX failure postmortem
│   ├── INFERENCE-AND-PAYMENTS-RESEARCH.md  # Deep dive: Privacy rails, x402/MPP, Solana TEE & GPU providers
│   ├── MILESTONES.md                   # Parallel-ready M0–M6 build plan with TDD exit gates
│   └── WORK-SPLIT.md                   # Strict worktree file-ownership lanes (C / I / W / Q)
├── context/
│   └── RESOURCES-AND-SKILLS.md         # Direct links & npx skills install commands for agent extraction
├── openspec/
│   ├── config.yaml                     # OpenSpec (Fission-AI/openspec) spec-driven workflow config
│   └── specs/
│       └── escrow-core.md              # Normative TDD specification for sassol_escrow invariants
├── docker/
│   ├── docker-compose.yml              # Local + Phala/TDX CVM deployment stack for private inference
│   └── inference-enclave/
│       └── Dockerfile                  # Hardened container scaffold for attested inference + heartbeat daemon
└── (generated in M1)
    ├── programs/                       # Anchor 1.2.x Rust workspace (sassol_escrow, sassol_budget, sassol_registry)
    ├── packages/shared/                # Codama-generated TS clients, constants, math invariants
    ├── agent/                          # Enclave daemon: TEE quote prover, heartbeat signer, x402/channel meter
    └── web/                            # Next.js 16 + @solana/kit + @solana/react minimalist storefront
```

---

## 5. Quickstart: Install Skills & Launch Parallel Crew (`agy` + First Mate)

### Step 1: Install Required Agent Skills
```bash
# Latest Solana stack (Anchor 1.2, Pinocchio, @solana/kit, Codama, LiteSVM, Surfpool)
npx skills add solana-foundation/solana-dev-skill

# Colosseum Solana ecosystem resources
npx skills add ColosseumOrg/colosseum-resources

# Solana community skills marketplace (solanaskills.com)
npx skills add sendaifun/skills

# Vision stress-testing skill (kunchenguid/vision)
npx skills add kunchenguid/vision -g

# OpenSpec CLI (Fission-AI/openspec)
npm install -g @fission-ai/openspec
openspec init
```

### Step 2: Launch Parallel Agents with First Mate (`kunchenguid/firstmate`)
```bash
# In your firstmate directory with Antigravity CLI (agy)
cd firstmate && agy
```
Paste the contents of [`FIRSTMATE_PROMPT.md`](FIRSTMATE_PROMPT.md) to spin up isolated worktree workers across **Lane C (Solana Programs)**, **Lane I (Docker TEE Inference & Payment Channels)**, **Lane W (Next.js + `@solana/kit` UI)**, and **Lane Q (LiteSVM/Surfpool Tests & Devnet Deploy)**.

---

## 6. License

MIT License.
