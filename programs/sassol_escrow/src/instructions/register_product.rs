use anchor_lang::prelude::*;
use anchor_spl::token_interface::{Mint, TokenAccount, TokenInterface};

use crate::constants::{
    CONFIG_SEED, CONTINGENCY_VAULT_SEED, MAX_URI_BYTES, OPS_VAULT_SEED, PRODUCT_SEED,
};
use crate::errors::EscrowError;
use crate::events::ProductRegistered;
use crate::state::{ListingArchetype, Product, ProductStatus, ProtocolConfig};

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Debug)]
pub struct RegisterProductParams {
    pub archetype: ListingArchetype,
    pub enclave_signer: Pubkey,
    pub enclave_attestation_pda: Option<Pubkey>,
    pub data_flow_agreement_hash: [u8; 32],
    pub agreement_uri: String,
    pub walkaway_bundle_uri: String,
    pub price_per_period: u64,
    pub period_secs: i64,
    pub grace_secs: i64,
    pub launch_deadline_ts: i64,
    pub open_source_pledge_subs: u64,
    pub open_bidding_enabled: bool,
}

#[derive(Accounts)]
pub struct RegisterProduct<'info> {
    #[account(mut)]
    pub steward: Signer<'info>,

    #[account(
        mut,
        seeds = [CONFIG_SEED],
        bump = config.bump,
    )]
    pub config: Account<'info, ProtocolConfig>,

    #[account(
        address = config.accepted_mint @ EscrowError::InvalidMint,
    )]
    pub accepted_mint: InterfaceAccount<'info, Mint>,

    #[account(
        init,
        payer = steward,
        space = 8 + Product::INIT_SPACE,
        seeds = [PRODUCT_SEED, config.next_product_id.to_le_bytes().as_ref()],
        bump,
    )]
    pub product: Account<'info, Product>,

    #[account(
        init,
        payer = steward,
        seeds = [OPS_VAULT_SEED, config.next_product_id.to_le_bytes().as_ref()],
        bump,
        token::mint = accepted_mint,
        token::authority = product,
        token::token_program = token_program,
    )]
    pub ops_vault: InterfaceAccount<'info, TokenAccount>,

    #[account(
        init,
        payer = steward,
        seeds = [CONTINGENCY_VAULT_SEED, config.next_product_id.to_le_bytes().as_ref()],
        bump,
        token::mint = accepted_mint,
        token::authority = product,
        token::token_program = token_program,
    )]
    pub contingency_vault: InterfaceAccount<'info, TokenAccount>,

    #[account(
        constraint = *accepted_mint.to_account_info().owner == token_program.key() @ EscrowError::InvalidTokenProgram,
    )]
    pub token_program: Interface<'info, TokenInterface>,

    pub system_program: Program<'info, System>,
}

pub fn validate_register_params(params: &RegisterProductParams) -> Result<()> {
    require!(
        params.enclave_signer != Pubkey::default(),
        EscrowError::InvalidAddress
    );
    if let Some(attestation_pda) = params.enclave_attestation_pda {
        require!(
            attestation_pda != Pubkey::default(),
            EscrowError::InvalidAddress
        );
    }
    require!(
        params.data_flow_agreement_hash != [0u8; 32],
        EscrowError::InvalidDataFlowHash
    );
    require!(
        params.agreement_uri.len() <= MAX_URI_BYTES,
        EscrowError::UriTooLong
    );
    require!(
        params.walkaway_bundle_uri.len() <= MAX_URI_BYTES,
        EscrowError::UriTooLong
    );
    require!(params.price_per_period > 0, EscrowError::InvalidPrice);
    require!(params.period_secs > 0, EscrowError::InvalidPeriodSecs);
    require!(params.grace_secs >= 0, EscrowError::InvalidGraceSecs);
    require!(
        params.launch_deadline_ts >= 0,
        EscrowError::InvalidLaunchDeadline
    );
    Ok(())
}

pub(crate) fn handler(ctx: Context<RegisterProduct>, params: RegisterProductParams) -> Result<()> {
    validate_register_params(&params)?;

    let config = &mut ctx.accounts.config;
    let product_id = config.next_product_id;
    config.next_product_id = product_id
        .checked_add(1)
        .ok_or(EscrowError::MathOverflow)?;

    let product = &mut ctx.accounts.product;
    product.product_id = product_id;
    product.archetype = params.archetype;
    product.steward = ctx.accounts.steward.key();
    product.enclave_signer = params.enclave_signer;
    product.enclave_attestation_pda = params.enclave_attestation_pda;
    product.tee_verified = false;
    product.data_flow_agreement_hash = params.data_flow_agreement_hash;
    product.agreement_uri = params.agreement_uri;
    product.walkaway_bundle_uri = params.walkaway_bundle_uri;
    product.price_per_period = params.price_per_period;
    product.period_secs = params.period_secs;
    product.grace_secs = params.grace_secs;
    product.launch_deadline_ts = params.launch_deadline_ts;
    product.open_source_pledge_subs = params.open_source_pledge_subs;
    product.committed_subscriptions = 0;
    product.open_bidding_enabled = params.open_bidding_enabled;
    product.status = ProductStatus::Pending;
    product.last_heartbeat_period = 0;
    product.last_heartbeat_ts = 0;
    product.latest_trace_root = [0u8; 32];
    product.ops_reserve_balance = 0;
    product.contingency_reserve_balance = 0;
    product.bump = ctx.bumps.product;

    emit!(ProductRegistered {
        product_id,
        steward: product.steward,
        archetype: product.archetype,
        price_per_period: product.price_per_period,
        period_secs: product.period_secs,
        grace_secs: product.grace_secs,
        launch_deadline_ts: product.launch_deadline_ts,
        open_source_pledge_subs: product.open_source_pledge_subs,
        open_bidding_enabled: product.open_bidding_enabled,
        data_flow_agreement_hash: product.data_flow_agreement_hash,
    });

    Ok(())
}
