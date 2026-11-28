use anchor_lang::prelude::*;
use anchor_lang::solana_program::{program_option::COption, program_pack::Pack};
use anchor_lang::{AccountDeserialize, AnchorDeserialize, AnchorSerialize, Discriminator, Ids};
use anchor_spl::token::spl_token;
use anchor_spl::token_2022::spl_token_2022;
use anchor_spl::token_interface::{Mint, TokenAccount, TokenInterface};

use crate::constants::*;
use crate::errors::EscrowError;
use crate::events::OpenSourcePledgeReached;
use crate::instructions::{
    contingency_refundable, max_grant, validate_grant,
    apply_abandonment, apply_activation, apply_heartbeat_transition, compute_refund_amounts,
    is_refund_eligible, validate_and_price_subscription, validate_config_params,
    validate_register_params, validate_release_preconditions, verify_cc_attestation_data,
    RegisterProductParams,
};
use crate::math::compute_period_split;
use crate::state::{
    Agreement, ContractMode, ListingArchetype, Product, ProductStatus, ProtocolConfig,
};

fn assert_err_code<T: std::fmt::Debug>(res: Result<T>, expected: EscrowError) {
    let err = res.expect_err("expected error");
    assert_eq!(err, error!(expected));
}

fn sample_register_params(
    archetype: ListingArchetype,
    enclave_signer: Pubkey,
    launch_deadline_ts: i64,
) -> RegisterProductParams {
    RegisterProductParams {
        archetype,
        enclave_signer,
        enclave_attestation_pda: None,
        data_flow_agreement_hash: [7u8; 32],
        agreement_uri: "ipfs://bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi"
            .to_string(),
        walkaway_bundle_uri: "ipfs://bafybeihdwdcefgh4dqkjv67uzcmw7ojee6xedzdetojuzjevtenxquvyku"
            .to_string(),
        price_per_period: 1_000_000,
        period_secs: 60,
        grace_secs: 30,
        launch_deadline_ts,
        open_source_pledge_subs: 0,
        open_bidding_enabled: false,
    }
}

fn sample_product(steward: Pubkey, enclave_signer: Pubkey, launch_deadline_ts: i64) -> Product {
    Product {
        product_id: 0,
        archetype: ListingArchetype::ProprietaryAttested,
        steward,
        enclave_signer,
        enclave_attestation_pda: None,
        tee_verified: false,
        data_flow_agreement_hash: [7u8; 32],
        agreement_uri: "ipfs://agreement".to_string(),
        walkaway_bundle_uri: "ipfs://walkaway".to_string(),
        price_per_period: 997,
        period_secs: 60,
        grace_secs: 30,
        launch_deadline_ts,
        open_source_pledge_subs: 0,
        committed_subscriptions: 0,
        open_bidding_enabled: false,
        status: ProductStatus::Pending,
        last_heartbeat_period: 0,
        last_heartbeat_ts: 0,
        latest_trace_root: [0u8; 32],
        ops_reserve_balance: 0,
        contingency_reserve_balance: 0,
        bump: 255,
    }
}

fn sample_agreement(
    product: &Product,
    subscriber: Pubkey,
    refund_to: Pubkey,
    mode: ContractMode,
    periods: u64,
    start_ts: i64,
) -> Agreement {
    Agreement {
        agreement_id: 0,
        product_id: product.product_id,
        mode,
        subscriber,
        refund_to,
        price_per_period: product.price_per_period,
        period_secs: product.period_secs,
        grace_secs: product.grace_secs,
        start_ts,
        start_product_period: product.last_heartbeat_period + 1,
        funded_periods: periods,
        released_periods: 0,
        escrow_balance: product.price_per_period * periods,
        contingency_contributed: 0,
        data_flow_agreement_hash: product.data_flow_agreement_hash,
        refunded: false,
        bump: 254,
    }
}

#[test]
fn t01_initialize_config_validation_and_pda() {
    let treasury = Pubkey::new_unique();
    let cc_verifier = Pubkey::new_unique();

    assert!(validate_config_params(treasury, cc_verifier, 250, 3000, 2000).is_ok());
    assert!(validate_config_params(treasury, cc_verifier, 250, 3000, 6750).is_ok());

    assert_err_code(
        validate_config_params(treasury, cc_verifier, 250, 3000, 6751),
        EscrowError::InvalidBpsConfig,
    );
    assert_err_code(
        validate_config_params(Pubkey::default(), cc_verifier, 250, 3000, 2000),
        EscrowError::InvalidAddress,
    );
    assert_err_code(
        validate_config_params(treasury, Pubkey::default(), 250, 3000, 2000),
        EscrowError::InvalidAddress,
    );

    let (config_pda, bump) = Pubkey::find_program_address(&[CONFIG_SEED], &crate::ID);
    assert_ne!(config_pda, Pubkey::default());

    let cfg = ProtocolConfig {
        authority: Pubkey::new_unique(),
        treasury,
        accepted_mint: Pubkey::new_unique(),
        cc_verifier_program: cc_verifier,
        protocol_fee_bps: 250,
        ops_reserve_bps: 3000,
        contingency_bps: 2000,
        next_product_id: 0,
        next_agreement_id: 0,
        bump,
    };

    let mut raw = Vec::with_capacity(8 + ProtocolConfig::INIT_SPACE);
    raw.extend_from_slice(ProtocolConfig::DISCRIMINATOR);
    cfg.serialize(&mut raw).unwrap();
    let mut slice = raw.as_slice();
    let decoded = ProtocolConfig::try_deserialize(&mut slice).unwrap();
    assert_eq!(decoded.treasury, treasury);
    assert_eq!(decoded.protocol_fee_bps, 250);
    assert_eq!(decoded.ops_reserve_bps, 3000);
    assert_eq!(decoded.contingency_bps, 2000);
    assert_eq!(decoded.bump, bump);
}

#[test]
fn t02_register_and_activate_product() {
    let steward = Pubkey::new_unique();
    let stranger = Pubkey::new_unique();
    let enclave = Pubkey::new_unique();

    let mut params = sample_register_params(ListingArchetype::ProprietaryAttested, enclave, 2_000);
    assert!(validate_register_params(&params).is_ok());

    params.archetype = ListingArchetype::StewardManagedOSS;
    params.open_bidding_enabled = true;
    params.open_source_pledge_subs = 100;
    assert!(validate_register_params(&params).is_ok());

    let mut bad_hash = params.clone();
    bad_hash.data_flow_agreement_hash = [0u8; 32];
    assert_err_code(
        validate_register_params(&bad_hash),
        EscrowError::InvalidDataFlowHash,
    );

    let mut exact_uri = params.clone();
    exact_uri.agreement_uri = "a".repeat(MAX_URI_BYTES);
    assert!(validate_register_params(&exact_uri).is_ok());

    let mut long_uri = params.clone();
    long_uri.agreement_uri = "a".repeat(MAX_URI_BYTES + 1);
    assert_err_code(validate_register_params(&long_uri), EscrowError::UriTooLong);

    let mut long_walkaway = params.clone();
    long_walkaway.walkaway_bundle_uri = "w".repeat(MAX_URI_BYTES + 1);
    assert_err_code(
        validate_register_params(&long_walkaway),
        EscrowError::UriTooLong,
    );

    let mut zero_price = params.clone();
    zero_price.price_per_period = 0;
    assert_err_code(
        validate_register_params(&zero_price),
        EscrowError::InvalidPrice,
    );

    let mut product_prelaunch = sample_product(steward, enclave, 2_000);
    assert_err_code(
        apply_activation(&mut product_prelaunch, stranger, ProductStatus::PreLaunch, 1_000),
        EscrowError::UnauthorizedSteward,
    );
    assert_err_code(
        apply_activation(&mut product_prelaunch, steward, ProductStatus::Active, 1_000),
        EscrowError::InvalidLaunchDeadline,
    );
    assert_err_code(
        apply_activation(&mut product_prelaunch, steward, ProductStatus::Abandoned, 1_000),
        EscrowError::InvalidTargetStatus,
    );
    assert!(apply_activation(&mut product_prelaunch, steward, ProductStatus::PreLaunch, 1_000).is_ok());
    assert_eq!(product_prelaunch.status, ProductStatus::PreLaunch);

    assert_err_code(
        apply_activation(&mut product_prelaunch, steward, ProductStatus::PreLaunch, 1_000),
        EscrowError::InvalidProductStatus,
    );

    let mut product_live = sample_product(steward, enclave, 0);
    assert!(apply_activation(&mut product_live, steward, ProductStatus::Active, 1_000).is_ok());
    assert_eq!(product_live.status, ProductStatus::Active);
}

#[test]
fn t03_subscribe_validation_and_snapshots() {
    let steward = Pubkey::new_unique();
    let enclave = Pubkey::new_unique();
    let subscriber = Pubkey::new_unique();
    let refund_to = Pubkey::new_unique();

    let mut product = sample_product(steward, enclave, 2_000);

    // Pending rejected
    assert_err_code(
        validate_and_price_subscription(&product, ContractMode::PreLaunchBet, 3, refund_to, 1_000),
        EscrowError::InvalidProductStatus,
    );

    // PreLaunch accepts PreLaunchBet before deadline, rejects 0 periods and non-PreLaunchBet
    apply_activation(&mut product, steward, ProductStatus::PreLaunch, 1_000).unwrap();
    assert_err_code(
        validate_and_price_subscription(&product, ContractMode::PreLaunchBet, 0, refund_to, 1_000),
        EscrowError::InvalidPeriods,
    );
    assert_err_code(
        validate_and_price_subscription(&product, ContractMode::YearlyEscrow, 12, refund_to, 1_000),
        EscrowError::InvalidContractMode,
    );
    assert_err_code(
        validate_and_price_subscription(&product, ContractMode::PreLaunchBet, 12, refund_to, 2_001),
        EscrowError::LaunchDeadlineMissed,
    );

    let total =
        validate_and_price_subscription(&product, ContractMode::PreLaunchBet, 12, refund_to, 1_500)
            .unwrap();
    assert_eq!(total, 997 * 12);

    let agreement = sample_agreement(&product, subscriber, refund_to, ContractMode::PreLaunchBet, 12, 1_500);
    assert_eq!(agreement.data_flow_agreement_hash, product.data_flow_agreement_hash);
    assert_eq!(agreement.start_product_period, 1);

    // Active rejects PreLaunchBet, accepts YearlyEscrow / LifetimeDeal / RecurringEscrow
    let mut active_product = sample_product(steward, enclave, 0);
    apply_activation(&mut active_product, steward, ProductStatus::Active, 1_000).unwrap();
    assert_err_code(
        validate_and_price_subscription(&active_product, ContractMode::PreLaunchBet, 1, refund_to, 1_000),
        EscrowError::InvalidContractMode,
    );
    assert!(validate_and_price_subscription(
        &active_product,
        ContractMode::LifetimeDeal,
        12,
        refund_to,
        1_000
    )
    .is_ok());
    // T-03 amended (ADR-0004): 36 periods now exceeds MAX_PERIODS for every mode.
    assert_err_code(
        validate_and_price_subscription(&active_product, ContractMode::LifetimeDeal, 36, refund_to, 1_000),
        EscrowError::PeriodsTooLarge,
    );

    // Abandoned rejected
    apply_abandonment(&mut active_product, steward).unwrap();
    assert_err_code(
        validate_and_price_subscription(&active_product, ContractMode::RecurringEscrow, 1, refund_to, 1_000),
        EscrowError::InvalidProductStatus,
    );
}

#[test]
fn t04_heartbeat_and_cc_attestation_verification() {
    let steward = Pubkey::new_unique();
    let enclave = Pubkey::new_unique();
    let imposter = Pubkey::new_unique();

    let mut product = sample_product(steward, enclave, 2_000);
    apply_activation(&mut product, steward, ProductStatus::PreLaunch, 1_000).unwrap();

    // Non-enclave rejected
    assert_err_code(
        apply_heartbeat_transition(&mut product, imposter, 1, [9u8; 32], 1_500),
        EscrowError::UnauthorizedEnclave,
    );

    // Missed launch deadline rejected
    assert_err_code(
        apply_heartbeat_transition(&mut product, enclave, 1, [9u8; 32], 2_001),
        EscrowError::LaunchDeadlineMissed,
    );

    // Valid first heartbeat transitions PreLaunch -> Active
    apply_heartbeat_transition(&mut product, enclave, 1, [9u8; 32], 1_500).unwrap();
    assert_eq!(product.status, ProductStatus::Active);
    assert_eq!(product.last_heartbeat_period, 1);
    assert_eq!(product.last_heartbeat_ts, 1_500);
    assert_eq!(product.latest_trace_root, [9u8; 32]);

    // Non-monotonic period rejected
    assert_err_code(
        apply_heartbeat_transition(&mut product, enclave, 1, [10u8; 32], 1_560),
        EscrowError::InvalidHeartbeatPeriod,
    );

    // Raw CC attestation PDA layout: [enclave_signer(32) || expiry_ts(8)]
    let mut raw_att = Vec::with_capacity(41);
    raw_att.extend_from_slice(enclave.as_ref());
    raw_att.extend_from_slice(&3_000i64.to_le_bytes());
    raw_att.push(1); // hardware_type = Intel TDX
    assert!(verify_cc_attestation_data(&raw_att, &enclave, 1_500).is_ok());

    // Anchor-discriminated CC attestation PDA layout: [disc(8) || enclave_signer(32) || expiry_ts(8)]
    let mut anchor_att = Vec::with_capacity(48);
    anchor_att.extend_from_slice(&[1, 2, 3, 4, 5, 6, 7, 8]);
    anchor_att.extend_from_slice(enclave.as_ref());
    anchor_att.extend_from_slice(&3_000i64.to_le_bytes());
    assert!(verify_cc_attestation_data(&anchor_att, &enclave, 1_500).is_ok());

    // Wrong signer rejected
    assert_err_code(
        verify_cc_attestation_data(&raw_att, &imposter, 1_500),
        EscrowError::InvalidAttestationData,
    );

    // Expired attestation rejected
    assert_err_code(
        verify_cc_attestation_data(&raw_att, &enclave, 3_001),
        EscrowError::AttestationExpired,
    );
}

#[test]
fn t05_release_period_blocked_without_heartbeat() {
    let steward = Pubkey::new_unique();
    let enclave = Pubkey::new_unique();
    let subscriber = Pubkey::new_unique();
    let refund_to = Pubkey::new_unique();

    let mut product = sample_product(steward, enclave, 2_000);
    apply_activation(&mut product, steward, ProductStatus::PreLaunch, 1_000).unwrap();
    let mut agreement = sample_agreement(&product, subscriber, refund_to, ContractMode::PreLaunchBet, 3, 1_000);

    // Blocked while PreLaunch
    assert_err_code(
        validate_release_preconditions(&product, &agreement),
        EscrowError::HeartbeatMissing,
    );

    // Transition to Active on period 1
    apply_heartbeat_transition(&mut product, enclave, 1, [1u8; 32], 1_060).unwrap();
    assert!(validate_release_preconditions(&product, &agreement).is_ok());

    // Simulate releasing period 1; period 2 is now blocked until heartbeat 2 arrives
    agreement.released_periods = 1;
    assert_err_code(
        validate_release_preconditions(&product, &agreement),
        EscrowError::HeartbeatMissing,
    );
}

#[test]
fn t06_release_period_atomic_four_way_zero_dust_split() {
    // Prime price 997
    let split_997 = compute_period_split(997, 250, 3000, 2000).unwrap();
    assert_eq!(split_997.fee, 24);
    assert_eq!(split_997.ops, 299);
    assert_eq!(split_997.contingency, 199);
    assert_eq!(split_997.steward_share, 475);
    assert_eq!(
        split_997.fee + split_997.ops + split_997.contingency + split_997.steward_share,
        997
    );

    // Prime price 1_000_003
    let split_prime = compute_period_split(1_000_003, 250, 3000, 2000).unwrap();
    assert_eq!(split_prime.fee, 25_000);
    assert_eq!(split_prime.ops, 300_000);
    assert_eq!(split_prime.contingency, 200_000);
    assert_eq!(split_prime.steward_share, 475_003);
    assert_eq!(
        split_prime.fee + split_prime.ops + split_prime.contingency + split_prime.steward_share,
        1_000_003
    );

    // Extreme boundary values: 1 atomic unit and large u64 values
    for price in [1u64, 2, 3, 17, 997, 10_000, 1_000_003, u64::MAX / 10_000] {
        let s = compute_period_split(price, 250, 3000, 2000).unwrap();
        assert_eq!(s.fee + s.ops + s.contingency + s.steward_share, price);
    }
}

#[test]
fn t07_declare_abandoned_irreversible_killswitch() {
    let steward = Pubkey::new_unique();
    let stranger = Pubkey::new_unique();
    let enclave = Pubkey::new_unique();

    let mut product = sample_product(steward, enclave, 0);
    apply_activation(&mut product, steward, ProductStatus::Active, 1_000).unwrap();

    assert_err_code(
        apply_abandonment(&mut product, stranger),
        EscrowError::UnauthorizedSteward,
    );

    apply_abandonment(&mut product, steward).unwrap();
    assert_eq!(product.status, ProductStatus::Abandoned);

    assert_err_code(
        apply_abandonment(&mut product, steward),
        EscrowError::AlreadyAbandoned,
    );

    assert_err_code(
        apply_heartbeat_transition(&mut product, enclave, 1, [2u8; 32], 1_060),
        EscrowError::InvalidProductStatus,
    );
}

#[test]
fn t08_claim_refund_killswitch_and_double_refund_guard() {
    let steward = Pubkey::new_unique();
    let enclave = Pubkey::new_unique();
    let subscriber = Pubkey::new_unique();
    let refund_to = Pubkey::new_unique();

    let mut product = sample_product(steward, enclave, 0);
    apply_activation(&mut product, steward, ProductStatus::Active, 1_000).unwrap();

    let mut agreement = sample_agreement(&product, subscriber, refund_to, ContractMode::YearlyEscrow, 5, 1_000);
    let split = compute_period_split(agreement.price_per_period, 250, 3000, 2000).unwrap();

    // Release 2 periods
    agreement.released_periods = 2;
    agreement.escrow_balance -= agreement.price_per_period * 2;
    agreement.contingency_contributed += split.contingency * 2;
    product.contingency_reserve_balance += split.contingency * 2;

    // Killswitch triggered
    apply_abandonment(&mut product, steward).unwrap();

    let (escrow_refund, contingency_refund) =
        compute_refund_amounts(&product, &agreement, 1_100).unwrap();
    assert_eq!(escrow_refund, 3 * 997);
    assert_eq!(contingency_refund, 2 * split.contingency);

    agreement.refunded = true;
    assert_err_code(
        compute_refund_amounts(&product, &agreement, 1_100),
        EscrowError::AlreadyRefunded,
    );
}

#[test]
fn t09_claim_refund_missed_launch_deadline_and_missed_heartbeat() {
    let steward = Pubkey::new_unique();
    let enclave = Pubkey::new_unique();
    let subscriber = Pubkey::new_unique();
    let refund_to = Pubkey::new_unique();

    // (a) PreLaunch missed launch deadline
    let mut prelaunch = sample_product(steward, enclave, 2_000);
    apply_activation(&mut prelaunch, steward, ProductStatus::PreLaunch, 1_000).unwrap();
    let bet = sample_agreement(&prelaunch, subscriber, refund_to, ContractMode::PreLaunchBet, 4, 1_100);

    assert!(is_refund_eligible(&prelaunch, &bet, 2_001).unwrap());
    let (escrow_refund, contingency_refund) =
        compute_refund_amounts(&prelaunch, &bet, 2_001).unwrap();
    assert_eq!(escrow_refund, 4 * 997);
    assert_eq!(contingency_refund, 0);

    // (b) Active missed heartbeat after start_ts + (released_periods + 1) * period_secs + grace_secs
    let mut active = sample_product(steward, enclave, 0);
    apply_activation(&mut active, steward, ProductStatus::Active, 1_000).unwrap();
    let mut sub = sample_agreement(&active, subscriber, refund_to, ContractMode::RecurringEscrow, 4, 1_000);
    // start_ts = 1000, period_secs = 60, grace_secs = 30 => period 1 deadline = 1090
    assert!(is_refund_eligible(&active, &sub, 1_091).unwrap());

    // If heartbeat 1 WAS already posted on time, period 1 is NOT missing, so refund is blocked!
    apply_heartbeat_transition(&mut active, enclave, 1, [3u8; 32], 1_050).unwrap();
    assert!(!is_refund_eligible(&active, &sub, 1_091).unwrap());

    // Once period 1 is released, period 2 deadline = 1000 + 2*60 + 30 = 1150
    sub.released_periods = 1;
    assert!(!is_refund_eligible(&active, &sub, 1_150).unwrap());
    assert!(is_refund_eligible(&active, &sub, 1_151).unwrap());
}

#[test]
fn t10_claim_refund_premature_rejected() {
    let steward = Pubkey::new_unique();
    let enclave = Pubkey::new_unique();
    let subscriber = Pubkey::new_unique();
    let refund_to = Pubkey::new_unique();

    let mut prelaunch = sample_product(steward, enclave, 2_000);
    apply_activation(&mut prelaunch, steward, ProductStatus::PreLaunch, 1_000).unwrap();
    let bet = sample_agreement(&prelaunch, subscriber, refund_to, ContractMode::PreLaunchBet, 4, 1_100);

    assert_err_code(
        compute_refund_amounts(&prelaunch, &bet, 2_000),
        EscrowError::RefundNotAvailable,
    );

    let mut active = sample_product(steward, enclave, 0);
    apply_activation(&mut active, steward, ProductStatus::Active, 1_000).unwrap();
    let sub = sample_agreement(&active, subscriber, refund_to, ContractMode::RecurringEscrow, 4, 1_000);

    // Boundary: start_ts (1000) + 60 + 30 = 1090 -> not expired at 1090
    assert_err_code(
        compute_refund_amounts(&active, &sub, 1_090),
        EscrowError::RefundNotAvailable,
    );
}

#[test]
fn t11_token_2022_and_spl_token_interface_compatibility() {
    let ids = TokenInterface::ids();
    assert!(ids.contains(&spl_token::ID));
    assert!(ids.contains(&spl_token_2022::ID));

    // Verify Mint and TokenAccount unpack classic SPL / Token-2022 base buffers
    let mint = spl_token_2022::state::Mint {
        mint_authority: COption::Some(Pubkey::new_unique()),
        supply: 1_000_000_000,
        decimals: 6,
        is_initialized: true,
        freeze_authority: COption::None,
    };
    let mut mint_buf = [0u8; spl_token_2022::state::Mint::LEN];
    spl_token_2022::state::Mint::pack(mint, &mut mint_buf).unwrap();
    let mut mint_slice = mint_buf.as_slice();
    let unpacked_mint = Mint::try_deserialize_unchecked(&mut mint_slice).unwrap();
    assert_eq!(unpacked_mint.decimals, 6);
    assert_eq!(unpacked_mint.supply, 1_000_000_000);

    let token_acc = spl_token_2022::state::Account {
        mint: Pubkey::new_unique(),
        owner: Pubkey::new_unique(),
        amount: 42_000,
        delegate: COption::None,
        state: spl_token_2022::state::AccountState::Initialized,
        is_native: COption::None,
        delegated_amount: 0,
        close_authority: COption::None,
    };
    let mut acc_buf = [0u8; spl_token_2022::state::Account::LEN];
    spl_token_2022::state::Account::pack(token_acc, &mut acc_buf).unwrap();
    let mut acc_slice = acc_buf.as_slice();
    let unpacked_acc = TokenAccount::try_deserialize_unchecked(&mut acc_slice).unwrap();
    assert_eq!(unpacked_acc.amount, 42_000);

    // Verify all vault PDAs derive deterministically
    let pid = 7u64.to_le_bytes();
    let aid = 11u64.to_le_bytes();
    let (ops_vault, _) = Pubkey::find_program_address(&[OPS_VAULT_SEED, &pid], &crate::ID);
    let (cont_vault, _) =
        Pubkey::find_program_address(&[CONTINGENCY_VAULT_SEED, &pid], &crate::ID);
    let (agr_vault, _) = Pubkey::find_program_address(&[AGREEMENT_VAULT_SEED, &aid], &crate::ID);
    assert_ne!(ops_vault, cont_vault);
    assert_ne!(ops_vault, agr_vault);
    assert_ne!(cont_vault, agr_vault);
}

#[test]
fn t12_open_source_pledge_counter_and_event() {
    let should_emit = |pledge: u64, committed: u64| pledge > 0 && committed >= pledge;

    assert!(!should_emit(0, 10));
    assert!(!should_emit(5, 4));
    assert!(should_emit(5, 5));
    assert!(should_emit(5, 6));

    let evt = OpenSourcePledgeReached {
        product_id: 3,
        committed_subscriptions: 5,
        open_source_pledge_subs: 5,
    };
    let mut buf = Vec::new();
    evt.serialize(&mut buf).unwrap();
    let decoded = OpenSourcePledgeReached::try_from_slice(&buf).unwrap();
    assert_eq!(decoded.product_id, 3);
    assert_eq!(decoded.committed_subscriptions, 5);
    assert_eq!(decoded.open_source_pledge_subs, 5);
}

// ---- Amendments 2026-11-28 (ADR-0004, ADR-0005) ----

#[test]
fn t25_subscribe_max_periods_12() {
    let steward = Pubkey::new_unique();
    let enclave = Pubkey::new_unique();
    let refund_to = Pubkey::new_unique();
    let mut product = sample_product(steward, enclave, 0);
    apply_activation(&mut product, steward, ProductStatus::Active, 1_000).unwrap();

    assert_eq!(MAX_PERIODS, 12);
    let total =
        validate_and_price_subscription(&product, ContractMode::RecurringEscrow, 12, refund_to, 1_000)
            .unwrap();
    assert_eq!(total, 12 * 997);
    assert_err_code(
        validate_and_price_subscription(&product, ContractMode::RecurringEscrow, 13, refund_to, 1_000),
        EscrowError::PeriodsTooLarge,
    );
}

#[test]
fn t26_missed_heartbeat_refunds_escrow_only() {
    let steward = Pubkey::new_unique();
    let enclave = Pubkey::new_unique();
    let subscriber = Pubkey::new_unique();
    let refund_to = Pubkey::new_unique();

    let mut product = sample_product(steward, enclave, 0);
    apply_activation(&mut product, steward, ProductStatus::Active, 1_000).unwrap();
    let mut agreement =
        sample_agreement(&product, subscriber, refund_to, ContractMode::RecurringEscrow, 4, 1_000);
    let split = compute_period_split(agreement.price_per_period, 250, 3000, 2000).unwrap();

    // Period 1 heartbeat + release, then period 2 heartbeat is missed.
    apply_heartbeat_transition(&mut product, enclave, 1, [3u8; 32], 1_050).unwrap();
    agreement.released_periods = 1;
    agreement.escrow_balance -= agreement.price_per_period;
    agreement.contingency_contributed += split.contingency;
    product.contingency_reserve_balance += split.contingency;

    // Period 2 deadline = 1000 + 2*60 + 30 = 1150
    assert!(!contingency_refundable(&product, 1_151));
    let (escrow_refund, contingency_refund) =
        compute_refund_amounts(&product, &agreement, 1_151).unwrap();
    assert_eq!(escrow_refund, 3 * 997);
    assert_eq!(contingency_refund, 0, "contingency stays in the ContingencyVault (ADR-0005)");
}

#[test]
fn t27_abandoned_refunds_escrow_and_contingency() {
    let steward = Pubkey::new_unique();
    let enclave = Pubkey::new_unique();
    let subscriber = Pubkey::new_unique();
    let refund_to = Pubkey::new_unique();

    let mut product = sample_product(steward, enclave, 0);
    apply_activation(&mut product, steward, ProductStatus::Active, 1_000).unwrap();
    let mut agreement =
        sample_agreement(&product, subscriber, refund_to, ContractMode::RecurringEscrow, 4, 1_000);
    let split = compute_period_split(agreement.price_per_period, 250, 3000, 2000).unwrap();
    agreement.released_periods = 1;
    agreement.escrow_balance -= agreement.price_per_period;
    agreement.contingency_contributed += split.contingency;
    product.contingency_reserve_balance += split.contingency;

    apply_abandonment(&mut product, steward).unwrap();
    assert!(contingency_refundable(&product, 1_100));
    let (escrow_refund, contingency_refund) =
        compute_refund_amounts(&product, &agreement, 1_100).unwrap();
    assert_eq!(escrow_refund, 3 * 997);
    assert_eq!(contingency_refund, split.contingency);

    // Missed launch deadline (case a) also refunds contingency.
    let mut pre = sample_product(steward, enclave, 2_000);
    apply_activation(&mut pre, steward, ProductStatus::PreLaunch, 1_000).unwrap();
    assert!(!contingency_refundable(&pre, 2_000));
    assert!(contingency_refundable(&pre, 2_001));
}

#[test]
fn t28_contingency_grant_cap_and_lock() {
    let steward = Pubkey::new_unique();
    let enclave = Pubkey::new_unique();
    let mut product = sample_product(steward, enclave, 0);
    apply_activation(&mut product, steward, ProductStatus::Active, 1_000).unwrap();
    product.contingency_reserve_balance = 10_000;

    assert_eq!(max_grant(10_000).unwrap(), 2_000);
    assert_eq!(max_grant(9).unwrap(), 1);
    validate_grant(&product, 2_000).unwrap();
    assert_err_code(validate_grant(&product, 2_001), EscrowError::GrantTooLarge);
    assert_err_code(validate_grant(&product, 0), EscrowError::NothingToRefund);

    apply_abandonment(&mut product, steward).unwrap();
    assert_err_code(validate_grant(&product, 1), EscrowError::ContingencyLocked);
}

#[test]
fn t29_refund_capped_by_reserve_after_grants() {
    let steward = Pubkey::new_unique();
    let enclave = Pubkey::new_unique();
    let subscriber = Pubkey::new_unique();
    let refund_to = Pubkey::new_unique();
    let mut product = sample_product(steward, enclave, 0);
    apply_activation(&mut product, steward, ProductStatus::Active, 1_000).unwrap();
    let mut agreement =
        sample_agreement(&product, subscriber, refund_to, ContractMode::RecurringEscrow, 2, 1_000);
    agreement.released_periods = 1;
    agreement.contingency_contributed = 500;
    product.contingency_reserve_balance = 300; // a grant already paid 200
    apply_abandonment(&mut product, steward).unwrap();
    let (_, contingency_refund) = compute_refund_amounts(&product, &agreement, 1_100).unwrap();
    assert_eq!(contingency_refund, 300);
}
