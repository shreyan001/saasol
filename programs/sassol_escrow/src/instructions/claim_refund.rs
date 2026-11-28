use anchor_lang::prelude::*;
use anchor_spl::token_interface::{Mint, TokenAccount, TokenInterface};

use crate::constants::{
    AGREEMENT_SEED, AGREEMENT_VAULT_SEED, CONFIG_SEED, CONTINGENCY_VAULT_SEED, PRODUCT_SEED,
};
use crate::errors::EscrowError;
use crate::events::RefundClaimed;
use crate::instructions::transfer_tokens_checked;
use crate::state::{Agreement, Product, ProductStatus, ProtocolConfig};

#[derive(Accounts)]
pub struct ClaimRefund<'info> {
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
    pub agreement_vault: InterfaceAccount<'info, TokenAccount>,

    #[account(
        mut,
        seeds = [CONTINGENCY_VAULT_SEED, product.product_id.to_le_bytes().as_ref()],
        bump,
        token::mint = accepted_mint,
        token::authority = product,
        token::token_program = token_program,
    )]
    pub contingency_vault: InterfaceAccount<'info, TokenAccount>,

    #[account(
        mut,
        token::mint = accepted_mint,
        token::token_program = token_program,
        constraint = refund_to_token_account.owner == agreement.refund_to @ EscrowError::InvalidRefundTokenAccount,
    )]
    pub refund_to_token_account: InterfaceAccount<'info, TokenAccount>,

    #[account(
        constraint = *accepted_mint.to_account_info().owner == token_program.key() @ EscrowError::InvalidTokenProgram,
    )]
    pub token_program: Interface<'info, TokenInterface>,
}

/// Evaluates whether an agreement is eligible for a permissionless refund at `now`.
pub fn is_refund_eligible(product: &Product, agreement: &Agreement, now: i64) -> Result<bool> {
    if product.status == ProductStatus::Abandoned {
        return Ok(true);
    }

    if product.status == ProductStatus::PreLaunch {
        return Ok(now > product.launch_deadline_ts);
    }

    if product.status == ProductStatus::Active && agreement.released_periods < agreement.funded_periods {
        let required_period = agreement
            .start_product_period
            .checked_add(agreement.released_periods)
            .ok_or(EscrowError::MathOverflow)?;

        if product.last_heartbeat_period < required_period {
            let next_period_idx = agreement
                .released_periods
                .checked_add(1)
                .ok_or(EscrowError::MathOverflow)?;
            let elapsed_span = i128::from(next_period_idx)
                .checked_mul(i128::from(agreement.period_secs))
                .ok_or(EscrowError::MathOverflow)?;
            let deadline = i128::from(agreement.start_ts)
                .checked_add(elapsed_span)
                .and_then(|v| v.checked_add(i128::from(agreement.grace_secs)))
                .ok_or(EscrowError::MathOverflow)?;

            return Ok(i128::from(now) > deadline);
        }
    }

    Ok(false)
}

/// ADR-0005: true only for Abandoned products or a missed launch deadline.
pub fn contingency_refundable(product: &Product, now: i64) -> bool {
    product.status == ProductStatus::Abandoned
        || (product.status == ProductStatus::PreLaunch && now > product.launch_deadline_ts)
}

pub fn compute_refund_amounts(
    product: &Product,
    agreement: &Agreement,
    now: i64,
) -> Result<(u64, u64)> {
    require!(!agreement.refunded, EscrowError::AlreadyRefunded);
    let eligible = is_refund_eligible(product, agreement, now)?;
    require!(eligible, EscrowError::RefundNotAvailable);

    let unreleased_periods = agreement
        .funded_periods
        .checked_sub(agreement.released_periods)
        .ok_or(EscrowError::MathOverflow)?;
    let escrow_refund = unreleased_periods
        .checked_mul(agreement.price_per_period)
        .ok_or(EscrowError::MathOverflow)?;
    // I-6 / ADR-0005: contingency is refunded only when the product is Abandoned
    // or missed its launch deadline (still PreLaunch). A missed heartbeat on an
    // Active product refunds the unreleased escrow only; the contingency share
    // stays in the ContingencyVault.
    let contingency_refund = if contingency_refundable(product, now) {
        // Grants paid out of the reserve can leave it below the sum of contributions;
        // never refund more than the reserve still holds.
        agreement
            .contingency_contributed
            .min(product.contingency_reserve_balance)
    } else {
        0
    };

    require!(
        escrow_refund > 0 || contingency_refund > 0,
        EscrowError::NothingToRefund
    );

    Ok((escrow_refund, contingency_refund))
}

pub(crate) fn handler(ctx: Context<ClaimRefund>) -> Result<()> {
    let agreement = &ctx.accounts.agreement;
    let product = &ctx.accounts.product;
    let now = Clock::get()?.unix_timestamp;

    let (escrow_refund, contingency_refund) = compute_refund_amounts(product, agreement, now)?;

    if escrow_refund > 0 {
        let agreement_id_bytes = agreement.agreement_id.to_le_bytes();
        let agreement_seeds: &[&[u8]] = &[
            AGREEMENT_SEED,
            agreement_id_bytes.as_ref(),
            &[agreement.bump],
        ];
        transfer_tokens_checked(
            &ctx.accounts.token_program,
            &ctx.accounts.agreement_vault,
            &ctx.accounts.accepted_mint,
            &ctx.accounts.refund_to_token_account,
            ctx.accounts.agreement.to_account_info(),
            escrow_refund,
            Some(&[agreement_seeds]),
        )?;
    }

    if contingency_refund > 0 {
        let product_id_bytes = product.product_id.to_le_bytes();
        let product_seeds: &[&[u8]] = &[
            PRODUCT_SEED,
            product_id_bytes.as_ref(),
            &[product.bump],
        ];
        transfer_tokens_checked(
            &ctx.accounts.token_program,
            &ctx.accounts.contingency_vault,
            &ctx.accounts.accepted_mint,
            &ctx.accounts.refund_to_token_account,
            ctx.accounts.product.to_account_info(),
            contingency_refund,
            Some(&[product_seeds]),
        )?;
    }

    let agreement = &mut ctx.accounts.agreement;
    agreement.escrow_balance = agreement
        .escrow_balance
        .checked_sub(escrow_refund)
        .ok_or(EscrowError::MathOverflow)?;
    agreement.contingency_contributed = agreement
        .contingency_contributed
        .checked_sub(contingency_refund)
        .ok_or(EscrowError::MathOverflow)?;
    agreement.refunded = true;

    let product = &mut ctx.accounts.product;
    product.contingency_reserve_balance = product
        .contingency_reserve_balance
        .checked_sub(contingency_refund)
        .ok_or(EscrowError::MathOverflow)?;

    emit!(RefundClaimed {
        agreement_id: agreement.agreement_id,
        product_id: product.product_id,
        refund_to: agreement.refund_to,
        escrow_refund,
        contingency_refund,
        timestamp: now,
    });

    Ok(())
}
