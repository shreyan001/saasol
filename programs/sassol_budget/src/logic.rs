//! Pure budget rules (no I/O), unit-tested on the host.
use anchor_lang::prelude::*;

use crate::BudgetError;

pub const BPS: u64 = 10_000;
/// Agent may draw up to 120% of the allowance in one period (burst cap).
pub const BURST_CAP_BPS: u64 = 12_000;
/// One cost update may move the allowance by at most +/-15%.
pub const DAMPENER_BPS: u64 = 1_500;
/// Steward surplus withdrawals wait 7 days.
pub const REVIEW_LOCK_SECS: i64 = 7 * 24 * 60 * 60;
/// Periods of allowance that always stay in the vault (cannot be withdrawn as surplus).
pub const RESERVE_PERIODS: u64 = 2;

fn bps_of(v: u64, bps: u64) -> Result<u64> {
    let r = u128::from(v)
        .checked_mul(u128::from(bps))
        .ok_or(BudgetError::MathOverflow)?
        / u128::from(BPS);
    u64::try_from(r).map_err(|_| error!(BudgetError::MathOverflow))
}

/// Max the agent may draw in one period.
pub fn burst_cap(allowance: u64) -> Result<u64> {
    bps_of(allowance, BURST_CAP_BPS)
}

/// Moves to the current period if one or more periods have passed.
/// Returns (period_start_ts, drawn_this_period).
pub fn roll_period(start: i64, drawn: u64, period_secs: i64, now: i64) -> Result<(i64, u64)> {
    require!(period_secs > 0, BudgetError::InvalidPeriod);
    if now < start.checked_add(period_secs).ok_or(BudgetError::MathOverflow)? {
        return Ok((start, drawn));
    }
    let elapsed = now.checked_sub(start).ok_or(BudgetError::MathOverflow)?;
    let periods = elapsed / period_secs;
    let new_start = start
        .checked_add(periods.checked_mul(period_secs).ok_or(BudgetError::MathOverflow)?)
        .ok_or(BudgetError::MathOverflow)?;
    Ok((new_start, 0))
}

/// Returns the new drawn total, or BurstCapExceeded.
pub fn check_draw(drawn: u64, amount: u64, allowance: u64) -> Result<u64> {
    require!(amount > 0, BudgetError::InvalidAmount);
    let new_drawn = drawn.checked_add(amount).ok_or(BudgetError::MathOverflow)?;
    require!(new_drawn <= burst_cap(allowance)?, BudgetError::BurstCapExceeded);
    Ok(new_drawn)
}

/// Applies the +/-15% dampener: clamps the requested allowance around the old one.
pub fn dampen(old: u64, requested: u64) -> Result<u64> {
    require!(requested > 0, BudgetError::InvalidAmount);
    let step = bps_of(old, DAMPENER_BPS)?;
    let lo = old.saturating_sub(step).max(1);
    let hi = old.checked_add(step).ok_or(BudgetError::MathOverflow)?;
    Ok(requested.clamp(lo, hi))
}

/// Surplus the steward may withdraw: vault balance minus RESERVE_PERIODS x allowance.
pub fn excess_available(vault_balance: u64, allowance: u64) -> Result<u64> {
    let reserve = allowance
        .checked_mul(RESERVE_PERIODS)
        .ok_or(BudgetError::MathOverflow)?;
    Ok(vault_balance.saturating_sub(reserve))
}
