use crate::logic::*;
use crate::RegistryError;
use anchor_lang::prelude::*;

fn is_err<T: std::fmt::Debug>(r: Result<T>, e: RegistryError) {
    assert_eq!(r.expect_err("expected error"), error!(e));
}

#[test]
fn r01_three_points_per_round() {
    assert_eq!(spend_points(0, 2).unwrap(), 2);
    assert_eq!(spend_points(2, 1).unwrap(), 3);
    is_err(spend_points(3, 1), RegistryError::PointsExceeded);
    is_err(spend_points(1, 3), RegistryError::PointsExceeded);
    is_err(spend_points(0, 0), RegistryError::InvalidParam);
    assert_eq!(current_round(10_000, 3_600).unwrap(), 2);
}

#[test]
fn r02_live_subscription() {
    assert!(is_live(false, 0, 3));
    assert!(!is_live(false, 3, 3));
    assert!(!is_live(true, 0, 3));
}

#[test]
fn r03_trust_score_weights() {
    assert_eq!(trust_score_bps(100, 100, 100, 100).unwrap(), 10_000);
    assert_eq!(trust_score_bps(100, 0, 0, 0).unwrap(), 3_500);
    assert_eq!(trust_score_bps(0, 0, 100, 0).unwrap(), 1_500);
    assert_eq!(trust_score_bps(100, 80, 75, 60).unwrap(), 3_500 + 2_800 + 1_125 + 900);
    is_err(trust_score_bps(101, 0, 0, 0), RegistryError::InvalidParam);
    assert_eq!(passport_component(80, true), 80);
    assert_eq!(passport_component(80, false), 40);
    assert_eq!(replaceability_score(3), 75);
    assert_eq!(replaceability_score(9), 100);
}

#[test]
fn r04_uptime_from_heartbeat() {
    assert_eq!(uptime_score(2, 1_000, 300, 120, 1_420), 100);
    assert_eq!(uptime_score(2, 1_000, 300, 120, 1_421), 50);
    assert_eq!(uptime_score(2, 0, 300, 120, 10), 50);
    assert_eq!(uptime_score(3, 1_000, 300, 120, 1_100), 0);
    assert_eq!(uptime_score(1, 1_000, 300, 120, 1_100), 0);
}

#[test]
fn r05_fix_proposal_cooldown_and_cap() {
    let week = PROPOSAL_COOLDOWN_SECS;
    check_proposal(0, 100, 2_000, 10_000).unwrap();
    is_err(check_proposal(0, 100, 2_001, 10_000), RegistryError::ProposalTooLarge);
    is_err(check_proposal(100, 100 + week - 1, 1, 10_000), RegistryError::ProposalCooldown);
    check_proposal(100, 100 + week, 1, 10_000).unwrap();
    is_err(check_proposal(0, 100, 0, 10_000), RegistryError::InvalidParam);
    assert_eq!(VOTING_SECS, 259_200);
}

#[test]
fn r06_quorum_and_majority() {
    assert!(proposal_passes(3, 2, 10).unwrap());
    assert!(!proposal_passes(3, 1, 10).unwrap(), "turnout 4/10 below 50% quorum");
    assert!(!proposal_passes(3, 3, 10).unwrap(), "tie fails");
    assert!(!proposal_passes(0, 0, 0).unwrap());
}
