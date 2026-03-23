import * as anchor from "@coral-xyz/anchor";
import { Program } from "@coral-xyz/anchor";
import { Lottery } from "../target/types/lottery";
import { PublicKey, LAMPORTS_PER_SOL, SystemProgram } from "@solana/web3.js";
import { assert } from "chai";

describe("lottery", () => {
  const provider = anchor.AnchorProvider.env();
  anchor.setProvider(provider);

  const program = anchor.workspace.lottery as Program<Lottery>;
  const owner = provider.wallet as anchor.Wallet;

  // Derive PDA
  const [lotteryPDA] = PublicKey.findProgramAddressSync(
    [Buffer.from("lottery")],
    program.programId
  );

  // Fresh player keypairs
  const player1 = anchor.web3.Keypair.generate();
  const player2 = anchor.web3.Keypair.generate();

  // Airdrop helper
  async function airdrop(pubkey: PublicKey, sol: number) {
    const sig = await provider.connection.requestAirdrop(
      pubkey,
      sol * LAMPORTS_PER_SOL
    );
    await provider.connection.confirmTransaction(sig);
  }

  before(async () => {
    // Fund players
    await airdrop(player1.publicKey, 2);
    await airdrop(player2.publicKey, 2);
  });

  it("Initializes the lottery", async () => {
    await program.methods
      .initialize()
      .accounts({
        lottery: lotteryPDA,
        owner: owner.publicKey,
        systemProgram: SystemProgram.programId,
      } as any)
      .rpc();

    const state = await program.account.lotteryState.fetch(lotteryPDA);
    assert.ok(state.owner.equals(owner.publicKey));
    assert.equal(state.players.length, 0);
    // prevWinner should be default and no pending payout
    assert.ok(state.prevWinner.equals(new PublicKey(Buffer.alloc(32))));
    assert.equal(state.pendingPayout.toNumber(), 0);
  });

  it("Allows player1 to enter", async () => {
    // also test insufficient amount is rejected
    try {
      await program.methods
        .enter(new anchor.BN(Math.floor(LAMPORTS_PER_SOL / 2000)))
        .accounts({
          lottery: lotteryPDA,
          player: player1.publicKey,
          systemProgram: SystemProgram.programId,
        } as any)
        .signers([player1])
        .rpc();
      assert.fail("Should have thrown for insufficient amount");
    } catch (err: any) {
      const codeName = err?.error?.errorCode?.code;
      assert.equal(codeName, "InsufficientAmount");
    }

    await program.methods
      .enter(new anchor.BN(Math.floor(LAMPORTS_PER_SOL / 1000)))
      .accounts({
        lottery: lotteryPDA,
        player: player1.publicKey,
        systemProgram: SystemProgram.programId,
      } as any)
      .signers([player1])
      .rpc();

    const state = await program.account.lotteryState.fetch(lotteryPDA);
    assert.equal(state.players.length, 1);
    assert.ok(state.players[0].equals(player1.publicKey));
  });

  it("Allows player2 to enter", async () => {
    await program.methods
      .enter(new anchor.BN(Math.floor(LAMPORTS_PER_SOL / 1000)))
      .accounts({
        lottery: lotteryPDA,
        player: player2.publicKey,
        systemProgram: SystemProgram.programId,
      } as any)
      .signers([player2])
      .rpc();

    const state = await program.account.lotteryState.fetch(lotteryPDA);
    assert.equal(state.players.length, 2);
  });

  it("Rejects duplicate entry", async () => {
    try {
      await program.methods
        .enter(new anchor.BN(Math.floor(LAMPORTS_PER_SOL / 1000)))
        .accounts({
          lottery: lotteryPDA,
          player: player1.publicKey,
          systemProgram: SystemProgram.programId,
        } as any)
        .signers([player1])
        .rpc();
      assert.fail("Should have thrown");
    } catch (err: any) {
      const codeName = err?.error?.errorCode?.code;
      assert.equal(codeName, "AlreadyEntered");
    }
  });

  it("Rejects non-owner picking winner", async () => {
    try {
      await program.methods
        .pickWinner()
        .accounts({
          lottery: lotteryPDA,
          owner: player1.publicKey,
        } as any)
        .signers([player1])
        .rpc();
      assert.fail("Should have thrown");
    } catch (err: any) {
      const codeName = err?.error?.errorCode?.code;
      assert.equal(codeName, "Unauthorized");
    }
  });

  it("Owner picks winner and resets lottery", async () => {
      await program.methods
      .pickWinner()
      .accounts({
        lottery: lotteryPDA,
        owner: owner.publicKey,
      } as any)
      .rpc();

    const state = await program.account.lotteryState.fetch(lotteryPDA);
    assert.equal(state.players.length, 0);
    assert.ok(
      state.prevWinner.equals(player1.publicKey) ||
      state.prevWinner.equals(player2.publicKey)
    );
    console.log("Winner was:", state.prevWinner.toString());

    // Ensure pending payout is recorded
    assert.ok(state.pendingPayout.toNumber() > 0);
  });

  it("Owner cannot pick a new winner until previous payout claimed", async () => {
    try {
      await program.methods
        .pickWinner()
        .accounts({
          lottery: lotteryPDA,
          owner: owner.publicKey,
        } as any)
        .rpc();
      assert.fail("Should have thrown");
    } catch (err: any) {
      const codeName = err?.error?.errorCode?.code;
      assert.equal(codeName, "PendingPayoutExists");
    }
  });

  it("Non-winner cannot claim prize", async () => {
    const state = await program.account.lotteryState.fetch(lotteryPDA);
    const prevWinner = state.prevWinner;
    const loser = prevWinner.equals(player1.publicKey) ? player2 : player1;

    try {
      await program.methods
        .claimPrize()
        .accounts({
          lottery: lotteryPDA,
          claimer: loser.publicKey,
        } as any)
        .signers([loser])
        .rpc();
      assert.fail("Should have thrown");
    } catch (err: any) {
      const codeName = err?.error?.errorCode?.code;
      assert.equal(codeName, "Unauthorized");
    }
  });

  it("Winner can claim prize", async () => {
    const stateBefore = await program.account.lotteryState.fetch(lotteryPDA);
    const prevWinner = stateBefore.prevWinner;
    assert.ok(!prevWinner.equals(new PublicKey(Buffer.alloc(32))));

    // Select the corresponding keypair to sign claim
    const winnerKeypair = prevWinner.equals(player1.publicKey) ? player1 : player2;

    const balanceBefore = await provider.connection.getBalance(winnerKeypair.publicKey);

    await program.methods
      .claimPrize()
      .accounts({
        lottery: lotteryPDA,
        claimer: winnerKeypair.publicKey,
      } as any)
      .signers([winnerKeypair])
      .rpc();

    const balanceAfter = await provider.connection.getBalance(winnerKeypair.publicKey);
    assert.ok(balanceAfter > balanceBefore, "Winner balance should increase after claim");

    const stateAfter = await program.account.lotteryState.fetch(lotteryPDA);
    assert.equal(stateAfter.pendingPayout.toNumber(), 0);
    assert.ok(stateAfter.prevWinner.equals(new PublicKey(Buffer.alloc(32))));
  });
});