use anchor_lang::prelude::*;
use anchor_spl::token_interface::{Mint, TokenAccount, TokenInterface};

use crate::constants::{AGREEMENT_SEED, AGREEMENT_VAULT_SEED, CONFIG_SEED, PRODUCT_SEED};
use crate::errors::EscrowError;
use crate::events::{OpenSourcePledgeReached, Subscribed};
use crate::instructions::transfer_tokens_checked;
use crate::state::{Agreement, ContractMode, Product, ProductStatus, ProtocolConfig};

#[derive(Accounts)]
pub struct Subscribe<'info> {
    #[account(mut)]
    pub subscriber: Signer<'info>,

    #[account(
        mut,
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
        address = config.accepted_mint @ EscrowError::InvalidMint,
    )]
    pub accepted_mint: InterfaceAccount<'info, Mint>,

    #[account(
        mut,
        token::mint = accepted_mint,
        token::authority = subscriber,
        token::token_program = token_program,
    )]
    pub subscriber_token_account: InterfaceAccount<'info, TokenAccount>,

    #[account(
        init,
        payer = subscriber,
        space = 8 + Agreement::INIT_SPACE,
        seeds = [AGREEMENT_SEED, config.next_agreement_id.to_le_bytes().as_ref()],
        bump,
    )]
    pub agreement: Account<'info, Agreement>,

    #[account(
        init,
        payer = subscriber,
        seeds = [AGREEMENT_VAULT_SEED, config.next_agreement_id.to_le_bytes().as_ref()],
        bump,
        token::mint = accepted_mint,
        token::authority = agreement,
        token::token_program = token_program,
    )]
    pub agreement_vault: InterfaceAccount<'info, TokenAccount>,

    #[account(
        constraint = *accepted_mint.to_account_info().owner == token_program.key() @ EscrowError::InvalidTokenProgram,
    )]
    pub token_program: Interface<'info, TokenInterface>,

    pub system_program: Program<'info, System>,
}

pub fn validate_and_price_subscription(
    product: &Product,
    mode: ContractMode,
    periods: u64,
    refund_to: Pubkey,
    now: i64,
) -> Result<u64> {
    require!(periods > 0, EscrowError::InvalidPeriods);
    require!(
        periods <= crate::constants::MAX_PERIODS,
        EscrowError::PeriodsTooLarge
    );
    require!(refund_to != Pubkey::default(), EscrowError::InvalidAddress);

    match product.status {
        ProductStatus::PreLaunch => {
            require!(
                mode == ContractMode::PreLaunchBet,
                EscrowError::InvalidContractMode
            );
            require!(
                now <= product.launch_deadline_ts,
                EscrowError::LaunchDeadlineMissed
            );
        }
        ProductStatus::Active => {
            require!(
                mode != ContractMode::PreLaunchBet,
                EscrowError::InvalidContractMode
            );
        }
        ProductStatus::Pending | ProductStatus::Abandoned => {
            return err!(EscrowError::InvalidProductStatus);
        }
    }

    product
        .price_per_period
        .checked_mul(periods)
        .ok_or_else(|| error!(EscrowError::MathOverflow))
}

pub(crate) fn handler(
    ctx: Context<Subscribe>,
    mode: ContractMode,
    periods: u64,
    refund_to: Pubkey,
) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    let product = &mut ctx.accounts.product;
    let total_amount = validate_and_price_subscription(product, mode, periods, refund_to, now)?;

    transfer_tokens_checked(
        &ctx.accounts.token_program,
        &ctx.accounts.subscriber_token_account,
        &ctx.accounts.accepted_mint,
        &ctx.accounts.agreement_vault,
        ctx.accounts.subscriber.to_account_info(),
        total_amount,
        None,
    )?;

    ctx.accounts.agreement_vault.reload()?;
    require!(
        ctx.accounts.agreement_vault.amount == total_amount,
        EscrowError::VaultDepositMismatch
    );

    let config = &mut ctx.accounts.config;
    let agreement_id = config.next_agreement_id;
    config.next_agreement_id = agreement_id
        .checked_add(1)
        .ok_or(EscrowError::MathOverflow)?;

    let start_product_period = product
        .last_heartbeat_period
        .checked_add(1)
        .ok_or(EscrowError::MathOverflow)?;

    let agreement = &mut ctx.accounts.agreement;
    agreement.agreement_id = agreement_id;
    agreement.product_id = product.product_id;
    agreement.mode = mode;
    agreement.subscriber = ctx.accounts.subscriber.key();
    agreement.refund_to = refund_to;
    agreement.price_per_period = product.price_per_period;
    agreement.period_secs = product.period_secs;
    agreement.grace_secs = product.grace_secs;
    agreement.start_ts = now;
    agreement.start_product_period = start_product_period;
    agreement.funded_periods = periods;
    agreement.released_periods = 0;
    agreement.escrow_balance = total_amount;
    agreement.contingency_contributed = 0;
    agreement.data_flow_agreement_hash = product.data_flow_agreement_hash;
    agreement.refunded = false;
    agreement.bump = ctx.bumps.agreement;

    product.committed_subscriptions = product
        .committed_subscriptions
        .checked_add(1)
        .ok_or(EscrowError::MathOverflow)?;

    emit!(Subscribed {
        agreement_id,
        product_id: product.product_id,
        subscriber: agreement.subscriber,
        refund_to,
        mode,
        periods,
        total_amount,
        start_product_period,
    });

    if product.open_source_pledge_subs > 0
        && product.committed_subscriptions >= product.open_source_pledge_subs
    {
        emit!(OpenSourcePledgeReached {
            product_id: product.product_id,
            committed_subscriptions: product.committed_subscriptions,
            open_source_pledge_subs: product.open_source_pledge_subs,
        });
    }

    Ok(())
}
