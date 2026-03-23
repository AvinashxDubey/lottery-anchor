use anchor_lang::prelude::*;

pub mod constants;
pub mod errors;
pub mod instructions;
pub mod state;

use instructions::enter::*;
use instructions::pick_winner::*;
use instructions::claim_prize::*;
use constants::LOTTERY_SEED;
use state::LotteryState;

declare_id!("4F3SRmS94hzqTmcb9eddDag9ibWniFyZ7USPsHSLuXax");

#[program]
pub mod lottery {
    use super::*;

    pub fn initialize(ctx: Context<Initialize>) -> Result<()> {
        let lottery = &mut ctx.accounts.lottery;
        lottery.owner = ctx.accounts.owner.key();
        lottery.players = Vec::new();
        lottery.prev_winner = Pubkey::default();
        lottery.pending_payout = 0;
        lottery.bump = ctx.bumps.lottery;
        Ok(())
    }

    pub fn enter(ctx: Context<Enter>, amount: u64) -> Result<()> {
        instructions::enter::enter(ctx, amount)
    }

    pub fn pick_winner(ctx: Context<PickWinner>) -> Result<()> {
        instructions::pick_winner::pick_winner(ctx)
    }

    pub fn claim_prize(ctx: Context<ClaimPrize>) -> Result<()> {
        instructions::claim_prize::claim_prize(ctx)
    }
}

#[derive(Accounts)]
pub struct Initialize<'info> {
    #[account(
        init,
        payer = owner,
        space = LotteryState::LEN,
        seeds = [LOTTERY_SEED],
        bump
    )]
    pub lottery: Account<'info, LotteryState>,

    #[account(mut)]
    pub owner: Signer<'info>,

    pub system_program: Program<'info, System>,
}