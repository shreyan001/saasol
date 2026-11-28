use anchor_lang::prelude::*;

use crate::constants::BPS_DENOMINATOR;
use crate::errors::EscrowError;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct PeriodSplit {
    pub fee: u64,
    pub ops: u64,
    pub contingency: u64,
    pub steward_share: u64,
}

/// Deterministic zero-leak integer split mirroring SPEC-ESCROW-001 §2.
/// Invariant: fee + ops + contingency + steward_share == price ALWAYS.
pub fn compute_period_split(
    price: u64,
    protocol_fee_bps: u16,
    ops_reserve_bps: u16,
    contingency_bps: u16,
) -> Result<PeriodSplit> {
    require!(price > 0, EscrowError::InvalidPrice);

    let total_bps = protocol_fee_bps
        .checked_add(ops_reserve_bps)
        .and_then(|v| v.checked_add(contingency_bps))
        .ok_or(EscrowError::MathOverflow)?;
    require!(total_bps <= BPS_DENOMINATOR, EscrowError::InvalidBpsConfig);

    let denom = u128::from(BPS_DENOMINATOR);
    let price_u128 = u128::from(price);

    let fee_u128 = price_u128
        .checked_mul(u128::from(protocol_fee_bps))
        .ok_or(EscrowError::MathOverflow)?
        / denom;
    let ops_u128 = price_u128
        .checked_mul(u128::from(ops_reserve_bps))
        .ok_or(EscrowError::MathOverflow)?
        / denom;
    let contingency_u128 = price_u128
        .checked_mul(u128::from(contingency_bps))
        .ok_or(EscrowError::MathOverflow)?
        / denom;

    let fee = u64::try_from(fee_u128).map_err(|_| EscrowError::MathOverflow)?;
    let ops = u64::try_from(ops_u128).map_err(|_| EscrowError::MathOverflow)?;
    let contingency = u64::try_from(contingency_u128).map_err(|_| EscrowError::MathOverflow)?;

    let steward_share = price
        .checked_sub(fee)
        .and_then(|v| v.checked_sub(ops))
        .and_then(|v| v.checked_sub(contingency))
        .ok_or(EscrowError::MathOverflow)?;

    Ok(PeriodSplit {
        fee,
        ops,
        contingency,
        steward_share,
    })
}
