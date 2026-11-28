//! Pure registry rules (no I/O), unit-tested on the host.
use anchor_lang::prelude::*;

use crate::RegistryError;

pub const POINTS_PER_ROUND: u8 = 3;
pub const PROPOSAL_COOLDOWN_SECS: i64 = 7 * 24 * 60 * 60;
pub const VOTING_SECS: i64 = 3 * 24 * 60 * 60;
pub const MAX_TRANCHE_BPS: u64 = 2_000;
pub const QUORUM_BPS: u64 = 5_000;
/// Trust score weights in percent: uptime, passport, replaceability, SLA.
pub const W_UPTIME: u64 = 35;
pub const W_PASSPORT: u64 = 35;
pub const W_REPLACEABILITY: u64 = 15;
pub const W_SLA: u64 = 15;

pub fn current_round(now: i64, round_secs: i64) -> Result<u64> {
    require!(round_secs > 0 && now >= 0, RegistryError::InvalidParam);
    Ok((now / round_secs) as u64)
}

pub fn is_live(refunded: bool, released: u64, funded: u64) -> bool {
    !refunded && released < funded
}

/// Returns the new points used this round (max 3).
pub fn spend_points(used: u8, points: u8) -> Result<u8> {
    require!(points > 0, RegistryError::InvalidParam);
    let total = used.checked_add(points).ok_or(RegistryError::MathOverflow)?;
    require!(total <= POINTS_PER_ROUND, RegistryError::PointsExceeded);
    Ok(total)
}

/// 100 if the product is Active and its last heartbeat is within period + grace,
/// 50 if Active but late, 0 otherwise. (status: 0 Pending, 1 PreLaunch, 2 Active, 3 Abandoned)
pub fn uptime_score(status: u8, last_heartbeat_ts: i64, period_secs: i64, grace_secs: i64, now: i64) -> u8 {
    if status != 2 {
        return 0;
    }
    let window = period_secs.saturating_add(grace_secs);
    if last_heartbeat_ts > 0 && now.saturating_sub(last_heartbeat_ts) <= window {
        100
    } else {
        50
    }
}

/// Pandem rule "TEE 2x": an unverified enclave gets half the attested passport score.
pub fn passport_component(passport_score: u8, tee_verified: bool) -> u8 {
    if tee_verified { passport_score } else { passport_score / 2 }
}

pub fn replaceability_score(slots: u8) -> u8 {
    slots.min(4) * 25
}

/// S = 0.35 L + 0.35 P + 0.15 R + 0.15 E, each input 0-100, result in bps (0-10000).
pub fn trust_score_bps(uptime: u8, passport: u8, replaceability: u8, sla: u8) -> Result<u16> {
    for v in [uptime, passport, replaceability, sla] {
        require!(v <= 100, RegistryError::InvalidParam);
    }
    let s = W_UPTIME * u64::from(uptime)
        + W_PASSPORT * u64::from(passport)
        + W_REPLACEABILITY * u64::from(replaceability)
        + W_SLA * u64::from(sla);
    Ok(s as u16)
}

/// Max 1 proposal per week per product; amount <= 20% of the reserve.
pub fn check_proposal(last_proposal_ts: i64, now: i64, amount: u64, reserve: u64) -> Result<()> {
    require!(amount > 0, RegistryError::InvalidParam);
    if last_proposal_ts != 0 {
        require!(
            now >= last_proposal_ts.saturating_add(PROPOSAL_COOLDOWN_SECS),
            RegistryError::ProposalCooldown
        );
    }
    let cap = (u128::from(reserve) * u128::from(MAX_TRANCHE_BPS) / 10_000) as u64;
    require!(amount <= cap, RegistryError::ProposalTooLarge);
    Ok(())
}

/// Passes when turnout >= 50% of the quorum base and yes > no.
pub fn proposal_passes(votes_for: u64, votes_against: u64, quorum_base: u64) -> Result<bool> {
    let turnout = votes_for.checked_add(votes_against).ok_or(RegistryError::MathOverflow)?;
    let quorum_ok = u128::from(turnout) * 10_000 >= u128::from(quorum_base) * u128::from(QUORUM_BPS);
    Ok(quorum_base > 0 && quorum_ok && votes_for > votes_against)
}
