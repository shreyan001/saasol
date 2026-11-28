use crate::logic::*;
use crate::BudgetError;
use anchor_lang::prelude::*;

fn is_err<T: std::fmt::Debug>(r: Result<T>, e: BudgetError) {
    assert_eq!(r.expect_err("expected error"), error!(e));
}

#[test]
fn b01_burst_cap_is_120_percent() {
    assert_eq!(burst_cap(1_000_000).unwrap(), 1_200_000);
    assert_eq!(check_draw(0, 1_200_000, 1_000_000).unwrap(), 1_200_000);
    is_err(check_draw(1_000_000, 200_001, 1_000_000), BudgetError::BurstCapExceeded);
    is_err(check_draw(0, 0, 1_000_000), BudgetError::InvalidAmount);
}

#[test]
fn b02_period_roll_resets_drawn() {
    assert_eq!(roll_period(1_000, 500, 300, 1_299).unwrap(), (1_000, 500));
    assert_eq!(roll_period(1_000, 500, 300, 1_300).unwrap(), (1_300, 0));
    // Skipped periods jump to the current period boundary.
    assert_eq!(roll_period(1_000, 500, 300, 2_250).unwrap(), (2_200, 0));
    is_err(roll_period(1_000, 0, 0, 2_000), BudgetError::InvalidPeriod);
}

#[test]
fn b03_dampener_clamps_to_15_percent() {
    assert_eq!(dampen(1_000_000, 2_000_000).unwrap(), 1_150_000);
    assert_eq!(dampen(1_000_000, 100).unwrap(), 850_000);
    assert_eq!(dampen(1_000_000, 1_100_000).unwrap(), 1_100_000);
    is_err(dampen(1_000_000, 0), BudgetError::InvalidAmount);
}

#[test]
fn b04_excess_keeps_two_periods_reserve() {
    assert_eq!(excess_available(5_000_000, 1_000_000).unwrap(), 3_000_000);
    assert_eq!(excess_available(1_500_000, 1_000_000).unwrap(), 0);
    assert_eq!(REVIEW_LOCK_SECS, 604_800);
}
