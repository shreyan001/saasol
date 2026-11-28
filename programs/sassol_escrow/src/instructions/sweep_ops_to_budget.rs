use anchor_lang::prelude::*;
use anchor_spl::token_interface::{Mint, TokenAccount, TokenInterface};

use crate::constants::{BUDGET_PROGRAM_ID, BUDGET_VAULT_SEED, CONFIG_SEED, OPS_VAULT_SEED, PRODUCT_SEED};
use crate::errors::EscrowError;
use crate::events::OpsSweptToBudget;
use crate::instructions::transfer_tokens_checked;
use crate::state::{Product, ProtocolConfig};

/// Permissionless crank: moves the accrued 30% ops share from the escrow OpsVault
/// into the product's sassol_budget vault. Additive instruction; no layout changes.
#[derive(Accounts)]
pub struct SweepOpsToBudget<'info> {
    pub crank: Signer<'info>,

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
        seeds = [OPS_VAULT_SEED, product.product_id.to_le_bytes().as_ref()],
        bump,
        token::mint = accepted_mint,
        token::authority = product,
        token::token_program = token_program,
    )]
    pub ops_vault: Box<InterfaceAccount<'info, TokenAccount>>,

    #[account(
        mut,
        token::mint = accepted_mint,
        token::token_program = token_program,
        constraint = budget_vault.key() == budget_vault_address(product.product_id) @ EscrowError::InvalidBudgetVault,
    )]
    pub budget_vault: Box<InterfaceAccount<'info, TokenAccount>>,

    #[account(
        constraint = *accepted_mint.to_account_info().owner == token_program.key() @ EscrowError::InvalidTokenProgram,
    )]
    pub token_program: Interface<'info, TokenInterface>,
}

/// The sassol_budget vault PDA for a product.
pub fn budget_vault_address(product_id: u64) -> Pubkey {
    Pubkey::find_program_address(
        &[BUDGET_VAULT_SEED, product_id.to_le_bytes().as_ref()],
        &BUDGET_PROGRAM_ID,
    )
    .0
}

pub(crate) fn handler(ctx: Context<SweepOpsToBudget>) -> Result<()> {
    let amount = ctx
        .accounts
        .product
        .ops_reserve_balance
        .min(ctx.accounts.ops_vault.amount);
    require!(amount > 0, EscrowError::NothingToRefund);

    let product_id_bytes = ctx.accounts.product.product_id.to_le_bytes();
    let product_seeds: &[&[u8]] = &[PRODUCT_SEED, product_id_bytes.as_ref(), &[ctx.accounts.product.bump]];
    transfer_tokens_checked(
        &ctx.accounts.token_program,
        &ctx.accounts.ops_vault,
        &ctx.accounts.accepted_mint,
        &ctx.accounts.budget_vault,
        ctx.accounts.product.to_account_info(),
        amount,
        Some(&[product_seeds]),
    )?;

    let product = &mut ctx.accounts.product;
    product.ops_reserve_balance = product
        .ops_reserve_balance
        .checked_sub(amount)
        .ok_or(EscrowError::MathOverflow)?;

    emit!(OpsSweptToBudget {
        product_id: product.product_id,
        budget_vault: ctx.accounts.budget_vault.key(),
        amount,
        timestamp: Clock::get()?.unix_timestamp,
    });
    Ok(())
}
