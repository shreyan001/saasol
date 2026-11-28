use anchor_lang::prelude::*;
use anchor_spl::token_interface::{Mint, TokenAccount, TokenInterface};

use crate::constants::{
    AGREEMENT_SEED, AGREEMENT_VAULT_SEED, CONFIG_SEED, CONTINGENCY_VAULT_SEED, OPS_VAULT_SEED,
    PRODUCT_SEED,
};
use crate::errors::EscrowError;
use crate::events::PeriodReleased;
use crate::instructions::transfer_tokens_checked;
use crate::math::compute_period_split;
use crate::state::{Agreement, Product, ProductStatus, ProtocolConfig};

#[derive(Accounts)]
pub struct ReleasePeriod<'info> {
    pub crank: Signer<'info>,

    #[account(
        seeds = [CONFIG_SEED],
        bump = config.bump,
    )]
    pub config: Account<'info, ProtocolConfig>,

    #[account(
        mut,
        seeds = [PRODUCT_SEED, product.product_id.to_le_bytes().as_ref()],
        bump = product.bump,
    )]
    pub product: Account<'info, Product>,

    #[account(
        mut,
        seeds = [AGREEMENT_SEED, agreement.agreement_id.to_le_bytes().as_ref()],
        bump = agreement.bump,
        constraint = agreement.product_id == product.product_id @ EscrowError::ProductMismatch,
    )]
    pub agreement: Account<'info, Agreement>,

    #[account(
        address = config.accepted_mint @ EscrowError::InvalidMint,
    )]
    pub accepted_mint: InterfaceAccount<'info, Mint>,

    #[account(
        mut,
        seeds = [AGREEMENT_VAULT_SEED, agreement.agreement_id.to_le_bytes().as_ref()],
        bump,
        token::mint = accepted_mint,
        token::authority = agreement,
        token::token_program = token_program,
    )]
    pub agreement_vault: Box<InterfaceAccount<'info, TokenAccount>>,

    #[account(
        mut,
        seeds = [OPS_VAULT_SEED, product.product_id.to_le_bytes().as_ref()],
        bump,
        token::mint = accepted_mint,
        token::authority = product,
        token::token_program = token_program,
    )]
    pub ops_vault: Box<InterfaceAccount<'info, TokenAccount>>,

    #[account(
        mut,
        seeds = [CONTINGENCY_VAULT_SEED, product.product_id.to_le_bytes().as_ref()],
        bump,
        token::mint = accepted_mint,
        token::authority = product,
        token::token_program = token_program,
    )]
    pub contingency_vault: Box<InterfaceAccount<'info, TokenAccount>>,

    #[account(
        mut,
        token::mint = accepted_mint,
        token::token_program = token_program,
        constraint = steward_token_account.owner == product.steward @ EscrowError::InvalidStewardTokenAccount,
    )]
    pub steward_token_account: Box<InterfaceAccount<'info, TokenAccount>>,

    #[account(
        mut,
        token::mint = accepted_mint,
        token::token_program = token_program,
        constraint = treasury_token_account.owner == config.treasury @ EscrowError::InvalidTreasuryTokenAccount,
    )]
    pub treasury_token_account: Box<InterfaceAccount<'info, TokenAccount>>,

    #[account(
        constraint = *accepted_mint.to_account_info().owner == token_program.key() @ EscrowError::InvalidTokenProgram,
    )]
    pub token_program: Interface<'info, TokenInterface>,
}

pub fn validate_release_preconditions(product: &Product, agreement: &Agreement) -> Result<()> {
    require!(
        agreement.product_id == product.product_id,
        EscrowError::ProductMismatch
    );
    require!(!agreement.refunded, EscrowError::AlreadyRefunded);
    require!(
        agreement.released_periods < agreement.funded_periods,
        EscrowError::AllPeriodsReleased
    );
    require!(
        product.status != ProductStatus::PreLaunch,
        EscrowError::HeartbeatMissing
    );
    require!(
        product.status == ProductStatus::Active,
        EscrowError::InvalidProductStatus
    );

    let required_period = agreement
        .start_product_period
        .checked_add(agreement.released_periods)
        .ok_or(EscrowError::MathOverflow)?;
    require!(
        product.last_heartbeat_period >= required_period,
        EscrowError::HeartbeatMissing
    );

    Ok(())
}

pub(crate) fn handler(ctx: Context<ReleasePeriod>) -> Result<()> {
    let agreement = &ctx.accounts.agreement;
    let product = &ctx.accounts.product;
    let config = &ctx.accounts.config;

    require!(
        ctx.accounts.steward_token_account.key() != ctx.accounts.treasury_token_account.key(),
        EscrowError::DuplicateMutableAccount
    );
    validate_release_preconditions(product, agreement)?;

    let price = agreement.price_per_period;
    let split = compute_period_split(
        price,
        config.protocol_fee_bps,
        config.ops_reserve_bps,
        config.contingency_bps,
    )?;

    let agreement_id_bytes = agreement.agreement_id.to_le_bytes();
    let agreement_seeds: &[&[u8]] = &[
        AGREEMENT_SEED,
        agreement_id_bytes.as_ref(),
        &[agreement.bump],
    ];
    let signer_seeds = &[agreement_seeds];
    let agreement_authority = ctx.accounts.agreement.to_account_info();

    let transfers = [
        (split.steward_share, &ctx.accounts.steward_token_account),
        (split.ops, &ctx.accounts.ops_vault),
        (split.contingency, &ctx.accounts.contingency_vault),
        (split.fee, &ctx.accounts.treasury_token_account),
    ];

    for (amount, destination) in transfers {
        transfer_tokens_checked(
            &ctx.accounts.token_program,
            &ctx.accounts.agreement_vault,
            &ctx.accounts.accepted_mint,
            destination,
            agreement_authority.clone(),
            amount,
            Some(signer_seeds),
        )?;
    }

    let agreement = &mut ctx.accounts.agreement;
    agreement.released_periods = agreement
        .released_periods
        .checked_add(1)
        .ok_or(EscrowError::MathOverflow)?;
    agreement.escrow_balance = agreement
        .escrow_balance
        .checked_sub(price)
        .ok_or(EscrowError::MathOverflow)?;
    agreement.contingency_contributed = agreement
        .contingency_contributed
        .checked_add(split.contingency)
        .ok_or(EscrowError::MathOverflow)?;

    let product = &mut ctx.accounts.product;
    product.ops_reserve_balance = product
        .ops_reserve_balance
        .checked_add(split.ops)
        .ok_or(EscrowError::MathOverflow)?;
    product.contingency_reserve_balance = product
        .contingency_reserve_balance
        .checked_add(split.contingency)
        .ok_or(EscrowError::MathOverflow)?;

    emit!(PeriodReleased {
        agreement_id: agreement.agreement_id,
        product_id: product.product_id,
        released_periods: agreement.released_periods,
        price,
        steward_share: split.steward_share,
        ops: split.ops,
        contingency: split.contingency,
        fee: split.fee,
    });

    Ok(())
}
