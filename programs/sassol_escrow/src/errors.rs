use anchor_lang::prelude::*;

#[error_code]
pub enum EscrowError {
    #[msg("Arithmetic overflow or underflow")]
    MathOverflow,
    #[msg("Protocol fee, ops reserve, and contingency basis points must sum to <= 10000")]
    InvalidBpsConfig,
    #[msg("Address must not be the default pubkey")]
    InvalidAddress,
    #[msg("Price per period must be greater than zero")]
    InvalidPrice,
    #[msg("Period duration in seconds must be greater than zero")]
    InvalidPeriodSecs,
    #[msg("Grace period in seconds must be non-negative")]
    InvalidGraceSecs,
    #[msg("Launch deadline timestamp must be valid for the requested status")]
    InvalidLaunchDeadline,
    #[msg("Data flow agreement hash must be non-zero")]
    InvalidDataFlowHash,
    #[msg("URI exceeds maximum allowed length of 128 bytes")]
    UriTooLong,
    #[msg("Only the product steward may perform this action")]
    UnauthorizedSteward,
    #[msg("Only the configured enclave signer may post heartbeats")]
    UnauthorizedEnclave,
    #[msg("Product status does not permit this operation")]
    InvalidProductStatus,
    #[msg("Target status must be PreLaunch or Active")]
    InvalidTargetStatus,
    #[msg("Contract mode is incompatible with the product status")]
    InvalidContractMode,
    #[msg("Funded periods must be greater than zero")]
    InvalidPeriods,
    #[msg("Mint does not match protocol accepted_mint")]
    InvalidMint,
    #[msg("Token program does not match the mint owner")]
    InvalidTokenProgram,
    #[msg("Steward token account owner mismatch")]
    InvalidStewardTokenAccount,
    #[msg("Treasury token account owner mismatch")]
    InvalidTreasuryTokenAccount,
    #[msg("Refund token account owner mismatch")]
    InvalidRefundTokenAccount,
    #[msg("Subscriber token account owner mismatch")]
    InvalidSubscriberTokenAccount,
    #[msg("Agreement does not belong to the supplied product")]
    ProductMismatch,
    #[msg("Required enclave heartbeat has not been posted yet")]
    HeartbeatMissing,
    #[msg("Heartbeat period must be strictly greater than last_heartbeat_period")]
    InvalidHeartbeatPeriod,
    #[msg("Pre-launch deadline has already passed")]
    LaunchDeadlineMissed,
    #[msg("Enclave attestation PDA account must be provided when configured on the product")]
    MissingAttestationAccount,
    #[msg("Supplied enclave attestation account does not match product.enclave_attestation_pda")]
    InvalidAttestationPda,
    #[msg("Enclave attestation PDA is not owned by cc_verifier_program")]
    InvalidAttestationOwner,
    #[msg("Enclave attestation PDA data is invalid or does not bind enclave_signer")]
    InvalidAttestationData,
    #[msg("Enclave attestation has expired")]
    AttestationExpired,
    #[msg("Product is already abandoned")]
    AlreadyAbandoned,
    #[msg("Agreement has already been refunded")]
    AlreadyRefunded,
    #[msg("All funded periods for this agreement have already been released")]
    AllPeriodsReleased,
    #[msg("No refundable escrow or contingency balance remains")]
    NothingToRefund,
    #[msg("Refund conditions have not been met yet")]
    RefundNotAvailable,
    #[msg("Vault balance delta did not match expected deposit amount")]
    VaultDepositMismatch,
    #[msg("Duplicate mutable token accounts are not permitted")]
    DuplicateMutableAccount,
    #[msg("Periods exceed MAX_PERIODS (12)")]
    PeriodsTooLarge,
    #[msg("Destination is not the sassol_budget vault for this product")]
    InvalidBudgetVault,
    #[msg("Signer is not the sassol_registry governance authority for this product")]
    InvalidGovernanceAuthority,
    #[msg("Grant exceeds 20% of the contingency reserve")]
    GrantTooLarge,
    #[msg("Contingency is locked for refunds once a product is Abandoned")]
    ContingencyLocked,
}
