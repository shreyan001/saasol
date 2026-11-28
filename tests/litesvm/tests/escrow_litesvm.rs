use std::path::PathBuf;

use anchor_lang::prelude::Pubkey as AnchorPubkey;
use anchor_lang::{AccountDeserialize, InstructionData, ToAccountMetas};
use litesvm::types::TransactionMetadata;
use litesvm::LiteSVM;
use litesvm_token::{get_spl_account, CreateAssociatedTokenAccount, CreateMint, MintTo};
use solana_account::Account as SvmAccount;
use solana_address::Address;
use solana_clock::Clock;
use solana_instruction::{AccountMeta, Instruction};
use solana_keypair::Keypair;
use solana_message::Message;
use solana_signer::Signer;
use solana_system_interface::program as system_program;
use solana_transaction::Transaction;

use sassol_escrow::constants::*;
use sassol_escrow::instructions::RegisterProductParams;
use sassol_escrow::state::{
    Agreement, ContractMode, ListingArchetype, Product, ProductStatus, ProtocolConfig,
};

fn so_path() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("../../target/deploy/sassol_escrow.so")
}

fn load_svm_or_skip() -> Option<LiteSVM> {
    let path = so_path();
    if !path.exists() {
        eprintln!(
            "[litesvm] Skipping SBF test because {} does not exist (build with anchor build / cargo-build-sbf on Linux/WSL).",
            path.display()
        );
        return None;
    }
    let mut svm = LiteSVM::new();
    let program_id = to_addr(sassol_escrow::ID);
    svm.add_program_from_file(program_id, &path)
        .expect("failed to load sassol_escrow.so");
    Some(svm)
}

fn to_anchor(addr: Address) -> AnchorPubkey {
    AnchorPubkey::new_from_array(addr.to_bytes())
}

fn to_addr(pk: AnchorPubkey) -> Address {
    Address::new_from_array(pk.to_bytes())
}

fn to_svm_metas(metas: Vec<anchor_lang::prelude::AccountMeta>) -> Vec<AccountMeta> {
    metas
        .into_iter()
        .map(|m| AccountMeta {
            pubkey: to_addr(m.pubkey),
            is_signer: m.is_signer,
            is_writable: m.is_writable,
        })
        .collect()
}

fn send_ix(
    svm: &mut LiteSVM,
    payer: &Keypair,
    signers: &[&Keypair],
    ix: Instruction,
) -> Result<TransactionMetadata, String> {
    let tx = Transaction::new(
        signers,
        Message::new(&[ix], Some(&payer.pubkey())),
        svm.latest_blockhash(),
    );
    svm.send_transaction(tx).map_err(|e| format!("{:?}", e))
}

fn anchor_ix<A: ToAccountMetas, D: InstructionData>(accounts: &A, data: &D) -> Instruction {
    Instruction {
        program_id: to_addr(sassol_escrow::ID),
        accounts: to_svm_metas(accounts.to_account_metas(None)),
        data: data.data(),
    }
}

fn fetch_anchor_account<T: AccountDeserialize>(svm: &LiteSVM, addr: &Address) -> T {
    let acc = svm.get_account(addr).expect("account missing");
    let mut slice = acc.data.as_slice();
    T::try_deserialize(&mut slice).expect("failed to deserialize anchor account")
}

fn pda(seeds: &[&[u8]]) -> Address {
    let (pk, _) = AnchorPubkey::find_program_address(seeds, &sassol_escrow::ID);
    to_addr(pk)
}

fn set_clock_ts(svm: &mut LiteSVM, unix_timestamp: i64) {
    let mut clock = svm.get_sysvar::<Clock>();
    clock.unix_timestamp = unix_timestamp;
    svm.set_sysvar(&clock);
}

struct TestEnv {
    svm: LiteSVM,
    authority: Keypair,
    treasury: Keypair,
    steward: Keypair,
    enclave: Keypair,
    subscriber: Keypair,
    crank: Keypair,
    cc_verifier: Address,
    mint: Address,
    token_program: Address,
    steward_ata: Address,
    treasury_ata: Address,
    subscriber_ata: Address,
}

fn setup_env(mut svm: LiteSVM, use_token_2022: bool) -> TestEnv {
    let authority = Keypair::new();
    let treasury = Keypair::new();
    let steward = Keypair::new();
    let enclave = Keypair::new();
    let subscriber = Keypair::new();
    let crank = Keypair::new();

    for kp in [&authority, &treasury, &steward, &enclave, &subscriber, &crank] {
        svm.airdrop(&kp.pubkey(), 10_000_000_000).unwrap();
    }

    let token_program = if use_token_2022 {
        spl_token_2022_interface::ID
    } else {
        spl_token_interface::ID
    };

    let mint = CreateMint::new(&mut svm, &authority)
        .authority(&authority.pubkey())
        .decimals(6)
        .token_program_id(&token_program)
        .send()
        .unwrap();

    let steward_ata = CreateAssociatedTokenAccount::new(&mut svm, &steward, &mint)
        .owner(&steward.pubkey())
        .token_program_id(&token_program)
        .send()
        .unwrap();
    let treasury_ata = CreateAssociatedTokenAccount::new(&mut svm, &treasury, &mint)
        .owner(&treasury.pubkey())
        .token_program_id(&token_program)
        .send()
        .unwrap();
    let subscriber_ata = CreateAssociatedTokenAccount::new(&mut svm, &subscriber, &mint)
        .owner(&subscriber.pubkey())
        .token_program_id(&token_program)
        .send()
        .unwrap();

    MintTo::new(&mut svm, &authority, &mint, &subscriber_ata, 1_000_000_000)
        .token_program_id(&token_program)
        .send()
        .unwrap();

    let cc_verifier = Address::new_unique();
    set_clock_ts(&mut svm, 1_000);

    TestEnv {
        svm,
        authority,
        treasury,
        steward,
        enclave,
        subscriber,
        crank,
        cc_verifier,
        mint,
        token_program,
        steward_ata,
        treasury_ata,
        subscriber_ata,
    }
}

fn init_config(env: &mut TestEnv, fee_bps: u16, ops_bps: u16, cont_bps: u16) -> Result<(), String> {
    let config = pda(&[CONFIG_SEED]);
    let accounts = sassol_escrow::accounts::InitializeConfig {
        authority: to_anchor(env.authority.pubkey()),
        accepted_mint: to_anchor(env.mint),
        config: to_anchor(config),
        system_program: to_anchor(system_program::ID),
    };
    let data = sassol_escrow::instruction::InitializeConfig {
        treasury: to_anchor(env.treasury.pubkey()),
        cc_verifier_program: to_anchor(env.cc_verifier),
        protocol_fee_bps: fee_bps,
        ops_reserve_bps: ops_bps,
        contingency_bps: cont_bps,
    };
    send_ix(
        &mut env.svm,
        &env.authority,
        &[&env.authority],
        anchor_ix(&accounts, &data),
    )?;
    Ok(())
}

fn register_product(
    env: &mut TestEnv,
    product_id: u64,
    price: u64,
    launch_deadline_ts: i64,
    pledge_subs: u64,
    attestation_pda: Option<Address>,
) -> Result<Address, String> {
    let pid_bytes = product_id.to_le_bytes();
    let config = pda(&[CONFIG_SEED]);
    let product = pda(&[PRODUCT_SEED, &pid_bytes]);
    let ops_vault = pda(&[OPS_VAULT_SEED, &pid_bytes]);
    let contingency_vault = pda(&[CONTINGENCY_VAULT_SEED, &pid_bytes]);

    let accounts = sassol_escrow::accounts::RegisterProduct {
        steward: to_anchor(env.steward.pubkey()),
        config: to_anchor(config),
        accepted_mint: to_anchor(env.mint),
        product: to_anchor(product),
        ops_vault: to_anchor(ops_vault),
        contingency_vault: to_anchor(contingency_vault),
        token_program: to_anchor(env.token_program),
        system_program: to_anchor(system_program::ID),
    };
    let data = sassol_escrow::instruction::RegisterProduct {
        params: RegisterProductParams {
            archetype: ListingArchetype::ProprietaryAttested,
            enclave_signer: to_anchor(env.enclave.pubkey()),
            enclave_attestation_pda: attestation_pda.map(to_anchor),
            data_flow_agreement_hash: [7u8; 32],
            agreement_uri: "ipfs://agreement".to_string(),
            walkaway_bundle_uri: "ipfs://walkaway".to_string(),
            price_per_period: price,
            period_secs: 60,
            grace_secs: 30,
            launch_deadline_ts,
            open_source_pledge_subs: pledge_subs,
            open_bidding_enabled: true,
        },
    };
    send_ix(
        &mut env.svm,
        &env.steward,
        &[&env.steward],
        anchor_ix(&accounts, &data),
    )?;
    Ok(product)
}

fn activate_product(env: &mut TestEnv, product: Address, status: ProductStatus) -> Result<(), String> {
    let accounts = sassol_escrow::accounts::ActivateProduct {
        steward: to_anchor(env.steward.pubkey()),
        product: to_anchor(product),
    };
    let data = sassol_escrow::instruction::ActivateProduct {
        target_status: status,
    };
    send_ix(
        &mut env.svm,
        &env.steward,
        &[&env.steward],
        anchor_ix(&accounts, &data),
    )?;
    Ok(())
}

fn subscribe(
    env: &mut TestEnv,
    product: Address,
    agreement_id: u64,
    mode: ContractMode,
    periods: u64,
) -> Result<(Address, TransactionMetadata), String> {
    let aid_bytes = agreement_id.to_le_bytes();
    let config = pda(&[CONFIG_SEED]);
    let agreement = pda(&[AGREEMENT_SEED, &aid_bytes]);
    let agreement_vault = pda(&[AGREEMENT_VAULT_SEED, &aid_bytes]);

    let accounts = sassol_escrow::accounts::Subscribe {
        subscriber: to_anchor(env.subscriber.pubkey()),
        config: to_anchor(config),
        product: to_anchor(product),
        accepted_mint: to_anchor(env.mint),
        subscriber_token_account: to_anchor(env.subscriber_ata),
        agreement: to_anchor(agreement),
        agreement_vault: to_anchor(agreement_vault),
        token_program: to_anchor(env.token_program),
        system_program: to_anchor(system_program::ID),
    };
    let data = sassol_escrow::instruction::Subscribe {
        mode,
        periods,
        refund_to: to_anchor(env.subscriber.pubkey()),
    };
    let meta = send_ix(
        &mut env.svm,
        &env.subscriber,
        &[&env.subscriber],
        anchor_ix(&accounts, &data),
    )?;
    Ok((agreement, meta))
}

fn post_heartbeat(
    env: &mut TestEnv,
    product: Address,
    period: u64,
    attestation: Option<Address>,
) -> Result<TransactionMetadata, String> {
    let config = pda(&[CONFIG_SEED]);
    let accounts = sassol_escrow::accounts::Heartbeat {
        enclave_signer: to_anchor(env.enclave.pubkey()),
        config: to_anchor(config),
        product: to_anchor(product),
        enclave_attestation: attestation.map(to_anchor),
    };
    let data = sassol_escrow::instruction::Heartbeat {
        period,
        trace_root: [9u8; 32],
    };
    send_ix(
        &mut env.svm,
        &env.enclave,
        &[&env.enclave],
        anchor_ix(&accounts, &data),
    )
}

fn release_period(
    env: &mut TestEnv,
    product_id: u64,
    agreement_id: u64,
) -> Result<TransactionMetadata, String> {
    let pid_bytes = product_id.to_le_bytes();
    let aid_bytes = agreement_id.to_le_bytes();
    let accounts = sassol_escrow::accounts::ReleasePeriod {
        crank: to_anchor(env.crank.pubkey()),
        config: to_anchor(pda(&[CONFIG_SEED])),
        product: to_anchor(pda(&[PRODUCT_SEED, &pid_bytes])),
        agreement: to_anchor(pda(&[AGREEMENT_SEED, &aid_bytes])),
        accepted_mint: to_anchor(env.mint),
        agreement_vault: to_anchor(pda(&[AGREEMENT_VAULT_SEED, &aid_bytes])),
        ops_vault: to_anchor(pda(&[OPS_VAULT_SEED, &pid_bytes])),
        contingency_vault: to_anchor(pda(&[CONTINGENCY_VAULT_SEED, &pid_bytes])),
        steward_token_account: to_anchor(env.steward_ata),
        treasury_token_account: to_anchor(env.treasury_ata),
        token_program: to_anchor(env.token_program),
    };
    let data = sassol_escrow::instruction::ReleasePeriod {};
    send_ix(
        &mut env.svm,
        &env.crank,
        &[&env.crank],
        anchor_ix(&accounts, &data),
    )
}

fn abandon(env: &mut TestEnv, product: Address) -> Result<(), String> {
    let accounts = sassol_escrow::accounts::DeclareAbandoned {
        steward: to_anchor(env.steward.pubkey()),
        product: to_anchor(product),
    };
    let data = sassol_escrow::instruction::DeclareAbandoned { reason_code: 1 };
    send_ix(
        &mut env.svm,
        &env.steward,
        &[&env.steward],
        anchor_ix(&accounts, &data),
    )?;
    Ok(())
}

fn claim_refund(env: &mut TestEnv, product_id: u64, agreement_id: u64) -> Result<(), String> {
    let pid_bytes = product_id.to_le_bytes();
    let aid_bytes = agreement_id.to_le_bytes();
    let accounts = sassol_escrow::accounts::ClaimRefund {
        crank: to_anchor(env.crank.pubkey()),
        config: to_anchor(pda(&[CONFIG_SEED])),
        product: to_anchor(pda(&[PRODUCT_SEED, &pid_bytes])),
        agreement: to_anchor(pda(&[AGREEMENT_SEED, &aid_bytes])),
        accepted_mint: to_anchor(env.mint),
        agreement_vault: to_anchor(pda(&[AGREEMENT_VAULT_SEED, &aid_bytes])),
        contingency_vault: to_anchor(pda(&[CONTINGENCY_VAULT_SEED, &pid_bytes])),
        refund_to_token_account: to_anchor(env.subscriber_ata),
        token_program: to_anchor(env.token_program),
    };
    let data = sassol_escrow::instruction::ClaimRefund {};
    send_ix(
        &mut env.svm,
        &env.crank,
        &[&env.crank],
        anchor_ix(&accounts, &data),
    )?;
    Ok(())
}

fn token_balance(svm: &LiteSVM, account: &Address) -> u64 {
    get_spl_account::<spl_token_interface::state::Account>(svm, account)
        .expect("token account")
        .amount
}

#[test]
fn litesvm_t01_to_t12_full_suite() {
    let Some(svm) = load_svm_or_skip() else {
        return;
    };

    // T-01..T-10 & T-12 on SPL Token
    run_full_lifecycle(svm, false);

    // T-11 on Token-2022
    if let Some(svm_2022) = load_svm_or_skip() {
        run_full_lifecycle(svm_2022, true);
    }
}

fn run_full_lifecycle(svm: LiteSVM, use_token_2022: bool) {
    let mut env = setup_env(svm, use_token_2022);

    // T-01: initialize_config + reject double init
    init_config(&mut env, 250, 3000, 2000).unwrap();
    assert!(init_config(&mut env, 250, 3000, 2000).is_err());
    let cfg: ProtocolConfig = fetch_anchor_account(&env.svm, &pda(&[CONFIG_SEED]));
    assert_eq!(cfg.protocol_fee_bps, 250);

    // T-02 & T-04: PreLaunch product with CC attestation PDA
    let att_pda = Address::new_unique();
    let mut att_data = Vec::with_capacity(40);
    att_data.extend_from_slice(env.enclave.pubkey().as_ref());
    att_data.extend_from_slice(&5_000i64.to_le_bytes());
    env.svm
        .set_account(
            att_pda,
            SvmAccount {
                lamports: 1_000_000,
                data: att_data,
                owner: env.cc_verifier,
                executable: false,
                rent_epoch: 0,
            },
        )
        .unwrap();

    let product0 = register_product(&mut env, 0, 997, 2_000, 1, Some(att_pda)).unwrap();
    activate_product(&mut env, product0, ProductStatus::PreLaunch).unwrap();

    // T-03 & T-12: subscribe PreLaunchBet (triggers OpenSourcePledgeReached at sub #1)
    let (agr0, sub_meta) =
        subscribe(&mut env, product0, 0, ContractMode::PreLaunchBet, 3).unwrap();
    assert!(!sub_meta.logs.is_empty());

    // T-05: release_period blocked while PreLaunch
    assert!(release_period(&mut env, 0, 0).is_err());

    // T-10: premature refund rejected before launch deadline
    assert!(claim_refund(&mut env, 0, 0).is_err());

    // T-04: attested heartbeat transitions PreLaunch -> Active
    let hb_meta = post_heartbeat(&mut env, product0, 1, Some(att_pda)).unwrap();
    assert!(hb_meta.compute_units_consumed < 50_000);
    let p0_state: Product = fetch_anchor_account(&env.svm, &product0);
    assert_eq!(p0_state.status, ProductStatus::Active);
    assert!(p0_state.tee_verified);

    // T-06: atomic 4-way split on prime price 997
    release_period(&mut env, 0, 0).unwrap();
    assert_eq!(token_balance(&env.svm, &env.steward_ata), 475);
    assert_eq!(token_balance(&env.svm, &pda(&[OPS_VAULT_SEED, &0u64.to_le_bytes()])), 299);
    assert_eq!(
        token_balance(&env.svm, &pda(&[CONTINGENCY_VAULT_SEED, &0u64.to_le_bytes()])),
        199
    );
    assert_eq!(token_balance(&env.svm, &env.treasury_ata), 24);

    // T-05: period 2 release blocked without heartbeat 2
    assert!(release_period(&mut env, 0, 0).is_err());

    // T-07 & T-08: killswitch abandon -> claim_refund returns unreleased (2*997) + contingency (199)
    let sub_before = token_balance(&env.svm, &env.subscriber_ata);
    abandon(&mut env, product0).unwrap();
    assert!(post_heartbeat(&mut env, product0, 2, Some(att_pda)).is_err());
    claim_refund(&mut env, 0, 0).unwrap();
    assert_eq!(token_balance(&env.svm, &env.subscriber_ata), sub_before + 2 * 997 + 199);
    assert!(claim_refund(&mut env, 0, 0).is_err());
    let agr0_state: Agreement = fetch_anchor_account(&env.svm, &agr0);
    assert!(agr0_state.refunded);

    // T-09(a): missed launch deadline refund
    let product1 = register_product(&mut env, 1, 1_000_003, 2_000, 0, None).unwrap();
    activate_product(&mut env, product1, ProductStatus::PreLaunch).unwrap();
    subscribe(&mut env, product1, 1, ContractMode::PreLaunchBet, 2).unwrap();
    set_clock_ts(&mut env.svm, 2_001);
    claim_refund(&mut env, 1, 1).unwrap();

    // T-09(b) & T-10: Active product missed heartbeat past grace window
    set_clock_ts(&mut env.svm, 3_000);
    let product2 = register_product(&mut env, 2, 1_000_003, 0, 0, None).unwrap();
    activate_product(&mut env, product2, ProductStatus::Active).unwrap();
    subscribe(&mut env, product2, 2, ContractMode::YearlyEscrow, 2).unwrap();
    set_clock_ts(&mut env.svm, 3_090);
    assert!(claim_refund(&mut env, 2, 2).is_err());
    set_clock_ts(&mut env.svm, 3_091);
    claim_refund(&mut env, 2, 2).unwrap();
}
