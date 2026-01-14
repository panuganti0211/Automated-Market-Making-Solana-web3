import {
  Connection,
  PublicKey,
  Keypair,
  sendAndConfirmTransaction,
  ComputeBudgetProgram,
  Transaction,
  SystemProgram,
  TransactionInstruction,
} from "@solana/web3.js";
import base58 from "base-58";
import { Wallet } from "@project-serum/anchor";
import pkg from "@raydium-io/raydium-sdk-v2";

const {
  Raydium,
  CREATE_CPMM_POOL_PROGRAM,
  makeSwapCpmmBaseInInstruction,
  getPdaObservationId,
  TOKEN_PROGRAM_ID,
} = pkg;

import { 
  NATIVE_MINT, 
  getAssociatedTokenAddress, 
  createAssociatedTokenAccountInstruction,
  getAccount,
  TOKEN_PROGRAM_ID as SPL_TOKEN_PROGRAM_ID,
} from "@solana/spl-token";
import BN from "bn.js";
import axios from "axios";
import SwappedData from "../models/SwappedData.js";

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

// const WALLET_PRIVATE_KEY =process.env.PRIVATE_KEY;

class BundleRaydiumSwapcpmm {
  constructor(RPC_URL = `https://mainnet.helius-rpc.com/?api-key=${process.env.HELIUS_KEY}`, WALLET_PRIVATE_KEY = null) {
    this.RPC_URL = RPC_URL;
    this.connection = new Connection(RPC_URL, { commitment: "finalized" });
    this.cluster = "mainnet";
    
    // If wallet key provided, initialize wallet, otherwise it will be set later
    if (WALLET_PRIVATE_KEY) {
      this.wallet = new Wallet(Keypair.fromSecretKey(base58.decode(WALLET_PRIVATE_KEY)));
    } else {
      this.wallet = null;
    }

    // ✅ Only include the mainnet CPMM program
    this.VALID_PROGRAM_ID = new Set([CREATE_CPMM_POOL_PROGRAM.toBase58()]);

    this.isValidCpmm = (id) => this.VALID_PROGRAM_ID.has(id);
    this.raydium = null;
  }

  async initSdk() {
    if (this.raydium) return;
    // this.raydium = await Raydium.load({
    //   wallet: this.wallet,
    //   connection: this.connection,
    //   cluster: this.cluster,
    //   disableFeatureCheck: true,
    //   blockhashCommitment: "finalized",
    //   disableLoadToken: true,
    // });
    this.raydium = await Raydium.load({
      owner: this.wallet.payer,
      connection: this.connection,
      cluster: "mainnet",
      disableFeatureCheck: true,
      disableLoadToken: true,
      blockhashCommitment: "finalized",
    });
    
    console.log("✅ Raydium SDK initialized!");
  }

  async calculateAmountOut(poolId, inputAmount, inputMint) {
    await this.initSdk();

    const data = await this.raydium.api.fetchPoolById({ ids: poolId });
    const poolInfo = data[0];
    if (!this.isValidCpmm(poolInfo.programId)) throw new Error("Not CPMM pool");

    const rpcData = await this.raydium.cpmm.getRpcPoolInfo(poolInfo.id, true);
    const poolKeys = await this.raydium.cpmm.getCpmmPoolKeys(poolInfo.id);

    const baseIn = inputMint === poolInfo.mintA.address;
    const tokenDecimals =
      poolKeys.mintA.address === inputMint
        ? poolKeys.mintA.decimals
        : poolKeys.mintB.decimals;

    const tokenout =
      poolKeys.mintA.address === inputMint
        ? poolKeys.mintB.address
        : poolKeys.mintA.address;

    const input_Amount = new BN(inputAmount * 10 ** tokenDecimals);
    
    // CPMM swap calculation using constant product formula: x * y = k
    // Formula: dy = (y * dx * (1 - fee)) / (x + dx * (1 - fee))
    // Ensure reserves are BN objects
    const inputReserve = rpcData.baseReserve instanceof BN
      ? (baseIn ? rpcData.baseReserve : rpcData.quoteReserve)
      : new BN(baseIn ? rpcData.baseReserve.toString() : rpcData.quoteReserve.toString());
    const outputReserve = rpcData.quoteReserve instanceof BN
      ? (baseIn ? rpcData.quoteReserve : rpcData.baseReserve)
      : new BN(baseIn ? rpcData.quoteReserve.toString() : rpcData.baseReserve.toString());
    
    // Fee rate is typically stored as a scaled integer (e.g., 25 = 0.25% = 0.0025)
    // or as a decimal number. Handle both cases.
    let feeRateBN;
    if (rpcData.configInfo.tradeFeeRate instanceof BN) {
      feeRateBN = rpcData.configInfo.tradeFeeRate;
    } else {
      // Assume fee rate is in basis points (e.g., 25 = 0.25% = 0.0025) or as decimal (e.g., 0.0025)
      const feeRateNum = typeof rpcData.configInfo.tradeFeeRate === 'number' 
        ? rpcData.configInfo.tradeFeeRate 
        : parseFloat(rpcData.configInfo.tradeFeeRate.toString());
      // If fee rate is > 1, assume it's in basis points, otherwise assume it's a decimal
      const feeDecimal = feeRateNum > 1 ? feeRateNum / 10000 : feeRateNum;
      feeRateBN = new BN(Math.floor(feeDecimal * 1e6));
    }
    
    // Calculate fee-adjusted input amount: input * (1 - fee)
    // Using 1e6 as the scale factor for precision
    const oneMillion = new BN(1e6);
    const feeAdjustedInput = input_Amount.mul(oneMillion.sub(feeRateBN)).div(oneMillion);
    
    // Calculate output amount: (outputReserve * feeAdjustedInput) / (inputReserve + feeAdjustedInput)
    const numerator = outputReserve.mul(feeAdjustedInput);
    const denominator = inputReserve.add(feeAdjustedInput);
    const destinationAmountSwapped = numerator.div(denominator);
    
    const swapResult = {
      destinationAmountSwapped: destinationAmountSwapped
    };

    return { poolInfo, poolKeys, baseIn, input_Amount, swapResult, tokenout };
  }

  async makeSwapInstruction(poolId, inputAmount, inputMint, slippage) {
    const { poolInfo, poolKeys, baseIn, input_Amount, swapResult, tokenout } =
      await this.calculateAmountOut(poolId, inputAmount, inputMint);

    const [mintA, mintB] = [
      new PublicKey(poolInfo.mintA.address),
      new PublicKey(poolInfo.mintB.address),
    ];

    swapResult.destinationAmountSwapped = swapResult.destinationAmountSwapped
      .mul(new BN((1 - slippage) * 10000))
      .div(new BN(10000));

    let tokenInAccount, tokenOutAccount;
    if (inputMint.toString() === NATIVE_MINT.toString()) {
      tokenInAccount = await getAssociatedTokenAddress(NATIVE_MINT, this.wallet.payer.publicKey );
      tokenOutAccount = await getAssociatedTokenAddress(new PublicKey(tokenout), this.wallet.payer.publicKey );
      
      try {
        await getAccount(this.connection, tokenOutAccount);
      } catch {
        const createAta = createAssociatedTokenAccountInstruction(
          this.wallet.payer.publicKey ,
          tokenOutAccount,
          this.wallet.payer.publicKey ,
          new PublicKey(tokenout)
        );
        await sendAndConfirmTransaction(this.connection, new Transaction().add(createAta), [this.wallet.payer], {
          skipPreflight: true,
          preflightCommitment: "confirmed",
        });
      }
    } else {
      tokenInAccount = await getAssociatedTokenAddress(new PublicKey(inputMint),this.wallet.payer.publicKey);
      tokenOutAccount = await getAssociatedTokenAddress(NATIVE_MINT,this.wallet.payer.publicKey);
      
      try {
        await getAccount(this.connection, tokenInAccount);
      } catch {
        const createAta = createAssociatedTokenAccountInstruction(
          this.wallet.payer.publicKey,
          tokenInAccount,
          this.wallet.payer.publicKey,
          new PublicKey(inputMint)
        );
        await sendAndConfirmTransaction(this.connection, new Transaction().add(createAta), [this.wallet.payer], {
          skipPreflight: true,
          preflightCommitment: "confirmed",
        });
      }
    }

    const ix = makeSwapCpmmBaseInInstruction(
      new PublicKey(poolInfo.programId),
      this.wallet.payer.publicKey,
      new PublicKey(poolKeys.authority),
      new PublicKey(poolKeys.config.id),
      new PublicKey(poolInfo.id),
      tokenInAccount,
      tokenOutAccount,
      new PublicKey(poolKeys.vault[baseIn ? "A" : "B"]),
      new PublicKey(poolKeys.vault[baseIn ? "B" : "A"]),
      new PublicKey(poolInfo[baseIn ? "mintA" : "mintB"].programId ?? 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA'),
      new PublicKey(poolInfo[baseIn ? "mintB" : "mintA"].programId ?? 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA'),
      baseIn ? mintA : mintB,
      baseIn ? mintB : mintA,
      getPdaObservationId(new PublicKey(poolInfo.programId), new PublicKey(poolInfo.id)).publicKey,
      input_Amount,
      swapResult.destinationAmountSwapped
    );

    return ix;
  }




  async wrapSol(amountInLamports) {
    const connectionn = new Connection(
      `https://mainnet.helius-rpc.com/?api-key=${process.env.HELIUS_KEY}`,
      "confirmed"
    );
    const wsol = await getAssociatedTokenAddress(NATIVE_MINT, this.wallet.payer.publicKey);
    
    try {
      await getAccount(connectionn, wsol);
    } catch {
      const createAta = createAssociatedTokenAccountInstruction(
        this.wallet.payer.publicKey,
        wsol,
        this.wallet.payer.publicKey,
        NATIVE_MINT
      );
      await sendAndConfirmTransaction(connectionn, new Transaction().add(createAta), [this.wallet.payer], {
        skipPreflight: true,
        preflightCommitment: "confirmed",
      });
    }

    const wrapTxn = new Transaction({ feePayer: this.wallet.payer.publicKey })
      .add(SystemProgram.transfer({
        fromPubkey:this.wallet.payer.publicKey,
        toPubkey: wsol,
        lamports: amountInLamports,
      }))
      .add(new TransactionInstruction({
        programId: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',
        keys: [
          { pubkey: wsol, isSigner: false, isWritable: true },
          { pubkey: NATIVE_MINT, isSigner: false, isWritable: false },
        ],
        data: Buffer.from([17, 0, 0, 0]),
      }));

    await sendAndConfirmTransaction(connectionn, wrapTxn, [this.wallet.payer], {
      skipPreflight: true,
      preflightCommitment: "confirmed",
    });
  }



  async executeBundleSwap({
    poolId,
    inputMintAddress,          // e.g. wSOL
    outputMintAddress,          // e.g. XYZ
    buyAmount,          // amount per swap in dollars
    sellAmount,          // amount per swap in dollars
    slippage,
    mintASymbol,
    mintBSymbol,
    pooltype,
    mintAdecimals,
    mintBdecimals,
    status,
    buyCount,
    sellCount,
    swapType,
    walletAddress
  }) {



    const tokenA=inputMintAddress;
    const tokenB=outputMintAddress;


    const RPC_URL = `https://mainnet.helius-rpc.com/?api-key=${process.env.HELIUS_KEY}`;


    // If RPC_URL is provided, update connection
    if (RPC_URL && RPC_URL !== this.RPC_URL) {
      this.RPC_URL = RPC_URL;
      this.connection = new Connection(RPC_URL, { commitment: "finalized" });
      this.raydium = null; // Force reinitialization
      console.log(`🔄 RPC updated to: ${RPC_URL.substring(0, 50)}...`);
    }
    
    // If privateKey is provided, initialize/update the wallet
    const connection = new Connection(RPC_URL, 'confirmed');

    const decryptedWallet = await getPrivateKeyFromWallet(walletAddress);
    console.log("decryptedWallet",decryptedWallet);
      
  // 🔑 Create wallet ONCE
  const wallet = Keypair.fromSecretKey(
    Uint8Array.from(decryptedWallet.decrypted)
  );

    const keypair = Keypair.fromSecretKey(Uint8Array.from(decryptedWallet.decrypted));
    this.wallet = new Wallet(keypair);
    this.raydium = null;
    await this.initSdk();
    
  
    // const sellCount = 10 - buyCount; 
    
    console.log("poolId", poolId);
    console.log("tokenA", tokenA);
    console.log("tokenB", tokenB);
    console.log("buyAmount", buyAmount);
    console.log("sellAmount", sellAmount);
    console.log("buyCount", buyCount);
    console.log("sellCount", sellCount, "(10 - buyCount)");
    console.log("slippage", slippage);

    // Fetch price from dexscreener to convert USD to token amount for tokenA
    const url = `https://api.dexscreener.io/latest/dex/tokens/${tokenA}`;
    const res = await axios.get(url);
    const data = res.data.pairs?.[0];
    
    if (!data) throw new Error(`Token A (${tokenA}) not found on dexscreener`);
  
    const priceUsd = Number(data.priceUsd);
    const tokenAamount = sellAmount / priceUsd;
    console.log(`💰 Token A Price: $${priceUsd}, Tokens per swap: ${tokenAamount}`);

    // Fetch price from dexscreener to convert USD to token amount for tokenB
    const url2 = `https://api.dexscreener.io/latest/dex/tokens/${tokenB}`;
    const res2 = await axios.get(url2);
    const data2 = res2.data.pairs?.[0];
    if (!data2) throw new Error(`Token B (${tokenB}) not found on dexscreener`);
  
    const priceUsd2 = Number(data2.priceUsd);
    const tokenBamount = buyAmount / priceUsd2;
    console.log(`💰 Token B Price: $${priceUsd2}, Tokens per swap: ${tokenBamount}`);

    // Fetch pool info to get mint symbols
    const poolData = await this.raydium.api.fetchPoolById({ ids: poolId });
    const poolInfo = poolData[0];
    // const mintASymbol = poolInfo.mintA.symbol || "Unknown";
    // const mintBSymbol = poolInfo.mintB.symbol || "Unknown";

    // Handle SOL wrapping if tokenB is SOL (for buy operations - we input tokenB to buy tokenA)
    // if (tokenB.toString() === NATIVE_MINT.toString()) {
    //   const totalWrap = Math.ceil(tokenBamount * buyCount * 1e9); // Convert to lamports
    //   console.log(`💰 Wrapping ${totalWrap / 1e9} SOL to wSOL for ${buyCount} buys...`);
    //   await this.wrapSol(totalWrap);
    // }
  
    const modifyComputeUnits = ComputeBudgetProgram.setComputeUnitLimit({ units: 1_000_000 });
    const priorityFee = ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 5_000 });
  
    const txn = new Transaction({ feePayer:this.wallet.payer.publicKey})
      .add(modifyComputeUnits)
      .add(priorityFee);
  
    // 🔵 BUY INSTRUCTIONS - To BUY tokenA, we INPUT tokenB (SOL)
    for (let i = 0; i < buyCount; i++) {
      const ix = await this.makeSwapInstruction(
        poolId,
        tokenBamount,  // Use tokenB amount (SOL)
        tokenB,        // Input tokenB (SOL) to buy tokenA
        slippage
      );
      txn.add(ix);
    }
  
    // 🔴 SELL INSTRUCTIONS - To SELL tokenA, we INPUT tokenA
    for (let i = 0; i < sellCount; i++) {
      const ix = await this.makeSwapInstruction(
        poolId,
        tokenAamount,  // Use tokenA amount (meme token)
        tokenA,        // Input tokenA (meme token) to sell for tokenB (SOL)
        slippage
      );
      txn.add(ix);
    }
  
    const { blockhash } = await this.connection.getLatestBlockhash();
    txn.recentBlockhash = blockhash;

    console.log("txn",txn);
    console.log("blockhash",blockhash);
    console.log("recentBlockhash",txn.recentBlockhash);
    console.log("feePayer",txn.feePayer);
    // console.log("computeUnits",txn.computeUnits);
    // console.log("priorityFee",txn.priorityFee);
    // console.log("modifyComputeUnits",modifyComputeUnits);
    // console.log("priorityFee",priorityFee);


  
    console.log(`⏳ Sending ${buyCount} buys & ${sellCount} sells in one bundle...`);
    
    let txid;
    let transactionStatus = 'failed';
    
    try {
      txid = await sendAndConfirmTransaction(this.connection, txn, [this.wallet.payer], {
        skipPreflight: true,
        preflightCommitment: "confirmed",
      });
      transactionStatus = 'success';
      console.log(`✅ Bundle Buy + Sell completed!`);
      console.log(`🔗 https://solscan.io/tx/${txid}`);
    } catch (error) {
      console.error(`❌ Transaction failed:`);
      console.error('Error details:', error);
      
      // Extract detailed error information
      if (error.logs) {
        console.error('Transaction logs:', error.logs);
      }
      if (error.err) {
        console.error('Transaction error:', JSON.stringify(error.err, null, 2));
      }
      
      // Create a meaningful error message
      let errorMessage = 'Transaction failed';
      if (error.message) {
        errorMessage = error.message;
      } else if (error.err) {
        errorMessage = JSON.stringify(error.err);
      } else if (typeof error === 'string') {
        errorMessage = error;
      }
      
      console.error(`Error message: ${errorMessage}`);
      transactionStatus = 'failed';
      throw new Error(errorMessage);
    } finally {
      // Save bundle swap as ONE document ONLY if transaction was successful
      if (txid) {
        console.log(`💾 Saving bundle swap to database...`);
        
        try {
          const bundleSwapRecord = new SwappedData({
            poolId: poolId,
            inputMintAddress: tokenA.toString(), // Primary input mint (for buys)
            outputMintAddress: tokenB.toString(), // Primary output mint (for buys)
            // amount: amount, // Amount per swap in USD
            buyAmount: buyAmount,
            sellAmount: sellAmount,
            slippage: slippage,
            pooltype,
            mintASymbol: mintASymbol,
            mintBSymbol: mintBSymbol,
            status: status,
            buyCount: buyCount,
            sellCount: sellCount,
            swapType: swapType,
            transactionId: txid,
            amountIn: tokenAamount , // Total token A used for buys
            amountOutMin: tokenBamount, // Total token B used for sells
            observationId: '',
            remainingAccounts: [],
            ownerInfo: {
              wallet: this.wallet.payer.publicKey.toString(),
              totalSwaps: buyCount + sellCount,
              tokenAAmount: tokenAamount,
              tokenBAmount: tokenBamount,
              priceUsdTokenA: priceUsd,
              priceUsdTokenB: priceUsd2,
            },
            txVersion: 'legacy',
          });
          
          await bundleSwapRecord.save();
          
          console.log(`✅ Successfully saved bundle swap to database (${buyCount} buys + ${sellCount} sells)`);
        } catch (dbError) {
          console.error(`❌ Error saving to database: ${dbError.message}`);
          // Don't throw, as the transaction itself may have been successful
        }
      } else {
        console.log(`⏭️  Skipping database save - no transaction ID (transaction failed)`);
      }
    }
  
    return txid;
  }
  



}





export default BundleRaydiumSwapcpmm;
