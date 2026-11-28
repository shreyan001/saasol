use anchor_lang::prelude::*;
use anchor_spl::token_interface::Mint;

use crate::constants::{BPS_DENOMINATOR, CONFIG_SEED};
use crate::errors::EscrowError;
use crate::events::ConfigInitialized;
use crate::state::ProtocolConfig;

#[derive(Accounts)]
pub struct InitializeConfig<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,

    pub accepted_mint: InterfaceAccount<'info, Mint>,

    #[account(
        init,
        payer = authority,
        space = 8 + ProtocolConfig::INIT_SPACE,
        seeds = [CONFIG_SEED],
        bump,
    )]
    pub config: Account<'info, ProtocolConfig>,

    pub system_program: Program<'info, System>,
}

pub fn validate_config_params(
    treasury: Pubkey,
    cc_verifier_program: Pubkey,
    protocol_fee_bps: u16,
    ops_reserve_bps: u16,
    contingency_bps: u16,
) -> Result<()> {
    require!(treasury != Pubkey::default(), EscrowError::InvalidAddress);
    require!(
        cc_verifier_program != Pubkey::default(),
        EscrowError::InvalidAddress
    );

    let total_bps = protocol_fee_bps
        .checked_add(ops_reserve_bps)
        .and_then(|v| v.checked_add(contingency_bps))
        .ok_or(EscrowError::MathOverflow)?;
    require!(total_bps <= BPS_DENOMINATOR, EscrowError::InvalidBpsConfig);
    Ok(())
}

pub(crate) fn handler(
    ctx: Context<InitializeConfig>,
    treasury: Pubkey,
    cc_verifier_program: Pubkey,
    protocol_fee_bps: u16,
    ops_reserve_bps: u16,
    contingency_bps: u16,
) -> Result<()> {
    validate_config_params(
        treasury,
        cc_verifier_program,
        protocol_fee_bps,
        ops_reserve_bps,
        contingency_bps,
    )?;

    let config = &mut ctx.accounts.config;
    config.authority = ctx.accounts.authority.key();
    config.treasury = treasury;
    config.accepted_mint = ctx.accounts.accepted_mint.key();
    config.cc_verifier_program = cc_verifier_program;
    config.protocol_fee_bps = protocol_fee_bps;
    config.ops_reserve_bps = ops_reserve_bps;
    config.contingency_bps = contingency_bps;
    config.next_product_id = 0;
    config.next_agreement_id = 0;
    config.bump = ctx.bumps.config;

    emit!(ConfigInitialized {
        authority: config.authority,
        treasury: config.treasury,
        accepted_mint: config.accepted_mint,
        cc_verifier_program: config.cc_verifier_program,
        protocol_fee_bps,
        ops_reserve_bps,
        contingency_bps,
    });

    Ok(())
}
