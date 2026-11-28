use anchor_lang::prelude::*;
use anchor_spl::token_interface::{self, Mint, TokenAccount, TokenInterface, TransferChecked};

pub mod activate_product;
pub mod claim_refund;
pub mod declare_abandoned;
pub mod heartbeat;
pub mod initialize_config;
pub mod register_product;
pub mod release_period;
pub mod subscribe;
pub mod sweep_ops_to_budget;
pub mod release_contingency_grant;

pub use activate_product::*;
pub use claim_refund::*;
pub use declare_abandoned::*;
pub use heartbeat::*;
pub use initialize_config::*;
pub use register_product::*;
pub use release_period::*;
pub use subscribe::*;
pub use sweep_ops_to_budget::*;
pub use release_contingency_grant::*;

/// Shared checked SPL / Token-2022 transfer helper.
pub fn transfer_tokens_checked<'info>(
    token_program: &Interface<'info, TokenInterface>,
    from: &InterfaceAccount<'info, TokenAccount>,
    mint: &InterfaceAccount<'info, Mint>,
    to: &InterfaceAccount<'info, TokenAccount>,
    authority: AccountInfo<'info>,
    amount: u64,
    signer_seeds: Option<&[&[&[u8]]]>,
) -> Result<()> {
    if amount == 0 {
        return Ok(());
    }

    let accounts = TransferChecked {
        from: from.to_account_info(),
        mint: mint.to_account_info(),
        to: to.to_account_info(),
        authority,
    };

    let cpi_ctx = match signer_seeds {
        Some(seeds) => CpiContext::new_with_signer(token_program.key(), accounts, seeds),
        None => CpiContext::new(token_program.key(), accounts),
    };

    token_interface::transfer_checked(cpi_ctx, amount, mint.decimals)
}
