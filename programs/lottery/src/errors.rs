use anchor_lang::prelude::*;

#[error_code]
pub enum LotteryError {
    #[msg("Only owner can pick winner")]
    Unauthorized,
    #[msg("Not enough players")]
    NotEnoughPlayers,
    #[msg("Player already entered")]
    AlreadyEntered,
    #[msg("Minimum 0.001 SOL required")]
    InsufficientAmount,
    #[msg("Payout not currently available (insufficient lottery balance)")]
    PayoutNotAvailable,
    #[msg("Previous winner has not claimed the payout yet")]
    PendingPayoutExists,
    #[msg("No pending payout to claim")]
    NoPendingPayout,
}