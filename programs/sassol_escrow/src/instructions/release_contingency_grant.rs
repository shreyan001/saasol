use anchor_lang::prelude::*;
use anchor_spl::token_interface::{Mint, TokenAccount, TokenInterface};

use crate::constants::{
    BPS_DENOMINATOR, CONFIG_SEED, CONTINGENCY_VAULT_SEED, GOVERNANCE_SEED, MAX_GRANT_BPS,
    PRODUCT_SEED, REGISTRY_PROGRAM_ID,
};
use crate::errors::EscrowError;
use crate::events::ContingencyGrantReleased;
use crate::instructions::transfer_tokens_checked;
use crate::state::{Product, ProductStatus, ProtocolConfig};

/// Pays an approved Waterfall Contingency Hub fix proposal. Only the sassol_registry
/// governance PDA for this product can sign (it signs via CPI after a passed vote).
/// Additive instruction; no layout changes.
#[derive(Accounts)]
pub struct ReleaseContingencyGrant<'info> {
    #[account(
        constraint = governance.key() == governance_address(product.product_id) @ EscrowError::InvalidGovernanceAuthority,
    )]
    pub governance: Signer<'info>,

    #[account(seeds = [CONFIG_SEED], bump = config.bump)]
    pub config: Account<'info, ProtocolConfig>,

    #[account(
        mut,
        seeds = [PRODUCT_SEED, product.product_id.to_le_bytes().as_ref()],
        bump = product.bump,
    )]
    pub product: Account<'info, Product>,

    #[account(address = config.accepted_mint @ EscrowError::InvalidMint)]
    pub accepted_mint: Box<InterfaceAccount<'info, Mint>>,

    #[account(
        mut,
        seeds = [CONTINGENCY_VAULT_SEED, product.product_id.to_le_bytes().as_ref()],
        bump,
        token::mint = accepted_mint,
        token::authority = product,
        token::token_program = token_program,
    )]
    pub contingency_vault: Box<InterfaceAccount<'info, TokenAccount>>,

    #[account(mut, token::mint = accepted_mint, token::token_program = token_program)]
    pub recipient_token_account: Box<InterfaceAccount<'info, TokenAccount>>,

    #[account(
        constraint = *accepted_mint.to_account_info().owner == token_program.key() @ EscrowError::InvalidTokenProgram,
    )]
    pub token_program: Interface<'info, TokenInterface>,
}

/// The sassol_registry governance PDA for a product.
pub fn governance_address(product_id: u64) -> Pubkey {
    Pubkey::find_program_address(
        &[GOVERNANCE_SEED, product_id.to_le_bytes().as_ref()],
        &REGISTRY_PROGRAM_ID,
    )
    .0
}

/// Max grant = 20% of the current contingency reserve (rounded down).
pub fn max_grant(reserve: u64) -> Result<u64> {
    let v = u128::from(reserve)
        .checked_mul(u128::from(MAX_GRANT_BPS))
        .ok_or(EscrowError::MathOverflow)?
        / u128::from(BPS_DENOMINATOR);
    u64::try_from(v).map_err(|_| error!(EscrowError::MathOverflow))
}

pub fn validate_grant(product: &Product, amount: u64) -> Result<()> {
    require!(amount > 0, EscrowError::NothingToRefund);
    require!(
        product.status != ProductStatus::Abandoned,
        EscrowError::ContingencyLocked
    );
    require!(
        amount <= max_grant(product.contingency_reserve_balance)?,
        EscrowError::GrantTooLarge
    );
    Ok(())
}

pub(crate) fn handler(ctx: Context<ReleaseContingencyGrant>, amount: u64) -> Result<()> {
    validate_grant(&ctx.accounts.product, amount)?;

    let product_id_bytes = ctx.accounts.product.product_id.to_le_bytes();
    let product_seeds: &[&[u8]] = &[PRODUCT_SEED, product_id_bytes.as_ref(), &[ctx.accounts.product.bump]];
    transfer_tokens_checked(
        &ctx.accounts.token_program,
        &ctx.accounts.contingency_vault,
        &ctx.accounts.accepted_mint,
        &ctx.accounts.recipient_token_account,
        ctx.accounts.product.to_account_info(),
        amount,
        Some(&[product_seeds]),
    )?;

    let product = &mut ctx.accounts.product;
    product.contingency_reserve_balance = product
        .contingency_reserve_balance
        .checked_sub(amount)
        .ok_or(EscrowError::MathOverflow)?;

    emit!(ContingencyGrantReleased {
        product_id: product.product_id,
        recipient_token_account: ctx.accounts.recipient_token_account.key(),
        amount,
        remaining_reserve: product.contingency_reserve_balance,
        timestamp: Clock::get()?.unix_timestamp,
    });
    Ok(())
}
