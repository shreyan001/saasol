use anchor_lang::prelude::*;
use anchor_spl::token_interface::{Mint, TokenAccount, TokenInterface};
use sassol_escrow::cpi::accounts::ReleaseContingencyGrant;
use sassol_escrow::program::SassolEscrow;
use sassol_escrow::state::{Agreement, Product, ProductStatus, ProtocolConfig};

pub mod logic;
#[cfg(test)]
mod tests;

use logic::*;

declare_id!("5rx4h3QoLjn6ecizkuXiNmayrqT2cGtu5sLm3HCnL5P2");

pub const REGISTRY_CONFIG_SEED: &[u8] = b"registry_config";
pub const LISTING_SEED: &[u8] = b"listing";
pub const VOTER_ROUND_SEED: &[u8] = b"points";
pub const PROPOSAL_SEED: &[u8] = b"proposal";
pub const FIX_VOTE_SEED: &[u8] = b"fix_vote";
/// Must match sassol_escrow::constants::GOVERNANCE_SEED (escrow only pays grants signed by this PDA).
pub const GOVERNANCE_SEED: &[u8] = sassol_escrow::constants::GOVERNANCE_SEED;
pub const MAX_URI_BYTES: usize = 128;

/// sassol_registry: the public catalog. Listings, a 3-points-per-platform voting round
/// for subscribed users, a trust score (0.35 uptime / 0.35 privacy passport /
/// 0.15 replaceability / 0.15 SLA), and the Waterfall Contingency Hub (fix proposals paid
/// from the 20% contingency reserve after a 3-day subscriber vote).
#[program]
pub mod sassol_registry {
    use super::*;

    pub fn init_registry(ctx: Context<InitRegistry>, round_secs: i64) -> Result<()> {
        require!(round_secs > 0, RegistryError::InvalidParam);
        let c = &mut ctx.accounts.registry_config;
        c.admin = ctx.accounts.admin.key();
        c.round_secs = round_secs;
        c.bump = ctx.bumps.registry_config;
        Ok(())
    }

    /// Steward lists an escrow product. `replaceability_slots` = how many of the 4 stack
    /// slots (compute, inference, database, storage) have open drop-in replacements.
    pub fn create_listing(ctx: Context<CreateListing>, uri: String, replaceability_slots: u8) -> Result<()> {
        require!(uri.len() <= MAX_URI_BYTES, RegistryError::UriTooLong);
        require!(replaceability_slots <= 4, RegistryError::InvalidParam);
        let p = &ctx.accounts.escrow_product;
        let l = &mut ctx.accounts.listing;
        l.product_id = p.product_id;
        l.steward = p.steward;
        l.uri = uri;
        l.replaceability_slots = replaceability_slots;
        l.passport_score = 0;
        l.sla_score = 0;
        l.trust_score_bps = 0;
        l.round = 0;
        l.round_points = 0;
        l.total_points = 0;
        l.suspended = false;
        l.last_proposal_ts = 0;
        l.proposal_count = 0;
        l.bump = ctx.bumps.listing;
        emit!(ListingCreated { product_id: l.product_id, steward: l.steward });
        Ok(())
    }

    /// Admin (attestor) records the privacy-passport and SLA scores (0-100 each).
    pub fn set_attested_scores(ctx: Context<AdminListing>, passport_score: u8, sla_score: u8, suspended: bool) -> Result<()> {
        require!(passport_score <= 100 && sla_score <= 100, RegistryError::InvalidParam);
        let l = &mut ctx.accounts.listing;
        l.passport_score = passport_score;
        l.sla_score = sla_score;
        l.suspended = suspended;
        Ok(())
    }

    /// Anyone recomputes the trust score from the escrow product's live state.
    pub fn refresh_trust_score(ctx: Context<RefreshScore>) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let p = &ctx.accounts.escrow_product;
        let uptime = uptime_score(status_code(p.status), p.last_heartbeat_ts, p.period_secs, p.grace_secs, now);
        let l = &mut ctx.accounts.listing;
        let passport = passport_component(l.passport_score, p.tee_verified);
        let score = trust_score_bps(uptime, passport, replaceability_score(l.replaceability_slots), l.sla_score)?;
        l.trust_score_bps = score;
        emit!(TrustScoreUpdated { product_id: l.product_id, trust_score_bps: score, uptime, passport });
        Ok(())
    }

    /// A subscribed user (any live agreement on the platform) spends some of their
    /// 3 points for the current round on a listing.
    pub fn cast_points(ctx: Context<CastPoints>, round: u64, points: u8) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        require!(round == current_round(now, ctx.accounts.registry_config.round_secs)?, RegistryError::WrongRound);
        let a = &ctx.accounts.voter_agreement;
        require!(is_live(a.refunded, a.released_periods, a.funded_periods), RegistryError::NotSubscribed);
        require!(!ctx.accounts.listing.suspended, RegistryError::ListingSuspended);

        let vr = &mut ctx.accounts.voter_round;
        if vr.voter == Pubkey::default() {
            vr.voter = ctx.accounts.voter.key();
            vr.round = round;
            vr.bump = ctx.bumps.voter_round;
        }
        vr.points_used = spend_points(vr.points_used, points)?;

        let l = &mut ctx.accounts.listing;
        if l.round != round {
            l.round = round;
            l.round_points = 0;
        }
        l.round_points = l.round_points.checked_add(u64::from(points)).ok_or(RegistryError::MathOverflow)?;
        l.total_points = l.total_points.checked_add(u64::from(points)).ok_or(RegistryError::MathOverflow)?;
        emit!(PointsCast { product_id: l.product_id, voter: vr.voter, round, points, points_left: POINTS_PER_ROUND - vr.points_used });
        Ok(())
    }

    /// Anyone proposes a paid fix for a product: max 1 per week per product, max 20%
    /// of the contingency reserve, with hashes of the issue and the patch proof.
    pub fn propose_fix(ctx: Context<ProposeFix>, amount: u64, issue_ref_hash: [u8; 32], patch_proof_hash: [u8; 32]) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let p = &ctx.accounts.escrow_product;
        require!(p.status != ProductStatus::Abandoned, RegistryError::ProductAbandoned);
        check_proposal(ctx.accounts.listing.last_proposal_ts, now, amount, p.contingency_reserve_balance)?;
        let quorum_base = p.committed_subscriptions;

        let l = &mut ctx.accounts.listing;
        let pr = &mut ctx.accounts.proposal;
        pr.product_id = l.product_id;
        pr.index = l.proposal_count;
        pr.proposer = ctx.accounts.proposer.key();
        pr.recipient_token_account = ctx.accounts.recipient_token_account.key();
        pr.amount = amount;
        pr.issue_ref_hash = issue_ref_hash;
        pr.patch_proof_hash = patch_proof_hash;
        pr.created_ts = now;
        pr.deadline_ts = now.checked_add(VOTING_SECS).ok_or(RegistryError::MathOverflow)?;
        pr.votes_for = 0;
        pr.votes_against = 0;
        pr.quorum_base = quorum_base;
        pr.executed = false;
        pr.passed = false;
        pr.bump = ctx.bumps.proposal;

        l.last_proposal_ts = now;
        l.proposal_count = l.proposal_count.checked_add(1).ok_or(RegistryError::MathOverflow)?;
        emit!(FixProposed { product_id: pr.product_id, index: pr.index, proposer: pr.proposer, amount, deadline_ts: pr.deadline_ts });
        Ok(())
    }

    /// One vote per live agreement on this product (one agreement, one vote).
    pub fn vote_fix(ctx: Context<VoteFix>, approve: bool) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let a = &ctx.accounts.voter_agreement;
        require!(is_live(a.refunded, a.released_periods, a.funded_periods), RegistryError::NotSubscribed);
        let pr = &mut ctx.accounts.proposal;
        require!(now <= pr.deadline_ts, RegistryError::VotingClosed);
        if approve {
            pr.votes_for = pr.votes_for.checked_add(1).ok_or(RegistryError::MathOverflow)?;
        } else {
            pr.votes_against = pr.votes_against.checked_add(1).ok_or(RegistryError::MathOverflow)?;
        }
        let v = &mut ctx.accounts.fix_vote;
        v.proposal = pr.key();
        v.agreement_id = a.agreement_id;
        v.approve = approve;
        v.bump = ctx.bumps.fix_vote;
        emit!(FixVoted { product_id: pr.product_id, index: pr.index, agreement_id: a.agreement_id, approve });
        Ok(())
    }

    /// After the 3-day window anyone executes: if it passed (50% quorum, more yes than no),
    /// the registry's governance PDA signs a CPI to escrow, which pays the recipient.
    pub fn execute_fix(ctx: Context<ExecuteFix>) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let pr = &ctx.accounts.proposal;
        require!(!pr.executed, RegistryError::AlreadyExecuted);
        require!(now > pr.deadline_ts, RegistryError::VotingOpen);
        let passed = proposal_passes(pr.votes_for, pr.votes_against, pr.quorum_base)?;
        let (product_id, amount) = (pr.product_id, pr.amount);

        if passed {
            let pid = product_id.to_le_bytes();
            let seeds: &[&[u8]] = &[GOVERNANCE_SEED, pid.as_ref(), &[ctx.bumps.governance]];
            let signer: &[&[&[u8]]] = &[seeds];
            sassol_escrow::cpi::release_contingency_grant(
                CpiContext::new_with_signer(
                    ctx.accounts.escrow_program.key(),
                    ReleaseContingencyGrant {
                        governance: ctx.accounts.governance.to_account_info(),
                        config: ctx.accounts.escrow_config.to_account_info(),
                        product: ctx.accounts.escrow_product.to_account_info(),
                        accepted_mint: ctx.accounts.accepted_mint.to_account_info(),
                        contingency_vault: ctx.accounts.contingency_vault.to_account_info(),
                        recipient_token_account: ctx.accounts.recipient_token_account.to_account_info(),
                        token_program: ctx.accounts.token_program.to_account_info(),
                    },
                    signer,
                ),
                amount,
            )?;
        }
        let pr = &mut ctx.accounts.proposal;
        pr.executed = true;
        pr.passed = passed;
        emit!(FixExecuted { product_id, index: pr.index, passed, amount: if passed { amount } else { 0 } });
        Ok(())
    }
}

fn status_code(s: ProductStatus) -> u8 {
    match s {
        ProductStatus::Pending => 0,
        ProductStatus::PreLaunch => 1,
        ProductStatus::Active => 2,
        ProductStatus::Abandoned => 3,
    }
}

// ---------------- state ----------------

#[account]
#[derive(InitSpace, Debug)]
pub struct RegistryConfig {
    pub admin: Pubkey,
    pub round_secs: i64,
    pub bump: u8,
}

#[account]
#[derive(InitSpace, Debug)]
pub struct Listing {
    pub product_id: u64,
    pub steward: Pubkey,
    #[max_len(128)]
    pub uri: String,
    pub replaceability_slots: u8,
    pub passport_score: u8,
    pub sla_score: u8,
    pub trust_score_bps: u16,
    pub round: u64,
    pub round_points: u64,
    pub total_points: u64,
    pub suspended: bool,
    pub last_proposal_ts: i64,
    pub proposal_count: u64,
    pub bump: u8,
}

#[account]
#[derive(InitSpace, Debug)]
pub struct VoterRound {
    pub voter: Pubkey,
    pub round: u64,
    pub points_used: u8,
    pub bump: u8,
}

#[account]
#[derive(InitSpace, Debug)]
pub struct FixProposal {
    pub product_id: u64,
    pub index: u64,
    pub proposer: Pubkey,
    pub recipient_token_account: Pubkey,
    pub amount: u64,
    pub issue_ref_hash: [u8; 32],
    pub patch_proof_hash: [u8; 32],
    pub created_ts: i64,
    pub deadline_ts: i64,
    pub votes_for: u64,
    pub votes_against: u64,
    pub quorum_base: u64,
    pub executed: bool,
    pub passed: bool,
    pub bump: u8,
}

#[account]
#[derive(InitSpace, Debug)]
pub struct FixVote {
    pub proposal: Pubkey,
    pub agreement_id: u64,
    pub approve: bool,
    pub bump: u8,
}

// ---------------- accounts ----------------

#[derive(Accounts)]
pub struct InitRegistry<'info> {
    #[account(mut)]
    pub admin: Signer<'info>,
    #[account(init, payer = admin, space = 8 + RegistryConfig::INIT_SPACE, seeds = [REGISTRY_CONFIG_SEED], bump)]
    pub registry_config: Account<'info, RegistryConfig>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct CreateListing<'info> {
    #[account(mut)]
    pub steward: Signer<'info>,
    #[account(constraint = escrow_product.steward == steward.key() @ RegistryError::Unauthorized)]
    pub escrow_product: Box<Account<'info, Product>>,
    #[account(
        init,
        payer = steward,
        space = 8 + Listing::INIT_SPACE,
        seeds = [LISTING_SEED, escrow_product.product_id.to_le_bytes().as_ref()],
        bump,
    )]
    pub listing: Box<Account<'info, Listing>>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct AdminListing<'info> {
    pub admin: Signer<'info>,
    #[account(seeds = [REGISTRY_CONFIG_SEED], bump = registry_config.bump, has_one = admin @ RegistryError::Unauthorized)]
    pub registry_config: Account<'info, RegistryConfig>,
    #[account(mut, seeds = [LISTING_SEED, listing.product_id.to_le_bytes().as_ref()], bump = listing.bump)]
    pub listing: Box<Account<'info, Listing>>,
}

#[derive(Accounts)]
pub struct RefreshScore<'info> {
    #[account(mut, seeds = [LISTING_SEED, listing.product_id.to_le_bytes().as_ref()], bump = listing.bump)]
    pub listing: Box<Account<'info, Listing>>,
    #[account(constraint = escrow_product.product_id == listing.product_id @ RegistryError::ProductMismatch)]
    pub escrow_product: Box<Account<'info, Product>>,
}

#[derive(Accounts)]
#[instruction(round: u64)]
pub struct CastPoints<'info> {
    #[account(mut)]
    pub voter: Signer<'info>,
    #[account(seeds = [REGISTRY_CONFIG_SEED], bump = registry_config.bump)]
    pub registry_config: Box<Account<'info, RegistryConfig>>,
    #[account(mut, seeds = [LISTING_SEED, listing.product_id.to_le_bytes().as_ref()], bump = listing.bump)]
    pub listing: Box<Account<'info, Listing>>,
    /// Any live agreement owned by the voter proves they are a subscribed user.
    #[account(constraint = voter_agreement.subscriber == voter.key() @ RegistryError::NotSubscribed)]
    pub voter_agreement: Box<Account<'info, Agreement>>,
    #[account(
        init_if_needed,
        payer = voter,
        space = 8 + VoterRound::INIT_SPACE,
        seeds = [VOTER_ROUND_SEED, round.to_le_bytes().as_ref(), voter.key().as_ref()],
        bump,
    )]
    pub voter_round: Box<Account<'info, VoterRound>>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct ProposeFix<'info> {
    #[account(mut)]
    pub proposer: Signer<'info>,
    #[account(mut, seeds = [LISTING_SEED, listing.product_id.to_le_bytes().as_ref()], bump = listing.bump)]
    pub listing: Box<Account<'info, Listing>>,
    #[account(constraint = escrow_product.product_id == listing.product_id @ RegistryError::ProductMismatch)]
    pub escrow_product: Box<Account<'info, Product>>,
    /// Where the grant is paid if the vote passes.
    pub recipient_token_account: Box<InterfaceAccount<'info, TokenAccount>>,
    #[account(
        init,
        payer = proposer,
        space = 8 + FixProposal::INIT_SPACE,
        seeds = [PROPOSAL_SEED, listing.product_id.to_le_bytes().as_ref(), listing.proposal_count.to_le_bytes().as_ref()],
        bump,
    )]
    pub proposal: Box<Account<'info, FixProposal>>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct VoteFix<'info> {
    #[account(mut)]
    pub voter: Signer<'info>,
    #[account(
        mut,
        seeds = [PROPOSAL_SEED, proposal.product_id.to_le_bytes().as_ref(), proposal.index.to_le_bytes().as_ref()],
        bump = proposal.bump,
    )]
    pub proposal: Box<Account<'info, FixProposal>>,
    #[account(
        constraint = voter_agreement.subscriber == voter.key() @ RegistryError::NotSubscribed,
        constraint = voter_agreement.product_id == proposal.product_id @ RegistryError::ProductMismatch,
    )]
    pub voter_agreement: Box<Account<'info, Agreement>>,
    #[account(
        init,
        payer = voter,
        space = 8 + FixVote::INIT_SPACE,
        seeds = [FIX_VOTE_SEED, proposal.key().as_ref(), voter_agreement.agreement_id.to_le_bytes().as_ref()],
        bump,
    )]
    pub fix_vote: Box<Account<'info, FixVote>>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct ExecuteFix<'info> {
    pub crank: Signer<'info>,
    #[account(
        mut,
        seeds = [PROPOSAL_SEED, proposal.product_id.to_le_bytes().as_ref(), proposal.index.to_le_bytes().as_ref()],
        bump = proposal.bump,
    )]
    pub proposal: Box<Account<'info, FixProposal>>,
    /// CHECK: PDA signer only; escrow verifies the address.
    #[account(seeds = [GOVERNANCE_SEED, proposal.product_id.to_le_bytes().as_ref()], bump)]
    pub governance: UncheckedAccount<'info>,
    pub escrow_config: Box<Account<'info, ProtocolConfig>>,
    #[account(mut, constraint = escrow_product.product_id == proposal.product_id @ RegistryError::ProductMismatch)]
    pub escrow_product: Box<Account<'info, Product>>,
    pub accepted_mint: Box<InterfaceAccount<'info, Mint>>,
    /// CHECK: validated by the escrow program (seeds, mint, authority).
    #[account(mut)]
    pub contingency_vault: UncheckedAccount<'info>,
    #[account(mut, address = proposal.recipient_token_account @ RegistryError::Unauthorized)]
    pub recipient_token_account: Box<InterfaceAccount<'info, TokenAccount>>,
    pub token_program: Interface<'info, TokenInterface>,
    pub escrow_program: Program<'info, SassolEscrow>,
}

// ---------------- events / errors ----------------

#[event]
pub struct ListingCreated { pub product_id: u64, pub steward: Pubkey }
#[event]
pub struct TrustScoreUpdated { pub product_id: u64, pub trust_score_bps: u16, pub uptime: u8, pub passport: u8 }
#[event]
pub struct PointsCast { pub product_id: u64, pub voter: Pubkey, pub round: u64, pub points: u8, pub points_left: u8 }
#[event]
pub struct FixProposed { pub product_id: u64, pub index: u64, pub proposer: Pubkey, pub amount: u64, pub deadline_ts: i64 }
#[event]
pub struct FixVoted { pub product_id: u64, pub index: u64, pub agreement_id: u64, pub approve: bool }
#[event]
pub struct FixExecuted { pub product_id: u64, pub index: u64, pub passed: bool, pub amount: u64 }

#[error_code]
pub enum RegistryError {
    #[msg("Arithmetic overflow")]
    MathOverflow,
    #[msg("Invalid parameter")]
    InvalidParam,
    #[msg("URI too long")]
    UriTooLong,
    #[msg("Signer is not allowed to do this")]
    Unauthorized,
    #[msg("Account belongs to a different product")]
    ProductMismatch,
    #[msg("Voter has no live subscription")]
    NotSubscribed,
    #[msg("Not the current voting round")]
    WrongRound,
    #[msg("Only 3 points per round per subscribed user")]
    PointsExceeded,
    #[msg("Listing is suspended")]
    ListingSuspended,
    #[msg("Only one fix proposal per product per week")]
    ProposalCooldown,
    #[msg("Fix proposal exceeds 20% of the contingency reserve")]
    ProposalTooLarge,
    #[msg("Product is abandoned; contingency is reserved for refunds")]
    ProductAbandoned,
    #[msg("Voting window is closed")]
    VotingClosed,
    #[msg("Voting window is still open")]
    VotingOpen,
    #[msg("Proposal already executed")]
    AlreadyExecuted,
}
