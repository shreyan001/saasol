# SASSOL (Solana Stash / Sol Privos)

**Consumer-First Private SaaS, Certified Data-Flow Trails & Contract-Backed Subscription Fundraising on Solana**

> Built for the **Dev3Pack Global Solana Hackathon (Nov 27–29, 2026)**
> - **Target Track 1:** Best App Overall on Solana ($5,000 USDC)
> - **Target Track 2:** Best Agentic App on Solana — AI ($250 USDC)
> - **Evolved from:** [`shreyan001/pandem`](https://github.com/shreyan001/pandem) (rebuilt from first principles for the November 2026 Solana stack with a ground-up UX overhaul and broader consumer-first SaaS thesis)

---

## 1. What SASSOL Is

**SASSOL** is a complete consumer-first platform and product catalog on Solana where users pay privately for private SaaS applications and private AI inference — receiving **contract-verified on-chain certification and an auditable data-flow trail** proving how their information flows, where it executes, that **zero data is used for training**, and guaranteed refund recourse if anything is mishandled or abandoned.

It brings four synergistic capabilities into one unified Solana protocol:
1. **Proprietary Attested SaaS (No Forced Day-1 Open-Sourcing):** Unlike aggressive CROPS purism, builders do not have to give up proprietary IP. Instead, they anchor a verifiable on-chain **Service & Data-Flow Agreement** ("Agreements-as-Proofs") backed by hardware TEE / ZK verification (`solana-foundation/confidential-compute`, ≤1,500 CU).
2. **Steward-Operated Open-Source SaaS:** Technical Stewards package properly licensed open-source repositories (which everyday users cannot self-host without DevOps/YAML/Docker expertise), manage backend YAML, Docker inference/app containers, enterprise private clouds, and personal-server deployment scripts — earning a protocol-enforced cut (`47.5%`).
3. **Non-Token Retail Fundraising (Pre-Launch Bets, Yearly & LTD Contracts):** Builders raise non-dilutive retail funding from early adopters via **pre-launch yearly subscription contracts** and **escrow-protected lifetime deals (LTDs)** — backed by atomic Solana PDA escrow so backers are 100% protected if a launch misses its deadline or abandons.
4. **Optional Decentralization Pathways & BYO Server Freedom:** Users can always deploy on their own personal servers; founders can optionally pledge to open-source at $N$ committed subscriptions; and Stewards can enable **Open Bidding** so external open-source contributors and operators join maintenance and model hosting.

---

## 2. How the Solana Contracts Work Together

SASSOL composes **three custom Anchor 1.2.x programs** with **Solana's flagship 2026 primitives**:

- **`sassol_escrow` (Custom Anchor 1.2.x, SPL + Token-2022):** Pre-launch yearly bets, LTD vesting, protected subscriptions, on-chain `DataFlowAgreement` hash certification, atomic 4-way split (`47.5%` Steward / `30%` OpsVault / `20%` ContingencyVault / `2.5%` Treasury), attestation-gated heartbeats, launch-deadline & killswitch pro-rata refunds.
- **`sassol_budget` (Custom Anchor 1.2.x):** Autonomous `30% OpsVault` streaming for Docker hosting, storage, and private inference with 120% burst caps and ±15% cost dampeners.
- **`sassol_registry` (Custom Anchor 1.2.x):** Product catalog, non-gameable trust ranking, Waterfall Contingency Hub (`20%`), Subscription-Milestone Open-Source Pledges, and Steward Open-Bidding & Succession.
- **Native Solana Ecosystem Composition:**
  - **`solana-foundation/confidential-compute`** (Devnet beta): Hardware TEE verification (Intel TDX / AMD SEV-SNP / AWS Nitro / GCP) checked on-chain in **≤1,500 CU**.
  - **Solana Foundation `Subscriptions & Allowances`** (Audited, Mainnet & Devnet): Pull-based recurring renewals & capped AI Agent/Steward Fixed Delegation budgets.
  - **`solana-foundation/pay-kit` (`x402`/`MPP`) & `payment-channels`**: Metered per-request private inference & API billing settled in single transactions.
  - **Token-2022 Confidential Balances & Helius Solana Privacy Rings**: Encrypted payment amounts with selective viewing-key disclosure.

---

## 3. Hackathon Qualification Checklist (Dev3Pack Nov 2026)

- [ ] **Unique Rust Solana Program** (Anchor 1.2.x) deployed to **Solana Devnet**
- [ ] **Devnet Program Deployment Addresses** listed in §4 below (populated in M4)
- [ ] **Repository Visibility:** Private during build — **FLIP TO PUBLIC** prior to Dev3Pack submission deadline
- [ ] **Live Demo URL + Demo Video (< 3 minutes)** showing end-to-end Devnet tx receipts + Data-Flow / TEE certification + killswitch/refund
- [ ] **Bonus Points:** Deep use of `@solana/kit`, `@solana/react`, `@solana/kit-plugin-wallet`, Codama, Token-2022 `token_interface`, `confidential-compute`, `Subscriptions & Allowances`, and `pay-kit` (`x402`/`payment-channels`)

---

## 4. Deployed Program Addresses (Solana Devnet)

> *Populated automatically upon Milestone M4 deployment.*

| Program | Framework | Devnet Program ID | Explorer Link |
|---|---|---|---|
| `sassol_escrow` | Anchor 1.2.x | `TBD (M4)` | — |
| `sassol_budget` | Anchor 1.2.x | `TBD (M4)` | — |
| `sassol_registry` | Anchor 1.2.x | `TBD (M4)` | — |
| `confidential_compute_verifier` | Upstream (`solana-foundation/confidential-compute`) | Devnet Verifier | `https://solana.ai/confidential-compute` |

---

## 5. Repository Layout

```text
saasol/
├── AGENTS.md                           # Master engineering & 2026 Solana stack rules for all AI agents
├── CLAUDE.md / GEMINI.md               # Agent entrypoints -> AGENTS.md
├── VISION.md                           # Core consumer-first vision & fault-lines (kunchenguid/vision)
├── FIRSTMATE_PROMPT.md                 # Paste-ready parallel crew kickoff (kunchenguid/firstmate + agy)
├── research/                           # Classified research & thesis knowledge base
│   ├── README.md                       # Research index
│   ├── 01-INTENT-AND-MOTIVATION.md     # True intent, Proprietary vs Steward-OSS, "Not CROPS", synergy
│   ├── 02-FUNDRAISING-AND-DECENTRALIZATION-PATHS.md # Pre-launch yearly/LTD bets, OSS pledges, open bidding
│   ├── 03-DATA-TRAIL-AND-PRIVACY-CERTIFICATION.md   # Agreements-as-Proofs, TEE/ZK trails, Privacy Rings
│   └── 04-SOLANA-SUBSCRIPTION-AND-ESCROW-CONTRACTS.md # Audit of Solana Subscriptions & Allowances, x402, escrow
├── docs/
│   ├── MOTIVATION-AND-CONTRACTS.md     # Unified motivation & hybrid Solana contract blueprint
│   ├── PRD.md                          # Product requirements & hackathon track alignment
│   ├── ARCHITECTURE.md                 # System architecture, PDAs, Confidential Compute & Docker TEE
│   ├── PANDEM-TO-SOLANA.md             # Migration map from NEAR Pandem + UX postmortem
│   ├── INFERENCE-AND-PAYMENTS-RESEARCH.md # Privacy rails, x402/MPP & Docker TEE compute providers
│   ├── MILESTONES.md                   # Parallel-ready M0–M6 build plan with TDD exit gates
│   └── WORK-SPLIT.md                   # Strict worktree file-ownership lanes (C / I / W / Q)
├── context/
│   └── RESOURCES-AND-SKILLS.md         # Direct extraction links & npx skills install commands
├── openspec/
│   ├── config.yaml                     # OpenSpec (Fission-AI/openspec) spec-driven workflow config
│   └── specs/escrow-core.md            # Normative TDD spec (12 test cases T-01..T-12)
└── docker/
    ├── docker-compose.yml              # Local + Phala/TDX CVM deployment stack
    └── inference-enclave/Dockerfile    # Hardened container scaffold
```

---

## 6. Quickstart: Install Skills & Launch Parallel Crew (`agy` + First Mate)

```bash
# Install latest Solana & workflow skills
npx skills add solana-foundation/solana-dev-skill
npx skills add ColosseumOrg/colosseum-resources
npx skills add sendaifun/skills
npx skills add kunchenguid/vision -g
npm install -g @fission-ai/openspec

# Launch First Mate parallel crew in Antigravity CLI (agy)
cd firstmate && agy
# Paste FIRSTMATE_PROMPT.md
```

## 7. License

MIT License.
