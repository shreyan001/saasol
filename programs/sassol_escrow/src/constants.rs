use anchor_lang::prelude::*;

pub const BPS_DENOMINATOR: u16 = 10_000;
pub const MAX_URI_BYTES: usize = 128;

pub const CONFIG_SEED: &[u8] = b"config";
pub const PRODUCT_SEED: &[u8] = b"product";
pub const AGREEMENT_SEED: &[u8] = b"agreement";
pub const AGREEMENT_VAULT_SEED: &[u8] = b"agreement_vault";
pub const OPS_VAULT_SEED: &[u8] = b"ops_vault";
pub const CONTINGENCY_VAULT_SEED: &[u8] = b"contingency_vault";

/// ADR-0004 / T-03 amended: maximum funded periods per agreement.
pub const MAX_PERIODS: u64 = 12;

/// Bridge to sassol_budget: the OpsVault share is swept into this PDA token account
/// (seeds [BUDGET_VAULT_SEED, product_id_le] under BUDGET_PROGRAM_ID).
pub const BUDGET_VAULT_SEED: &[u8] = b"budget_vault";
/// Bridge to sassol_registry: the governance PDA (seeds [GOVERNANCE_SEED, product_id_le]
/// under REGISTRY_PROGRAM_ID) is the only signer allowed to release contingency grants.
pub const GOVERNANCE_SEED: &[u8] = b"governance";
/// Waterfall Contingency Hub: max share of the ContingencyVault one grant may take.
pub const MAX_GRANT_BPS: u64 = 2_000;

/// Peer program IDs. Keep in sync with Anchor.toml after `anchor keys sync`.
pub const BUDGET_PROGRAM_ID: Pubkey = pubkey!("4MphJHGyACj6QKPa2oAyBT4zdz7tqftYhzpH3L53CKu8");
pub const REGISTRY_PROGRAM_ID: Pubkey = pubkey!("5rx4h3QoLjn6ecizkuXiNmayrqT2cGtu5sLm3HCnL5P2");
