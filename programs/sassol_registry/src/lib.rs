use anchor_lang::prelude::*;

declare_id!("5rx4h3QoLjn6ecizkuXiNmayrqT2cGtu5sLm3HCnL5P2");

#[program]
pub mod sassol_registry {
    use super::*;

    /// M1 baseline stub; full registry & Waterfall Contingency Hub lands in M5.
    pub fn initialize(_ctx: Context<Initialize>) -> Result<()> {
        Ok(())
    }
}

#[derive(Accounts)]
pub struct Initialize<'info> {
    pub signer: Signer<'info>,
}
