# OpenSpec: `sassol_escrow` Core Invariants & TDD Acceptance Criteria

**Spec ID:** `SPEC-ESCROW-001`  
**Status:** Normative (Lane C must satisfy 100% of test cases before M2 merge)  
**Aligned With:** `research/01–04`, `docs/MOTIVATION-AND-CONTRACTS.md`

---

## 1. Enums & Account Schema (PDAs)

### 1.1 Domain Enums
```rust
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, Debug)]
pub enum ProductStatus {
    Pending,    // Registered, awaiting steward activation
    PreLaunch,  // Accepting escrow-protected pre-launch yearly/LTD bets until launch_deadline_ts
    Active,     // Live and posting verified heartbeats
    Abandoned,  // Killswitch triggered or launch deadline missed; unlocks pro-rata + contingency refund
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, Debug)]
pub enum ListingArchetype {
    ProprietaryAttested, // Closed-source allowed; governed by on-chain DataFlowAgreement + TEE proof
    StewardManagedOSS,   // Licensed open-source repo packaged & operated by a Steward (YAML/Docker/TEE)
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, Debug)]
pub enum ContractMode {
    PreLaunchBet,     // Upfront early-adopter bet; 100% refundable if launch_deadline_ts is missed
    YearlyEscrow,     // Multi-period yearly commitment released sequentially on verified heartbeats
    LifetimeDeal,     // Multi-year vested LTD escrow (anti-rug protection)
    RecurringEscrow,  // Standard multi-period escrowed subscription
}
```

### 1.2 `ProtocolConfig` (Seeds: `[b"config"]`)
- `authority: Pubkey`
- `treasury: Pubkey` (receives 2.5% protocol upkeep fee)
- `accepted_mint: Pubkey` (Devnet USDC SPL or Token-2022 mint)
- `cc_verifier_program: Pubkey` (`solana-foundation/confidential-compute` verifier program ID)
- `protocol_fee_bps: u16` (`250` = 2.5%)
- `ops_reserve_bps: u16` (`3000` = 30.0%)
- `contingency_bps: u16` (`2000` = 20.0%)
- `next_product_id: u64`
- `next_agreement_id: u64`
- `bump: u8`

### 1.3 `Product` (Seeds: `[b"product", product_id.to_le_bytes()]`)
- `product_id: u64`
- `archetype: ListingArchetype` (`ProprietaryAttested | StewardManagedOSS`)
- `steward: Pubkey` (builder or OSS steward; receives 47.5% payouts & holds killswitch authority)
- `enclave_signer: Pubkey` (hardware-sealed Ed25519 key inside Docker TEE / server)
- `enclave_attestation_pda: Option<Pubkey>` (PDA verified by `solana-foundation/confidential-compute`)
- `tee_verified: bool`
- `data_flow_agreement_hash: [u8; 32]` (SHA-256 hash of certified Data-Flow Agreement: data collected, deployment target, zero-training guarantee, mishandling remedy)
- `agreement_uri: String` (max 128 bytes; IPFS / Arweave JSON pointer)
- `walkaway_bundle_uri: String` (max 128 bytes; personal-server Docker/YAML deployment bundle pointer)
- `price_per_period: u64` (atomic token units, > 0)
- `period_secs: i64` (> 0; e.g. 60s for live demo, 2_592_000s for 30d)
- `grace_secs: i64`
- `launch_deadline_ts: i64` (`0` if already launched; Unix timestamp if `PreLaunch`)
- `open_source_pledge_subs: u64` (optional milestone threshold; `0` = no pledge)
- `committed_subscriptions: u64` (total active/funded agreements; tracks progress toward open-source pledge)
- `open_bidding_enabled: bool` (true if Steward opens maintenance/deployments/models to OSS bidding)
- `status: ProductStatus`
- `last_heartbeat_period: u64`
- `last_heartbeat_ts: i64`
- `latest_trace_root: [u8; 32]` (Merkle root of signed execution/data-flow receipts anchored per heartbeat)
- `ops_reserve_balance: u64`
- `contingency_reserve_balance: u64`
- `bump: u8`

### 1.4 `Agreement` (Seeds: `[b"agreement", agreement_id.to_le_bytes()]`)
- `agreement_id: u64`
- `product_id: u64`
- `mode: ContractMode` (`PreLaunchBet | YearlyEscrow | LifetimeDeal | RecurringEscrow`)
- `subscriber: Pubkey`
- `refund_to: Pubkey`
- `price_per_period: u64` (snapshotted)
- `period_secs: i64` (snapshotted)
- `grace_secs: i64` (snapshotted)
- `start_ts: i64`
- `start_product_period: u64` (`product.last_heartbeat_period + 1`)
- `funded_periods: u64` (> 0)
- `released_periods: u64`
- `escrow_balance: u64`
- `contingency_contributed: u64`
- `data_flow_agreement_hash: [u8; 32]` (snapshotted at subscribe time so terms cannot be silently altered!)
- `refunded: bool`
- `bump: u8`

### 1.5 Token Vaults (PDA-Owned via `anchor_spl::token_interface`)
- `AgreementVault`: Seeds `[b"agreement_vault", agreement_id.to_le_bytes()]`
- `OpsVault`: Seeds `[b"ops_vault", product_id.to_le_bytes()]`
- `ContingencyVault`: Seeds `[b"contingency_vault", product_id.to_le_bytes()]`

---

## 2. Deterministic Math Invariant (Zero Rounding Leak)

For every `release_period` of `price = agreement.price_per_period`:
```rust
let fee = ((price as u128) * (config.protocol_fee_bps as u128) / 10_000) as u64;
let ops = ((price as u128) * (config.ops_reserve_bps as u128) / 10_000) as u64;
let contingency = ((price as u128) * (config.contingency_bps as u128) / 10_000) as u64;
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
| `T-02` | `register_product` & `activate_product` | Registers `ProprietaryAttested` or `StewardManagedOSS` product with non-zero `data_flow_agreement_hash`, optional `launch_deadline_ts`, `open_source_pledge_subs`, and `open_bidding_enabled`. Only `steward` can transition `Pending -> PreLaunch | Active`. |
| `T-03` | `subscribe` | Single atomic tx transfers `price_per_period * periods` from subscriber ATA to `AgreementVault`. Snapshots `data_flow_agreement_hash` and `start_product_period`. Increments `product.committed_subscriptions`. Accepts `PreLaunch` (for `PreLaunchBet`) and `Active` products; rejects `Pending`/`Abandoned` or `periods == 0`. |
| `T-04` | `heartbeat` | Only `product.enclave_signer` may sign. Rejects `Abandoned` product. Requires `period > product.last_heartbeat_period`. Anchors `latest_trace_root`. Transitions `PreLaunch -> Active` on first verified heartbeat (before `launch_deadline_ts`). When `enclave_attestation_pda` is set, verifies PDA against `cc_verifier_program` in ≤1,500 CU. |
| `T-05` | `release_period` (blocked) | Fails with `HeartbeatMissing` if `product.status == PreLaunch` or `product.last_heartbeat_period < agreement.start_product_period + released_periods`. |
| `T-06` | `release_period` (atomic 4-way split) | Permissionless crank! Atomically transfers `steward_share` → Steward ATA, `ops` → `OpsVault`, `contingency` → `ContingencyVault`, `fee` → Treasury ATA in ONE tx. Verifies exact 0-dust sum on prime prices (`997`, `1_000_003`). |
| `T-07` | `declare_abandoned` | Only `product.steward` can call. Irreversibly sets `ProductStatus::Abandoned`. Subsequent `heartbeat` calls MUST fail. |
| `T-08` | `claim_refund` (killswitch) | Permissionless crank! Returns `unreleased_periods * price` from `AgreementVault` PLUS `agreement.contingency_contributed` from `ContingencyVault` to `refund_to`. Sets `refunded = true`. Rejects double refund. |
| `T-09` | `claim_refund` (missed heartbeat OR missed launch deadline) | Unlocks a refund of the unreleased escrow when (a) `product.status == PreLaunch` and `Clock::unix_timestamp > launch_deadline_ts`, OR (b) `Clock::unix_timestamp > start_ts + (released_periods + 1) * period_secs + grace_secs` with missing heartbeat. **Contingency is refunded only in case (a); a missed heartbeat alone returns escrow only (ADR-0005).** |
| `T-10` | `claim_refund` (premature) | Fails if product is `PreLaunch` before deadline or `Active` within period + grace window. |
| `T-11` | Token-2022 Compatibility | Full subscribe → heartbeat → release → abandon → refund lifecycle passes using BOTH standard SPL Token and Token-2022 mints via `token_interface`. |
| `T-12` | Open-Source Pledge Counter | Reaching `committed_subscriptions >= open_source_pledge_subs` emits `OpenSourcePledgeReached` event cleanly on-chain. |


---

## 5. Amendments 2026-11-28 (ADR-0004, ADR-0005; Pandem S1-3 and S1-5)
- **T-03 amended:** `subscribe` also rejects `periods > 12` (`MAX_PERIODS = 12`, appended error `PeriodsTooLarge`). Demo defaults: 1 USDC, 5 minute period, 2 minute grace. The "configurable up to 14d/30d" wording in section 4 is superseded.
- **T-09 amended:** a missed heartbeat refunds the unreleased escrow only. The contingency share is refunded only for `declare_abandoned` (T-08) and for a missed `launch_deadline_ts` (case a).
- **New tests:** `T-25` `subscribe` with 12 periods succeeds and with 13 fails; `T-26` `claim_refund` after a missed heartbeat returns escrow and leaves `contingency_contributed` in the ContingencyVault; `T-27` `claim_refund` after Abandoned returns both.
- **Rule reminders:** release and refund are permissionless; the heartbeat is signed by the agent key; the killswitch by the steward.
