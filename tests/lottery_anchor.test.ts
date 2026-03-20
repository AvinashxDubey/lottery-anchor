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
  });

  it("Allows player1 to enter", async () => {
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
      assert.include(err.message ?? err.toString(), "AlreadyEntered");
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
      assert.include(err.message ?? err.toString(), "Unauthorized");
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
  });
});