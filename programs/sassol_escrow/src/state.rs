use anchor_lang::prelude::*;

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, Debug, InitSpace)]
pub enum ProductStatus {
    Pending,
    PreLaunch,
    Active,
    Abandoned,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, Debug, InitSpace)]
pub enum ListingArchetype {
    ProprietaryAttested,
    StewardManagedOSS,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, Debug, InitSpace)]
pub enum ContractMode {
    PreLaunchBet,
    YearlyEscrow,
    LifetimeDeal,
    RecurringEscrow,
}

#[account]
#[derive(InitSpace, Debug)]
pub struct ProtocolConfig {
    pub authority: Pubkey,
    pub treasury: Pubkey,
    pub accepted_mint: Pubkey,
    pub cc_verifier_program: Pubkey,
    pub protocol_fee_bps: u16,
    pub ops_reserve_bps: u16,
    pub contingency_bps: u16,
    pub next_product_id: u64,
    pub next_agreement_id: u64,
    pub bump: u8,
}

#[account]
#[derive(InitSpace, Debug)]
pub struct Product {
    pub product_id: u64,
    pub archetype: ListingArchetype,
    pub steward: Pubkey,
    pub enclave_signer: Pubkey,
    pub enclave_attestation_pda: Option<Pubkey>,
    pub tee_verified: bool,
    pub data_flow_agreement_hash: [u8; 32],
    #[max_len(128)]
    pub agreement_uri: String,
    #[max_len(128)]
    pub walkaway_bundle_uri: String,
    pub price_per_period: u64,
    pub period_secs: i64,
    pub grace_secs: i64,
    pub launch_deadline_ts: i64,
    pub open_source_pledge_subs: u64,
    pub committed_subscriptions: u64,
    pub open_bidding_enabled: bool,
    pub status: ProductStatus,
    pub last_heartbeat_period: u64,
    pub last_heartbeat_ts: i64,
    pub latest_trace_root: [u8; 32],
    pub ops_reserve_balance: u64,
    pub contingency_reserve_balance: u64,
    pub bump: u8,
}

#[account]
#[derive(InitSpace, Debug)]
pub struct Agreement {
    pub agreement_id: u64,
    pub product_id: u64,
    pub mode: ContractMode,
    pub subscriber: Pubkey,
    pub refund_to: Pubkey,
    pub price_per_period: u64,
    pub period_secs: i64,
    pub grace_secs: i64,
    pub start_ts: i64,
    pub start_product_period: u64,
    pub funded_periods: u64,
    pub released_periods: u64,
    pub escrow_balance: u64,
    pub contingency_contributed: u64,
    pub data_flow_agreement_hash: [u8; 32],
    pub refunded: bool,
    pub bump: u8,
}
