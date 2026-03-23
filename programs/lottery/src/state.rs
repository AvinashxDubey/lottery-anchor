use anchor_lang::prelude::*;

#[account]
pub struct LotteryState {
    pub owner: Pubkey,
    pub players: Vec<Pubkey>,
    pub prev_winner: Pubkey,
    pub pending_payout: u64,
    pub bump: u8,
}

impl LotteryState {
    pub const MAX_PLAYERS: usize = 100;

    pub const LEN: usize = 8          // discriminator
        + 32                           // owner
        + 4 + (32 * Self::MAX_PLAYERS) // vec prefix + players
        + 32                           // prev_winner
        + 8                            // pending_payout
        + 1;                           // bump
}