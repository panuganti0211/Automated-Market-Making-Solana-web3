// src/utils/solana.js
import {
  getAssociatedTokenAddress,
  createTransferInstruction,
  getAccount,
  createAssociatedTokenAccountInstruction,
  createSyncNativeInstruction,
  TOKEN_PROGRAM_ID,
} from "@solana/spl-token";
import * as web3 from "@solana/web3.js";
import { NETWORK, isMainnet, isDevnet } from "../config/network";

import {
  Connection,
  Keypair,
  SystemProgram,
  PublicKey,
  VersionedTransaction,
} from "@solana/web3.js";
import bs58 from "bs58";
import axios from "axios";

// WSOL mint address
const WSOL_MINT = new web3.PublicKey(
  "So11111111111111111111111111111111111111112"
);

// Airdrop function - only works on devnet
export const requestAirdrop = async (connection, publicKey, amount = 1) => {
  if (isMainnet()) {
    throw new Error("Airdrop is not available on mainnet");
  }

  try {
    const signature = await connection.requestAirdrop(
      publicKey,
      amount * web3.LAMPORTS_PER_SOL
    );

    const latestBlockhash = await connection.getLatestBlockhash();
    await connection.confirmTransaction(
      {
        blockhash: latestBlockhash.blockhash,
        lastValidBlockHeight: latestBlockhash.lastValidBlockHeight,
        signature: signature,
      },
      "confirmed"
    );

    return { success: true, signature };
  } catch (error) {
    console.error("Airdrop failed:", error);
    return { success: false, error };
  }
};

// Helper function to ensure token account exists for both sender and recipient
const ensureTokenAccountExists = async (
  connection,
  transaction,
  publicKey,
  mint,
  targetWallet,
  isSender = false
) => {
  const tokenAccount = await getAssociatedTokenAddress(mint, targetWallet);

  try {
    // Check if token account exists
    await getAccount(connection, tokenAccount);
    console.log(`✅ Token account exists: ${tokenAccount.toBase58()}`);
    return { account: tokenAccount, exists: true };
  } catch (error) {
    // Token account doesn't exist, create it
    console.log(
      `🆕 Creating token account for ${
        isSender ? "sender" : "recipient"
      }: ${tokenAccount.toBase58()}`
    );

    const createAccountInstruction = createAssociatedTokenAccountInstruction(
      publicKey,
      tokenAccount,
      targetWallet,
      mint
    );

    transaction.add(createAccountInstruction);
    return { account: tokenAccount, exists: false };
  }
};

// Check if mint is WSOL
const isWSOL = (mintAddress) => {
  return mintAddress === "So11111111111111111111111111111111111111112";
};

// Improved helper function to handle WSOL - automatically wraps SOL when needed
const ensureWSOLBalance = async (
  connection,
  transaction,
  publicKey,
  amount,
  decimals
) => {
  const wsolAta = await getAssociatedTokenAddress(WSOL_MINT, publicKey);
  const lamportsNeeded = BigInt(Math.round(amount * Math.pow(10, decimals)));

  let currentBalance = BigInt(0);
  let accountExists = false;

  try {
    // Check if WSOL account exists and get current balance
    const wsolAccount = await getAccount(connection, wsolAta);
    currentBalance = wsolAccount.amount;
    accountExists = true;
    console.log(
      `Current WSOL balance: ${currentBalance}, Needed: ${lamportsNeeded}`
    );
  } catch (error) {
    // WSOL account doesn't exist, create it
    console.log(`🆕 Creating WSOL token account...`);
    const createAccountInstruction = createAssociatedTokenAccountInstruction(
      publicKey,
      wsolAta,
      publicKey,
      WSOL_MINT
    );
    transaction.add(createAccountInstruction);
    accountExists = true;
  }

  // Check if we need to wrap more SOL (convert to BigInt for comparison)
  if (currentBalance < lamportsNeeded) {
    const additionalLamports = lamportsNeeded - currentBalance;
    console.log(`🔄 Wrapping ${additionalLamports} lamports to WSOL`);

    // Check if sender has enough SOL balance
    const solBalance = await connection.getBalance(publicKey);
    const solBalanceBigInt = BigInt(solBalance);

    if (solBalanceBigInt < additionalLamports) {
      throw new Error(
        `Insufficient SOL balance to wrap to WSOL. Required: ${
          Number(additionalLamports) / web3.LAMPORTS_PER_SOL
        } SOL, Available: ${solBalance / web3.LAMPORTS_PER_SOL} SOL`
      );
    }

    // Transfer SOL to WSOL account (convert BigInt to number for transfer instruction)
    const transferInstruction = web3.SystemProgram.transfer({
      fromPubkey: publicKey,
      toPubkey: wsolAta,
      lamports: Number(additionalLamports),
    });
    transaction.add(transferInstruction);

    // Sync native to convert SOL to WSOL
    const syncNativeInstruction = createSyncNativeInstruction(wsolAta);
    transaction.add(syncNativeInstruction);

    console.log(
      `✅ Wrapped ${additionalLamports} lamports (${
        Number(additionalLamports) / web3.LAMPORTS_PER_SOL
      } SOL) to WSOL`
    );
  } else {
    console.log(`✅ Sufficient WSOL balance: ${currentBalance}`);
  }

  return wsolAta;
};

// Helper function to check sender balance for non-WSOL tokens
const checkSenderBalance = async (
  connection,
  tokenAccount,
  amount,
  symbol,
  decimals
) => {
  try {
    const fromAccountInfo = await getAccount(connection, tokenAccount);
    console.log(`From account balance: ${fromAccountInfo.amount}`);

    // Convert BigInt to number for comparison
    const fromBalance = Number(fromAccountInfo.amount);
    if (fromBalance < amount) {
      throw new Error(
        `Insufficient ${symbol} balance. Required: ${
          amount / Math.pow(10, decimals)
        }, Available: ${fromBalance / Math.pow(10, decimals)}`
      );
    }
    return true;
  } catch (error) {
    if (error.message.includes("Insufficient")) {
      throw error;
    }
    // If we can't get the account info, it means the account was just created and has 0 balance
    throw new Error(`You don't have any ${symbol} tokens to send. Balance: 0`);
  }
};

// Function to check token balances before building transaction
export const checkTokenBalances = async (connection, publicKey, transfers) => {
  const validTransfers = [];
  const insufficientBalanceTransfers = [];

  for (const transfer of transfers) {
    try {
      if (transfer.symbol === "SOL") {
        // Check SOL balance
        const solBalance = await connection.getBalance(publicKey);
        const requiredLamports = Math.round(
          transfer.amount * web3.LAMPORTS_PER_SOL
        );
        if (solBalance >= requiredLamports) {
          validTransfers.push(transfer);
          console.log(
            `✅ Sufficient SOL balance: ${
              solBalance / web3.LAMPORTS_PER_SOL
            } SOL available, ${transfer.amount} SOL required`
          );
        } else {
          insufficientBalanceTransfers.push({
            ...transfer,
            available: solBalance / web3.LAMPORTS_PER_SOL,
            required: transfer.amount,
          });
          console.warn(
            `❌ Insufficient SOL balance: ${
              solBalance / web3.LAMPORTS_PER_SOL
            } SOL available, ${transfer.amount} SOL required`
          );
        }
      } else if (isWSOL(transfer.mintAddress)) {
        // For WSOL, check if we have enough SOL to wrap
        const solBalance = await connection.getBalance(publicKey);
        const requiredLamports = Math.round(
          transfer.amount * web3.LAMPORTS_PER_SOL
        );
        if (solBalance >= requiredLamports) {
          validTransfers.push(transfer);
          console.log(
            `✅ Sufficient SOL for WSOL wrapping: ${
              solBalance / web3.LAMPORTS_PER_SOL
            } SOL available, ${transfer.amount} WSOL required`
          );
        } else {
          insufficientBalanceTransfers.push({
            ...transfer,
            available: solBalance / web3.LAMPORTS_PER_SOL,
            required: transfer.amount,
          });
          console.warn(
            `❌ Insufficient SOL for WSOL wrapping: ${
              solBalance / web3.LAMPORTS_PER_SOL
            } SOL available, ${transfer.amount} WSOL required`
          );
        }
      } else {
        // Check SPL token balance
        const balance = await getTokenBalance(
          connection,
          publicKey.toString(),
          transfer.mintAddress
        );
        if (balance >= transfer.amount) {
          validTransfers.push(transfer);
          console.log(
            `✅ Sufficient ${transfer.symbol} balance: ${balance} available, ${transfer.amount} required`
          );
        } else {
          insufficientBalanceTransfers.push({
            ...transfer,
            available: balance,
            required: transfer.amount,
          });
          console.warn(
            `❌ Insufficient ${transfer.symbol} balance: ${balance} available, ${transfer.amount} required`
          );
        }
      }
    } catch (error) {
      console.warn(
        `❌ Error checking balance for ${transfer.symbol}:`,
        error.message
      );
      insufficientBalanceTransfers.push({
        ...transfer,
        error: error.message,
      });
    }
  }

  return {
    validTransfers,
    insufficientBalanceTransfers,
    hasValidTransfers: validTransfers.length > 0,
    hasInsufficientBalance: insufficientBalanceTransfers.length > 0,
  };
};

export const buildTransferTransaction = async (
  publicKey,
  connection,
  transfers
) => {
  const transaction = new web3.Transaction();

  const { blockhash } = await connection.getLatestBlockhash("confirmed");
  transaction.recentBlockhash = blockhash;
  transaction.feePayer = publicKey;

  for (const transfer of transfers) {
    console.log("transfer", transfer);

    try {
      if (transfer.symbol === "SOL") {
        // Native SOL transfer - keep this exactly as is
        const lamports = Math.round(transfer.amount * web3.LAMPORTS_PER_SOL);
        const transferInstruction = web3.SystemProgram.transfer({
          fromPubkey: publicKey,
          toPubkey: new web3.PublicKey(transfer.walletAddress),
          lamports: lamports,
        });
        transaction.add(transferInstruction);
        console.log(`✅ Added SOL transfer: ${transfer.amount} SOL`);
      } else {
        // SPL token transfer (including WSOL)
        const mint = new web3.PublicKey(transfer.mintAddress);
        const toWallet = new web3.PublicKey(transfer.walletAddress);
        const decimals = transfer.decimals || 6;
        const amount = Math.round(
          Number(transfer.amount) * Math.pow(10, decimals)
        );

        console.log(
          `Mint: ${mint.toBase58()}, Amount: ${amount}, Decimals: ${decimals}`
        );

        let fromTokenAccount;

        // Special handling for WSOL - ensure sender has WSOL account and balance
        if (isWSOL(transfer.mintAddress)) {
          fromTokenAccount = await ensureWSOLBalance(
            connection,
            transaction,
            publicKey,
            transfer.amount,
            decimals
          );
        } else {
          // For other SPL tokens, ensure sender has token account
          const senderAccountInfo = await ensureTokenAccountExists(
            connection,
            transaction,
            publicKey,
            mint,
            publicKey,
            true // isSender
          );
          fromTokenAccount = senderAccountInfo.account;

          // Only check balance if the account already existed (not newly created)
          if (senderAccountInfo.exists) {
            await checkSenderBalance(
              connection,
              fromTokenAccount,
              amount,
              transfer.symbol,
              decimals
            );
          } else {
            // Account was just created, so balance is 0
            throw new Error(
              `You don't have any ${transfer.symbol} tokens to send. Balance: 0`
            );
          }
        }

        // Ensure recipient token account exists
        const recipientAccountInfo = await ensureTokenAccountExists(
          connection,
          transaction,
          publicKey,
          mint,
          toWallet,
          false // isRecipient
        );
        const toTokenAccount = recipientAccountInfo.account;

        const transferInstruction = createTransferInstruction(
          fromTokenAccount,
          toTokenAccount,
          publicKey,
          amount
        );
        transaction.add(transferInstruction);

        console.log(
          `✅ Added SPL transfer: ${transfer.amount} ${transfer.symbol}`
        );
      }
    } catch (error) {
      console.error(`Error preparing transfer:`, error);
      throw new Error(`Failed to prepare transfer: ${error.message}`);
    }
  }

  return transaction;
};

export const buildReconciliationTransaction = async (
  publicKey,
  connection,
  transfers
) => {
  const transaction = new web3.Transaction();

  const { blockhash } = await connection.getLatestBlockhash("confirmed");
  transaction.recentBlockhash = blockhash;
  transaction.feePayer = publicKey;

  console.log(
    `🛠 Building reconciliation transaction with ${transfers.length} transfers`
  );

  for (const transfer of transfers) {
    try {
      console.log(
        `Processing: ${transfer.amount} ${transfer.symbol} to ${transfer.walletAddress}`
      );

      if (transfer.symbol === "SOL") {
        // Native SOL transfer - keep this exactly as is
        const lamports = Math.round(transfer.amount * web3.LAMPORTS_PER_SOL);
        const transferInstruction = web3.SystemProgram.transfer({
          fromPubkey: publicKey,
          toPubkey: new web3.PublicKey(transfer.walletAddress),
          lamports: lamports,
        });
        transaction.add(transferInstruction);
        console.log(`✅ Added SOL transfer: ${transfer.amount} SOL`);
      } else {
        // SPL token transfer (including WSOL)
        const mint = new web3.PublicKey(transfer.mintAddress);
        const toWallet = new web3.PublicKey(transfer.walletAddress);
        const decimals = transfer.decimals || 6;
        const amount = Math.round(
          Number(transfer.amount) * Math.pow(10, decimals)
        );

        console.log(
          `Mint: ${mint.toBase58()}, Amount: ${amount}, Decimals: ${decimals}`
        );

        let fromTokenAccount;

        // Special handling for WSOL - ensure sender has WSOL account and automatically wrap SOL if needed
        if (isWSOL(transfer.mintAddress)) {
          fromTokenAccount = await ensureWSOLBalance(
            connection,
            transaction,
            publicKey,
            transfer.amount,
            decimals
          );
        } else {
          // For other SPL tokens, ensure sender has token account
          const senderAccountInfo = await ensureTokenAccountExists(
            connection,
            transaction,
            publicKey,
            mint,
            publicKey,
            true // isSender
          );
          fromTokenAccount = senderAccountInfo.account;

          // Only check balance if the account already existed (not newly created)
          if (senderAccountInfo.exists) {
            await checkSenderBalance(
              connection,
              fromTokenAccount,
              amount,
              transfer.symbol,
              decimals
            );
          } else {
            // Account was just created, so balance is 0
            throw new Error(
              `You don't have any ${transfer.symbol} tokens to send. Balance: 0`
            );
          }
        }

        // Ensure recipient token account exists
        const recipientAccountInfo = await ensureTokenAccountExists(
          connection,
          transaction,
          publicKey,
          mint,
          toWallet,
          false // isRecipient
        );
        const toTokenAccount = recipientAccountInfo.account;

        const transferInstruction = createTransferInstruction(
          fromTokenAccount,
          toTokenAccount,
          publicKey,
          amount
        );
        transaction.add(transferInstruction);

        console.log(
          `✅ Added SPL transfer: ${transfer.amount} ${transfer.symbol}`
        );
      }
    } catch (error) {
      console.error(`Error preparing transfer:`, error);
      throw new Error(`Failed to prepare transfer: ${error.message}`);
    }
  }

  console.log(
    `✅ Transaction built with ${transaction.instructions.length} instructions`
  );
  return transaction;
};

export async function getTokenBalance(connection, walletAddress, mintAddress) {
  try {
    console.log(
      `🔍 Checking ATA for token: ${mintAddress} | wallet: ${walletAddress}`
    );

    // If no mint address is provided or it's WSOL, return SOL balance
    if (!mintAddress || isWSOL(mintAddress)) {
      const solBalance = await connection.getBalance(
        new web3.PublicKey(walletAddress)
      );
      return solBalance / web3.LAMPORTS_PER_SOL;
    }

    const mint = new web3.PublicKey(mintAddress);
    const wallet = new web3.PublicKey(walletAddress);

    const ata = await getAssociatedTokenAddress(mint, wallet);

    console.log(`📌 Derived ATA: ${ata.toBase58()}`);

    const info = await connection.getAccountInfo(ata);

    if (!info) {
      console.warn(
        `⚠️ ATA not found for mint ${mintAddress} - wallet hasn't interacted with this token`
      );
      return 0;
    }

    const balance = await connection.getTokenAccountBalance(ata);

    console.log(
      `✅ Balance fetched for token ${mintAddress}: ${balance.value.uiAmount}`
    );

    return balance.value.uiAmount || 0;
  } catch (err) {
    console.error(
      `❌ Error getting token balance for ${mintAddress}:`,
      err.message
    );
    return 0;
  }
}

// Fix the getTokenBalanceByMint function to use correct parameter order
export const getTokenBalanceByMint = async (
  connection,
  publicKey,
  mintAddress
) => {
  return await getTokenBalance(connection, publicKey, mintAddress);
};

export const getSOLBalance = async (connection, publicKey) => {
  try {
    if (!publicKey) return 0;

    const balance = await connection.getBalance(new web3.PublicKey(publicKey));
    return balance / web3.LAMPORTS_PER_SOL;
  } catch (error) {
    console.error("SOL Balance Error:", error);
    return 0;
  }
};

// Function to check SOL balances before building transaction
export const checkSOLBalances = async (connection, publicKey, transfers) => {
  const validTransfers = [];
  const insufficientBalanceTransfers = [];

  const solBalance = await connection.getBalance(publicKey);
  const availableSOL = solBalance / web3.LAMPORTS_PER_SOL;

  for (const transfer of transfers) {
    try {
      const requiredSOL = transfer.amount;

      if (availableSOL >= requiredSOL) {
        validTransfers.push(transfer);
        console.log(
          `✅ Sufficient SOL balance: ${availableSOL.toFixed(
            4
          )} SOL available, ${requiredSOL} SOL required`
        );
      } else {
        insufficientBalanceTransfers.push({
          ...transfer,
          available: availableSOL,
          required: requiredSOL,
        });
        console.warn(
          `❌ Insufficient SOL balance: ${availableSOL.toFixed(
            4
          )} SOL available, ${requiredSOL} SOL required`
        );
      }
    } catch (error) {
      console.warn(`❌ Error checking balance for transfer:`, error.message);
      insufficientBalanceTransfers.push({
        ...transfer,
        error: error.message,
      });
    }
  }

  return {
    validTransfers,
    insufficientBalanceTransfers,
    hasValidTransfers: validTransfers.length > 0,
    hasInsufficientBalance: insufficientBalanceTransfers.length > 0,
  };
};

// Build SOL transfer transaction
export const buildSOLTransferTransaction = async (
  publicKey,
  connection,
  transfers
) => {
  const transaction = new web3.Transaction();

  const { blockhash } = await connection.getLatestBlockhash("confirmed");
  transaction.recentBlockhash = blockhash;
  transaction.feePayer = publicKey;

  for (const transfer of transfers) {
    try {
      const lamports = Math.round(transfer.amount * web3.LAMPORTS_PER_SOL);
      const transferInstruction = web3.SystemProgram.transfer({
        fromPubkey: publicKey,
        toPubkey: new web3.PublicKey(transfer.walletAddress),
        lamports: lamports,
      });
      transaction.add(transferInstruction);
      console.log(
        `✅ Added SOL transfer: ${transfer.amount} SOL to ${transfer.walletAddress}`
      );
    } catch (error) {
      console.error(`Error preparing SOL transfer:`, error);
      throw new Error(`Failed to prepare SOL transfer: ${error.message}`);
    }
  }

  return transaction;
};

// Network info
export const getNetworkInfo = () => ({
  name: NETWORK.name,
  isTestnet: NETWORK.isTestnet,
  isMainnet: isMainnet(),
  isDevnet: isDevnet(),
  warning: NETWORK.warning,
});

const RPC_URL = "https://api.mainnet.solana.com";
const JUPITER_API = "https://quote-api.jup.ag/v6";
const SOL_MINT = "So11111111111111111111111111111111111111112";

export const swapSolAndSendToken = async (req, res) => {
  try {
    const { recieverWallet, amount, symbol, mintAddress, decimals } = req.body;

    if (!recieverWallet || !amount || !mintAddress || !decimals) {
      return res
        .status(400)
        .json({ success: false, message: "Missing required fields" });
    }

    const connection = new Connection(RPC_URL, "confirmed");
    const senderPk = req.body.privateKey; // sender wallet private key

    if (!senderPk) {
      return res
        .status(400)
        .json({ success: false, message: "Sender privateKey is required" });
    }

    const senderWallet = Keypair.fromSecretKey(bs58.decode(senderPk));
    const senderPublic = senderWallet.publicKey;
    const receiverPublic = new PublicKey(recieverWallet);

    const requiredTokenAmount = amount * 10 ** decimals;
    const requiredSOLAmount = parseFloat(amount);

    console.log(`🔹 Checking sender ${symbol} token balance...`);

    // ✅ Step 1: check sender token ATA balance
    const mint = new PublicKey(mintAddress);
    const tokenAccounts = await connection.getParsedTokenAccountsByOwner(
      senderPublic,
      { mint }
    );

    let senderATA = tokenAccounts.value?.[0]?.pubkey
      ? new PublicKey(tokenAccounts.value[0].pubkey)
      : null;

    let hasBalance = false;
    if (senderATA) {
      const balanceLamports = await connection.getTokenAccountBalance(
        senderATA
      );
      const senderTokenBalance = balanceLamports.value.amount / 10 ** decimals;
      console.log(`💰 Sender token balance: ${senderTokenBalance} ${symbol}`);

      if (senderTokenBalance >= requiredSOLAmount) {
        console.log(`✅ Sender already has enough ${symbol}`);
        hasBalance = true;
        hasBalance = true;
      }
    }

    // 🚨 If sender has NO ATA or 0 balance → swap SOL using Jupiter
    if (!hasBalance) {
      const solBalance = await connection.getBalance(senderPublic);
      const balanceSOL = solBalance / 1e9;

      if (balanceSOL < requiredSOLAmount) {
        return res
          .status(400)
          .json({
            success: false,
            message: `Not enough SOL to swap. Available: ${balanceSOL} SOL`,
          });
      }

      console.log(
        `🟧 Not enough ${symbol}, swapping ${requiredSOLAmount} SOL using Jupiter`
      );

      // 1️⃣ QUOTE API CALL
      const quoteRes = await axios.get(`${JUPITER_API}/quote`, {
        params: {
          inputMint: SOL_MINT,
          outputMint: mintAddress,
          amount: Math.floor(requiredSOLAmount * 1e9).toString(),
          slippageBps: "1",
        },
      });

      const quote = quoteRes.data;
      const estimatedOut = Number(quote.outAmount) / 10 ** decimals;
      console.log("📊 Estimated tokens from swap:", estimatedOut, symbol);

      // 2️⃣ SWAP API CALL
      const swapTx = await axios.post(`${JUPITER_API}/swap`, {
        quoteResponse: quote,
        userPublicKey: senderPublic.toString(),
        wrapAndUnwrapSol: true,
        prioritizationFeeLamports: 500000,
      });

      const swapBuffer = Buffer.from(swapTx.data.swapTransaction, "base64");
      const versionedTxn = VersionedTransaction.deserialize(swapBuffer);
      versionedTxn.sign([senderWallet]);

      const swapSig = await connection.sendRawTransaction(
        versionedTxn.serialize(),
        { maxRetries: 5 }
      );
      await connection.confirmTransaction(swapSig);

      console.log(`✅ Swap successful: ${swapSig}`);

      // Re-fetch sender ATA after swap
      const updatedATA = await connection.getParsedTokenAccountsByOwner(
        senderPublic,
        { mint }
      );
      senderATA = updatedATA.value?.[0]?.pubkey
        ? new PublicKey(updatedATA.value[0].pubkey)
        : null;

      if (!senderATA) throw new Error("Swap succeeded but ATA not found");

      console.log("🟩 Sender ATA after swap:", senderATA.toString());
    }

    // ✅ Step 2: Now transfer the swapped token to receiver
    console.log(`📤 Sending ${amount} ${symbol} to receiver...`);

    const senderTx = new web3.Transaction();
    senderTx.add(
      SystemProgram.transfer({
        fromPubkey: senderPublic,
        toPubkey: receiverPublic,
        lamports: requiredTokenAmount,
      })
    );

    await senderTx.sign([senderWallet]);
    const sendSig = await connection.sendRawTransaction(senderTx.serialize(), {
      maxRetries: 5,
    });
    await connection.confirmTransaction(sendSig);

    console.log(`✅ Token send successful: ${sendSig}`);

    return res.status(200).json({
      success: true,
      message: `✅ ${symbol} sent to ${recieverWallet}`,
      swapUsed: !hasBalance,
      swapEstimated: estimatedOut,
      tokenSendSignature: sendSig,
    });
  } catch (err) {
    console.error("❌ Swap & Send Error:", err.message);
    return res
      .status(500)
      .json({ success: false, message: "Internal Error", error: err.message });
  }
};
