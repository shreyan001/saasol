use anchor_lang::prelude::*;

use crate::constants::{CONFIG_SEED, PRODUCT_SEED};
use crate::errors::EscrowError;
use crate::events::HeartbeatRecorded;
use crate::state::{Product, ProductStatus, ProtocolConfig};

#[derive(Accounts)]
pub struct Heartbeat<'info> {
    pub enclave_signer: Signer<'info>,

    #[account(
        seeds = [CONFIG_SEED],
        bump = config.bump,
    )]
    pub config: Account<'info, ProtocolConfig>,

    #[account(
        mut,
        seeds = [PRODUCT_SEED, product.product_id.to_le_bytes().as_ref()],
        bump = product.bump,
        has_one = enclave_signer @ EscrowError::UnauthorizedEnclave,
    )]
    pub product: Account<'info, Product>,

    /// CHECK: Verified against product.enclave_attestation_pda and config.cc_verifier_program when set.
    pub enclave_attestation: Option<UncheckedAccount<'info>>,
}

/// Validates a `solana-foundation/confidential-compute` PDA record in <= 1,500 CU.
/// Supports both raw `[enclave_signer(32), expiry_ts(i64, 8)]` and
/// Anchor-discriminated `[disc(8), enclave_signer(32), expiry_ts(i64, 8)]` layouts.
pub fn verify_cc_attestation_data(
    data: &[u8],
    enclave_signer: &Pubkey,
    now: i64,
) -> Result<()> {
    require!(data.len() >= 40, EscrowError::InvalidAttestationData);

    let signer_bytes = enclave_signer.as_ref();
    let expiry_bytes: [u8; 8] = if data[0..32] == *signer_bytes {
        data[32..40]
            .try_into()
            .map_err(|_| EscrowError::InvalidAttestationData)?
    } else if data.len() >= 48 && data[8..40] == *signer_bytes {
        data[40..48]
            .try_into()
            .map_err(|_| EscrowError::InvalidAttestationData)?
    } else {
        return err!(EscrowError::InvalidAttestationData);
    };

    let expiry_ts = i64::from_le_bytes(expiry_bytes);
    if expiry_ts != 0 {
        require!(expiry_ts >= now, EscrowError::AttestationExpired);
    }

    Ok(())
}

pub fn apply_heartbeat_transition(
    product: &mut Product,
    enclave_signer: Pubkey,
    period: u64,
    trace_root: [u8; 32],
    now: i64,
) -> Result<()> {
    require!(
        product.enclave_signer == enclave_signer,
        EscrowError::UnauthorizedEnclave
    );
    require!(
        product.status == ProductStatus::PreLaunch || product.status == ProductStatus::Active,
        EscrowError::InvalidProductStatus
    );
    require!(
        period > product.last_heartbeat_period,
        EscrowError::InvalidHeartbeatPeriod
    );

    if product.status == ProductStatus::PreLaunch {
        require!(
            now <= product.launch_deadline_ts,
            EscrowError::LaunchDeadlineMissed
        );
        product.status = ProductStatus::Active;
    }

    product.last_heartbeat_period = period;
    product.last_heartbeat_ts = now;
    product.latest_trace_root = trace_root;
    Ok(())
}

pub(crate) fn handler(ctx: Context<Heartbeat>, period: u64, trace_root: [u8; 32]) -> Result<()> {
    let product = &mut ctx.accounts.product;
    let now = Clock::get()?.unix_timestamp;

    apply_heartbeat_transition(
        product,
        ctx.accounts.enclave_signer.key(),
        period,
        trace_root,
        now,
    )?;

    if let Some(expected_pda) = product.enclave_attestation_pda {
        let attestation_acc = ctx
            .accounts
            .enclave_attestation
            .as_ref()
            .ok_or(EscrowError::MissingAttestationAccount)?;

        require!(
            attestation_acc.key() == expected_pda,
            EscrowError::InvalidAttestationPda
        );
        require!(
            *attestation_acc.owner == ctx.accounts.config.cc_verifier_program,
            EscrowError::InvalidAttestationOwner
        );

        let data = attestation_acc.try_borrow_data()?;
        verify_cc_attestation_data(&data, &product.enclave_signer, now)?;
        product.tee_verified = true;
    }

    emit!(HeartbeatRecorded {
        product_id: product.product_id,
        period,
        timestamp: now,
        trace_root,
        tee_verified: product.tee_verified,
        status: product.status,
    });

    Ok(())
}
