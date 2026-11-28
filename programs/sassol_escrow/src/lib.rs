use anchor_lang::prelude::*;

declare_id!("DNvAQVL59YE2aVBf2xGCzQVoyyVrjcvnk5v56Y28C4rQ");

#[program]
pub mod sassol_escrow {
    use super::*;

    /// M1 baseline stub; full SPEC-ESCROW-001 implementation lands in M2.
    pub fn initialize(_ctx: Context<Initialize>) -> Result<()> {
        Ok(())
    }
}

#[derive(Accounts)]
pub struct Initialize<'info> {
    pub signer: Signer<'info>,
}
