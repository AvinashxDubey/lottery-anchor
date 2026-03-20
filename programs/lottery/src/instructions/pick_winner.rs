use anchor_lang::prelude::*;
use crate::state::LotteryState;
use crate::errors::LotteryError;
use crate::constants::LOTTERY_SEED;

pub fn pick_winner(ctx: Context<PickWinner>) -> Result<()> {
    let lottery = &mut ctx.accounts.lottery;

    require!(
        lottery.owner == ctx.accounts.owner.key(),
        LotteryError::Unauthorized
    );
    require!(lottery.players.len() > 0, LotteryError::NotEnoughPlayers);

    // Pseudo-random index using clock
    let clock = Clock::get()?;
    let idx = (clock.unix_timestamp as usize) % lottery.players.len();
    let winner = lottery.players[idx];

    // Transfer only the excess lamports to owner (keep lottery account rent-exempt)
    let lottery_balance = lottery.to_account_info().lamports();
    let rent = Rent::get()?;
    let min_balance = rent.minimum_balance(LotteryState::LEN);
    let payout = if lottery_balance > min_balance {
        lottery_balance - min_balance
    } else {
        0
    };

    if payout > 0 {
        **lottery.to_account_info().try_borrow_mut_lamports()? -= payout;
        **ctx.accounts.owner.to_account_info().try_borrow_mut_lamports()? += payout;
    }

    lottery.prev_winner = winner;
    lottery.players = Vec::new();

    Ok(())
}

#[derive(Accounts)]
pub struct PickWinner<'info> {
    #[account(
        mut,
        seeds = [LOTTERY_SEED],
        bump = lottery.bump
    )]
    pub lottery: Account<'info, LotteryState>,

    #[account(mut)]
    pub owner: Signer<'info>,
    pub system_program: Program<'info, System>,
}