use anchor_lang::prelude::*;

use crate::constants::PRODUCT_SEED;
use crate::errors::EscrowError;
use crate::events::ProductActivated;
use crate::state::{Product, ProductStatus};

#[derive(Accounts)]
pub struct ActivateProduct<'info> {
    pub steward: Signer<'info>,

    #[account(
        mut,
        seeds = [PRODUCT_SEED, product.product_id.to_le_bytes().as_ref()],
        bump = product.bump,
        has_one = steward @ EscrowError::UnauthorizedSteward,
        constraint = product.status == ProductStatus::Pending @ EscrowError::InvalidProductStatus,
    )]
    pub product: Account<'info, Product>,
}

pub fn apply_activation(
    product: &mut Product,
    steward: Pubkey,
    target_status: ProductStatus,
    now: i64,
) -> Result<()> {
    require!(product.steward == steward, EscrowError::UnauthorizedSteward);
    require!(
        product.status == ProductStatus::Pending,
        EscrowError::InvalidProductStatus
    );

    match target_status {
        ProductStatus::PreLaunch => {
            require!(
                product.launch_deadline_ts > now,
                EscrowError::InvalidLaunchDeadline
            );
        }
        ProductStatus::Active => {
            require!(
                product.launch_deadline_ts == 0,
                EscrowError::InvalidLaunchDeadline
            );
        }
        _ => return err!(EscrowError::InvalidTargetStatus),
    }

    product.status = target_status;
    Ok(())
}

pub(crate) fn handler(ctx: Context<ActivateProduct>, target_status: ProductStatus) -> Result<()> {
    let product = &mut ctx.accounts.product;
    let now = Clock::get()?.unix_timestamp;
    apply_activation(product, ctx.accounts.steward.key(), target_status, now)?;

    emit!(ProductActivated {
        product_id: product.product_id,
        steward: product.steward,
        status: target_status,
    });

    Ok(())
}
