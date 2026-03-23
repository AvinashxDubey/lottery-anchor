use anchor_lang::prelude::*;
use crate::state::LotteryState;
use crate::errors::LotteryError;
use crate::constants::LOTTERY_SEED;

pub fn claim_prize(ctx: Context<ClaimPrize>) -> Result<()> {
    let lottery = &mut ctx.accounts.lottery;

    require!(lottery.prev_winner == ctx.accounts.claimer.key(), LotteryError::Unauthorized);

    let rent = Rent::get()?;
    let min_balance = rent.minimum_balance(LotteryState::LEN);

    let lottery_balance = lottery.to_account_info().lamports();
    let available = if lottery_balance > min_balance {
        lottery_balance - min_balance
    } else {
        0
    };

    // Require full payout is available (no partial payouts allowed)
    require!(available >= lottery.pending_payout, LotteryError::PayoutNotAvailable);

    let payout = lottery.pending_payout;

    // Transfer full pending payout
    **lottery.to_account_info().try_borrow_mut_lamports()? -= payout;
    **ctx.accounts.claimer.to_account_info().try_borrow_mut_lamports()? += payout;

    // Clear recorded winner and pending payout
    lottery.pending_payout = 0;
    lottery.prev_winner = Pubkey::default();

    Ok(())
}

#[derive(Accounts)]
pub struct ClaimPrize<'info> {
    #[account(
        mut,
        seeds = [LOTTERY_SEED],
        bump = lottery.bump
    )]
    pub lottery: Account<'info, LotteryState>,

    #[account(mut)]
    pub claimer: Signer<'info>,
}
