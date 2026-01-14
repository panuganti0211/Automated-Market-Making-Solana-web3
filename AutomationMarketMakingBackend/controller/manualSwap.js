import { Connection, PublicKey, Keypair } from '@solana/web3.js';
import { Raydium, TxVersion, parseTokenAccountResp, PoolUtils } from '@raydium-io/raydium-sdk-v2';
import BN from 'bn.js';
import bs58 from 'bs58';
import axios from 'axios';
import SwappedData from '../models/SwappedData.js';
import dotenv from 'dotenv';
dotenv.config();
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

// Configuration
const SOLANA_RPC_URL = `https://mainnet.helius-rpc.com/?api-key=${process.env.HELIUS_KEY}` || 'https://api.mainnet-beta.solana.com';

// Initialize connection
const connection = new Connection(SOLANA_RPC_URL, 'confirmed');

// You need to provide your wallet's private key here
// IMPORTANT: Replace this with your actual private key
// For security, consider using environment variables or a secure key management system
const PRIVATE_KEY = ""; // Base58 encoded private key


/**
 * Generic function to swap tokens in a CLMM pool
 * @param {string} poolId - Pool address
 * @param {string} inputMintAddress - Input token mint address
 * @param {string} outputMintAddress - Output token mint address
 * @param {number} amount - Amount of input token to swap (human units)
 * @param {number} slippage - Slippage tolerance (e.g., 0.01 for 1%)
 * @param {string} privateKey - Base58 encoded private key
 * @param {string} pooltype - Pool type (optional, will try to get from pool if not provided)
 * @param {string} mintASymbol - Mint A symbol (optional, will try to get from pool if not provided)
 * @param {string} mintBSymbol - Mint B symbol (optional, will try to get from pool if not provided)
 */
async function swapCLMMToken({
     poolId,
     inputMintAddress,
      outputMintAddress,
       slippage,
        pooltype,
        buyAmount,
        sellAmount,
         mintASymbol,
         mintBSymbol, 
         status ,
        swapType,
         walletAddress }) {
    try {

        let amount=0

        if(status==="buy"){
           amount=buyAmount;
        }else if(status==="sell"){
          amount=sellAmount;
        }else{
          throw new Error("❌ Invalid status. Please provide buy or sell status.");
        }


        
        console.log(`🚀 Starting swap: ${amount} ${inputMintAddress} -> ${outputMintAddress} in pool ${poolId}`);


        const url = `https://api.dexscreener.io/latest/dex/tokens/${inputMintAddress}`;
        // const url = `https://pro-api.solscan.io/v2.0/token/price?address=${inputMintAddress}`;

        const res = await axios.get(url);
        const data = res.data.pairs?.[0];
        if (!data) throw new Error("Token not found");

        const priceUsd = Number(data.priceUsd);
        const tokens = amount / priceUsd;

        console.log("tokens", tokens);

        // return

        const connection = new Connection(SOLANA_RPC_URL, 'confirmed');

        const decryptedWallet = await getPrivateKeyFromWallet(walletAddress);
        console.log("decryptedWallet",decryptedWallet);
        
      
            // 🔑 Create keypair
            const keypair = Keypair.fromSecretKey(Uint8Array.from(decryptedWallet.decrypted));
      
      // 🔑 Create wallet ONCE
      const wallet = Keypair.fromSecretKey(
        Uint8Array.from(decryptedWallet.decrypted)
      );
        // Initialize Raydium SDK
        const raydium = await Raydium.load({
            owner: wallet,
            connection,
            cluster: 'mainnet',
            disableFeatureCheck: true,
            disableLoadToken: false,
            blockhashCommitment: 'finalized'
        });

        // Get pool information
        const poolInfo = await raydium.api.fetchPoolById({ ids: poolId });
        if (!poolInfo || poolInfo.length === 0) {
            throw new Error(`Pool ${poolId} not found`);
        }
        const pool = poolInfo[0];

        // Find input/output mint objects
        const inputMint = pool.mintA.address === inputMintAddress ? pool.mintA : pool.mintB;
        const outputMint = pool.mintA.address === inputMintAddress ? pool.mintB : pool.mintA;

        console.log("outputMint",outputMint);
        console.log("outputMintdecimals",outputMint.decimals);
        console.log("inputMint",inputMint);
        console.log("inputMintdecimals",inputMint.decimals);
        

        // Get mint symbols from pool if not provided
        const finalMintASymbol = mintASymbol || pool.mintA.symbol || pool.mintA.name || 'Unknown';
        const finalMintBSymbol = mintBSymbol || pool.mintB.symbol || pool.mintB.name || 'Unknown';

        // Get pooltype from pool if not provided
        const finalPooltype = pooltype || pool.pooltype?.[0] || pool.pooltype || 'Unknown';

        // Calculate input amount with decimals
        const inputAmount = new BN(tokens * Math.pow(10, inputMint.decimals));

        // Get current balance (optional - skip if RPC fails)
        try {
            const tokenAccounts = await connection.getTokenAccountsByOwner(wallet.publicKey, {
                programId: new PublicKey('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA')
            });

            if (tokenAccounts && tokenAccounts.value) {
                const parsedTokenAccounts = tokenAccounts.value.map(account => {
                    try {
                        return parseTokenAccountResp({
                            pubkey: account.pubkey,
                            account: account.account
                        });
                    } catch (e) {
                        return null;
                    }
                }).filter(acc => acc !== null);

                const inputBalance = parsedTokenAccounts.find(acc => acc.mint && acc.mint.toString() === inputMintAddress);
                if (inputBalance) {
                    const balanceAmount = new BN(inputBalance.tokens.toString());
                    const balanceHuman = balanceAmount.div(new BN(10).pow(new BN(inputMint.decimals))).toString();
                    console.log(`💼 Current input token balance: ${balanceHuman}`);
                    
                    // Check if balance is sufficient
                    if (balanceAmount.lt(inputAmount)) {
                        const requiredHuman = inputAmount.div(new BN(10).pow(new BN(inputMint.decimals))).toString();
                        throw new Error(`Insufficient balance. Required: ${requiredHuman}, Available: ${balanceHuman}`);
                    }
                } else {
                    throw new Error(`No input tokens found in wallet`);
                }
            }
        } catch (balanceError) {
            console.log(`⚠️  Could not fetch token balances: ${balanceError.message}`);
        }

        // Fetch compute pool info and tick data
        console.log('📊 Fetching pool computation info...');
        const clmmPoolInfo = await PoolUtils.fetchComputeClmmInfo({
            connection,
            poolInfo: pool,
        });

        const tickCache = await PoolUtils.fetchMultiplePoolTickArrays({
            connection,
            poolKeys: [clmmPoolInfo],
        });

        console.log('✅ Pool computation info fetched');

        // Calculate minimum output amount using PoolUtils
        const baseIn = pool.mintA.address === inputMintAddress;
        const { minAmountOut, remainingAccounts } = await PoolUtils.computeAmountOutFormat({
            poolInfo: clmmPoolInfo,
            tickArrayCache: tickCache[poolId],
            amountIn: inputAmount,
            tokenOut: pool[baseIn ? 'mintB' : 'mintA'],
            slippage: slippage,
            epochInfo: await raydium.fetchEpochInfo(),
        });

        console.log(`📊 Swap calculation details:`);
        console.log(`   Input amount (raw): ${inputAmount.toString()}`);
        console.log(`   Estimated min output: ${minAmountOut.amount.raw.toString()}`);

        // Get pool keys (required for swap)
        const poolKeys = await raydium.clmm.getClmmPoolKeys(poolId);
        console.log('✅ Pool keys obtained');

        // Build swap transaction
        const { execute } = await raydium.clmm.swap({
            poolInfo: pool,
            poolKeys: poolKeys,
            inputMint: new PublicKey(baseIn ? pool.mintA.address : pool.mintB.address),
            amountIn: inputAmount,
            amountOutMin: minAmountOut.amount.raw,
            observationId: clmmPoolInfo.observationId,
            remainingAccounts: remainingAccounts,
            ownerInfo: { useSOLBalance: false },
            txVersion: TxVersion.V0,
        });

        // Execute the transaction
        console.log('🚀 Executing transaction...');
        const executeResult = await execute();

        // Handle both string and object responses
        let txId;
        if (typeof executeResult === 'string') {
            txId = executeResult;
        } else if (executeResult && typeof executeResult === 'object') {
            txId = executeResult.txId || executeResult.signature || executeResult;
        }

        console.log(`✅ Transaction executed: https://solscan.io/tx/${txId}`);

        // Wait for confirmation and verify success
        let transactionSucceeded = false;
        if (typeof txId === 'string' && txId.length > 10) {
            console.log('⏳ Waiting for transaction confirmation...');
            try {
                const confirmation = await connection.confirmTransaction(txId, 'confirmed');
                
                // Check if transaction actually succeeded
                if (confirmation.value.err === null) {
                    console.log(`✅ Transaction confirmed and successful!`);
                    transactionSucceeded = true;
                } else {
                    console.log(`❌ Transaction failed on-chain:`, JSON.stringify(confirmation.value.err));
                    throw new Error(`Transaction failed: ${JSON.stringify(confirmation.value.err)}`);
                }
            } catch (confirmError) {
                console.log(`❌ Transaction confirmation failed: ${confirmError.message}`);
                throw confirmError;
            }
        }

        // Save swap data to database ONLY if transaction succeeded
        if (txId && transactionSucceeded) {
            try {
                const swappedData = new SwappedData({
                    poolId: poolId,
                    inputMintAddress: inputMintAddress,
                    outputMintAddress: outputMintAddress,
                    amount: amount,
                    slippage: slippage,
                    mintASymbol: finalMintASymbol,
                    mintBSymbol: finalMintBSymbol,
                    pooltype: finalPooltype,
                    status: status,
                    swapType: swapType,
                    transactionId: txId,
                    amountIn: tokens,
                    amountOutMin: minAmountOut.amount.raw/10**outputMint.decimals,
                    // amountOutMin: swapResult.outputAmount
                    // ? Number(swapResult.outputAmount.toString()) / (10 ** outputDecimals)
                    // : null,
                    observationId: clmmPoolInfo.observationId,
                    remainingAccounts: remainingAccounts,
                    ownerInfo: { useSOLBalance: false },
                    txVersion: TxVersion.V0,
                });

                await swappedData.save();
                console.log(`💾 Swap data saved to database`);
            } catch (dbError) {
                console.error(`⚠️  Error saving swap data to database: ${dbError.message}`);
                // Don't throw error - swap was successful, just database save failed
            }
        } else {
            console.log(`⏭️  Skipping database save - transaction failed`);
        }

        // Show updated balances (optional - skip if RPC fails)
        try {
            const updatedTokenAccounts = await connection.getTokenAccountsByOwner(wallet.publicKey, {
                programId: new PublicKey('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA')
            });
            const updatedParsedTokenAccounts = (updatedTokenAccounts?.value || []).map(account => {
                try {
                    return parseTokenAccountResp({
                        pubkey: account.pubkey,
                        account: account.account
                    });
                } catch (e) {
                    return null;
                }
            }).filter(acc => acc !== null);
            const updatedInputBalance = updatedParsedTokenAccounts.find(acc => acc.mint && acc.mint.toString() === inputMintAddress);
            const updatedOutputBalance = updatedParsedTokenAccounts.find(acc => acc.mint && acc.mint.toString() === outputMintAddress);
            if (updatedInputBalance) {
                console.log(`💼 Updated input token balance:`, new BN(updatedInputBalance.tokens.toString()).div(new BN(10).pow(new BN(inputMint.decimals))).toString());
            }
            if (updatedOutputBalance) {
                console.log(`💼 Updated output token balance:`, new BN(updatedOutputBalance.tokens.toString()).div(new BN(10).pow(new BN(outputMint.decimals))).toString());
            }
        } catch (balanceError) {
            console.log(`⚠️  Could not fetch updated balances: ${balanceError.message}`);
        }

        console.log('🎊 Swap completed successfully!');
    } catch (error) {
        console.error('❌ Error during swap:', error);
        if (error.message.includes('Insufficient funds')) {
            console.log('💡 Make sure you have enough input tokens and SOL for transaction fees');
        } else if (error.message.includes('Pool not found')) {
            console.log('💡 Please verify the pool ID is correct');
        } else if (error.message.includes('Token account not found')) {
            console.log('💡 You may need to create token accounts for the tokens you\'re swapping');
        }
    }
}



// Export functions for use in other modules
export {
    //  TokenAtoTokenB,
    //   TokenBtoTokenA,
    swapCLMMToken
};

