


// 📁 File: backend/src/services/swap.js
import { Connection, Keypair, PublicKey } from "@solana/web3.js";
import { Raydium, CurveCalculator, FeeOn, TxVersion } from "@raydium-io/raydium-sdk-v2";
import BN from "bn.js";
import base58 from "bs58";

// Import mongoose model
import SwappedData from "../models/SwappedData.js";
// import SwappedData from "../models/swappedData.js";
import {
  SecretsManagerClient,
  GetSecretValueCommand
} from "@aws-sdk/client-secrets-manager";


import { getEncryptionKeyFromSecretsManager } from "../utils/awsSecretsManager.js";
  import { uploadEncryptedWallet,
    getEncryptedWallet,
    getPrivateKeyFromWallet
    } from "../utils/awsS3.js";
import { encryptSecretKey, decryptPrivateKey } 
from "../utils/encryption.js";

import axios from "axios";
const RPC_URL = `https://mainnet.helius-rpc.com/?api-key=${process.env.HELIUS_KEY}` || 'https://api.mainnet-beta.solana.com';



export async function swapCpmmTokens({
  inputMintAddress,
  outputMintAddress,
  slippage,
  poolId,
  pooltype,
  mintASymbol,
  mintBSymbol,
  status,
  mintAdecimals,
  mintBdecimals,
  buyAmount,
  sellAmount,
  swapType,
  walletAddress
}) {
  try {

    let amount=0

    if(status==="buy"){
       amount=buyAmount;
    }else if(status==="sell"){
      amount=sellAmount;
    }else{
      throw new Error("❌ Invalid status. Please provide buy or sell status.");
    }
    // ------------------------------
    // CONNECTION + WALLET
    // ------------------------------
    // const connection = new Connection("https://api.mainnet-beta.solana.com","confirmed");

const connection = new Connection(RPC_URL, 'confirmed');

  const decryptedWallet = await getPrivateKeyFromWallet(walletAddress);
  console.log("decryptedWallet",decryptedWallet);
  

      // 🔑 Create keypair
      const keypair = Keypair.fromSecretKey(Uint8Array.from(decryptedWallet.decrypted));

// 🔑 Create wallet ONCE
const wallet = Keypair.fromSecretKey(
  Uint8Array.from(decryptedWallet.decrypted)
);
    const raydium = await Raydium.load({
      owner: wallet,
      connection,
      cluster: "mainnet-beta",
      disableFeatureCheck: true,
      disableLoadToken: true,
      blockhashCommitment: "finalized",
    });

    console.log("🔥 Swap Start:", inputMintAddress, "→", outputMintAddress);

    // ------------------------------
    // 1️⃣ GET PRICE FOR USD → TOKEN
    // ------------------------------
    const res = await axios.get(`https://api.dexscreener.io/latest/dex/tokens/${inputMintAddress}`);
    const pair = res.data.pairs?.[0];
    if (!pair) throw new Error("Token not found on DexScreener");

    const priceUsd = Number(pair.priceUsd);

    // ------------------------------
    // 2️⃣ FETCH POOL INFO
    // ------------------------------
    const pools = await raydium.api.fetchPoolById({ ids: poolId });
    const poolInfo = pools[0];

    // ------------------------------
    // 3️⃣ DECIDE WHICH DECIMALS TO APPLY
    // ------------------------------
  

    const inputMint =
    poolInfo.mintA.address === inputMintAddress ? poolInfo.mintA : poolInfo.mintB;

    const outputMint =
    poolInfo.mintA.address === inputMintAddress ? poolInfo.mintB : poolInfo.mintA;



  const inputDecimals =
  poolInfo.mintA.address === inputMintAddress ? mintAdecimals : mintBdecimals;

const outputDecimals =
  outputMint.address === poolInfo.mintA.address ? mintAdecimals : mintBdecimals;

console.log("Using Decimals:", inputDecimals);
console.log("Output Decimals:", outputDecimals);
    // ------------------------------
    // 4️⃣ USD → TOKEN LAMPORTS
    // ------------------------------
    const tokenUnits = amount / priceUsd;
    const lamports = Math.floor(tokenUnits * 10 ** inputDecimals);

    console.log("💰 Token Units:", tokenUnits);
    console.log("💰 Lamports:", lamports);

    const inputAmount = new BN(lamports);

    // ------------------------------
    // 4.5️⃣ CHECK BALANCE
    // ------------------------------
    try {
      const { getAccount } = await import('@solana/spl-token');
      const { getAssociatedTokenAddress } = await import('@solana/spl-token');
      
      const inputMintPubkey = new PublicKey(inputMintAddress);
      const inputTokenAccount = await getAssociatedTokenAddress(inputMintPubkey, wallet.publicKey);
      
      try {
        const accountInfo = await getAccount(connection, inputTokenAccount);
        const balance = new BN(accountInfo.amount.toString());
        const balanceHuman = balance.div(new BN(10).pow(new BN(inputDecimals))).toString();
        
        console.log(`💼 Current input token balance: ${balanceHuman}`);
        
        if (balance.lt(inputAmount)) {
          const requiredHuman = inputAmount.div(new BN(10).pow(new BN(inputDecimals))).toString();
          // throw new Error(`Insufficient balance. Required: ${requiredHuman}, Available: ${balanceHuman}`);
        }
      } catch (accountError) {
        if (accountError.message.includes('Insufficient balance')) {
          throw accountError;
        }
        // throw new Error(`No input tokens found in wallet`);
      }
    } catch (balanceError) {
      console.error("❌ Balance check failed:", balanceError.message);
      // throw balanceError;
    }

    // ------------------------------
    // 5️⃣ AUTO INPUT / OUTPUT
    // ------------------------------


 

    const baseIn = inputMint.address === poolInfo.mintA.address;

    console.log("Input Mint:", inputMint.address);
    console.log("Output Mint:", outputMint.address);

    // ------------------------------
    // 6️⃣ RPC POOL INFO
    // ------------------------------
    const rpcData = await raydium.cpmm.getRpcPoolInfo(poolInfo.id, true);

    const isCreatorFeeOnInput =
      rpcData.feeOn === FeeOn.BothToken || rpcData.feeOn === FeeOn.OnlyTokenB;

    // ------------------------------
    // 7️⃣ SIMULATE SWAP
    // ------------------------------
    const swapResult = CurveCalculator.swapBaseInput(
      inputAmount,
      baseIn ? rpcData.baseReserve : rpcData.quoteReserve,
      baseIn ? rpcData.quoteReserve : rpcData.baseReserve,
      rpcData.configInfo.tradeFeeRate,
      rpcData.configInfo.creatorFeeRate,
      rpcData.configInfo.protocolFeeRate,
      rpcData.configInfo.fundFeeRate,
      isCreatorFeeOnInput
    );

    console.log("SwapResult Keys:", Object.keys(swapResult));

    // ------------------------------
    // 8️⃣ BUILD + SEND TX
    // ------------------------------
    const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash();

    const { execute } = await raydium.cpmm.swap({
      poolInfo,
      inputAmount,
      swapResult,
      slippage,
      baseIn,
      owner: wallet.publicKey,
    });

    const { txId } = await execute({
      sendAndConfirm: true,
      preflightCommitment: "processed",
      blockhash,
      lastValidBlockHeight,
    });

    console.log("🚀 Swap TX:", txId);

    // Verify transaction succeeded before saving to database
    if (!txId) {
      throw new Error("Transaction failed - no transaction ID returned");
    }

    // Wait for confirmation and check success
    console.log("⏳ Verifying transaction success...");
    const confirmation = await connection.confirmTransaction(txId, 'confirmed');
    
    if (confirmation.value.err !== null) {
      console.log(`❌ Transaction failed on-chain:`, JSON.stringify(confirmation.value.err));
      throw new Error(`Transaction failed: ${JSON.stringify(confirmation.value.err)}`);
    }

    console.log("✅ Transaction confirmed and successful!");

    // ------------------------------
    // 9️⃣ SAVE TO DB 💾🔥 (only if transaction succeeded)
    // ------------------------------
    let swapDoc;
    try {
      swapDoc = await SwappedData.create({
        poolId,
        inputMintAddress,
        outputMintAddress,
        amount,
        slippage,
        pooltype,
        mintASymbol,
        mintBSymbol,
        status,
        transactionId: txId,
        swapType: swapType,
        amountIn: tokenUnits,
        amountOutMin: swapResult.outputAmount
        ? Number(swapResult.outputAmount.toString()) / (10 ** outputDecimals)
        : null,
        observationId: poolInfo.observationId,
        remainingAccounts: poolInfo.remainingAccounts || [],
        ownerInfo: {
          owner: wallet.publicKey.toBase58(),
        },
        txVersion: TxVersion.V0,
      });

      console.log("💾 Saved Swap:", swapDoc._id);
    } catch (dbError) {
      console.error("⚠️  Error saving to database:", dbError.message);
      // Transaction succeeded but DB save failed - still return txId
    }

    return { txId, savedId: swapDoc?._id };

  } catch (err) {
    console.log("❌ Swap Error:", err.message);
    throw err;
  }
}
