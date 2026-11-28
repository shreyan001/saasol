use anchor_lang::prelude::*;
use anchor_spl::token_interface::{self, Mint, TokenAccount, TokenInterface, TransferChecked};
use sassol_escrow::state::{Product, ProtocolConfig};

pub mod logic;
#[cfg(test)]
mod tests;

use logic::*;

declare_id!("4MphJHGyACj6QKPa2oAyBT4zdz7tqftYhzpH3L53CKu8");

pub const BUDGET_SEED: &[u8] = b"budget";
/// Must match sassol_escrow::constants::BUDGET_VAULT_SEED (escrow sweeps the 30% ops share here).
pub const BUDGET_VAULT_SEED: &[u8] = sassol_escrow::constants::BUDGET_VAULT_SEED;

/// sassol_budget: the product's operations wallet (the 30% "OpsVault" share).
/// The agent key draws from it to pay hosting / inference within a per-period cap,
/// cost changes are dampened to +/-15% per update, and the steward can only take
/// surplus out after a 7-day public review lock.
#[program]
pub mod sassol_budget {
    use super::*;

    /// Steward opens the budget for an escrow product and its vault token account.
    pub fn init_budget(ctx: Context<InitBudget>, allowance_per_period: u64) -> Result<()> {
        require!(allowance_per_period > 0, BudgetError::InvalidAmount);
        let product = &ctx.accounts.escrow_product;
        let now = Clock::get()?.unix_timestamp;
        let b = &mut ctx.accounts.budget;
        b.product_id = product.product_id;
        b.escrow_product = product.key();
        b.steward = product.steward;
        b.agent = product.enclave_signer;
        b.mint = ctx.accounts.accepted_mint.key();
        b.period_secs = product.period_secs;
        b.allowance_per_period = allowance_per_period;
        b.period_start_ts = now;
        b.drawn_this_period = 0;
        b.total_drawn = 0;
        b.pending_excess = 0;
        b.pending_unlock_ts = 0;
        b.bump = ctx.bumps.budget;
        b.vault_bump = ctx.bumps.budget_vault;
        emit!(BudgetInitialized {
            product_id: b.product_id,
            steward: b.steward,
            agent: b.agent,
            allowance_per_period,
        });
        Ok(())
    }

    /// Agent pays an operating cost (hosting, inference, storage) to a provider.
    /// Capped at 120% of the per-period allowance (burst cap).
    pub fn draw(ctx: Context<Draw>, amount: u64, receipt_hash: [u8; 32]) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let b = &mut ctx.accounts.budget;
        let (start, drawn) = roll_period(b.period_start_ts, b.drawn_this_period, b.period_secs, now)?;
        let new_drawn = check_draw(drawn, amount, b.allowance_per_period)?;
        b.period_start_ts = start;
        b.drawn_this_period = new_drawn;
        b.total_drawn = b.total_drawn.checked_add(amount).ok_or(BudgetError::MathOverflow)?;
        let (product_id, bump) = (b.product_id, b.bump);
        transfer_from_vault(
            &ctx.accounts.token_program,
            &ctx.accounts.budget_vault,
            &ctx.accounts.accepted_mint,
            &ctx.accounts.payee_token_account,
            ctx.accounts.budget.to_account_info(),
            product_id,
            bump,
            amount,
        )?;
        emit!(BudgetDrawn {
            product_id,
            payee: ctx.accounts.payee_token_account.key(),
            amount,
            drawn_this_period: new_drawn,
            receipt_hash,
            timestamp: now,
        });
        Ok(())
    }

    /// Agent reports a new per-period cost; applied with a +/-15% dampener.
    pub fn update_cost(ctx: Context<AgentOnly>, requested_allowance: u64) -> Result<()> {
        let b = &mut ctx.accounts.budget;
        let applied = dampen(b.allowance_per_period, requested_allowance)?;
        let old = b.allowance_per_period;
        b.allowance_per_period = applied;
        emit!(CostUpdated {
            product_id: b.product_id,
            old_allowance: old,
            requested_allowance,
            applied_allowance: applied,
        });
        Ok(())
    }

    /// Steward asks to withdraw surplus above the reserve; starts a 7-day review lock.
    pub fn request_excess_withdrawal(ctx: Context<RequestExcess>, amount: u64) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let available = excess_available(ctx.accounts.budget_vault.amount, ctx.accounts.budget.allowance_per_period)?;
        let b = &mut ctx.accounts.budget;
        require!(b.pending_excess == 0, BudgetError::RequestPending);
        require!(amount > 0 && amount <= available, BudgetError::ExceedsExcess);
        b.pending_excess = amount;
        b.pending_unlock_ts = now.checked_add(REVIEW_LOCK_SECS).ok_or(BudgetError::MathOverflow)?;
        emit!(ExcessRequested { product_id: b.product_id, amount, unlock_ts: b.pending_unlock_ts });
        Ok(())
    }

    /// Anyone can execute a matured excess request; pays the steward what is still surplus.
    pub fn release_review_funds(ctx: Context<ReleaseReview>) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let b = &ctx.accounts.budget;
        require!(b.pending_excess > 0, BudgetError::NothingPending);
        require!(now >= b.pending_unlock_ts, BudgetError::ReviewLocked);
        let available = excess_available(ctx.accounts.budget_vault.amount, b.allowance_per_period)?;
        let amount = b.pending_excess.min(available);
        let (product_id, bump) = (b.product_id, b.bump);
        if amount > 0 {
            transfer_from_vault(
                &ctx.accounts.token_program,
                &ctx.accounts.budget_vault,
                &ctx.accounts.accepted_mint,
                &ctx.accounts.steward_token_account,
                ctx.accounts.budget.to_account_info(),
                product_id,
                bump,
                amount,
            )?;
        }
        let b = &mut ctx.accounts.budget;
        b.pending_excess = 0;
        b.pending_unlock_ts = 0;
        emit!(ExcessReleased { product_id, amount, timestamp: now });
        Ok(())
    }

    /// Steward cancels a pending excess request.
    pub fn cancel_excess_withdrawal(ctx: Context<StewardOnly>) -> Result<()> {
        let b = &mut ctx.accounts.budget;
        b.pending_excess = 0;
        b.pending_unlock_ts = 0;
        Ok(())
    }
}

#[allow(clippy::too_many_arguments)]
fn transfer_from_vault<'info>(
    token_program: &Interface<'info, TokenInterface>,
    from: &InterfaceAccount<'info, TokenAccount>,
    mint: &InterfaceAccount<'info, Mint>,
    to: &InterfaceAccount<'info, TokenAccount>,
    authority: AccountInfo<'info>,
    product_id: u64,
    bump: u8,
    amount: u64,
) -> Result<()> {
    let pid = product_id.to_le_bytes();
    let seeds: &[&[u8]] = &[BUDGET_SEED, pid.as_ref(), &[bump]];
    let signer: &[&[&[u8]]] = &[seeds];
    token_interface::transfer_checked(
        CpiContext::new_with_signer(
            token_program.key(),
            TransferChecked {
                from: from.to_account_info(),
                mint: mint.to_account_info(),
                to: to.to_account_info(),
                authority,
            },
            signer,
        ),
        amount,
        mint.decimals,
    )
}

#[account]
#[derive(InitSpace, Debug)]
pub struct Budget {
    pub product_id: u64,
    pub escrow_product: Pubkey,
    pub steward: Pubkey,
    pub agent: Pubkey,
    pub mint: Pubkey,
    pub period_secs: i64,
    pub allowance_per_period: u64,
    pub period_start_ts: i64,
    pub drawn_this_period: u64,
    pub total_drawn: u64,
    pub pending_excess: u64,
    pub pending_unlock_ts: i64,
    pub bump: u8,
    pub vault_bump: u8,
}

#[derive(Accounts)]
pub struct InitBudget<'info> {
    #[account(mut)]
    pub steward: Signer<'info>,
    #[account(constraint = escrow_product.steward == steward.key() @ BudgetError::Unauthorized)]
    pub escrow_product: Box<Account<'info, Product>>,
    pub escrow_config: Box<Account<'info, ProtocolConfig>>,
    #[account(address = escrow_config.accepted_mint @ BudgetError::InvalidMint)]
    pub accepted_mint: Box<InterfaceAccount<'info, Mint>>,
    #[account(
        init,
        payer = steward,
        space = 8 + Budget::INIT_SPACE,
        seeds = [BUDGET_SEED, escrow_product.product_id.to_le_bytes().as_ref()],
        bump,
    )]
    pub budget: Box<Account<'info, Budget>>,
    #[account(
        init,
        payer = steward,
        seeds = [BUDGET_VAULT_SEED, escrow_product.product_id.to_le_bytes().as_ref()],
        bump,
        token::mint = accepted_mint,
        token::authority = budget,
        token::token_program = token_program,
    )]
    pub budget_vault: Box<InterfaceAccount<'info, TokenAccount>>,
    pub token_program: Interface<'info, TokenInterface>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct Draw<'info> {
    pub agent: Signer<'info>,
    #[account(
        mut,
        seeds = [BUDGET_SEED, budget.product_id.to_le_bytes().as_ref()],
        bump = budget.bump,
        has_one = agent @ BudgetError::Unauthorized,
    )]
    pub budget: Box<Account<'info, Budget>>,
    #[account(address = budget.mint @ BudgetError::InvalidMint)]
    pub accepted_mint: Box<InterfaceAccount<'info, Mint>>,
    #[account(
        mut,
        seeds = [BUDGET_VAULT_SEED, budget.product_id.to_le_bytes().as_ref()],
        bump = budget.vault_bump,
    )]
    pub budget_vault: Box<InterfaceAccount<'info, TokenAccount>>,
    #[account(mut, token::mint = accepted_mint, token::token_program = token_program)]
    pub payee_token_account: Box<InterfaceAccount<'info, TokenAccount>>,
    pub token_program: Interface<'info, TokenInterface>,
}

#[derive(Accounts)]
pub struct AgentOnly<'info> {
    pub agent: Signer<'info>,
    #[account(
        mut,
        seeds = [BUDGET_SEED, budget.product_id.to_le_bytes().as_ref()],
        bump = budget.bump,
        has_one = agent @ BudgetError::Unauthorized,
    )]
    pub budget: Account<'info, Budget>,
}

#[derive(Accounts)]
pub struct StewardOnly<'info> {
    pub steward: Signer<'info>,
    #[account(
        mut,
        seeds = [BUDGET_SEED, budget.product_id.to_le_bytes().as_ref()],
        bump = budget.bump,
        has_one = steward @ BudgetError::Unauthorized,
    )]
    pub budget: Account<'info, Budget>,
}

#[derive(Accounts)]
pub struct RequestExcess<'info> {
    pub steward: Signer<'info>,
    #[account(
        mut,
        seeds = [BUDGET_SEED, budget.product_id.to_le_bytes().as_ref()],
        bump = budget.bump,
        has_one = steward @ BudgetError::Unauthorized,
    )]
    pub budget: Box<Account<'info, Budget>>,
    #[account(
        seeds = [BUDGET_VAULT_SEED, budget.product_id.to_le_bytes().as_ref()],
        bump = budget.vault_bump,
    )]
    pub budget_vault: Box<InterfaceAccount<'info, TokenAccount>>,
}

#[derive(Accounts)]
pub struct ReleaseReview<'info> {
    pub crank: Signer<'info>,
    #[account(
        mut,
        seeds = [BUDGET_SEED, budget.product_id.to_le_bytes().as_ref()],
        bump = budget.bump,
    )]
    pub budget: Box<Account<'info, Budget>>,
    #[account(address = budget.mint @ BudgetError::InvalidMint)]
    pub accepted_mint: Box<InterfaceAccount<'info, Mint>>,
    #[account(
        mut,
        seeds = [BUDGET_VAULT_SEED, budget.product_id.to_le_bytes().as_ref()],
        bump = budget.vault_bump,
    )]
    pub budget_vault: Box<InterfaceAccount<'info, TokenAccount>>,
    #[account(
        mut,
        token::mint = accepted_mint,
        token::token_program = token_program,
        constraint = steward_token_account.owner == budget.steward @ BudgetError::Unauthorized,
    )]
    pub steward_token_account: Box<InterfaceAccount<'info, TokenAccount>>,
    pub token_program: Interface<'info, TokenInterface>,
}

#[event]
pub struct BudgetInitialized {
    pub product_id: u64,
    pub steward: Pubkey,
    pub agent: Pubkey,
    pub allowance_per_period: u64,
}

#[event]
pub struct BudgetDrawn {
    pub product_id: u64,
    pub payee: Pubkey,
    pub amount: u64,
    pub drawn_this_period: u64,
    /// Hash of the off-chain earnings/cost receipt (RP-002).
    pub receipt_hash: [u8; 32],
    pub timestamp: i64,
}

#[event]
pub struct CostUpdated {
    pub product_id: u64,
    pub old_allowance: u64,
    pub requested_allowance: u64,
    pub applied_allowance: u64,
}

#[event]
pub struct ExcessRequested {
    pub product_id: u64,
    pub amount: u64,
    pub unlock_ts: i64,
}

#[event]
pub struct ExcessReleased {
    pub product_id: u64,
    pub amount: u64,
    pub timestamp: i64,
}

#[error_code]
pub enum BudgetError {
    #[msg("Arithmetic overflow")]
    MathOverflow,
    #[msg("Amount must be greater than zero")]
    InvalidAmount,
    #[msg("Signer is not allowed to do this")]
    Unauthorized,
    #[msg("Mint does not match the protocol mint")]
    InvalidMint,
    #[msg("Draw exceeds 120% of this period's allowance (burst cap)")]
    BurstCapExceeded,
    #[msg("Amount exceeds the surplus above the reserve")]
    ExceedsExcess,
    #[msg("An excess withdrawal is already pending")]
    RequestPending,
    #[msg("No excess withdrawal is pending")]
    NothingPending,
    #[msg("The 7-day review lock has not ended")]
    ReviewLocked,
    #[msg("Period length must be greater than zero")]
    InvalidPeriod,
}
