// BundleRaydiumClmm.js

import RaydiumPkg from "@raydium-io/raydium-sdk-v2";
const {
  Raydium,
  PoolUtils,
  TxVersion
} = RaydiumPkg;

import {
  Connection,
  ComputeBudgetProgram,
  Transaction,
  sendAndConfirmTransaction,
  PublicKey,
  Keypair
} from "@solana/web3.js";

import BN from "bn.js";
import bs58 from "bs58";

export class BundleRaydiumClmm {
  constructor(rpcUrl, privateKey) {
    this.rpcUrl = rpcUrl;
    this.privateKey = privateKey.trim();
    this.connection = new Connection(rpcUrl, "confirmed");
    this.txVersion = TxVersion.V0;

    const decoded = bs58.decode(this.privateKey);
    this.keypair = Keypair.fromSecretKey(decoded);

    // manual wallet because KeypairWallet doesn't exist in your SDK build
    this.walletAdapter = this.createWalletAdapter(this.keypair);

    this.raydium = null;
    this.ownerAddress = null;
  }

  // Wallet wrapper - required for Raydium SDK
  createWalletAdapter(keypair) {
    return {
      publicKey: keypair.publicKey,
      payer: keypair,

      signTransaction: async (tx) => {
        tx.partialSign(keypair);
        return tx;
      },

      signAllTransactions: async (txs) => {
        return txs.map((tx) => {
          tx.partialSign(keypair);
          return tx;
        });
      }
    };
  }

  // INIT RAYDIUM SDK
  async initSdk() {
    this.raydium = await Raydium.load({
      connection: this.connection,
      cluster: "mainnet",
      owner: this.walletAdapter
    });

    // FIX: Ensure PublicKey object (not plain object)
    const pub = this.walletAdapter.publicKey;
    this.ownerAddress = new PublicKey(pub.toBase58());
  }

  // MAIN BUNDLE SWAP
  async executeTransaction(
    poolId,
    slippage,
    inputAmountA,
    inputMintA,
    inputAmountB,
    inputMintB,
    Fee,
    BundleBuycount
  ) {
    if (!this.raydium) {
      await this.initSdk();
    }

    const poolData = await this.raydium.api.fetchPoolById({ ids: poolId });
    const poolInfo = poolData[0];
    if (!poolInfo) throw new Error("Pool not found");

    const totalSwaps = 8;
    const buyCount = BundleBuycount || 4;

    const swaps = Array.from({ length: totalSwaps }, (_, i) => ({
      inputAmount: i < buyCount ? inputAmountA : inputAmountB,
      inputMint: i < buyCount ? inputMintA : inputMintB
    }));

    const clmmPoolInfo = await PoolUtils.fetchComputeClmmInfo({
      connection: this.connection,
      poolInfo,
    });

    const tickCache = await PoolUtils.fetchMultiplePoolTickArrays({
      connection: this.connection,
      poolKeys: [clmmPoolInfo],
    });

    const swapBuilders = [];

    for (const swap of swaps) {
      const { inputAmount, inputMint } = swap;

      const isBaseIn = inputMint === poolInfo.mintA.address;
      const decimals = isBaseIn ? poolInfo.mintA.decimals : poolInfo.mintB.decimals;

      const amountInBN = new BN(inputAmount * 10 ** decimals);

      const { minAmountOut, remainingAccounts } =
        await PoolUtils.computeAmountOutFormat({
          poolInfo: clmmPoolInfo,
          tickArrayCache: tickCache[poolId],
          amountIn: amountInBN,
          tokenOut: poolInfo[isBaseIn ? "mintB" : "mintA"],
          slippage,
          epochInfo: await this.raydium.fetchEpochInfo(),
        });

      const swapRes = await this.raydium.clmm.swap({
        poolInfo,
        inputMint: poolInfo[isBaseIn ? "mintA" : "mintB"].address,
        amountIn: amountInBN,
        amountOutMin: minAmountOut.amount.raw,
        observationId: clmmPoolInfo.observationId,

        // FIX: ALWAYS A REAL PUBLIC KEY
        ownerInfo: {
          owner: new PublicKey(this.ownerAddress.toBase58()),
          useSOLBalance: false,
        },

        remainingAccounts,
        txVersion: this.txVersion,
      });

      swapBuilders.push(swapRes.builder);
    }

    // BUILD FINAL TX
    const recent = await this.connection.getLatestBlockhash();
    const priorityFee = Fee * 1_000_000_000;

    const txn = new Transaction({
      recentBlockhash: recent.blockhash,
      feePayer: new PublicKey(this.ownerAddress.toBase58()),
    });

    txn.add(
      ComputeBudgetProgram.setComputeUnitLimit({ units: 1_400_000 }),
      ComputeBudgetProgram.setComputeUnitPrice({ microLamports: priorityFee })
    );

    for (const builder of swapBuilders) {
      if (builder?.AllTxData?.instructions) {
        builder.AllTxData.instructions.forEach(ix => txn.add(ix));
      }
    }

    const txId = await sendAndConfirmTransaction(
      this.connection,
      txn,
      [this.keypair],
      { skipPreflight: false, preflightCommitment: "confirmed" }
    );

    return txId;
  }
}



// TEST SCRIPT
const RPC = "https://api.mainnet-beta.solana.com";
const WALLET_PRIVATE_KEY ="Place your wallet privateKey";

const clmm = new BundleRaydiumClmm(RPC, WALLET_PRIVATE_KEY);

(async () => {
  const tx = await clmm.executeTransaction(
    "Place your pool Id",
    1,
    0.01,
    "Place your input token",
    0.01,
    "Place your output token",
    0.00005,
    4
  );

  console.log("TX:", tx);
})();
