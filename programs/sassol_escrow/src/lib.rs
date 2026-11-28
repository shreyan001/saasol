use anchor_lang::prelude::*;

pub mod constants;
pub mod errors;
pub mod events;
pub mod instructions;
pub mod math;
pub mod state;
#[cfg(test)]
mod tests;

pub use instructions::*;
use state::{ContractMode, ProductStatus};

declare_id!("DNvAQVL59YE2aVBf2xGCzQVoyyVrjcvnk5v56Y28C4rQ");

#[program]
pub mod sassol_escrow {
    use super::*;

    pub fn initialize_config(
        ctx: Context<InitializeConfig>,
        treasury: Pubkey,
        cc_verifier_program: Pubkey,
        protocol_fee_bps: u16,
        ops_reserve_bps: u16,
        contingency_bps: u16,
    ) -> Result<()> {
        instructions::initialize_config::handler(
            ctx,
            treasury,
            cc_verifier_program,
            protocol_fee_bps,
            ops_reserve_bps,
            contingency_bps,
        )
    }

    pub fn register_product(
        ctx: Context<RegisterProduct>,
        params: RegisterProductParams,
    ) -> Result<()> {
        instructions::register_product::handler(ctx, params)
    }

    pub fn activate_product(
        ctx: Context<ActivateProduct>,
        target_status: ProductStatus,
    ) -> Result<()> {
        instructions::activate_product::handler(ctx, target_status)
    }

    pub fn subscribe(
        ctx: Context<Subscribe>,
        mode: ContractMode,
        periods: u64,
        refund_to: Pubkey,
    ) -> Result<()> {
        instructions::subscribe::handler(ctx, mode, periods, refund_to)
    }

    pub fn heartbeat(
        ctx: Context<Heartbeat>,
        period: u64,
        trace_root: [u8; 32],
    ) -> Result<()> {
        instructions::heartbeat::handler(ctx, period, trace_root)
    }

    pub fn release_period(ctx: Context<ReleasePeriod>) -> Result<()> {
        instructions::release_period::handler(ctx)
    }

    pub fn declare_abandoned(
        ctx: Context<DeclareAbandoned>,
        reason_code: u16,
    ) -> Result<()> {
        instructions::declare_abandoned::handler(ctx, reason_code)
    }

    pub fn claim_refund(ctx: Context<ClaimRefund>) -> Result<()> {
        instructions::claim_refund::handler(ctx)
    }

    /// Additive (Wave 1 bridge): sweep the 30% ops share into the sassol_budget vault.
    pub fn sweep_ops_to_budget(ctx: Context<SweepOpsToBudget>) -> Result<()> {
        instructions::sweep_ops_to_budget::handler(ctx)
    }

    /// Additive (Wave 1 bridge): pay a passed contingency fix proposal (registry-signed).
    pub fn release_contingency_grant(
        ctx: Context<ReleaseContingencyGrant>,
        amount: u64,
    ) -> Result<()> {
        instructions::release_contingency_grant::handler(ctx, amount)
    }
}
