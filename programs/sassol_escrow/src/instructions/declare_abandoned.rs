use anchor_lang::prelude::*;

use crate::constants::PRODUCT_SEED;
use crate::errors::EscrowError;
use crate::events::ProductAbandoned;
use crate::state::{Product, ProductStatus};

#[derive(Accounts)]
pub struct DeclareAbandoned<'info> {
    pub steward: Signer<'info>,

    #[account(
        mut,
        seeds = [PRODUCT_SEED, product.product_id.to_le_bytes().as_ref()],
        bump = product.bump,
        has_one = steward @ EscrowError::UnauthorizedSteward,
    )]
    pub product: Account<'info, Product>,
}

pub fn apply_abandonment(product: &mut Product, steward: Pubkey) -> Result<()> {
    require!(product.steward == steward, EscrowError::UnauthorizedSteward);
    require!(
        product.status != ProductStatus::Abandoned,
        EscrowError::AlreadyAbandoned
    );
    product.status = ProductStatus::Abandoned;
    Ok(())
}

pub(crate) fn handler(ctx: Context<DeclareAbandoned>, reason_code: u16) -> Result<()> {
    let product = &mut ctx.accounts.product;
    apply_abandonment(product, ctx.accounts.steward.key())?;
    let now = Clock::get()?.unix_timestamp;

    emit!(ProductAbandoned {
        product_id: product.product_id,
        steward: product.steward,
        reason_code,
        timestamp: now,
    });

    Ok(())
}
