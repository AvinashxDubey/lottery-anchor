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
}