
import poolWalletModel from "../models/poolWalletModel.js";
import axios from "axios";
import {
  Connection,
  Keypair,
  PublicKey,
  VersionedTransaction,
  SystemProgram,
  Transaction,
  TransactionInstruction,
  sendAndConfirmTransaction,
  ComputeBudgetProgram,
} from "@solana/web3.js";
import {
  getAssociatedTokenAddress,
  createAssociatedTokenAccountInstruction,
  getAccount,
  NATIVE_MINT,
  createCloseAccountInstruction,
} from "@solana/spl-token";
import base58 from "bs58";
import WalletTransferModel from "../models/WalletTransferModel.js";
import { Wallet } from "@project-serum/anchor";
import SwapModel from "../models/SwapModel.js";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import pkg from "@raydium-io/raydium-sdk-v2";
import BN from "bn.js";
// Lazy import to avoid circular dependency
let BotController = null;
const getBotController = async () => {
    if (!BotController) {
        const module = await import("./BotController.js");
        BotController = module.default;
    }
    return BotController;
};
import WalletBalanceSnapshotModel from "../models/WalletBalanceSnapshotModel.js";
import { getEncryptionKeyFromSecretsManager } from "../utils/awsSecretsManager.js";
import { getEncryptedWallet,getPrivateKeyFromWallet } from "../utils/awsS3.js";
import { decryptPrivateKey } from "../utils/encryption.js";


const {
  Raydium,
  CREATE_CPMM_POOL_PROGRAM,
  makeSwapCpmmBaseInInstruction,
  getPdaObservationId,
} = pkg;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const RPC_URL =
  `https://mainnet.helius-rpc.com/?api-key=${process.env.HELIUS_KEY}`;
const SOL_TOKEN = "So11111111111111111111111111111111111111112";
const JUPITER_API_BASE = "https://lite-api.jup.ag/swap/v1";

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}



export class WalletSoltoPairController {
  constructor() {
    this.distributeSolToOnePair = this.distributeSolToOnePair.bind(this);
    this.distributeSolToPairs = this.distributeSolToPairs.bind(this);
        this.rebalanceWalletsScript = this.rebalanceWalletsScript.bind(this);

  }

  // Helper method to log swap confirmations
  logSwapConfirmation(walletId, swapType, direction, swapResult, inputAmount, error = null) {
    if (error || (swapResult && swapResult.status === "failed")) {
      // ❌ FAILURE LOG
      console.log(`\n❌ ========== SWAP FAILURE CONFIRMATION ==========`);
      console.log(`❌ Wallet ID: ${walletId}`);
      console.log(`❌ Swap Type: ${swapType}`);
      console.log(`❌ Direction: ${direction}`);
      console.log(`❌ Input Amount: ${inputAmount}`);
      if (error) {
        console.log(`❌ Error: ${error.message || error}`);
        if (error.stack) console.log(`❌ Error Stack:`, error.stack);
      } else if (swapResult) {
        console.log(`❌ Error: ${swapResult.error || 'Unknown error'}`);
      }
      console.log(`❌ Status: FAILED`);
      console.log(`❌ ================================================\n`);
    } else if (swapResult && (swapResult.status === "success" || swapResult.signature || swapResult.txId)) {
      // ✅ SUCCESS LOG
      const signature = swapResult.signature || swapResult.txId || 'N/A';
      const amountOut = swapResult.amountOut || swapResult.destinationAmountSwapped || 'N/A';
      
      console.log(`\n✅ ========== SWAP SUCCESS CONFIRMATION ==========`);
      console.log(`✅ Wallet ID: ${walletId}`);
      console.log(`✅ Swap Type: ${swapType}`);
      console.log(`✅ Direction: ${direction}`);
      console.log(`✅ Input Amount: ${inputAmount}`);
      console.log(`✅ Output Amount: ${amountOut}`);
      console.log(`✅ Transaction Signature: ${signature}`);
      if (signature !== 'N/A') {
        console.log(`✅ Transaction Link: https://solscan.io/tx/${signature}`);
      }
      console.log(`✅ Status: SUCCESS`);
      console.log(`✅ ================================================\n`);
    } else {
      // ⚠️ WARNING LOG
      console.log(`\n⚠️  ========== SWAP WARNING ==========`);
      console.log(`⚠️  Wallet ID: ${walletId}`);
      console.log(`⚠️  Swap Type: ${swapType}`);
      console.log(`⚠️  Direction: ${direction}`);
      console.log(`⚠️  Status: ${swapResult?.status || 'unknown'}`);
      console.log(`⚠️  Result:`, swapResult);
      console.log(`⚠️  =================================\n`);
    }
  }

  // =======================================================
  // 🔥 AUTO TOKEN ACCOUNT CREATION
  // =======================================================
  async createTokenAccountIfMissing(connection, wallet, mintAddress) {
    try {
      const ata = await connection.getParsedTokenAccountsByOwner(
        wallet.publicKey,
        { mint: new PublicKey(mintAddress) }
      );

      if (ata?.value?.length > 0) return; // account exists

      console.log(`🟧 Creating token account for ${mintAddress}...`);

      // NOTE: Jupiter's /swap automatically creates missing ATAs
      // No manual ATA creation required
      return;
    } catch (err) {
      console.log("⚠️ ATA Error:", err.message);
      return;
    }
  }


  async swapTokens(
    amount,
    inputMint,
     outputMint,
     walletAddress,
     inputDecimals,
     outputDecimals,
     poolId,
     pooltype,
     swapString,
     botId,
     initialSol,
     finalSol,
     solPriceUSD,
     onlyOrca = false){
    
    const connection = new Connection(RPC_URL, 'confirmed');

  const decryptedWallet = await getPrivateKeyFromWallet(walletAddress);
  console.log("decryptedWallet",decryptedWallet);
  

      // 🔑 Create keypair
      const keypair = Keypair.fromSecretKey(Uint8Array.from(decryptedWallet.decrypted));

// 🔑 Create wallet ONCE
const wallet = Keypair.fromSecretKey(
  Uint8Array.from(decryptedWallet.decrypted)
);

   
   
    const amountInLamports = Math.floor(amount * Math.pow(10, inputDecimals));
    
    console.log(`\nFetching best route for ${amount} SOL → ${outputMint}...`);
    
    const quoteParams = {
      inputMint: inputMint,
      outputMint: outputMint,
      amount: amountInLamports.toString(),
      slippageBps: '1',
    };
    

    if(onlyOrca){
      quoteParams.dexes = 'Orca';
    }
    
    const quoteResponse = await axios.get(`${JUPITER_API_BASE}/quote`, { params: quoteParams });
    const quote = quoteResponse.data;
    
    console.log('\n📊 Quote received:');
    console.log('Input:', amount, 'SOL');
    console.log('Estimated output:', Number(quote.outAmount)/Math.pow(10, outputDecimals), outputMint);
    console.log('Price impact:', quote.priceImpactPct, '%');
    console.log('Route:', quote.routePlan.map(r => r.swapInfo.label).join(' → '));
    
    console.log('\n🔄 Building transaction...');
    
    const swapResponse = await axios.post(`${JUPITER_API_BASE}/swap`, {
      quoteResponse: quote,
      userPublicKey: wallet.publicKey.toString(),
      wrapAndUnwrapSol: true,
      dynamicComputeUnitLimit: true,
      dynamicSlippage: true,
      prioritizationFeeLamports: { autoMultiplier: 4 },
      asLegacyTransaction: false,
    });
    
    const swapTransactionBuf = Buffer.from(swapResponse.data.swapTransaction, 'base64');
    const transaction = VersionedTransaction.deserialize(swapTransactionBuf);
    
    transaction.sign([wallet]);
    
    console.log('📤 Sending transaction...');
    
    const signature = await connection.sendRawTransaction(transaction.serialize(), {
      skipPreflight: false,
      maxRetries: 5,
    });
    
    console.log('Transaction sent:', signature);
    console.log('🔍 Confirming...');
    
    const latestBlockhash = await connection.getLatestBlockhash();
    await connection.confirmTransaction({
      signature,
      blockhash: latestBlockhash.blockhash,
      lastValidBlockHeight: latestBlockhash.lastValidBlockHeight,
    });


                const url = `https://api.dexscreener.io/latest/dex/tokens/${outputMint}`;
        // const url = `https://pro-api.solscan.io/v2.0/token/price?address=${inputMintAddress}`;

        const res = await axios.get(url);
        const data = res.data.pairs?.[0];
        if (!data) throw new Error("Token not found");

        const priceUsd = Number(data.priceUsd);


      // 🗂️ Save to DB
      const walletTransferDoc = await WalletTransferModel.create({
        poolId,
        mintA: inputMint,
        mintAPriceUSD:solPriceUSD,
        mintB: outputMint,
        mintBPriceUSD:priceUsd,
        amountIn: amount,
        amountOut: Number(quote.outAmount)/Math.pow(10, outputDecimals),
        // slippage: '0.01',
        pooltype,
        swapString,
        botId,
        initialSol,
        finalSol,
        signature
      });

      console.log("📦 Saved:", walletTransferDoc);
    
    console.log('\n✅ Swap successful!');
    console.log('🔗 Transaction:', `https://solscan.io/tx/${signature}`);

    return{signature: signature,
      amountOut: Number(quote.outAmount)/Math.pow(10, outputDecimals),
      amountOuttoTransfer: Number(quote.outAmount),
      status: "success",
    };
  }

  // Reverse swap: Token → SOL (for selling tokens)
  async swapTokensToSol(tokenAmount, inputMint, inputDecimals, walletAddress, poolId, pooltype, swapString, botId, initialSol, finalSol, solPriceUSD) {
    const connection = new Connection(RPC_URL, 'confirmed');
   // 🔐 Load encryption password

  const decryptedWallet = await getPrivateKeyFromWallet(walletAddress);
  console.log("decryptedWallet",decryptedWallet);
  

 
// 🔑 Create wallet ONCE
const wallet = Keypair.fromSecretKey(
  Uint8Array.from(decryptedWallet.decrypted)
);
    
    
    const amountInLamports = Math.floor(tokenAmount * Math.pow(10, inputDecimals));
    
    console.log(`\n🔄 Reverse swap: ${tokenAmount} ${inputMint} → SOL...`);
    
    const quoteParams = {
      inputMint: inputMint,
      outputMint: SOL_TOKEN,
      amount: amountInLamports.toString(),
      slippageBps: '1',
    };
    
    const quoteResponse = await axios.get(`${JUPITER_API_BASE}/quote`, { params: quoteParams });
    const quote = quoteResponse.data;
    
    console.log('\n📊 Quote received:');
    console.log('Input:', tokenAmount, inputMint);
    console.log('Estimated output:', Number(quote.outAmount) / 1e9, 'SOL');
    console.log('Price impact:', quote.priceImpactPct, '%');
    
    console.log('\n🔄 Building transaction...');
    
    const swapResponse = await axios.post(`${JUPITER_API_BASE}/swap`, {
      quoteResponse: quote,
      userPublicKey: wallet.publicKey.toString(),
      wrapAndUnwrapSol: true,
      dynamicComputeUnitLimit: true,
      dynamicSlippage: true,
      prioritizationFeeLamports: { autoMultiplier: 4 },
      asLegacyTransaction: false,
    });
    
    const swapTransactionBuf = Buffer.from(swapResponse.data.swapTransaction, 'base64');
    const transaction = VersionedTransaction.deserialize(swapTransactionBuf);
    
    transaction.sign([wallet]);
    
    console.log('📤 Sending transaction...');
    
    const signature = await connection.sendRawTransaction(transaction.serialize(), {
      skipPreflight: false,
      maxRetries: 5,
    });
    
    console.log('Transaction sent:', signature);
    console.log('🔍 Confirming...');
    
    const latestBlockhash = await connection.getLatestBlockhash();
    await connection.confirmTransaction({
      signature,
      blockhash: latestBlockhash.blockhash,
      lastValidBlockHeight: latestBlockhash.lastValidBlockHeight,
    });

    const solOut = Number(quote.outAmount) / 1e9;

    // 🗂️ Save to DB
    const walletTransferDoc = await WalletTransferModel.create({
      poolId,
      mintA: inputMint,
      mintAPriceUSD: solPriceUSD, // Will be fetched from dexscreener
      mintB: SOL_TOKEN,
      mintBPriceUSD: solPriceUSD,
      amountIn: tokenAmount,
      amountOut: solOut,
      pooltype,
      swapString,
      botId,
      initialSol,
      finalSol,
      signature
    });

    console.log("📦 Saved:", walletTransferDoc);
    console.log('\n✅ Reverse swap successful!');
    console.log('🔗 Transaction:', `https://solscan.io/tx/${signature}`);

    return {
      signature: signature,
      amountOut: solOut,
      status: "success",
    };
  }

  // Transfer SOL to main wallet
  async transferSolToMainWallet(amount, fromWalletAddress, toMainWalletAddress, swapString, botId) {
    try {
      // Validate inputs
      if (!amount || amount <= 0) {
        const errorMsg = `Invalid amount: ${amount}. Amount must be greater than 0.`;
        console.error(`❌ Transfer failed: ${errorMsg}`);
        return {
          signature: null,
          amount: amount,
          status: "failed",
          error: errorMsg,
          message: errorMsg
        };
      }

      if (!fromWalletAddress) {
        const errorMsg = "Private key is required for transfer.";
        console.error(`❌ Transfer failed: ${errorMsg}`);
        return {
          signature: null,
          amount: amount,
          status: "failed",
          error: errorMsg,
          message: errorMsg
        };
      }

      if (!toMainWalletAddress) {
        const errorMsg = "Main wallet address is required for transfer.";
        console.error(`❌ Transfer failed: ${errorMsg}`);
        return {
          signature: null,
          amount: amount,
          status: "failed",
          error: errorMsg,
          message: errorMsg
        };
      }

      const connection = new Connection(RPC_URL, 'confirmed');
   
  const decryptedWallet = await getPrivateKeyFromWallet(fromWalletAddress);
  console.log("decryptedWallet",decryptedWallet);
  

      // 🔑 Create keypair
      const keypair = Keypair.fromSecretKey(Uint8Array.from(decryptedWallet.decrypted));

// 🔑 Create wallet ONCE
     const wallet = Keypair.fromSecretKey(
     Uint8Array.from(decryptedWallet.decrypted)
     );

      // Validate main wallet address
      let toPubkey;
      try {
        toPubkey = new PublicKey(toMainWalletAddress);
      } catch (pubkeyError) {
        const errorMsg = `Invalid main wallet address: ${toMainWalletAddress}. Error: ${pubkeyError.message}`;
        console.error(`❌ Transfer failed: ${errorMsg}`);
        return {
          signature: null,
          amount: amount,
          status: "failed",
          error: errorMsg,
          message: errorMsg
        };
      }

      const amountInLamports = Math.floor(amount * 1e9);
      
      if (amountInLamports <= 0) {
        const errorMsg = `Invalid amount in lamports: ${amountInLamports}. Amount too small.`;
        console.error(`❌ Transfer failed: ${errorMsg}`);
        return {
          signature: null,
          amount: amount,
          status: "failed",
          error: errorMsg,
          message: errorMsg
        };
      }

      console.log(`\n💸 Transferring ${amount} SOL to main wallet: ${toMainWalletAddress}...`);
      
      // Check balance before transfer
      try {
        const balance = await connection.getBalance(wallet.publicKey);
        const balanceInSOL = balance / 1e9;
        
        if (balance < amountInLamports) {
          const errorMsg = `Insufficient balance. Available: ${balanceInSOL.toFixed(9)} SOL, Required: ${amount} SOL`;
          console.error(`❌ Transfer failed: ${errorMsg}`);
          return {
            signature: null,
            amount: amount,
            status: "failed",
            error: errorMsg,
            message: errorMsg,
            availableBalance: balanceInSOL
          };
        }
      } catch (balanceError) {
        const errorMsg = `Failed to check balance: ${balanceError.message}`;
        console.error(`❌ Transfer failed: ${errorMsg}`);
        return {
          signature: null,
          amount: amount,
          status: "failed",
          error: errorMsg,
          message: errorMsg
        };
      }
      
      const transaction = new Transaction().add(
        SystemProgram.transfer({
          fromPubkey: wallet.publicKey,
          toPubkey: toPubkey,
          lamports: amountInLamports,
        })
      );
      
      let latestBlockhash;
      try {
        latestBlockhash = await connection.getLatestBlockhash();
      } catch (blockhashError) {
        const errorMsg = `Failed to get latest blockhash: ${blockhashError.message}`;
        console.error(`❌ Transfer failed: ${errorMsg}`);
        return {
          signature: null,
          amount: amount,
          status: "failed",
          error: errorMsg,
          message: errorMsg
        };
      }

      transaction.recentBlockhash = latestBlockhash.blockhash;
      transaction.feePayer = wallet.publicKey;
      
      transaction.sign(wallet);
      
      console.log('📤 Sending transfer transaction...');
      
      let signature;
      try {
        signature = await connection.sendRawTransaction(transaction.serialize(), {
          skipPreflight: false,
          maxRetries: 5,
        });
      } catch (sendError) {
        const errorMsg = `Failed to send transaction: ${sendError.message}`;
        console.error(`❌ Transfer failed: ${errorMsg}`);
        return {
          signature: null,
          amount: amount,
          status: "failed",
          error: errorMsg,
          message: errorMsg
        };
      }
      
      console.log('Transaction sent:', signature);
      console.log('🔍 Confirming...');
      
      try {
        await connection.confirmTransaction({
          signature,
          blockhash: latestBlockhash.blockhash,
          lastValidBlockHeight: latestBlockhash.lastValidBlockHeight,
        });
      } catch (confirmError) {
        const errorMsg = `Transaction sent but confirmation failed: ${confirmError.message}. Signature: ${signature}`;
        console.error(`❌ Transfer confirmation failed: ${errorMsg}`);
        return {
          signature: signature,
          amount: amount,
          status: "failed",
          error: errorMsg,
          message: errorMsg
        };
      }
      
      console.log('\n✅ Transfer successful!');
      console.log('🔗 Transaction:', `https://solscan.io/tx/${signature}`);
      
      return {
        signature: signature,
        amount: amount,
        status: "success",
        message: "Transfer completed successfully"
      };

    } catch (error) {
      const errorMsg = `Unexpected error during transfer: ${error.message || error}`;
      console.error(`❌ Transfer failed with unexpected error: ${errorMsg}`);
      console.error('Error stack:', error.stack);
      return {
        signature: null,
        amount: amount,
        status: "failed",
        error: errorMsg,
        message: errorMsg
      };
    }
  }

  async wrapSol(
    amountSol,
    inputMint,
    outputMint,
    walletAddress,
    inputDecimals,
    outputDecimals,
    poolId,
    pooltype,
    swapString,
    botId,
    initialSol,
    finalSol,
    solPriceUSD
  ) {

   const decryptedWallet = await getPrivateKeyFromWallet(walletAddress);
  console.log("decryptedWallet",decryptedWallet);
  

// 🔑 Create wallet ONCE
const wallet = Keypair.fromSecretKey(
  Uint8Array.from(decryptedWallet.decrypted)
);

      const keypair = Keypair.fromSecretKey(Uint8Array.from(decryptedWallet.decrypted));

    // const keypair = Keypair.fromSecretKey(base58.decode(privateKey));
    const connection = new Connection(
      `https://mainnet.helius-rpc.com/?api-key=${process.env.HELIUS_KEY}`,
      "confirmed"
    );

    const lamports = Math.floor(amountSol * Math.pow(10, inputDecimals));
    console.log("lamports",lamports);
    console.log("amountSol",amountSol);
    console.log("inputDecimals",inputDecimals);

    // WSOL ATA
    const wsolATA = await getAssociatedTokenAddress(
      NATIVE_MINT,
      keypair.publicKey
    );

    // 1️⃣ Ensure ATA exists
    try {
      await getAccount(connection, wsolATA);
    } catch {
      console.log("🟧 Creating WSOL ATA...");
      const createATAIx = createAssociatedTokenAccountInstruction(
        keypair.publicKey,
        wsolATA,
        keypair.publicKey,
        NATIVE_MINT
      );

      const tx = new Transaction().add(createATAIx);

      await sendAndConfirmTransaction(connection, tx, [keypair], {
        skipPreflight: true,
        preflightCommitment: "confirmed",
      });
    }

    // 2️⃣ Wrap SOL → WSOL
    const wrapTx = new Transaction().add(
      // Transfer SOL into the WSOL ATA
      SystemProgram.transfer({
        fromPubkey: keypair.publicKey,
        toPubkey: wsolATA,
        lamports,
      }),

      // Sync WSOL balance
      new TransactionInstruction({
        programId: new PublicKey("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"),
        keys: [{ pubkey: wsolATA, isSigner: false, isWritable: true }],
        data: Buffer.from([17]), // sync native ix
      })
    );

    const sig = await sendAndConfirmTransaction(connection, wrapTx, [keypair], {
      skipPreflight: true,
      preflightCommitment: "confirmed",
    });

    console.log(`✅ WSOL Wrap TX: https://solscan.io/tx/${sig}`);


                    const url = `https://api.dexscreener.io/latest/dex/tokens/${outputMint}`;
        // const url = `https://pro-api.solscan.io/v2.0/token/price?address=${inputMintAddress}`;

        const res = await axios.get(url);
        const data = res.data.pairs?.[0];
        if (!data) throw new Error("Token not found");

        const priceUsd = Number(data.priceUsd);

    // 3️⃣ Save DB Record
    await WalletTransferModel.create({
      poolId,
      mintA: inputMint,
      mintAPriceUSD:solPriceUSD,
      mintB: outputMint,
      mintBPriceUSD:priceUsd,
      amountIn: amountSol,
      amountOut: amountSol,
      // slippage: "0.00",
      pooltype,
      swapString,
      botId,
      initialSol,
    finalSol,
    signature:sig
    });

    return {
      status: "success",
      signature: sig,
      amountOut: amountSol,
      ata: wsolATA.toString(),
    };
  }

  async unwrapSol(
    amountSol,
    walletAddress,
    poolId,
    pooltype,
    swapString,
    botId,
    initialSol,
    finalSol,
    solPriceUSD
  ) {

      const decryptedWallet = await getPrivateKeyFromWallet(walletAddress);
  console.log("decryptedWallet",decryptedWallet);
  

// 🔑 Create wallet ONCE
const wallet = Keypair.fromSecretKey(
  Uint8Array.from(decryptedWallet.decrypted)
);

      const keypair = Keypair.fromSecretKey(Uint8Array.from(decryptedWallet.decrypted));
    // const keypair = Keypair.fromSecretKey(base58.decode(privateKey));
    const connection = new Connection(RPC_URL, "confirmed");
  
    // WSOL ATA
    const wsolATA = await getAssociatedTokenAddress(
      NATIVE_MINT,
      keypair.publicKey
    );
  
    // Convert requested SOL → lamports
    const lamportsToUnwrap = Math.floor(amountSol * 1e9);
  
    // Fetch WSOL account
    let accountInfo;
    try {
      accountInfo = await connection.getAccountInfo(wsolATA);
      if (!accountInfo) {
        throw new Error("WSOL account does not exist");
      }
    } catch (err) {
      throw new Error(`Failed to fetch WSOL account: ${err.message}`);
    }
  
    const totalLamports = accountInfo.lamports;
  
    // Rent-exempt minimum for token account
    const rentExempt =
      await connection.getMinimumBalanceForRentExemption(165);
  
    // Safety checks
    if (lamportsToUnwrap <= 0) {
      throw new Error("amountSol must be greater than 0");
    }
  
    if (lamportsToUnwrap > totalLamports - rentExempt) {
      throw new Error(
        `Insufficient WSOL. Available: ${
          (totalLamports - rentExempt) / 1e9
        } SOL`
      );
    }
  
    console.log(
      `🔄 Partial unwrap: ${amountSol} SOL from WSOL (total WSOL: ${
        totalLamports / 1e9
      } SOL)`
    );
  
    // 1️⃣ Transfer lamports OUT of WSOL ATA → wallet
    const transferIx = SystemProgram.transfer({
      fromPubkey: wsolATA,
      toPubkey: keypair.publicKey,
      lamports: lamportsToUnwrap,
    });
  
    // 2️⃣ Sync WSOL balance
    const syncIx = new TransactionInstruction({
      programId: TOKEN_PROGRAM_ID,
      keys: [{ pubkey: wsolATA, isSigner: false, isWritable: true }],
      data: Buffer.from([17]), // SyncNative
    });
  
    const tx = new Transaction().add(transferIx, syncIx);
  
    const signature = await sendAndConfirmTransaction(
      connection,
      tx,
      [keypair],
      {
        skipPreflight: true,
        commitment: "confirmed",
      }
    );
  
    console.log(`✅ Partial WSOL unwrap TX: https://solscan.io/tx/${signature}`);
  

  
    return {
      status: "success",
      operation: "partial_unwrap",
      signature,
      requestedAmount: amountSol,
      actualAmount: amountSol,
      remainingWSOL:
        (totalLamports - lamportsToUnwrap) / 1e9,
      ata: wsolATA.toString(),
    };
  }
  

 async initRaydiumSdk(connection, wallet) {
    const raydium = await Raydium.load({
      wallet: wallet,
      connection: connection,
      cluster: "mainnet-beta",
      disableFeatureCheck: true,
      blockhashCommitment: "finalized",
      disableLoadToken: true,
    });
    return raydium;
  }

  async calculateAmountOutForBundle(raydium, poolId, inputAmount, inputMint) {
    const data = await raydium.api.fetchPoolById({ ids: poolId });
    const poolInfo = data[0];
    
    const validProgramId = CREATE_CPMM_POOL_PROGRAM.toBase58();
    if (poolInfo.programId !== validProgramId) {
      throw new Error("Not CPMM pool");
    }

    const rpcData = await raydium.cpmm.getRpcPoolInfo(poolInfo.id, true);
    const poolKeys = await raydium.cpmm.getCpmmPoolKeys(poolInfo.id);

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
    
    const inputReserve = rpcData.baseReserve instanceof BN
      ? (baseIn ? rpcData.baseReserve : rpcData.quoteReserve)
      : new BN(baseIn ? rpcData.baseReserve.toString() : rpcData.quoteReserve.toString());
    const outputReserve = rpcData.quoteReserve instanceof BN
      ? (baseIn ? rpcData.quoteReserve : rpcData.baseReserve)
      : new BN(baseIn ? rpcData.quoteReserve.toString() : rpcData.baseReserve.toString());
    
    let feeRateBN;
    if (rpcData.configInfo.tradeFeeRate instanceof BN) {
      feeRateBN = rpcData.configInfo.tradeFeeRate;
    } else {
      const feeRateNum = typeof rpcData.configInfo.tradeFeeRate === 'number' 
        ? rpcData.configInfo.tradeFeeRate 
        : parseFloat(rpcData.configInfo.tradeFeeRate.toString());
      const feeDecimal = feeRateNum > 1 ? feeRateNum / 10000 : feeRateNum;
      feeRateBN = new BN(Math.floor(feeDecimal * 1e6));
    }
    
    const oneMillion = new BN(1e6);
    const feeAdjustedInput = input_Amount.mul(oneMillion.sub(feeRateBN)).div(oneMillion);
    
    const numerator = outputReserve.mul(feeAdjustedInput);
    const denominator = inputReserve.add(feeAdjustedInput);
    const destinationAmountSwapped = numerator.div(denominator);
    
    const swapResult = {
      destinationAmountSwapped: destinationAmountSwapped
    };

    return { poolInfo, poolKeys, baseIn, input_Amount, swapResult, tokenout };
  }

  async makeSwapInstructionForBundle(raydium, wallet, poolId, inputAmount, inputMint, slippage) {
    const { poolInfo, poolKeys, baseIn, input_Amount, swapResult, tokenout } =
      await this.calculateAmountOutForBundle(raydium, poolId, inputAmount, inputMint);

    const [mintA, mintB] = [
      new PublicKey(poolInfo.mintA.address),
      new PublicKey(poolInfo.mintB.address),
    ];

    swapResult.destinationAmountSwapped = swapResult.destinationAmountSwapped
      .mul(new BN((1 - slippage) * 10000))
      .div(new BN(10000));

    let tokenInAccount, tokenOutAccount;
    if (inputMint.toString() === NATIVE_MINT.toString()) {
      tokenInAccount = await getAssociatedTokenAddress(NATIVE_MINT, wallet.publicKey);
      tokenOutAccount = await getAssociatedTokenAddress(new PublicKey(tokenout), wallet.publicKey);
      
      try {
        await getAccount(raydium.connection, tokenOutAccount);
      } catch {
        const createAta = createAssociatedTokenAccountInstruction(
          wallet.publicKey,
          tokenOutAccount,
          wallet.publicKey,
          new PublicKey(tokenout)
        );
        await sendAndConfirmTransaction(raydium.connection, new Transaction().add(createAta), [wallet.payer], {
          skipPreflight: true,
          preflightCommitment: "confirmed",
        });
      }
    } else {
      tokenInAccount = await getAssociatedTokenAddress(new PublicKey(inputMint), wallet.publicKey);
      tokenOutAccount = await getAssociatedTokenAddress(NATIVE_MINT, wallet.publicKey);
      
      try {
        await getAccount(raydium.connection, tokenInAccount);
      } catch {
        const createAta = createAssociatedTokenAccountInstruction(
          wallet.publicKey,
          tokenInAccount,
          wallet.publicKey,
          new PublicKey(inputMint)
        );
        await sendAndConfirmTransaction(raydium.connection, new Transaction().add(createAta), [wallet.payer], {
          skipPreflight: true,
          preflightCommitment: "confirmed",
        });
      }
    }

    const ix = makeSwapCpmmBaseInInstruction(
      new PublicKey(poolInfo.programId),
      wallet.publicKey,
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

  async executeBundleSwapForRebalance(
    inputAmount,
    inputMintAddress,
    outputMintAddress,
    walletAddress,
    mintAdecimals,
    mintBdecimals,
    poolId,
    pooltype,
    walletId,
    botId,
    solBalance,
    finalSol,
    solPriceUSD,
    slippage,
  ) {
    const connection = new Connection(RPC_URL, "confirmed");
    // 🔐 Load encryption password
  const decryptedWallet = await getPrivateKeyFromWallet(walletAddress);
  console.log("decryptedWallet",decryptedWallet);
  

// 🔑 Create wallet ONCE
const wallet = Keypair.fromSecretKey(
  Uint8Array.from(decryptedWallet.decrypted)
);

      const keypair = Keypair.fromSecretKey(Uint8Array.from(decryptedWallet.decrypted));


    const raydium = await this.initRaydiumSdk(connection, wallet);

    // Calculate actual output amount using Raydium
    const { swapResult: calculatedSwapResult, tokenout } = await this.calculateAmountOutForBundle(
      raydium,
      poolId,
      inputAmount,
      inputMintAddress
    );

    // Get output decimals - determine which mint is output
    const poolData = await raydium.api.fetchPoolById({ ids: poolId });
    const poolInfo = poolData[0];
    const outputDecimals = tokenout === poolInfo.mintA.address
      ? (poolInfo.mintA.decimals || mintAdecimals)
      : (poolInfo.mintB.decimals || mintBdecimals);

    const actualOutputAmount = Number(calculatedSwapResult.destinationAmountSwapped.toString()) / Math.pow(10, outputDecimals);

    const modifyComputeUnits = ComputeBudgetProgram.setComputeUnitLimit({ units: 1_000_000 });
    const priorityFee = ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 5_000 });

    const txn = new Transaction({ feePayer: wallet.publicKey })
      .add(modifyComputeUnits)
      .add(priorityFee);

    // Create swap instruction
    const ix = await this.makeSwapInstructionForBundle(
      raydium,
      wallet,
      poolId,
      inputAmount,
      inputMintAddress,
      slippage || 0.01
    );
    txn.add(ix);

    const { blockhash } = await connection.getLatestBlockhash();
    txn.recentBlockhash = blockhash;

    console.log(`⏳ Sending bundle swap transaction...`);
    console.log(`📊 Input: ${inputAmount} ${inputMintAddress === SOL_TOKEN ? 'SOL' : 'tokens'}`);
    console.log(`📊 Expected Output: ${actualOutputAmount} ${outputMintAddress === SOL_TOKEN ? 'SOL' : 'tokens'}`);

    let txid;
    try {
      txid = await sendAndConfirmTransaction(connection, txn, [keypair], {
        skipPreflight: true,
        preflightCommitment: "confirmed",
      });
      console.log(`✅ Bundle swap completed!`);
      console.log(`🔗 https://solscan.io/tx/${txid}`);

      // Get output token price
      const outputPriceUrl = `https://api.dexscreener.io/latest/dex/tokens/${outputMintAddress}`;
      const outputPriceRes = await axios.get(outputPriceUrl);
      const outputPriceData = outputPriceRes.data.pairs?.[0];
      const outputPriceUSD = outputPriceData ? Number(outputPriceData.priceUsd) : solPriceUSD;

      // Save to DB
      await WalletTransferModel.create({
        poolId,
        mintA: inputMintAddress,
        mintAPriceUSD: solPriceUSD,
        mintB: outputMintAddress,
        mintBPriceUSD: outputPriceUSD,
        amountIn: inputAmount,
        amountOut: actualOutputAmount,
        pooltype,
        swapString: walletId,
        botId,
        initialSol: solBalance,
        finalSol: finalSol,
        signature: txid
      });

      return {
        status: "success",
        signature: txid,
        amountOut: actualOutputAmount,
      };
    } catch (error) {
      console.error(`❌ Bundle swap transaction failed:`, error);
      throw error;
    }
  }

  async ensureTokenAccount(connection, wallet, mint) {
    const mintPk = new PublicKey(mint);
  
    // Check if exists
    const ata = await connection.getParsedTokenAccountsByOwner(
      wallet.publicKey,
      { mint: mintPk }
    );
  
    if (ata.value.length > 0) return ata.value[0].pubkey.toString();
  
    console.log(`🟧 Creating ATA for ${mint}...`);
  
    // Build ATA instruction using Jupiter’s helper endpoint
    const ataIxRes = await axios.post("https://api.jup.ag/associated-token-account", {
      mint,
      owner: wallet.publicKey.toString(),
    });
  
    const { transaction } = ataIxRes.data;
  
    const txBuf = Buffer.from(transaction, "base64");
    const versioned = VersionedTransaction.deserialize(txBuf);
  
    versioned.sign([wallet]);
  
    const sig = await connection.sendRawTransaction(versioned.serialize());
    await connection.confirmTransaction(sig);
  
    console.log(`✅ ATA created → https://solscan.io/tx/${sig}`);
  }
  


  async distributeSolToPairs(req, res) {
    try {
      let { walletAddresss, walletIds } = req.body;

      if (!Array.isArray(privateKeys) || !Array.isArray(walletIds)) {
        return res.status(400).json({
          success: false,
          message: "privateKeys and walletIds must be arrays",
        });
      }

      if (walletAddresss.length !== walletIds.length) {
        return res.status(400).json({
          success: false,
          message: "privateKeys and walletIds array size mismatch",
        });
      }

      const results = [];

      // Sequential batch processing
      for (let i = 0; i < walletAddresss.length; i++) {
        const connection = new Connection(
          `https://mainnet.helius-rpc.com/?api-key=${process.env.HELIUS_KEY}`,
          "confirmed"
        );
        const walletAddress = walletAddresss[i];
        const walletId = walletIds[i];

        console.log("=====================================");
        console.log(`🟩 Processing Batch #${i + 1}`);
        console.log("WalletID:", walletId);
       
        try {


          // ---------------------------------------------------------
          // 1️⃣ GET SOL BALANCE
          // ---------------------------------------------------------
          const solscanRes = await fetch(
            `https://pro-api.solscan.io/v2.0/account/portfolio?address=${walletAddress}`,
            {
              method: "get",
              headers: {
                token:process.env.SOLSCAN_APIKEY,
              },
            }
          );

          const solscanJson = await solscanRes.json();
          const solBalance = Number(solscanJson.data.native_balance.balance);

          const solToUse = solBalance * 0.9;
          const solHalf = solToUse / 2;

          console.log("💰 SOL:", solBalance);

          // ---------------------------------------------------------
          // 2️⃣ FETCH POOL INFO
          // ---------------------------------------------------------
          const poolDoc = await poolWalletModel.findOne({ walletId });
          if (!poolDoc) {
            results.push({
              walletId,
              status: "failed",
              message: "Wallet string not found",
            });
            continue;
          }

          const poolInfo = await axios.get(
            `https://api-v3.raydium.io/pools/info/ids?ids=${poolDoc.pairAddress}`
          );
          const pool = poolInfo.data.data[0];

          const poolId = pool.id;
          const pooltype = pool.pooltype[0];
          const mintA = pool.mintA.address;
          const mintB = pool.mintB.address;
          const decA = pool.mintA.decimals;
          const decB = pool.mintB.decimals;



          // ---------------------------------------------------------
          // 3️⃣ SWAP LOGIC (SOL → mintA/mintB)
          // ---------------------------------------------------------
          let swapRes = null;

          if (mintA === SOL_TOKEN || mintB === SOL_TOKEN) {
            const nonSolMint = mintA === SOL_TOKEN ? mintB : mintA;
            const nonSolDecimals = mintA === SOL_TOKEN ? decB : decA;

            // 👇 NEW — bundle logic fixed
            if (poolDoc.swapType === "bundle") {
              console.log("🟧 Bundle mode: CPMM pool → swap half + wrap half");

              // swap 50%
              const swapResA = await this.swapTokens(
                solHalf,
                SOL_TOKEN,
                nonSolMint,
                walletAddress,
                nonSolDecimals,
                poolId,
                pooltype,
              );

              await wait(10000);

              // wrap other 50%
              const wrapRes = await this.wrapSol(
                solHalf,
                SOL_TOKEN,
                nonSolMint,
                walletAddress,
                nonSolDecimals,
                poolId,
                pooltype
              );

              swapRes = {
                mode: "bundle",
                swapHalf: swapResA,
                wrapHalf: wrapRes,
              };
            } else {
              // Normal SOL → Token logic
              swapRes = await this.swapTokens(
                solHalf,
                SOL_TOKEN,
                nonSolMint,
                walletAddress,
                nonSolDecimals,
                poolId,
                pooltype
              );
            }

            // Push clean result
            results.push({
              walletId,
              solBalance,
              type: "SOL → Token",
              swap: swapRes,
            });

            await wait(10000);
            continue;
          }

          // Non-SOL Pair
          const outA = await this.swapTokens(
            solHalf,
            SOL_TOKEN,
            mintA,
            walletAddress,
            decA,
            poolId,
            pooltype
          );

          await wait(10000);

          const outB = await this.swapTokens(
            solHalf,
            SOL_TOKEN,
            mintB,
            walletAddress,
            decB,
            poolId,
            pooltype
          );

          results.push({
            walletId,
            solBalance,
            type: "Full Split",
            swapA: outA,
            swapB: outB,
          });

          await wait(10000); // rate limit safety
        } catch (err) {
          console.log("❌ Batch Error:", err.message);
          results.push({
            walletId,
            status: "failed",
            error: err.message,
          });
        }
      }

      return res.status(200).json({
        success: true,
        totalProcessed: results.length,
        results,
      });
    } catch (err) {
      console.error("❌ MAIN ERROR:", err);
      return res.status(500).json({
        success: false,
        message: "Internal error",
        error: err.message,
      });
    }
  }



  async distributeSolToOnePair(walletAddress, walletId,botId,swapType,req, res) {
    try {
      // const { walletAddress, walletId } = req.query;
  
      if (!walletAddress || !walletId) {
        return res.status(400).json({
          success: false,
          message: "walletAddress and walletId are required",
        });
      }
  
      console.log("=====================================");
      console.log("🟦 Processing Wallet:", walletId);
  
      // --------------------------------------------
      // 1️⃣ Setup - Fetch private key from S3
      // --------------------------------------------
      const RPC = `https://mainnet.helius-rpc.com/?api-key=${process.env.HELIUS_KEY}`;
      const connection = new Connection(RPC, "confirmed");

    
  
      // --------------------------------------------
      // 2️⃣ Get SOL Balance from Solscan
      // --------------------------------------------
      const solscanRes = await fetch(
        `https://pro-api.solscan.io/v2.0/account/portfolio?address=${walletAddress}`,
        {
          headers: {
            token:process.env.SOLSCAN_APIKEY,
          },
        }
      );
  
      const solscanJson = await solscanRes.json();
      
      const solBalance = Number(solscanJson.data.native_balance.balance);
      const solPriceUSD = Number(solscanJson.data.native_balance.token_price);

  
      console.log("💰 SOL Balance:", solBalance);
  
      if (solBalance <= 0.01) {
        return res.status(400).json({
          success: false,
          message: "Wallet has insufficient SOL",
        });
      }
  
      // 90% used – half to each token
      const solToUse = solBalance * 0.9;
      const solToKeep = solBalance * 0.1;
      const solHalf = solToUse / 2;
  
      // --------------------------------------------
      // 3️⃣ Fetch pool info (Raydium API)
      // --------------------------------------------
      const poolDoc = await poolWalletModel.findOne({ walletId });
      if (!poolDoc) {
        return res.status(404).json({
          success: false,
          message: "walletId not found in DB",
        });
      }
  
      const poolInfo = await axios.get(
        `https://api-v3.raydium.io/pools/info/ids?ids=${poolDoc.pairAddress}`
      );
  
      const pool = poolInfo.data.data[0];
      const poolId = pool.id;
      const pooltype = pool.pooltype[0];
  
      const mintA = pool.mintA.address;
      const mintB = pool.mintB.address;
      const decA = pool.mintA.decimals;
      const decB = pool.mintB.decimals;
      const solanaDecimals = 9;

  
      console.log("🟨 Pool:", poolId, pooltype);
  
      // --------------------------------------------
      // 4️⃣ Ensure token accounts exist
      // --------------------------------------------
      // await this.ensureTokenAccount(connection, keypair, mintA);
      // await wait(600);
  
      // await this.ensureTokenAccount(connection, keypair, mintB);
      // await wait(600);
  
      // await this.ensureTokenAccount(connection, keypair, SOL_TOKEN);
      // await wait(600);
  
      // --------------------------------------------
      // 5️⃣ Swap Logic
      // --------------------------------------------
      let result = null;

      // const bot = await SwapModel.findOne({_id: botId});
      // console.log("bot",bot);
      
  
      // Case A: SOL paired with another token
      if (mintA === SOL_TOKEN || mintB === SOL_TOKEN) {
        const nonSolMint = mintA === SOL_TOKEN ? mintB : mintA;
        const nonSolDecimals = mintA === SOL_TOKEN ? decB : decA;
        // const walletAddress = walletId
  
        if (swapType === "bundle") {
          console.log("🟧 Bundle Mode: swap half + wrap half");
  
          const swapHalf = await this.swapTokens(
            solHalf,
            SOL_TOKEN,
            nonSolMint,
            walletAddress,
            solanaDecimals,
            nonSolDecimals,
            poolId,
            pooltype,
             walletId,
            botId,
            solBalance,
            solToKeep,
            solPriceUSD
          );
  
          await wait(800);
  
          const wrapHalf = await this.wrapSol(
            solHalf,
            SOL_TOKEN,
            SOL_TOKEN,
            walletAddress,
            solanaDecimals,
            solanaDecimals,
            poolId,
            pooltype,
             walletId,
            botId,
             solBalance,
            solToKeep,
            solPriceUSD
          );
  
          result = {
            mode: "bundle",
            swap: swapHalf,
            wrap: wrapHalf,
          };
  
        } else {
          console.log("🟦 Normal SOL → token swap");
          result = await this.swapTokens(
            solHalf,
            SOL_TOKEN,
            nonSolMint,
            walletAddress,
            solanaDecimals,
            nonSolDecimals,
            poolId,
            pooltype,
            walletId,
            botId,
             solBalance,
            solToKeep,
            solPriceUSD
          );
        }
  
      } else {
        // Case B: Non-SOL pair → split swap
        const outA = await this.swapTokens(
          solHalf,
          SOL_TOKEN,
          mintA,
          walletAddress,
          solanaDecimals,
          decA,
          poolId,
          pooltype,
           walletId,
            botId,
             solBalance,
            solToKeep,
            solPriceUSD
        );
  
        await wait(800);
  
        const outB = await this.swapTokens(
          solHalf,
          SOL_TOKEN,
          mintB,
          walletAddress,
          solanaDecimals,
          decB,
          poolId,
          pooltype,
           walletId,
            botId,
             solBalance,
            solToKeep,
            solPriceUSD
        );
  
        result = {
          mode: "full-split",
          swapA: outA,
          swapB: outB,
        };
      }
  
      // --------------------------------------------
      // 6️⃣ Final Return
      // --------------------------------------------

      return {
    success: true,
    walletId,
    solBalance,
    poolId,
    pooltype,
    mode: result?.mode || "normal",
    result
};
      // return res.status(200).json({
      //   success: true,
      //   walletId,
      //   publicKey,
      //   solBalance,
      //   result,
      // });
      console.log("✅ Process completed for wallet:", walletId);
  
    } catch (err) {
      console.error("❌ ERROR:", err);
      // return res.status(500).json({
      //   success: false,
      //   message: err.message,
      // });
    }
  }
  


  
async getBalances(req, res) {
  try {
    let { walletId } = req.query;

    // Normalize walletIds
    let walletIds = [];
    if (Array.isArray(walletId)) {
      walletIds = walletId;
    } else if (typeof walletId === "string" && walletId.includes(",")) {
      walletIds = walletId.split(",").map(id => id.trim());
    } else {
      walletIds = [walletId];
    }

    if (!walletIds.length) {
      return res.status(400).json({
        success: false,
        message: "walletId is required"
      });
    }

    // 🔥 Aggregation: latest record per walletId
    const latestSnapshots = await WalletBalanceSnapshotModel.aggregate([
      {
        $match: {
          swapString: { $in: walletIds }
        }
      },
      {
        $sort: { createdAt: -1 }
      },
      {
        $group: {
          _id: "$swapString",
          latestRecord: { $first: "$$ROOT" }
        }
      },
      {
        $replaceRoot: { newRoot: "$latestRecord" }
      },


      // 💰 USD calculations
      {
        $addFields: {
          mintAValueUSD: {
            $multiply: [
              { $ifNull: ["$mintABalance", 0] },
              { $ifNull: ["$mintAPriceUSD", 0] }
            ]
          },
          mintBValueUSD: {
            $multiply: [
              { $ifNull: ["$mintBBalance", 0] },
              { $ifNull: ["$mintBPriceUSD", 0] }
            ]
          },
          solValueUSD: {
            $multiply: [
              { $ifNull: ["$solBalance", 0] },
              { $ifNull: ["$solPriceUSD", 0] }
            ]
          }
        }
      },
      {
        $addFields: {
          totalValueUSD: {
            $add: [
              "$mintAValueUSD",
              "$mintBValueUSD",
              "$solValueUSD"
            ]
          }
        }
      }
    

    ]);

    // Fetch botStatus from SwapModel for each swapString
    const snapshotsWithBotStatus = await Promise.all(
      latestSnapshots.map(async (snapshot) => {
        const bot = await SwapModel.findOne({ swapString: snapshot.swapString });
        return {
          ...snapshot,
          botStatus: bot ? bot.botStatus : null,
          swapType: bot ? bot.swapType : null
        };
      })
    );

    return res.status(200).json({
      success: true,
      totalWalletIds: walletIds.length,
      recordsReturned: snapshotsWithBotStatus.length,
      data: snapshotsWithBotStatus
    });

  } catch (error) {
    console.error("❌ getLatestBalances error:", error);
    return res.status(500).json({
      success: false,
      message: error.message
    });
  }
}




 async rebalanceWalletsScript(req, res) {
    try {
      const { rebalanceData } = req.body;

      if (!Array.isArray(rebalanceData) || rebalanceData.length === 0) {
        return res.status(400).json({
          success: false,
          message: "rebalanceData must be a non-empty array",
        });
      }

      const results = [];

      // Loop wallets
      for (const item of rebalanceData) {
        const {
          walletId,
          mintA,
          solA,   // renamed
          mintB,
          solB    // renamed
        } = item;

        if (!walletId) {
          results.push({
            success: false,
            walletId: walletId || "unknown",
            message: "walletId is required",
          });
          continue;
        }



        console.log("=====================================");
        console.log("🟦 Processing Rebalance for Wallet:", walletId);

        try {
          // 1️⃣ Get bot
          const bot = await SwapModel.findOne({ swapString: walletId });
          if (!bot) {
            results.push({
              success: false,
              walletId,
              message: "Bot not found for this walletId",
            });
            continue;
          }



          // 2️⃣ Get pool wallet info
          const poolDoc = await poolWalletModel.findOne({ walletId });
          if (!poolDoc) {
            results.push({
              success: false,
              walletId,
              message: "Pool wallet not found",
            });
            continue;
          }

          // 3️⃣ Get private key from S3 using wallet address
          if (!poolDoc.address) {
            results.push({
              success: false,
              walletId,
              message: "Wallet address not found in pool document",
            });
            continue;
          }


          const solscanRes = await fetch(
            `https://pro-api.solscan.io/v2.0/account/portfolio?address=${poolDoc.address}`,
            {
              headers: {
                token:process.env.SOLSCAN_APIKEY,
              },
            }
          );

          const solscanJson = await solscanRes.json();
          const solBalance = Number(solscanJson.data.native_balance.balance);
          const solPriceUSD = Number(solscanJson.data.native_balance.token_price);

          // 5️⃣ Pool info
          const poolInfo = await axios.get(
            `https://api-v3.raydium.io/pools/info/ids?ids=${poolDoc.pairAddress}`
          );

          const pool = poolInfo.data.data[0];
          if (!pool) {
            results.push({
              success: false,
              walletId,
              message: "Pool not found",
            });
            continue;
          }

          const poolId = pool.id;
          const pooltype = pool.pooltype[0];
          const poolMintA = pool.mintA.address;
          const poolMintB = pool.mintB.address;
          const isSolInPool = poolMintA === SOL_TOKEN || poolMintB === SOL_TOKEN;
          const mintADecimals =
            poolMintA === mintA
              ? pool.mintA.decimals
              : poolMintB === mintA
                ? pool.mintB.decimals
                : bot.mintAdecimals;

          const mintBDecimals =
            poolMintA === mintB
              ? pool.mintA.decimals
              : poolMintB === mintB
                ? pool.mintB.decimals
                : bot.mintBdecimals;
          const solanaDecimals = 9;
          console.log("🟨 Pool:", poolId, pooltype);
          console.log("🟨 Pool mints - A:", poolMintA, "B:", poolMintB);
          console.log("🟨 Is SOL in pool:", isSolInPool);
          console.log("🟨 Bot swapType:", bot.swapType);

          // 6️⃣ Validate mints are in pool
          const validationErrors = [];

          if (mintA && solA > 0) {
            if (mintA !== poolMintA && mintA !== poolMintB) {
              validationErrors.push(`mintA (${mintA}) is not in the pool`);
              return res.status(400).json({
                success: false,
                message: "Mint validation failed",
                validationErrors,
                poolMintA,
                poolMintB,
              });
            }
          }

          if (mintB && solB > 0) {
            if (mintB !== poolMintA && mintB !== poolMintB) {
              validationErrors.push(`mintB (${mintB}) is not in the pool`);
              return res.status(400).json({
                success: false,
                message: "Mint validation failed",
                validationErrors,
                poolMintA,
                poolMintB,
              });
            }
          }

          // If validation fails, skip this wallet
          if (validationErrors.length > 0) {
            results.push({
              success: false,
              walletId,
              message: "Mint validation failed",
              validationErrors,
              poolMintA,
              poolMintB,
            });
            continue;
          }
          let finalSol = 0;
          if (solA < 0) {
            finalSol = solBalance - Math.abs(solA);
          } else if (solB < 0) {
            finalSol = solBalance - Math.abs(solA);
          }

          // 7️⃣ Calculate usage and validate balance



          const swapResults = [];

          console.log("swapString", bot.swapString);
          console.log("swapType", bot.swapType);
          
          // =====================
          // 🔄 Swap for mintA
          // =====================
          if (mintA && solA > 0) {
            console.log(`Entered in mintA && solA > 0) Positive solA`);

            try {



              // Check if mintA is SOL and handle based on swapType
              if (mintA === SOL_TOKEN && isSolInPool) {
                console.log(`Entered in mintA === SOL_TOKEN && isSolInPool`);
                // If swapType is bundle, use wrapSol
                if (bot.swapType === "bundle") {
                  console.log("🟧 Bundle mode: just skip unwrapSol SOL for mintA");

                 

                } else {
                  console.log("🟦 Just transfer sol to main wallet mintA && solA > 0) Positive solA");


                  const transferSol = await this.transferSolToMainWallet(
                    solA,
                    walletAddress,
                    poolDoc.MWalletAddress,
                    bot.swapString,
                    bot._id

                  );
                  swapResults.push({
                    mint: "mintA",
                    mintAddress: mintA,
                    type: "transfer",
                    result: transferSol,
                  });


                }
              } else {
                console.log(`Entered in else there is no SOL in pool mintA && solA > 0) Positive solA`);
                const tokenPriceRes = await axios.get(
                  `https://api.dexscreener.io/latest/dex/tokens/${mintA}`
                );
                const tokenPriceData = tokenPriceRes.data.pairs?.[0];
                if (!tokenPriceData) {
                  throw new Error(`Token price not found for ${mintA}`);
                }
                const tokenPriceInSol = Number(tokenPriceData.priceNative) || 0;
                console.log("tokenPriceInSolA", tokenPriceInSol);


                if (tokenPriceInSol === 0) {
                  throw new Error(`Token price is zero for ${mintA}`);
                }

                let tokenAmount = 0;

                if (mintA == "XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB") {
                  const tokenPriceResSOL = await axios.get(
                    `https://api.dexscreener.io/latest/dex/tokens/So11111111111111111111111111111111111111112`
                  );
                  const tokenPriceDataSOL = tokenPriceResSOL.data.pairs?.[0];
                  if (!tokenPriceDataSOL) {
                    throw new Error(`Token price not found for ${mintA}`);
                  }
                  const tokenPriceInSolUSDC = Number(tokenPriceDataSOL.priceNative) || 0;

                  const USDC = (Math.abs(solA) * tokenPriceInSolUSDC)
                  tokenAmount = USDC / tokenPriceInSol
                  console.log(`🟨 Token amount for sol ${Math.abs(solA)}:`, tokenAmount);

                } else {
                  tokenAmount = Math.abs(solA) / tokenPriceInSol
                  console.log(`🟨 Token amount for sol ${Math.abs(solA)}:`, tokenAmount);

                }

                if (bot.swapType === "bundle") {
                  // Not SOL, use regular swap
                  const swapResult = await this.executeBundleSwapForRebalance(
                    tokenAmount,
                    mintA,
                    SOL_TOKEN,
                    walletAddress,
                    mintADecimals,
                    solanaDecimals,
                    poolId,
                    pooltype,
                    walletId,
                    bot._id,
                    solBalance,
                    finalSol,
                    solPriceUSD,
                    bot.slippage || 0.01
                  );
                  swapResults.push({
                    mint: "mintA",
                    mintAddress: mintA,
                    type: "swap",
                    result: swapResult,
                  });

        
                } else {
                  // Not SOL, use regular swap
                  const swapResult = await this.swapTokens(
                    tokenAmount,
                    mintA,
                    SOL_TOKEN,
                    walletAddress,
                    mintADecimals,
                    solanaDecimals,
                    poolId,
                    pooltype,
                    walletId,
                    bot._id,
                    solBalance,
                    finalSol,
                    solPriceUSD
                  );
                  swapResults.push({
                    mint: "mintA",
                    mintAddress: mintA,
                    type: "swap",
                    result: swapResult,
                  });

                  if (swapResult.status === "success") {
                    const transferSol = await this.transferSolToMainWallet(
                      swapResult.amountOut,
                      walletAddress,
                      poolDoc.MWalletAddress,
                      bot.swapString,
                      bot._id

                    );
                    swapResults.push({
                      mint: "mintA",
                      mintAddress: mintA,
                      type: "transfer",
                      result: transferSol,
                    });
                  }
                }





              }

              await wait(800); // Wait between swaps
            } catch (err) {
              swapResults.push({
                mint: "mintA",
                mintAddress: mintA,
                type: "error",
                error: err.message,
              });
            }
          } else {
            console.log(`Entered in else mintA && solA > 0) Negative solA`);

            try {

              // Check if mintA is SOL and handle based on swapType
              if (mintA === SOL_TOKEN && isSolInPool) {
                // If swapType is bundle, use wrapSol
                if (bot.swapType === "bundle") {
                  console.log("🟧 Bundle mode: just skip wrapSol SOL for mintA");
       
                }

              } else {


                if (bot.swapType === "bundle") {
                  // Not SOL, use regular swap
                  const swapResult = await this.executeBundleSwapForRebalance(
                    Math.abs(solA),
                    SOL_TOKEN,
                    mintA,
                    walletAddress,
                    solanaDecimals,
                    mintADecimals,
                    poolId,
                    pooltype,
                    walletId,
                    bot._id,
                    solBalance,
                    finalSol,
                    solPriceUSD,
                    bot.slippage || 0.01
                  );
                  swapResults.push({
                    mint: "mintA",
                    mintAddress: mintA,
                    type: "swap",
                    result: swapResult,
                  });
                } else {
                  // Not SOL, use regular swap
                  const swapResult = await this.swapTokens(
                    Math.abs(solA),
                    SOL_TOKEN,
                    mintA,
                    walletAddress,
                    solanaDecimals,
                    mintADecimals,
                    poolId,
                    pooltype,
                    walletId,
                    bot._id,
                    solBalance,
                    finalSol,
                    solPriceUSD
                  );
                  swapResults.push({
                    mint: "mintA",
                    mintAddress: mintA,
                    type: "swap",
                    result: swapResult,
                  });
                }



              }

              await wait(800); // Wait between swaps
            } catch (err) {
              swapResults.push({
                mint: "mintA",
                mintAddress: mintA,
                type: "error",
                error: err.message,
              });
            }
          }

          // =====================
          // 🔄 Swap for mintB
          // =====================
          if (mintB && solB > 0) {
            console.log(`Entered in mintB && solB > 0) Positive solB`);
            try {

              // Check if mintA is SOL and handle based on swapType
              if (mintB === SOL_TOKEN && isSolInPool) {
                console.log(`Entered in mintB === SOL_TOKEN && isSolInPool`);
                // If swapType is bundle, use wrapSol
                if (bot.swapType === "bundle") {
                  console.log("🟧 Bundle mode: just skip unwrapSol SOL for mintB");
                 

                } else {
                  // Single mode: just swap (no wrapping needed)
                  console.log("🟦 Just transfer sol to main wallet");
                  // if(swapResult.status==="success"){
                  const transferSol = await this.transferSolToMainWallet(
                    Math.abs(solB),
                    walletAddress,
                    poolDoc.MWalletAddress,
                    bot.swapString,
                    bot._id

                  );
                  swapResults.push({
                    mint: "mintB",
                    mintAddress: mintB,
                    type: "transfer",
                    result: transferSol,
                  });
                  //  }


                }
              } else {
                console.log(`Entered in else there is no SOL in pool mintB && solB > 0) Positive solB`);

                const tokenPriceRes = await axios.get(
                  `https://api.dexscreener.io/latest/dex/tokens/${mintB}`
                );
                const tokenPriceData = tokenPriceRes.data.pairs?.[0];
                if (!tokenPriceData) {
                  throw new Error(`Token price not found for ${mintB}`);
                }
                const tokenPriceInSol = Number(tokenPriceData.priceNative) || 0;
                console.log("tokenPriceInSolB", tokenPriceInSol);


                if (tokenPriceInSol === 0) {
                  throw new Error(`Token price is zero for ${mintB}`);
                }
                let tokenAmount = 0;
                if (mintB == "XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB") {
                  const tokenPriceResSOL = await axios.get(
                    `https://api.dexscreener.io/latest/dex/tokens/So11111111111111111111111111111111111111112`
                  );
                  const tokenPriceDataSOL = tokenPriceResSOL.data.pairs?.[0];
                  if (!tokenPriceDataSOL) {
                    throw new Error(`Token price not found for ${mintB}`);
                  }
                  const tokenPriceInSolUSDC = Number(tokenPriceDataSOL.priceNative) || 0;

                  const USDC = (Math.abs(solB) * tokenPriceInSolUSDC)
                  tokenAmount = USDC / tokenPriceInSol
                  console.log(`🟨 Token amount for sol ${Math.abs(solB)}:`, tokenAmount);

                } else {
                  tokenAmount = Math.abs(solB) / tokenPriceInSol
                  console.log(`🟨 Token amount for sol ${Math.abs(solB)}:`, tokenAmount);
                }
                // tokenAmount = Math.abs(solB) / tokenPriceInSol
                // console.log(`🟨 Token amount for sol ${Math.abs(solB)}:`, tokenAmount);
                if (bot.swapType === "bundle") {
                  console.log("🟧 Bundle mode: Swapping tokens for mintB executeBundleSwapForRebalance");
                  
                  // Not SOL, use regular swap
                  const swapResult = await this.executeBundleSwapForRebalance(
                    tokenAmount,
                    mintB,
                    SOL_TOKEN,
                    walletAddress,
                    mintBDecimals,
                    solanaDecimals,
                    poolId,
                    pooltype,
                    walletId,
                    bot._id,
                    solBalance,
                    finalSol,
                    solPriceUSD
                  );
                  swapResults.push({
                    mint: "mintB",
                    mintAddress: mintB,
                    type: "swap",
                    result: swapResult,
                  });


                 


                } else {

                  // Not SOL, use regular swap
                  const swapResult = await this.swapTokens(
                    tokenAmount,
                    mintB,
                    SOL_TOKEN,
                    walletAddress,
                    mintBDecimals,
                    solanaDecimals,
                    poolId,
                    pooltype,
                    walletId,
                    bot._id,
                    solBalance,
                    finalSol,
                    solPriceUSD
                  );
                  swapResults.push({
                    mint: "mintB",
                    mintAddress: mintB,
                    type: "swap",
                    result: swapResult,
                  });

                  if (swapResult.status === "success") {
                    const transferSol = await this.transferSolToMainWallet(
                      swapResult.amountOut,
                      walletAddress,
                      poolDoc.MWalletAddress,
                      bot.swapString,
                      bot._id

                    );
                    swapResults.push({
                      mint: "mintB",
                      mintAddress: mintB,
                      type: "transfer",
                      result: transferSol,
                    });
                  }

                }

              }

              await wait(800); // Wait between swaps
            } catch (err) {
              swapResults.push({
                mint: "mintB",
                mintAddress: mintB,
                type: "error",
                error: err.message,
              });
            }
          } else {
            console.log(`Entered in else mintB && solB > 0) Negative solB`);
            try {

              // Check if mintA is SOL and handle based on swapType
              if (mintB === SOL_TOKEN && isSolInPool) {
                // If swapType is bundle, use wrapSol
                if (bot.swapType === "bundle") {
                  console.log("🟧 Bundle mode: just skip wrapSol SOL for mintB");
                  
                }

              } else {


                if (bot.swapType === "bundle") {
                  // Not SOL, use regular swap
                  const swapResult = await this.executeBundleSwapForRebalance(
                    Math.abs(solB),
                    SOL_TOKEN,
                    mintB,
                    walletAddress,
                    solanaDecimals,
                    mintBDecimals,
                    poolId,
                    pooltype,
                    walletId,
                    bot._id,
                    solBalance,
                    finalSol,
                    solPriceUSD,
                    bot.slippage || 0.01
                  );
                  swapResults.push({
                    mint: "mintB",
                    mintAddress: mintB,
                    type: "swap",
                    result: swapResult,
                  });
                } else {


                  // Not SOL, use regular swap
                  const swapResult = await this.swapTokens(
                    Math.abs(solB),
                    SOL_TOKEN,
                    mintB,
                    walletAddress,
                    solanaDecimals,
                    mintBDecimals,
                    poolId,
                    pooltype,
                    walletId,
                    bot._id,
                    solBalance,
                    finalSol,
                    solPriceUSD
                  );
                  swapResults.push({
                    mint: "mintB",
                    mintAddress: mintB,
                    type: "swap",
                    result: swapResult,
                  });

                }


              }

              await wait(800); // Wait between swaps
            } catch (err) {
              swapResults.push({
                mint: "mintB",
                mintAddress: mintB,
                type: "error",
                error: err.message,
              });
            }
          }


          const botController = await getBotController();
          await botController.getWalletBalanceSnapshot(bot._id.toString(),"rebalanceWalletsScript");
          console.log("Wallet balance snapshot created successfully");

           await SwapModel.findByIdAndUpdate(bot._id, { botStatus: "active" }, { new: true });



          results.push({
            success: true,
            walletId,
            botId: bot._id,
            poolId,
            pooltype,
            solBalance,
            swapResults,
          });
        } catch (error) {
          results.push({
            success: false,
            walletId,
            message: error.message,
          });
        }
      }

      // Calculate summary statistics
      const successful = results.filter(r => r.success === true);
      const failed = results.filter(r => r.success === false);

      // Group failed walletIds by reason (for quick summary)
      const failedByReason = {};
      failed.forEach(f => {
        const reason = f.message || (f.validationErrors ? "Mint validation failed" : "Unknown error");
        if (!failedByReason[reason]) {
          failedByReason[reason] = [];
        }
        failedByReason[reason].push(f.walletId);
      });

      return res.json({
        success: true,
        summary: {
          totalWallets: rebalanceData.length,
          successful: successful.length,
          failed: failed.length,
        },
        results,
        ...(failed.length > 0 && {
          failedSummary: {
            totalFailed: failed.length,
            byReason: Object.keys(failedByReason).map(reason => ({
              reason,
              count: failedByReason[reason].length,
              walletIds: failedByReason[reason],
            })),
          },
        }),
      });
    } catch (error) {
      console.error("❌ ERROR in rebalanceWallets:", error);
      return res.status(500).json({ success: false, message: error.message });
    }
  }


  
  


  

}

export default new WalletSoltoPairController();

