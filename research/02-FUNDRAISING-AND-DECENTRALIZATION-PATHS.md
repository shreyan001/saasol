# 02 — Non-Token Retail Fundraising, Pre-Launch Bets & Decentralization Pathways

## 1. Retail Fundraising Without Speculative Tokens or Giving Up IP

Traditional fundraising forces builders into two bad extremes:
- **Venture / Equity:** Slow, gatekept, dilutive, and pressures founders into surveillance monetization later.
- **Crypto Token Launches (Pump.fun / ICOs):** Attracts short-term speculators instead of real customers, creates regulatory exposure, and forces teams to optimize token price over software quality.

**SASSOL introduces Contract-Backed Subscription Fundraising:**
Builders list upcoming or early-stage products directly on the SASSOL catalog and raise capital from real early adopters through **two non-speculative contract types**:

### A. Pre-Launch Future Yearly Contracts ("Product Bets")
- Early adopters back a product expected to launch by locking a 1-year (e.g., 12-period) discounted subscription into `sassol_escrow`.
- **Launch Deadline & Delivery Gate:** If the builder hits the launch milestone and begins posting verified on-chain heartbeats + attested deployment proofs, the escrow begins streaming period-by-period (`47.5%` Builder / `30%` OpEx / `20%` Contingency / `2.5%` Treasury).
- **Protected Downside:** If the product never ships by `launch_deadline_ts` or abandons after launch, early backers claim an **instant 100% refund of all unspent periods** (+ contingency share on abandonment). It behaves like a high-trust, on-chain Kickstarter + Product Hunt where every backer is protected by code.

### B. Escrow-Protected Lifetime-Deal (LTD) Contracts
- Similar to AppSumo-style early-adopter funding — without the classic LTD rug pull where founders pocket cash and kill the servers 6 months later.
- An LTD purchase locks capital into a multi-year vesting schedule inside `sassol_escrow` (e.g., 24 or 36 monthly epochs):
  - **30% OpEx Reserve** stays dedicated to keeping the app's servers and private inference funded long-term.
  - **20% Contingency Vault** funds maintenance fixes or acts as an abandonment refund cushion.
  - **47.5% Creator Vesting** unlocks incrementally only while the app stays alive and certified.
- Early adopters get permanent access at founder pricing; builders get predictable, non-dilutive retail funding while **keeping 100% ownership of their proprietary rights**.

---

## 2. Optional Pathways to Progressive Decentralization

Because SASSOL does not force aggressive Day-1 open-sourcing, builders and stewards can opt into **programmable, incentive-aligned decentralization pathways** encoded directly in the product's on-chain metadata/agreement:

### Pathway 1: Subscription-Milestone Open-Source Pledge
- A proprietary founder sets an optional on-chain target:
  > *"Once this product reaches `target_committed_subscriptions` (e.g., 1,000 yearly contracts or $100,000 in verified escrow volume), I pledge to release the repository under an open-source license (`MIT` / `Apache-2.0`)."*
- **Why it works:**
  - Early adopters actively promote and back the product knowing their collective subscriptions buy permanent open-source public ownership.
  - The founder is fully compensated *before* opening their proprietary IP — eliminating the "free labor" problem of Day-1 open source.
  - Reaching the threshold can also unlock a milestone bonus from the Contingency Vault once the open-source commit hash is verified on-chain.

### Pathway 2: Steward-Open Bidding & Multi-Operator Decentralization
- A Steward (or transitioning founder) can configure on-chain **Open-Bidding Rules** on `sassol_registry`:
  - **Maintenance & Patch Bidding:** Open-source contributors bid to resolve issues or ship modules against `20%` Contingency Vault tranches.
  - **Deployment & Model-Hosting Bidding:** Independent infrastructure operators bid to run competing private inference clusters, regional servers, or specialized AI models for the same SaaS product — competing on latency, hardware TEE verification, and lower OpEx cost drawn from the `30%` Ops Reserve.
  - **Automated Succession:** If a Steward steps down or goes silent past the grace window, subscribers vote to award stewardship and future recurring streams to the winning bidder.

---

## 3. Capital Flow Comparison

```text
[Early Adopter / Subscriber]
     |
     +-- Option 1: Pre-Launch Bet (Yearly Escrow) ---> Locked until Launch + Attested Heartbeat
     +-- Option 2: Protected Lifetime Deal (LTD)  ---> Multi-Year Vested Escrow (Anti-Rug)
     +-- Option 3: Recurring Subscription         ---> Solana Subscriptions & Allowances + Escrow
     +-- Option 4: Enterprise Private Cloud       ---> Dedicated CVM / BYO Server Deployment
     |
     v
[Contract-Verified Allocation]
  47.5% Creator / Steward Revenue (Guaranteed on delivery & liveness)
  30.0% Autonomous Ops Reserve    (Docker hosting, private inference, storage, APIs)
  20.0% Contingency & Bidding Hub (Bug fixes, open-source contributor bounties, or refund cushion)
   2.5% Protocol Upkeep Treasury  (Catalog discovery, keepers, verification tooling)
```
