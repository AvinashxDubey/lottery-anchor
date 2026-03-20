use anchor_lang::prelude::*;
use anchor_lang::system_program;
use crate::state::LotteryState;
use crate::constants::MIN_LAMPORTS;
use crate::errors::LotteryError;

pub fn enter(ctx: Context<Enter>, amount: u64) -> Result<()> {
    let lottery = &mut ctx.accounts.lottery;
    let player = &ctx.accounts.player;

    require!(amount>=MIN_LAMPORTS, LotteryError::InsufficientAmount);
    require!(!lottery.players.contains(&player.key()), LotteryError::AlreadyEntered);

    let transfer_accounts = system_program::Transfer {
        from: player.to_account_info(),
        to: lottery.to_account_info(),
    };

    let cpi_ctx = CpiContext::new(
        ctx.accounts.system_program.to_account_info(),
        transfer_accounts
    );

    system_program::transfer(cpi_ctx, amount)?;

    lottery.players.push(player.key());

    Ok(())
}

#[derive(Accounts)]
pub struct Enter<'info> {
    #[account(
        mut,
        seeds = [crate::constants::LOTTERY_SEED],
        bump = lottery.bump
    )]
    pub lottery: Account<'info, LotteryState>,

    #[account[mut]]
    pub player: Signer<'info>,

    pub system_program: Program<'info, System>,
}