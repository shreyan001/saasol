use anchor_lang::prelude::*;

declare_id!("4MphJHGyACj6QKPa2oAyBT4zdz7tqftYhzpH3L53CKu8");

#[program]
pub mod sassol_budget {
    use super::*;

    /// M1 baseline stub; full OpsVault streaming & x402 budget logic lands in M5.
    pub fn initialize(_ctx: Context<Initialize>) -> Result<()> {
        Ok(())
    }
}

#[derive(Accounts)]
pub struct Initialize<'info> {
    pub signer: Signer<'info>,
}
