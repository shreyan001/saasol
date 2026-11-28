use anchor_lang::prelude::*;

use crate::state::{ContractMode, ListingArchetype, ProductStatus};

#[event]
pub struct ConfigInitialized {
    pub authority: Pubkey,
    pub treasury: Pubkey,
    pub accepted_mint: Pubkey,
    pub cc_verifier_program: Pubkey,
    pub protocol_fee_bps: u16,
    pub ops_reserve_bps: u16,
    pub contingency_bps: u16,
}

#[event]
pub struct ProductRegistered {
    pub product_id: u64,
    pub steward: Pubkey,
    pub archetype: ListingArchetype,
    pub price_per_period: u64,
    pub period_secs: i64,
    pub grace_secs: i64,
    pub launch_deadline_ts: i64,
    pub open_source_pledge_subs: u64,
    pub open_bidding_enabled: bool,
    pub data_flow_agreement_hash: [u8; 32],
}

#[event]
pub struct ProductActivated {
    pub product_id: u64,
    pub steward: Pubkey,
    pub status: ProductStatus,
}

#[event]
pub struct Subscribed {
    pub agreement_id: u64,
    pub product_id: u64,
    pub subscriber: Pubkey,
    pub refund_to: Pubkey,
    pub mode: ContractMode,
    pub periods: u64,
    pub total_amount: u64,
    pub start_product_period: u64,
}

#[event]
pub struct OpenSourcePledgeReached {
    pub product_id: u64,
    pub committed_subscriptions: u64,
    pub open_source_pledge_subs: u64,
}

#[event]
pub struct HeartbeatRecorded {
    pub product_id: u64,
    pub period: u64,
    pub timestamp: i64,
    pub trace_root: [u8; 32],
    pub tee_verified: bool,
    pub status: ProductStatus,
}

#[event]
pub struct PeriodReleased {
    pub agreement_id: u64,
    pub product_id: u64,
    pub released_periods: u64,
    pub price: u64,
    pub steward_share: u64,
    pub ops: u64,
    pub contingency: u64,
    pub fee: u64,
}

#[event]
pub struct ProductAbandoned {
    pub product_id: u64,
    pub steward: Pubkey,
    pub reason_code: u16,
    pub timestamp: i64,
}

#[event]
pub struct RefundClaimed {
    pub agreement_id: u64,
    pub product_id: u64,
    pub refund_to: Pubkey,
    pub escrow_refund: u64,
    pub contingency_refund: u64,
    pub timestamp: i64,
}

#[event]
pub struct OpsSweptToBudget {
    pub product_id: u64,
    pub budget_vault: Pubkey,
    pub amount: u64,
    pub timestamp: i64,
}

#[event]
pub struct ContingencyGrantReleased {
    pub product_id: u64,
    pub recipient_token_account: Pubkey,
    pub amount: u64,
    pub remaining_reserve: u64,
    pub timestamp: i64,
}
