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
    // Prevent picking a new winner while a previous winner still has a pending payout
    require!(lottery.pending_payout == 0, LotteryError::PendingPayoutExists);

    require!(lottery.players.len() > 0, LotteryError::NotEnoughPlayers);

    // Pseudo-random index using clock
    let clock = Clock::get()?;
    let idx = (clock.unix_timestamp as usize) % lottery.players.len();
    let winner = lottery.players[idx];

    // Compute payout (keep lottery account rent-exempt) and record winner
    let lottery_balance = lottery.to_account_info().lamports();
    let rent = Rent::get()?;
    let min_balance = rent.minimum_balance(LotteryState::LEN);
    let payout = if lottery_balance > min_balance {
        lottery_balance - min_balance
    } else {
        0
    };

    // Don't transfer here. Record winner and pending payout for claiming later.
    lottery.prev_winner = winner;
    lottery.pending_payout = payout;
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
}