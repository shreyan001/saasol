# OpenSpec: `sassol_escrow` Core Invariants & TDD Acceptance Criteria

**Spec ID:** `SPEC-ESCROW-001`  
**Status:** Normative (Lane C must satisfy 100% of test cases before M2 merge)

---

## 1. Account Schema (PDAs)

### 1.1 `ProtocolConfig` (Seeds: `[b"config"]`)
- `authority: Pubkey` (protocol admin, can register/verify protocol fee treasury)
- `treasury: Pubkey` (receives 2.5% protocol fee)
- `accepted_mint: Pubkey` (Devnet USDC SPL or Token-2022 mint)
- `cc_verifier_program: Pubkey` (`solana-foundation/confidential-compute` verifier program ID)
- `protocol_fee_bps: u16` (default `250` = 2.5%)
- `ops_reserve_bps: u16` (default `3000` = 30.0%)
- `contingency_bps: u16` (default `2000` = 20.0%)
- `next_product_id: u64`
- `next_agreement_id: u64`
- `bump: u8`

### 1.2 `Product` (Seeds: `[b"product", product_id.to_le_bytes()]`)
- `product_id: u64`
- `steward: Pubkey` (creator wallet; receives 47.5% payouts & holds killswitch authority)
- `enclave_signer: Pubkey` (hardware-sealed Ed25519 key inside Docker TEE)
- `enclave_attestation_pda: Option<Pubkey>` (PDA verified by `solana-foundation/confidential-compute`)
- `tee_verified: bool` (true iff on-chain attestation record is valid & unexpired)
- `price_per_period: u64` (atomic token units, > 0)
- `period_secs: i64` (duration per billing period in seconds; e.g. 60s for live demo or 1_209_600s for 14d)
- `grace_secs: i64` (grace window after period due before missed-heartbeat refund unlocks)
- `status: ProductStatus` (`Pending | Active | Abandoned`)
- `last_heartbeat_period: u64`
- `last_heartbeat_ts: i64`
- `ops_reserve_balance: u64`
- `contingency_reserve_balance: u64`
- `metadata_uri: String` (max 128 bytes; IPFS / Arweave / JSON descriptor)
- `bump: u8`

### 1.3 `Agreement` (Seeds: `[b"agreement", agreement_id.to_le_bytes()]`)
- `agreement_id: u64`
- `product_id: u64`
- `subscriber: Pubkey`
- `refund_to: Pubkey`
- `price_per_period: u64` (snapshotted at subscribe time)
- `period_secs: i64` (snapshotted)
- `grace_secs: i64` (snapshotted)
- `start_ts: i64`
- `start_product_period: u64` (`product.last_heartbeat_period + 1`)
- `funded_periods: u64` (> 0)
- `released_periods: u64`
- `escrow_balance: u64`
- `contingency_contributed: u64`
- `refunded: bool`
- `bump: u8`

### 1.4 Token Vaults (PDA-Owned Token Accounts via `token_interface`)
- `AgreementVault`: Seeds `[b"agreement_vault", agreement_id.to_le_bytes()]` — holds locked subscriber funds.
- `OpsVault`: Seeds `[b"ops_vault", product_id.to_le_bytes()]` — holds 30% operational compute reserve.
- `ContingencyVault`: Seeds `[b"contingency_vault", product_id.to_le_bytes()]` — holds 20% contingency buffer.

---

## 2. Deterministic Math Invariant (Zero Rounding Leak)

For every `release_period` of `price = agreement.price_per_period`:
```rust
let fee = ((price as u128) * 250 / 10_000) as u64;
let ops = ((price as u128) * 3_000 / 10_000) as u64;
let contingency = ((price as u128) * 2_000 / 10_000) as u64;
let steward_share = price
    .checked_sub(fee)
    .and_then(|v| v.checked_sub(ops))
    .and_then(|v| v.checked_sub(contingency))
    .ok_or(ErrorCode::MathOverflow)?;

// INVARIANT: fee + ops + contingency + steward_share == price ALWAYS
```

---

## 3. Instruction Specifications & Required TDD Test Cases

| Test ID | Instruction | Requirement / Assertion |
|---|---|---|
| `T-01` | `initialize_config` | Sets authority, treasury, mint, CC verifier program, and BPS splits (`250 + 3000 + 2000 <= 10000`). Rejects double init. |
| `T-02` | `register_product` & `approve_product` | Registers product in `Pending` state (`price > 0`, `period_secs > 0`). Only `steward` can transition `Pending -> Active`. |
| `T-03` | `subscribe` | Single atomic transaction transfers `price_per_period * periods` from subscriber ATA to `AgreementVault`. Sets `start_product_period = product.last_heartbeat_period + 1`. Rejects `Pending`/`Abandoned` products or `periods == 0`. |
| `T-04` | `heartbeat` | Only `product.enclave_signer` may sign. Rejects `Abandoned` product. Requires `period > product.last_heartbeat_period`. When `enclave_attestation_pda` is configured, verifies the PDA against `cc_verifier_program` (valid owner, matching enclave key, unexpired slot/timestamp) in ≤1,500 CU. |
| `T-05` | `release_period` (blocked) | Fails with `HeartbeatMissing` if `product.last_heartbeat_period < agreement.start_product_period + released_periods`. |
| `T-06` | `release_period` (atomic 4-way split) | Permissionless crank! Atomically transfers `steward_share` → Steward ATA, `ops` → `OpsVault`, `contingency` → `ContingencyVault`, `fee` → Treasury ATA in ONE transaction. Verifies exact 0-dust sum across prime numbers (e.g., `price = 997`, `1_000_003`). |
| `T-07` | `declare_abandoned` | Only `product.steward` can call. Irreversibly sets `ProductStatus::Abandoned`. Subsequent `heartbeat` calls MUST fail. |
| `T-08` | `claim_refund` (killswitch) | Permissionless crank! Transfers `unreleased_periods * price` from `AgreementVault` PLUS `agreement.contingency_contributed` from `ContingencyVault` to `agreement.refund_to`. Sets `refunded = true`. Rejects double refund. |
| `T-09` | `claim_refund` (missed heartbeat after grace) | Advances clock (`Clock::unix_timestamp`) past `start_ts + (released_periods + 1) * period_secs + grace_secs` with missing heartbeat. Transfers `unreleased_periods * price` from `AgreementVault` to `refund_to`. |
| `T-10` | `claim_refund` (premature) | Fails if product is `Active` and current time is within period + grace window. |
| `T-11` | Token-2022 Compatibility | Full subscribe → heartbeat → release → abandon → refund lifecycle passes using BOTH standard SPL Token and Token-2022 mints via `token_interface`. |
