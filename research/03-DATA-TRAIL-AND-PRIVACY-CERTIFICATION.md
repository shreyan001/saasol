# 03 — Auditable Data-Flow Trails, Agreements-as-Proofs & Payment Privacy

## 1. The Consumer Privacy Problem in Modern SaaS & AI

Users increasingly store their most sensitive intellectual life — private notes, unpublished posts, business strategy, code, and personal workflows — inside SaaS and AI applications. Today they face two blind spots:
1. **Execution & Training Opacity:** SaaS providers promise "we don't train on your data" in editable Web2 PDFs, with zero cryptographic trail showing where payloads actually traveled, which inference provider received them, or whether logs were stored.
2. **Billing Metadata Exposure:** Paying with credit cards ties real-world identity to every tool used; paying on public blockchains exposes exact spending amounts and subscription history to anyone watching the ledger.

---

## 2. Layer 1: On-Chain Service & Data-Flow Agreements ("Agreements-as-Proofs")

Instead of forcing every developer to open-source their code, SASSOL requires every listed product to publish a content-addressed **`DataFlowAgreement`** whose SHA-256 hash is anchored inside its Solana `Product` PDA.

Every certified agreement explicitly binds four auditable commitments:
1. **Data Collection Manifest (`data_collected_schema`):** Enumerates exact inputs received (e.g., encrypted note blob, OAuth token kept inside enclave memory only, zero PII database).
2. **Execution & Deployment Topology (`deployment_manifest_hash`):** Declares the exact Docker Compose image digest, cloud/hardware region, and whether execution runs inside a verified TEE (`Intel TDX`, `AMD SEV-SNP`, `AWS Nitro`, `GCP Confidential Space`) or user-owned server.
3. **Zero-Training & Zero-Retention Covenant (`no_training_commitment`):** Explicit machine-readable binding attested by the enclave proxy that prompts and application payloads are never persisted outside the user's encrypted vault or routed to training-enabled APIs.
4. **Trace & Mishandling Recourse (`violation_remedy`):** Defines verifiable breach triggers (e.g., enclave measurement mismatch, expired attestation, unauthorized egress, missed heartbeat past grace) that immediately enable escrow pause, pro-rata refund, and Walkaway / self-host bundle export.

---

## 3. Layer 2: Hardware & Cryptographic Proof Stack (Solana Nov 2026)

| Proof Layer | Technology | What It Certifies | On-Chain Cost / Status |
|---|---|---|---|
| **Hardware Execution Proof** | **`solana-foundation/confidential-compute`** (Solana Foundation + Nito, Nov 13, 2026) | Proves the SaaS server / inference proxy is running an approved Docker image inside isolated Intel TDX / AMD SEV-SNP / AWS Nitro / GCP silicon, bound to a hardware-sealed Ed25519 key and fresh Solana slot. | **≤1,500 Compute Units** per on-chain lookup! Live Devnet beta (unaudited — explicitly badged). |
| **Per-Request Information Trace** | **Signed Enclave Execution Receipts** | Every private inference or sensitive app action returns a receipt `{ request_hash, model_id, enclave_pubkey, attestation_pda, timestamp, zero_retention: true }` signed by the attested enclave key. Users can audit their local trace log anytime and prove mishandling if signatures or measurements deviate. | Off-chain local trace log + periodic Merkle root anchored in `heartbeat(status_hash)`. |
| **ZK / Agreement Proof Layer** | **ZK Attestation / Groth16 Verification** (e.g., Helius Privacy Rings 192-byte Groth16 pattern, or future zkTLS / zkVM compliance proofs) | Proves contract compliance (valid active subscription, valid payment amount, or approved data-flow policy) without revealing underlying user inputs or amounts publicly. | Native Solana L1 verification in same block. |

---

## 4. Layer 3: Private Payments on Solana (Honest Technical Boundaries)

Users paying for private SaaS want private billing. SASSOL supports progressive payment privacy on Solana while being **100% transparent with users about what is hidden vs. visible**:

### Option A: Token-2022 Confidential Balances (Available Today on Devnet & Mainnet)
- Supported natively because `sassol_escrow` uses `anchor-spl::token_interface`.
- Encrypts transfer amounts and token account balances via twisted ElGamal + ZK range proofs, with optional auditor viewing keys.
- *Limitation:* Sender and recipient public keys remain visible on-chain.

### Option B: Helius Solana Privacy Rings (Mainnet Launched Nov 10, 2026)
- Programmable shielded pools on Solana L1 using **192-byte Groth16 ZK proofs** verified directly in-block (no L2 bridge, no external sequencer; audited by Certora, OtterSec, and ZK Security).
- **Default Permissionless Ring (Live Now):** Supports SOL, SPL, and Token-2022; encrypts assets, amounts, and optional memos during private transfers, and supports **selective disclosure via per-transaction viewing keys** (critical for user/enterprise audit trails!). Composable with private escrows and conditional release contracts in the same transaction.
- **Enterprise Custom Rings (In Audit, Q4 2026):** Adds configurable sender/recipient address privacy, independent auditor keys, and compliance allowlists — directly aligned with SASSOL's enterprise private cloud tier.
- *Honest Boundary:* Entering from / exiting to a public balance exposes the boundary deposit/withdrawal on-chain; privacy applies inside the ring. SASSOL's checkout UI must clearly display what is shielded vs. public before the user signs.

### Option C: Metered Private Inference & SaaS Usage (`x402` + `Payment Channels`)
- Once a user subscribes (or funds an Ops Reserve), individual inference/API requests do **not** spam the public blockchain.
- **`solana-foundation/payment-channels`** meters per-request usage off-chain with signed vouchers (up to 1M payments/sec in Solana Foundation benchmarks) and settles only the aggregate net balance in a single transaction — improving both latency and usage-pattern privacy.
