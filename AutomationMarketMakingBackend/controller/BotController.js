import SwapModel from "../models/SwapModel.js";
import poolWalletModel from "../models/poolWalletModel.js";
import axios from 'axios';
import SettingsModel from "../models/settingModel.js";
import { AuthController } from "../controller/AuthController 1.js";
import { WalletSoltoPairController } from "../controller/walletSoltoPair 3.js";
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import bs58 from 'bs58';
import poolWalletSchema from "../models/poolWalletModel.js"
import WalletTransferModel from "../models/WalletTransferModel.js";
import WalletBalanceSnapshotModel from "../models/WalletBalanceSnapshotModel.js";
import { Connection, Keypair, PublicKey, Transaction, sendAndConfirmTransaction, ComputeBudgetProgram } from "@solana/web3.js";
import { Wallet } from "@project-serum/anchor";
import { Raydium, CurveCalculator, FeeOn, TxVersion, parseTokenAccountResp, PoolUtils, CREATE_CPMM_POOL_PROGRAM, makeSwapCpmmBaseInInstruction, getPdaObservationId } from "@raydium-io/raydium-sdk-v2";
import { getMint, TOKEN_PROGRAM_ID, TOKEN_2022_PROGRAM_ID, getAssociatedTokenAddress, createAssociatedTokenAccountInstruction, getAccount, NATIVE_MINT } from "@solana/spl-token";
import BN from "bn.js";
import base58 from "bs58";
import rebalanceWalletswapModel from "../models/rebalanceWalletswapModel.js";
import {
    SecretsManagerClient,
    GetSecretValueCommand
} from "@aws-sdk/client-secrets-manager";


import { getEncryptionKeyFromSecretsManager } from "../utils/awsSecretsManager.js";
import {
    uploadEncryptedWallet,
    getEncryptedWallet,getPrivateKeyFromWallet
} from "../utils/awsS3.js";
import { encryptSecretKey, decryptPrivateKey }
    from "../utils/encryption.js";
import BinanceSolPriceModel from "../models/BinanceSolPriceModel.js";


const HELIUS_RPC = `https://mainnet.helius-rpc.com/?api-key=${process.env.HELIUS_KEY}`;
// const SOLANA_RPC_URL = process.env.SOLANA_RPC_URL || 'https://api.mainnet-beta.solana.com';
// Configuration
const SOLANA_RPC_URL = `https://mainnet.helius-rpc.com/?api-key=${process.env.HELIUS_KEY}` || 'https://api.mainnet-beta.solana.com';

const authController = new AuthController();
// Lazy initialization to avoid circular dependency
let solDistribution = null;
const getSolDistribution = () => {
    if (!solDistribution) {
        solDistribution = new WalletSoltoPairController();
    }
    return solDistribution;
};

// Get __dirname equivalent in ES modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const client = new SecretsManagerClient({
    region: "ap-east-1",
});





let cachedSecret = null;
let lastFetchedAt = null;

async function fetchEncryptionSecret() {
    const command = new GetSecretValueCommand({
        // SecretId: "prod/dex-mm/wallet-password",
        SecretId: "prod/dex-mm/wallet-password"

    });

    const response = await client.send(command);
    //   console.log("response",response);

    const secretObj = JSON.parse(response.SecretString);
    //   console.log("secretObj.wallet_password",secretObj.wallet_password);




    if (!response.SecretString) {
        throw new Error("Secret not found");
    }

    cachedSecret = JSON.parse(response.SecretString);
    lastFetchedAt = new Date();

    // console.log("🔐 Secret refreshed at", lastFetchedAt.toISOString());

    return cachedSecret;
}


/**
 * Swap Queue System with Retry Logic
 * Handles queued swaps with automatic retries on failure
 */
class SwapQueue {
    constructor(botControllerInstance = null) {
        this.queue = [];
        this.processing = false;
        this.maxRetries = 3;
        this.retryDelay = 2000; // Initial delay: 2 seconds
        this.maxRetryDelay = 30000; // Max delay: 30 seconds
        this.botController = botControllerInstance; // Reference to BotController instance
    }

    /**
     * Add a swap to the queue
     * @param {Object} swapTask - Swap task object
     * @param {Function} swapFunction - Function to execute the swap
     * @param {Object} swapParams - Parameters for the swap function
     * @param {Object} metadata - Additional metadata (botId, swapNumber, etc.)
     */
    enqueue(swapTask) {
        const queueItem = {
            id: `swap_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
            ...swapTask,
            retryCount: 0,
            status: 'pending',
            createdAt: new Date(),
            lastAttempt: null,
            nextRetryAt: null
        };

        this.queue.push(queueItem);
        console.log(`📥 Swap queued: ${queueItem.id} (Queue size: ${this.queue.length})`);

        // Start processing if not already processing
        if (!this.processing) {
            this.processQueue();
        }

        return queueItem.id;
    }

    /**
     * Process the queue (one swap at a time)
     */
    async processQueue() {
        if (this.processing || this.queue.length === 0) {
            return;
        }

        this.processing = true;
        console.log(`🔄 Processing swap queue (${this.queue.length} items)`);

        while (this.queue.length > 0) {
            const swapItem = this.queue[0];

            // Check if it's time to retry (for failed items)
            if (swapItem.status === 'failed' && swapItem.nextRetryAt) {
                if (new Date() < swapItem.nextRetryAt) {
                    // Not time to retry yet, move to end of queue
                    this.queue.shift();
                    this.queue.push(swapItem);
                    await new Promise(resolve => setTimeout(resolve, 1000)); // Check again in 1 second
                    continue;
                }
            }

            // Remove from queue
            this.queue.shift();

            try {
                swapItem.status = 'processing';
                swapItem.lastAttempt = new Date();

                console.log(`\n🔄 Executing swap: ${swapItem.id}`);
                console.log(`   Attempt: ${swapItem.retryCount + 1}/${this.maxRetries + 1}`);
                console.log(`   Swap: ${swapItem.metadata?.swapNumber || 'N/A'}/${swapItem.metadata?.totalSwaps || 'N/A'}`);
                console.log(`   Amount: $${swapItem.metadata?.amountUSD?.toFixed(2) || 'N/A'}`);

                // Wait 2 seconds before executing swap to reduce too many requests
                console.log(`   ⏳ Waiting 2 seconds before swap execution...`);
                await new Promise(resolve => setTimeout(resolve, 2000));

                // Execute the swap
                const swapResult = await swapItem.swapFunction(swapItem.swapParams);

                // Success
                swapItem.status = 'completed';
                swapItem.result = swapResult;
                swapItem.completedAt = new Date();

                console.log(`   ✅ Swap ${swapItem.id} completed successfully`);
                console.log(`   Transaction: ${swapResult?.txId || 'N/A'}`);
                console.log("swapItem.botId", swapItem.botId);

                // Fetch bot details and create balance snapshot
                if (this.botController && swapItem.botId) {
                    await this.botController.getWalletBalanceSnapshot(swapItem.botId, "walletReset");
                    console.log("Wallet balance snapshot created successfully");
                } else {
                    console.log("⚠️  Skipping balance snapshot: botController or botId not available");
                }


                // Call success callback if provided
                if (swapItem.onSuccess) {
                    swapItem.onSuccess(swapResult, swapItem);
                }

                // Clear completed item immediately (don't keep it in queue)
                // Item is already removed from queue, so no need to clear it

            } catch (error) {
                console.error(`   ❌ Swap ${swapItem.id} failed:`, error.message);

                swapItem.lastError = error.message;
                swapItem.retryCount++;

                // Check if we should retry
                if (swapItem.retryCount <= this.maxRetries) {
                    // Calculate exponential backoff delay
                    const delay = Math.min(
                        this.retryDelay * Math.pow(2, swapItem.retryCount - 1),
                        this.maxRetryDelay
                    );

                    swapItem.status = 'failed';
                    swapItem.nextRetryAt = new Date(Date.now() + delay);

                    console.log(`   ⏳ Will retry in ${(delay / 1000).toFixed(1)} seconds (Attempt ${swapItem.retryCount + 1}/${this.maxRetries + 1})`);

                    // Add back to queue for retry
                    this.queue.push(swapItem);
                } else {
                    // Max retries exceeded
                    swapItem.status = 'failed_permanently';
                    swapItem.failedAt = new Date();

                    console.error(`   🛑 Swap ${swapItem.id} failed permanently after ${swapItem.retryCount} attempts`);

                    // Call failure callback if provided
                    if (swapItem.onFailure) {
                        swapItem.onFailure(error, swapItem);
                    }
                }
            }
        }

        this.processing = false;
        console.log(`✅ Queue processing complete`);
    }

    /**
     * Get queue status
     */
    getStatus() {
        const status = {
            queueSize: this.queue.length,
            processing: this.processing,
            pending: this.queue.filter(item => item.status === 'pending').length,
            processing_count: this.queue.filter(item => item.status === 'processing').length,
            failed: this.queue.filter(item => item.status === 'failed').length,
            failed_permanently: this.queue.filter(item => item.status === 'failed_permanently').length,
            completed: this.queue.filter(item => item.status === 'completed').length
        };
        return status;
    }

    /**
     * Clear completed items from queue
     */
    clearCompleted() {
        const before = this.queue.length;
        this.queue = this.queue.filter(item => item.status !== 'completed');
        const removed = before - this.queue.length;
        if (removed > 0) {
            console.log(`🧹 Cleared ${removed} completed items from queue`);
        }
    }
}

class BotController {

    //
    constructor() {
        this.swapCpmmTokens = this.swapCpmmTokens.bind(this);
        this.swapCLMMToken = this.swapCLMMToken.bind(this);
        this.createSwapBot = this.createSwapBot.bind(this);
        this.executeBundleSwapForRebalance = this.executeBundleSwapForRebalance.bind(this);
        this.swapQueue = new SwapQueue(this); // Pass BotController instance to SwapQueue
    }


    async createSwapBot(req, res) {
        const requester = req.user;
        const { botId, swapString, swapStrings, buyAmount, sellAmount, buyCount, sellCount, swapType, botStatus, privateKey, tradeMode, swapCount, symbol } = req.body;

        // Convert swapCount to number to ensure proper type
        const swapCountNum = swapCount !== undefined ? Number(swapCount) : undefined;

        console.log("Received swapCount:", swapCount, "Type:", typeof swapCount, "Converted:", swapCountNum);

        try {
            console.log("bot started");
            const activeSetting = await SettingsModel.findOne({ status: true });

            if (!activeSetting) {
                return res.status(400).json({
                    success: false,
                    message: "No active bot settings found. Please create one first."
                });
            }

            // Handle multiple swapStrings - support both single and array
            let swapStringArray = [];
            if (swapStrings && Array.isArray(swapStrings)) {
                swapStringArray = swapStrings;
            } else if (swapString) {
                swapStringArray = [swapString];
            } else {
                return res.status(400).json({
                    success: false,
                    message: "swapString or swapStrings array is required"
                });
            }

            // Check for existing bots
            const existingBots = await SwapModel.find({ swapString: { $in: swapStringArray } });
            if (existingBots.length > 0) {
                const existingSwapStrings = existingBots.map(bot => bot.swapString);
                return res.status(400).json({
                    success: false,
                    message: "Bots with the following swapStrings already exist",
                    existingSwapStrings: existingSwapStrings
                });
            }

            const slippage = activeSetting.slippage;
            const thresholdPrice = activeSetting.thresholdPrice;

            console.log("Using global slippage:", slippage);
            console.log("Using global threshold:", thresholdPrice);

            // Find symbol from BinanceSolPriceModel
            const solPriceSymbol = await BinanceSolPriceModel.findOne({ Symbol: symbol });
            if (!solPriceSymbol) {
                return res.status(400).json({
                    success: false,
                    message: "Symbol not found"
                });
            }

            console.log("solPriceSymbol", solPriceSymbol);


            // Update existing bot (single bot update - keep as is)
            if (botId) {
                const updateData = {
                    buyAmount,
                    sellAmount,
                    slippage,
                    botStatus,
                    swapType,
                    thresholdPrice,
                    buyCount,
                    sellCount,
                    tradeMode,
                    swapCount: swapCountNum,
                    symbol,
                };

                // Note: privateKey is no longer stored in DB, it's fetched from S3 when needed

                const bot = await SwapModel.findByIdAndUpdate(botId, updateData, { new: true });

                return res.status(200).json({
                    success: true,
                    message: "Swap bot updated successfully",
                    bot,
                });
            }

            // Create multiple bots for each swapString
            const createdBots = [];
            const failedBots = [];
            const solDistributionResults = [];

            for (const currentSwapString of swapStringArray) {
                try {
                    console.log("Processing swapString:", currentSwapString);

                    // Get wallet info
                    const walletInfo = await poolWalletModel.findOne({ walletId: currentSwapString });

                    if (!walletInfo) {
                        failedBots.push({
                            swapString: currentSwapString,
                            error: "Wallet string not found"
                        });
                        continue;
                    }

                    // Check if wallet status is 1 (only status 1 wallets are eligible for bot creation)
                    if (walletInfo.status !== 1) {
                        failedBots.push({
                            swapString: currentSwapString,
                            error: `Wallet status is ${walletInfo.status}, only wallets with status 1 are eligible for bot creation`
                        });
                        continue;
                    }

                    console.log("walletInfo.pairAddress", walletInfo.pairAddress);

                    // Get private key from S3 using wallet address
                    if (!walletInfo.address) {
                        failedBots.push({
                            swapString: currentSwapString,
                            error: "Wallet address not found"
                        });
                        continue;
                    }

                    let finalPrivateKey;
                    // try {
                    //     finalPrivateKey = await getPrivateKeyFromWallet(walletInfo.address);
                    //     console.log(`🔑 Loaded private key from S3 for address: ${walletInfo.address}`);
                    // } catch (error) {
                    //     failedBots.push({
                    //         swapString: currentSwapString,
                    //         error: `Failed to load wallet private key from S3: ${error.message}`
                    //     });
                    //     continue;
                    // }

                    // Fetch pool data from Raydium API
                    const url = `https://api-v3.raydium.io/pools/info/ids?ids=${walletInfo.pairAddress}`;
                    console.log("url", url);

                    const response = await axios.get(url);
                    const poolData = response.data.data[0];

                    if (!poolData) {
                        failedBots.push({
                            swapString: currentSwapString,
                            error: "Pool data not found"
                        });
                        continue;
                    }

                    // Determine mint addresses and symbols based on token address
                    const isTokenMintA = walletInfo.tokenAddress === poolData.mintA.address;
                    const mintA = isTokenMintA ? poolData.mintB.address : poolData.mintA.address;
                    const mintASymbol = isTokenMintA ? poolData.mintB.symbol : poolData.mintA.symbol;
                    const mintB = isTokenMintA ? poolData.mintA.address : poolData.mintB.address;
                    const mintBSymbol = isTokenMintA ? poolData.mintA.symbol : poolData.mintB.symbol;
                    const poolTypes = (poolData.pooltype || []).map(x => x.toLowerCase());

                    let pooltype = null;
                    if (poolTypes.includes("cpmm")) {
                        pooltype = "Cpmm";
                    } else if (poolTypes.includes("clmm")) {
                        pooltype = "Clmm";
                    } else {
                        failedBots.push({
                            swapString: currentSwapString,
                            error: "Invalid pool type — must contain Cpmm or Clmm"
                        });
                        continue;
                    }
                    console.log("tradeMode",tradeMode);
                    

                    // Create swap bot - matching SwapModel schema exactly
                    const swap = await SwapModel.create({
                        swapString: currentSwapString,
                        buyAmount,
                        sellAmount,
                        poolId: walletInfo.pairAddress,
                        mintA,
                        mintB,
                        slippage: String(slippage), // Convert to String as per model
                        thresholdPrice: thresholdPrice,
                        swapType,
                        walletAddress: walletInfo.address,
                        // Note: privateKey is no longer stored in DB, it's fetched from S3 when needed
                        // Using a placeholder to satisfy model requirement (should be made optional in model)
                        privateKey: "stored_in_s3",
                        symbol,
                        buyCount,
                        sellCount,
                        tradeMode,
                        swapCount: swapCountNum,
                        mintASymbol,
                        mintBSymbol,
                        botStatus,
                        pooltype,
                        mintAdecimals: walletInfo.poolMintADecimals,
                        mintBdecimals: walletInfo.poolMintBDecimals,
                    });

                    let solDistributionResult = null;
                    if (swap) {
                        // Pass wallet address instead of privateKey - function will fetch from S3
                        solDistributionResult = await getSolDistribution().distributeSolToOnePair(swap.walletAddress, swap.swapString, swap._id, swap.swapType);
                        console.log("Sol distribution initiated for swap:", swap._id, swap.swapType);
                        solDistributionResults.push({
                            swapString: currentSwapString,
                            botId: swap._id,
                            result: solDistributionResult
                        });
                        console.log("solDistributionResult", solDistributionResult);

                        if (solDistributionResult.success) {
                            await this.getWalletBalanceSnapshot(swap._id.toString(), "createSwapBot");
                            console.log("Wallet balance snapshot created successfully");
                        } else {
                            console.log("Wallet balance snapshot creation failed");
                        }
                    }

                    // Update wallet status
                    await poolWalletSchema.findOneAndUpdate({ walletId: currentSwapString }, { status: 2 }, { new: true });

                    createdBots.push(swap);

                } catch (error) {
                    console.error(`Error creating bot for swapString ${currentSwapString}:`, error);
                    failedBots.push({
                        swapString: currentSwapString,
                        error: error.message
                    });
                }
            }

            // Log user activity
            if (createdBots.length > 0) {
                await authController.logUserActivity(
                    requester._id,
                    requester.name,
                    "CREATE_SWAP_BOT",
                    `${requester.name} created ${createdBots.length} swap bot(s)`,
                    req,
                    requester.role
                );
            }

            return res.status(createdBots.length > 0 ? 201 : 400).json({
                success: createdBots.length > 0,
                message: createdBots.length > 0
                    ? `Successfully created ${createdBots.length} bot(s)${failedBots.length > 0 ? `, ${failedBots.length} failed` : ''}`
                    : "Failed to create any bots",
                data: {
                    created: createdBots,
                    failed: failedBots,
                    solDistributionResults: solDistributionResults,
                    summary: {
                        totalRequested: swapStringArray.length,
                        successful: createdBots.length,
                        failed: failedBots.length
                    }
                }
            });

        } catch (error) {
            return res.status(500).json({
                success: false,
                message: "Internal server error",
                error: error.message,
            });
        }
    }



    async getSwapBots(req, res) {
        // const requester = req.user;
        const { botId, botStatus, status, swapType, page = 1, limit = 10 } = req.query;

        try {
            if (botId) {
                const bot = await SwapModel.findById(botId);
                if (!bot) {
                    return res.status(400).json({
                        success: false,
                        message: "Bot not found",
                    });
                }


                return res.status(200).json({
                    success: true,
                    message: "Bot fetched successfully",
                    bot,
                });
            }

            // ---------- FILTERS ----------
            const filters = {};

            if (status) filters.botStatus = status;
            if (swapType) filters.swapType = swapType;
            // if(botStatus) 
            if (botStatus) filters.botStatus = botStatus;

            // ---------- PAGINATION ----------
            const pageNumber = Number(page);
            const limitNumber = Number(limit);
            const skip = (pageNumber - 1) * limitNumber;

            const bots = await SwapModel.find(filters)
                .skip(skip)
                .limit(limitNumber)
                .sort({ createdAt: -1 }); // newest first

            const totalBots = await SwapModel.countDocuments(filters);
            const totalPages = Math.ceil(totalBots / limitNumber);

 

            return res.status(200).json({
                success: true,
                message: "Bots fetched successfully",
                pagination: {
                    page: pageNumber,
                    limit: limitNumber,
                    totalBots,
                    totalPages,
                },
                bots,
            });

        } catch (error) {
            return res.status(500).json({
                success: false,
                message: "Internal server error",
                error: error.message,
            });
        }
    }

    async createAndUpdateSettings(req, res) {
        try {
            const requester = req.user;
            const { updateId, slippage, thresholdPrice, botExpiryTime, walletResetThreshold } = req.body;

            if (updateId) {
                await SettingsModel.updateMany({}, { $set: { status: false } });
                const updated = await SettingsModel.findByIdAndUpdate(
                    updateId,
                    { $set: { slippage, thresholdPrice, status: true, botExpiryTime, walletResetThreshold } },
                    { new: true }
                );
                await authController.logUserActivity(
                    requester._id,
                    requester.name,
                    "UPDATE_BOT_SETTINGS",
                    `${requester.name} updated bot settings ${updateId}`,
                    req
                );

                return res.status(200).json({
                    success: true,
                    message: "Bot settings updated and activated",
                    data: updated,
                });
            }

            await SettingsModel.updateMany({}, { $set: { status: false } });

            const newSetting = await SettingsModel.create({
                slippage,
                thresholdPrice,
                status: true,
                botExpiryTime,
                walletResetThreshold
            });

            await authController.logUserActivity(
                requester._id,
                requester.name,
                "CREATE_BOT_SETTINGS",
                `${requester.name} created new bot settings ${newSetting._id}`,
                req
            );

            return res.status(200).json({
                success: true,
                message: "New bot settings created and activated",
                data: newSetting,
            });

        } catch (error) {
            console.log(error);
            return res.status(500).json({
                success: false,
                message: error.message,
            });
        }
    }

    async getBotSettings(req, res) {
        const requester = req.user;
        try {
            const settings = await SettingsModel.find({ status: true });
            await authController.logUserActivity(
                requester._id,
                requester.name,
                "FETCH_BOT_SETTINGS",
                `${requester.name} fetched all bot settings`,
                req
            );

            return res.status(200).json({
                success: true,
                message: "Fetched bot settings",
                data: settings
            });

        } catch (error) {
            console.log(error);
            return res.status(500).json({
                success: false,
                message: error.message
            });
        }
    }


    async botDeactivate(req, res) {
        const requester = req.user;
        try {
            const { walletIds } = req.body;

            // Validate input
            if (!walletIds || !Array.isArray(walletIds) || walletIds.length === 0) {
                return res.status(400).json({
                    success: false,
                    message: "walletIds array is required and must not be empty"
                });
            }

            // Find all bots where swapString matches any of the walletIds
            const bots = await SwapModel.find({ swapString: { $in: walletIds } });

            if (bots.length === 0) {
                return res.status(404).json({
                    success: false,
                    message: "No bots found with the provided walletIds"
                });
            }

            // Update bot statuses to inactive where swapString matches walletIds
            const updateBotsResult = await SwapModel.updateMany(
                { swapString: { $in: walletIds } },
                { botStatus: "inactive" }
            );

            // Log user activity
            await authController.logUserActivity(
                requester._id,
                requester.name,
                "DEACTIVATE_BOTS",
                `${requester.name} deactivated ${updateBotsResult.modifiedCount} bot(s)`,
                req
            );

            return res.status(200).json({
                success: true,
                message: "Bots deactivated successfully",
                data: {
                    botsDeactivated: updateBotsResult.modifiedCount,
                    walletIds: walletIds,
                    botIds: bots.map(bot => bot._id)
                }
            });

        } catch (error) {
            console.error("Error deactivating bots:", error);
            return res.status(500).json({
                success: false,
                message: "Error deactivating bots",
                error: error.message
            });
        }
    }

    async walletReset() {
        try {
            const activeBots = await SwapModel.find({ botStatus: "active" });
            if (activeBots.length === 0) {
                console.log("⚠️  No active bots found for rebalancing");
                return;
            }

            console.log(`\n🔄 Checking ${activeBots.length} active bot(s) for rebalancing...`);
            for (const bot of activeBots) {


                const heliusRes = await axios.post(HELIUS_RPC, {
                    jsonrpc: "2.0",
                    id: bot.walletAddress,
                    method: "getAssetsByOwner",
                    params: {
                        ownerAddress: bot.walletAddress,
                        page: 1,
                        limit: 1000,
                        displayOptions: {
                            showFungible: true,
                            showNativeBalance: true,
                        },
                    },
                });

                // Filter and extract specific balances: SOL, mintA, mintB
                const walletBalances = {
                    sol: {
                        mint: "So11111111111111111111111111111111111111112",
                        symbol: "SOL",
                        amount: 0,
                        amountRaw: 0,
                        priceUSD: 0,
                        valueUSD: 0,
                        decimals: 9
                    },
                    tokenA: {
                        mint: bot.mintA,
                        symbol: bot.mintASymbol || "TOKEN_A",
                        amount: 0,
                        amountRaw: 0,
                        priceUSD: 0,
                        valueUSD: 0,
                        decimals: bot.mintAdecimals || 9
                    },
                    tokenB: {
                        mint: bot.mintB,
                        symbol: bot.mintBSymbol || "TOKEN_B",
                        amount: 0,
                        amountRaw: 0,
                        priceUSD: 0,
                        valueUSD: 0,
                        decimals: bot.mintBdecimals || 9
                    }
                };

                /* -----------------------------
                    SOL BALANCE
                ----------------------------- */
                const solLamports = heliusRes.data.result?.nativeBalance?.lamports ??
                    heliusRes.data.result?.nativeBalance?.total ?? 0;
                const solAmount = solLamports / 1e9;
                const solPriceUSD = heliusRes.data.result?.nativeBalance?.total_price
                    ? (heliusRes.data.result.nativeBalance.total_price / solAmount)
                    : (heliusRes.data.result?.nativeBalance?.token_price ?? 0);
                const solValueUSD = heliusRes.data.result?.nativeBalance?.total_price ?? 0;

                walletBalances.sol = {
                    ...walletBalances.sol,
                    amount: solAmount,
                    amountRaw: solLamports,
                    priceUSD: solPriceUSD,
                    valueUSD: solValueUSD
                };

                console.log(`◎ SOL: ${solAmount.toFixed(4)} ($${solValueUSD.toFixed(2)})`);

                /* -----------------------------
                    TOKEN BALANCES (Filter for mintA and mintB only)
                ----------------------------- */
                const allTokens = (heliusRes.data.result?.items || []).filter(
                    (i) => i.interface === "FungibleToken"
                );

                // Find Token A (mintA)
                const tokenA = allTokens.find(
                    (t) => t.id === bot.mintA || t.token_info?.mint === bot.mintA
                );

                if (tokenA) {
                    const rawAmount = Number(tokenA.token_info?.balance ?? 0);
                    const decimals = tokenA.token_info?.decimals ?? bot.mintAdecimals ?? 9;
                    const price = tokenA.token_info?.price_info?.price_per_token ?? 0;
                    const uiAmount = decimals > 0 ? rawAmount / Math.pow(10, decimals) : rawAmount;
                    const valueUsd = uiAmount * price;

                    walletBalances.tokenA = {
                        ...walletBalances.tokenA,
                        amount: uiAmount,
                        amountRaw: rawAmount,
                        priceUSD: price,
                        valueUSD: valueUsd,
                        decimals: decimals
                    };

                    console.log(`🪙 ${bot.mintASymbol}: ${uiAmount.toFixed(6)} ($${valueUsd.toFixed(2)})`);
                } else {
                    console.log(`⚠️  Token A (${bot.mintA}) not found in wallet`);
                }

                // Find Token B (mintB)
                const tokenB = allTokens.find(
                    (t) => t.id === bot.mintB || t.token_info?.mint === bot.mintB
                );

                if (tokenB) {
                    const rawAmount = Number(tokenB.token_info?.balance ?? 0);
                    const decimals = tokenB.token_info?.decimals ?? bot.mintBdecimals ?? 9;
                    const price = tokenB.token_info?.price_info?.price_per_token ?? 0;
                    const uiAmount = decimals > 0 ? rawAmount / Math.pow(10, decimals) : rawAmount;
                    const valueUsd = uiAmount * price;

                    walletBalances.tokenB = {
                        ...walletBalances.tokenB,
                        amount: uiAmount,
                        amountRaw: rawAmount,
                        priceUSD: price,
                        valueUSD: valueUsd,
                        decimals: decimals
                    };

                    console.log(`🪙 ${bot.mintBSymbol}: ${uiAmount.toFixed(6)} ($${valueUsd.toFixed(2)})`);
                } else {
                    console.log(`⚠️  Token B (${bot.mintB}) not found in wallet`);
                }

                const walletTotalUsd = walletBalances.sol.valueUSD +
                    walletBalances.tokenA.valueUSD +
                    walletBalances.tokenB.valueUSD;

                //   console.log(`\n💰 Total Wallet Value: $${walletTotalUsd.toFixed(2)}`);
                //   console.log("📊 Filtered Wallet Balances:", JSON.stringify(walletBalances, null, 2));


                const difference = walletBalances.tokenA.valueUSD - walletBalances.tokenB.valueUSD;
                const absDifference = Math.abs(difference);
                console.log("difference", difference);
                console.log("absolute difference", absDifference);

                    const setting = await SettingsModel.findOne({ status: true });
      console.log("setting", setting);



      if (!setting.walletResetThreshold) {
        return console.log("stopped bot walletResetThreshold checker ");

      }

                // Rebalancing logic: If difference > $100, rebalance
                const REBALANCE_THRESHOLD =setting.walletResetThreshold; // $100 threshold
                const MAX_SWAP_AMOUNT = 50; // Max $50 per swap

                let rebalancePlan = null;
                let swapResults = [];

                if (absDifference > REBALANCE_THRESHOLD) {
                    console.log(`\n⚖️  Rebalancing needed! Difference: $${absDifference.toFixed(2)}`);

                    // Calculate target balanced value (average of both tokens)
                    const targetValue = (walletBalances.tokenA.valueUSD + walletBalances.tokenB.valueUSD) / 2;
                    console.log(`🎯 Target balanced value: $${targetValue.toFixed(2)}`);

                    let swapAmountUSD = 0;

                    if (difference > 0) {
                        console.log(`Token A has more value, swap Token A → Token B `);

                        swapAmountUSD = walletBalances.tokenA.valueUSD - targetValue; // Half the difference to balance

                    } else {
                        console.log("Token B has more value, swap Token B → Token A");

                        swapAmountUSD = walletBalances.tokenB.valueUSD - targetValue; // Half the difference to balance
                    }

                    // Calculate how much USD value needs to be swapped
                    // const swapAmountUSD = absDifference-targetValue; // Half the difference to balance
                    console.log("swapAmountUSD", swapAmountUSD);
                    const numSwaps = Math.ceil(swapAmountUSD / MAX_SWAP_AMOUNT);
                    console.log("numSwaps", numSwaps);

                    const swapSizeUSD = Math.min(MAX_SWAP_AMOUNT, swapAmountUSD);
                    console.log("swapSizeUSD", swapSizeUSD);
                    console.log(`📊 Rebalance Plan:`);
                    console.log(`   - Swap Amount Needed: $${swapAmountUSD.toFixed(2)}`);
                    console.log(`   - Number of Swaps: ${numSwaps}`);
                    console.log(`   - Swap Size: $${swapSizeUSD.toFixed(2)} per swap`);

                    // Determine swap direction
                    let inputMint, outputMint, inputSymbol, outputSymbol, inputDecimals, outputDecimals, status;

                    if (difference < 0) {
                        // Token B has more value, swap Token B → Token A
                        inputMint = bot.mintB;
                        outputMint = bot.mintA;
                        inputSymbol = bot.mintBSymbol;
                        outputSymbol = bot.mintASymbol;
                        inputDecimals = bot.mintBdecimals;
                        outputDecimals = bot.mintAdecimals;
                        status = "sell";
                        console.log(`   - Direction: ${inputSymbol} → ${outputSymbol}`);
                    } else {
                        // Token A has more value, swap Token A → Token B
                        inputMint = bot.mintA;
                        outputMint = bot.mintB;
                        inputSymbol = bot.mintASymbol;
                        outputSymbol = bot.mintBSymbol;
                        inputDecimals = bot.mintAdecimals;
                        outputDecimals = bot.mintBdecimals;
                        status = "buy";
                        console.log(`   - Direction: ${inputSymbol} → ${outputSymbol}`);
                    }

                    rebalancePlan = {
                        needed: true,
                        difference: absDifference,
                        targetValue,
                        swapAmountUSD,
                        numSwaps,
                        swapSizeUSD,
                        direction: difference < 0 ? `${inputSymbol} → ${outputSymbol}` : `${inputSymbol} → ${outputSymbol}`,
                        inputMint,
                        outputMint,
                        inputSymbol,
                        outputSymbol,
                        inputDecimals,
                        outputDecimals,
                        status
                    };

                    // Queue rebalancing swaps
                    console.log(`\n📥 Queuing ${numSwaps} rebalancing swap(s)...`);

                    for (let i = 0; i < numSwaps; i++) {
                        const currentSwapAmount = i === numSwaps - 1
                            ? swapAmountUSD - (swapSizeUSD * (numSwaps - 1)) // Last swap uses remaining amount
                            : swapSizeUSD;



                        // Determine which swap function to use
                        let swapFunction;
                        let swapParams;

                        if (
                            (bot.swapType === "single" && bot.pooltype === "Cpmm")
                            || bot.pooltype === "cpmm"
                        ) {
                            swapFunction = this.swapCpmmTokens.bind(this);
                            // swapCpmmTokens uses same parameter order, buyAmount and sellAmount in USD
                            swapParams = {
                                poolId: bot.poolId,
                                inputMintAddress: inputMint,
                                outputMintAddress: outputMint,
                                slippage: parseFloat(bot.slippage) || 0.01,
                                pooltype: bot.pooltype,
                                amount: currentSwapAmount,
                                mintASymbol: inputSymbol,
                                mintBSymbol: outputSymbol,
                                status: status,
                                mintAdecimals: inputDecimals,
                                mintBdecimals: outputDecimals,
                                swapType: bot.swapType,
                                walletAddress: bot.walletAddress,
                                swapString: bot.swapString,
                                botId: bot._id.toString()
                            };
                        } else if (
                            (bot.swapType === "single" && bot.pooltype === "Clmm")
                            || bot.pooltype === "clmm"
                        ) {
                            swapFunction = this.swapCLMMToken.bind(this);
                            // swapCLMMToken uses same parameter order, amount in USD
                            swapParams = {
                                poolId: bot.poolId,
                                inputMintAddress: inputMint,
                                outputMintAddress: outputMint,
                                slippage: parseFloat(bot.slippage) || 0.01,
                                pooltype: bot.pooltype,
                                amount: currentSwapAmount,
                                mintASymbol: inputSymbol,
                                mintBSymbol: outputSymbol,
                                status: status,
                                mintAdecimals: inputDecimals,
                                mintBdecimals: outputDecimals,
                                swapType: bot.swapType,
                                walletAddress: bot.walletAddress,
                                swapString: bot.swapString,
                                botId: bot._id.toString()
                            };
                        } else if (
                            (bot.swapType === "bundle" && bot.pooltype === "Cpmm")
                            || bot.pooltype === "cpmm"
                        ) {
                            swapFunction = this.executeBundleSwapForRebalance.bind(this);
                            // executeBundleSwapForRebalance now uses same parameter order and USD amount
                            swapParams = {
                                poolId: bot.poolId,
                                inputMintAddress: inputMint,
                                outputMintAddress: outputMint,
                                slippage: parseFloat(bot.slippage) || 0.01,
                                pooltype: bot.pooltype,
                                amount: currentSwapAmount, // USD amount (same as other functions)
                                mintASymbol: inputSymbol,
                                mintBSymbol: outputSymbol,
                                status: status,
                                mintAdecimals: inputDecimals,
                                mintBdecimals: outputDecimals,
                                swapType: bot.swapType,
                                walletAddress: bot.walletAddress,
                                swapString: bot.swapString,
                                botId: bot._id.toString(),
                                solBalance: walletBalances.sol.amount,
                                finalSol: walletBalances.sol.amount, // Will be updated after swap
                                solPriceUSD: walletBalances.sol.priceUSD
                            };
                        } else {
                            console.log(`⚠️  Unknown pooltype: ${bot.pooltype}, skipping swap`);
                            continue;
                        }

                        // Enqueue the swap
                        this.swapQueue.enqueue({
                            swapFunction: swapFunction,
                            swapParams: swapParams,
                            botId: bot._id.toString(), // Add botId at top level for easy access
                            metadata: {
                                botId: bot._id.toString(),
                                swapString: bot.swapString,
                                swapNumber: i + 1,
                                totalSwaps: numSwaps,
                                amountUSD: currentSwapAmount,
                                //   tokenAmount: tokenAmount,
                                inputSymbol: inputSymbol,
                                outputSymbol: outputSymbol,
                                delayBetweenSwaps: 2000 // 2 seconds between swaps
                            },
                            onSuccess: (result, item) => {
                                swapResults.push({
                                    swapNumber: i + 1,
                                    success: true,
                                    txId: result?.txId,
                                    amountUSD: currentSwapAmount,
                                    // tokenAmount: tokenAmount
                                });
                            },
                            onFailure: (error, item) => {
                                swapResults.push({
                                    swapNumber: i + 1,
                                    success: false,
                                    error: error.message,
                                    amountUSD: currentSwapAmount,
                                    retryCount: item.retryCount
                                });
                            }
                        });
                    }

                    console.log(`✅ ${numSwaps} swap(s) queued. Queue will process them sequentially with retry logic.`);
                    console.log(`📊 Current queue status:`, this.swapQueue.getStatus());
                } else {
                    console.log(`✓ Balance is within threshold ($${absDifference.toFixed(2)} < $${REBALANCE_THRESHOLD}), no rebalancing needed`);
                    rebalancePlan = {
                        needed: false,
                        difference: absDifference,
                        message: `Balance within threshold`
                    };
                }

                // Log summary for this bot
                console.log(`\n📊 Bot ${bot.swapString} Summary:`);
                console.log(`   - Difference: $${absDifference.toFixed(2)}`);
                console.log(`   - Rebalancing: ${rebalancePlan?.needed ? 'Queued' : 'Not needed'}`);
                if (rebalancePlan?.needed) {
                    console.log(`   - Swaps queued: ${rebalancePlan.numSwaps}`);
                    console.log(`   - Queue status:`, this.swapQueue.getStatus());
                }
            }

            console.log(`\n✅ Rebalancing check complete for ${activeBots.length} bot(s)`);
        } catch (error) {
            console.error("❌ Error in walletReset:", error);
        }
    }

    async swapCpmmTokens({
        poolId,
        inputMintAddress,
        outputMintAddress,
        slippage,
        pooltype,
        amount,
        mintASymbol,
        mintBSymbol,
        status,
        mintAdecimals,
        mintBdecimals,
        swapType,
        walletAddress,
        swapString,
        botId
    }) {
        try {
            console.log("Entered swapCpmmTokens");


            // ------------------------------
            // CONNECTION + WALLET
            // ------------------------------
            const connection = new Connection(SOLANA_RPC_URL, "confirmed");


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

            //   const inputDecimals =
            //   poolInfo.mintA.address === inputMintAddress ? mintAdecimals : mintBdecimals;

            // console.log("Using Decimals:", inputDecimals);

            //   const outputDecimals =
            //   outputMint.address === poolInfo.mintA.address
            //     ? mintAdecimals
            //     : mintBdecimals;


            //   console.log("outputMintAddress Using Decimals:", outputDecimals);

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
            // 7.5️⃣ GET INITIAL SOL BALANCE
            // ------------------------------
            const initialSolBalance = await connection.getBalance(wallet.publicKey);
            const initialSol = initialSolBalance / 1e9;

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
                // Get final SOL balance after swap
                const finalSolBalance = await connection.getBalance(wallet.publicKey);
                const finalSol = finalSolBalance / 1e9;

                // Get prices for both tokens
                const resA = await axios.get(`https://api.dexscreener.io/latest/dex/tokens/${poolInfo.mintA.address}`);
                const pairA = resA.data.pairs?.[0];
                const mintAPriceUSD = pairA ? Number(pairA.priceUsd) : 0;

                const resB = await axios.get(`https://api.dexscreener.io/latest/dex/tokens/${poolInfo.mintB.address}`);
                const pairB = resB.data.pairs?.[0];
                const mintBPriceUSD = pairB ? Number(pairB.priceUsd) : 0;

                // Determine mintA and mintB based on pool structure
                const mintA = poolInfo.mintA.address;
                const mintB = poolInfo.mintB.address;

                // Calculate amountOut
                const amountOut = swapResult.outputAmount
                    ? Number(swapResult.outputAmount.toString()) / (10 ** outputDecimals)
                    : 0;

                swapDoc = await rebalanceWalletswapModel.create({
                    swapString: swapString || wallet.publicKey.toBase58(),
                    botId: botId || '',
                    poolId,
                    mintA,
                    mintAPriceUSD,
                    mintB,
                    mintBPriceUSD,
                    amountIn: tokenUnits,
                    amountOut,
                    pooltype,
                    initialSol,
                    finalSol,
                    signature: txId,
                });

                console.log("💾 Saved Rebalance Swap:", swapDoc._id);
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


    async swapCLMMToken({
        poolId,
        inputMintAddress,
        outputMintAddress,
        slippage,
        pooltype,
        amount,
        mintASymbol,
        mintBSymbol,
        status,
        mintAdecimals,
        mintBdecimals,
        swapType,
        walletAddress,
        swapString,
        botId
    }) {
        try {
            console.log("Entered swapCLMMToken");

            //    let amount=0

            //    if(status==="buy"){
            //       amount=buyAmount;
            //    }else if(status==="sell"){
            //      amount=sellAmount;
            //    }else{
            //      throw new Error("❌ Invalid status. Please provide buy or sell status.");
            //    }



            console.log(`🚀 Starting swap: ${amount} ${inputMintAddress} -> ${outputMintAddress} in pool ${poolId}`);

            // Initialize connection
            const connection = new Connection(SOLANA_RPC_URL, 'confirmed');

            const url = `https://api.dexscreener.io/latest/dex/tokens/${inputMintAddress}`;
            // const url = `https://pro-api.solscan.io/v2.0/token/price?address=${inputMintAddress}`;

            const res = await axios.get(url);
            const data = res.data.pairs?.[0];
            if (!data) throw new Error("Token not found");

            const priceUsd = Number(data.priceUsd);
            const tokens = amount / priceUsd;

            console.log("tokens", tokens);

           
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

            console.log("outputMint", outputMint);
            console.log("outputMintdecimals", outputMint.decimals);
            console.log("inputMint", inputMint);
            console.log("inputMintdecimals", inputMint.decimals);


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

            // Get initial SOL balance before swap
            const initialSolBalance = await connection.getBalance(wallet.publicKey);
            const initialSol = initialSolBalance / 1e9;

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
                    // Get final SOL balance after swap
                    const finalSolBalance = await connection.getBalance(wallet.publicKey);
                    const finalSol = finalSolBalance / 1e9;

                    // Get prices for both tokens
                    const resA = await axios.get(`https://api.dexscreener.io/latest/dex/tokens/${pool.mintA.address}`);
                    const pairA = resA.data.pairs?.[0];
                    const mintAPriceUSD = pairA ? Number(pairA.priceUsd) : 0;

                    const resB = await axios.get(`https://api.dexscreener.io/latest/dex/tokens/${pool.mintB.address}`);
                    const pairB = resB.data.pairs?.[0];
                    const mintBPriceUSD = pairB ? Number(pairB.priceUsd) : 0;

                    // Determine mintA and mintB
                    const mintA = pool.mintA.address;
                    const mintB = pool.mintB.address;

                    // Calculate amountOut
                    const amountOut = minAmountOut.amount.raw / (10 ** outputMint.decimals);

                    const rebalanceSwap = await rebalanceWalletswapModel.create({
                        swapString: swapString || wallet.publicKey.toString(),
                        botId: botId || '',
                        poolId: poolId,
                        mintA,
                        mintAPriceUSD,
                        mintB,
                        mintBPriceUSD,
                        amountIn: tokens,
                        amountOut,
                        pooltype: finalPooltype,
                        initialSol,
                        finalSol,
                        signature: txId,
                    });

                    console.log(`💾 Rebalance swap data saved to database`);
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


    async executeBundleSwapForRebalance({
        poolId,
        inputMintAddress,
        outputMintAddress,
        slippage,
        pooltype,
        amount,
        mintASymbol,
        mintBSymbol,
        status,
        mintAdecimals,
        mintBdecimals,
        swapType,
        walletAddress,
        swapString,
        botId,
        solBalance,
        finalSol,
        solPriceUSD,
    }) {
        console.log("Entered executeBundleSwapForRebalance");

        const connection = new Connection(SOLANA_RPC_URL, "confirmed");
        // 🔐 Load encryption password
      
        const decryptedWallet = await getPrivateKeyFromWallet(walletAddress);
        console.log("decryptedWallet",decryptedWallet);
        
      
            // 🔑 Create keypair
            const keypair = Keypair.fromSecretKey(Uint8Array.from(decryptedWallet.decrypted));
      
      // 🔑 Create wallet ONCE
      const wallet = Keypair.fromSecretKey(
        Uint8Array.from(decryptedWallet.decrypted)
      );
        const raydium = await this.initRaydiumSdk(connection, wallet);

        // Convert USD amount to token amount (like other swap functions do)
        const res = await axios.get(`https://api.dexscreener.io/latest/dex/tokens/${inputMintAddress}`);
        const pair = res.data.pairs?.[0];
        if (!pair) throw new Error("Token not found on DexScreener");

        const priceUsd = Number(pair.priceUsd);
        const inputAmount = amount / priceUsd; // Convert USD to token units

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

        const SOL_TOKEN = "So11111111111111111111111111111111111111112";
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
            const rebalanceSwap = await rebalanceWalletswapModel.create({
                poolId,
                mintA: inputMintAddress,
                mintAPriceUSD: solPriceUSD,
                mintB: outputMintAddress,
                mintBPriceUSD: outputPriceUSD,
                amountIn: inputAmount,
                amountOut: actualOutputAmount,
                status: status,
                pooltype,
                swapString: swapString,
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

    /**
     * Get wallet balances for mintA, mintB, and SOL
     * Saves snapshot to MongoDB with balances and USD prices
     * @param {Object} req - Express request object
     * @param {Object} res - Express response object
     * @body {string} mintA - Mint address for token A
     * @body {string} mintB - Mint address for token B
     * @body {string} walletAddress - Wallet address to check balances
     */
    /**
     * Get wallet balance snapshot from botId
     * Fetches bot details from database and creates balance snapshot
     * @param {string} botId - MongoDB ObjectId of the bot
     */
    async getWalletBalanceSnapshot(botId, from) {
        try {
            // Validate botId
            if (!botId) {
                throw new Error("botId is required");
            }

            // Fetch bot from database
            const bot = await SwapModel.findById(botId);
            if (!bot) {
                throw new Error(`Bot with id ${botId} not found`);
            }

            // Extract bot details
            const { mintA, mintB, walletAddress, swapString } = bot;

            // Validate required fields
            if (!mintA || !mintB || !walletAddress) {
                throw new Error("Bot is missing required fields: mintA, mintB, or walletAddress");
            }

            // Validate wallet address
            let walletPubkey;
            try {
                walletPubkey = new PublicKey(walletAddress);
            } catch (error) {
                throw new Error("Invalid wallet address");
            }

            console.log(`📊 Fetching wallet balance snapshot for: ${walletAddress}`);
            console.log(`   Mint A: ${mintA}`);
            console.log(`   Mint B: ${mintB}`);

            // Initialize connection
            const connection = new Connection(SOLANA_RPC_URL, "confirmed");

            // 1️⃣ Get SOL Balance using RPC
            console.log("🔍 Fetching SOL balance...");
            const solBalanceLamports = await connection.getBalance(walletPubkey);
            const solBalance = solBalanceLamports / 1e9; // Convert lamports to SOL
            console.log(`   SOL Balance: ${solBalance.toFixed(9)} SOL`);

            // 2️⃣ Get Token Balances using RPC (check both TOKEN_PROGRAM_ID and TOKEN_2022_PROGRAM_ID)
            console.log("🔍 Fetching token balances...");

            // Fetch legacy tokens (TOKEN_PROGRAM_ID) - using getParsedTokenAccountsByOwner for easier parsing
            let legacyTokenAccounts = { value: [] };
            try {
                legacyTokenAccounts = await connection.getParsedTokenAccountsByOwner(walletPubkey, {
                    programId: TOKEN_PROGRAM_ID,
                });
                console.log(`   Found ${legacyTokenAccounts.value.length} legacy token account(s)`);
            } catch (error) {
                console.warn(`   ⚠️  Error fetching legacy tokens: ${error.message}`);
            }

            // Fetch Token-2022 tokens
            let token2022Accounts = { value: [] };
            try {
                token2022Accounts = await connection.getParsedTokenAccountsByOwner(walletPubkey, {
                    programId: TOKEN_2022_PROGRAM_ID,
                });
                console.log(`   Found ${token2022Accounts.value.length} Token-2022 account(s)`);
            } catch (error) {
                console.warn(`   ⚠️  Error fetching Token-2022 tokens: ${error.message}`);
            }

            // Combine all token accounts
            const allTokenAccounts = [...legacyTokenAccounts.value, ...token2022Accounts.value];
            console.log(`   Total token accounts: ${allTokenAccounts.length}`);

            // Find mintA and mintB balances from parsed accounts
            const mintAAccount = allTokenAccounts.find((acc) => {
                const info = acc.account?.data?.parsed?.info;
                const mint = info?.mint;
                return mint === mintA;
            });

            const mintBAccount = allTokenAccounts.find((acc) => {
                const info = acc.account?.data?.parsed?.info;
                const mint = info?.mint;
                return mint === mintB;
            });

            // Get decimals for mintA and mintB
            let mintADecimals = 9; // Default
            let mintBDecimals = 9; // Default
            let mintABalance = 0;
            let mintBBalance = 0;

            if (mintAAccount) {
                try {
                    const info = mintAAccount.account?.data?.parsed?.info;
                    const tokenAmount = info?.tokenAmount;
                    const rawAmount = tokenAmount?.amount || "0";
                    const decimals = tokenAmount?.decimals || 9;

                    mintADecimals = decimals;
                    mintABalance = Number(rawAmount) / Math.pow(10, decimals);

                    console.log(`   Mint A Balance: ${mintABalance.toFixed(6)} (raw: ${rawAmount}, decimals: ${decimals})`);
                } catch (error) {
                    console.warn(`⚠️  Could not parse mintA account: ${error.message}`);
                    console.log(`   ⚠️  Mint A account found but could not parse balance`);
                }
            } else {
                console.log(`   ⚠️  Mint A not found in wallet`);
            }

            if (mintBAccount) {
                try {
                    const info = mintBAccount.account?.data?.parsed?.info;
                    const tokenAmount = info?.tokenAmount;
                    const rawAmount = tokenAmount?.amount || "0";
                    const decimals = tokenAmount?.decimals || 9;

                    mintBDecimals = decimals;
                    mintBBalance = Number(rawAmount) / Math.pow(10, decimals);

                    console.log(`   Mint B Balance: ${mintBBalance.toFixed(6)} (raw: ${rawAmount}, decimals: ${decimals})`);
                } catch (error) {
                    console.warn(`⚠️  Could not parse mintB account: ${error.message}`);
                    console.log(`   ⚠️  Mint B account found but could not parse balance`);
                }
            } else {
                console.log(`   ⚠️  Mint B not found in wallet`);
            }

            // 3️⃣ Get Prices and Names from DexScreener API
            console.log("🔍 Fetching prices from DexScreener...");

            // Get SOL price (SOL/USD)
            const SOL_MINT = "So11111111111111111111111111111111111111112";
            const solPriceRes = await axios.get(`https://api.dexscreener.io/latest/dex/tokens/${SOL_MINT}`);
            const solPriceData = solPriceRes.data.pairs?.[0];
            const solPriceUSD = solPriceData ? Number(solPriceData.priceUsd) : 0;

            // Get mintA price and name
            let mintAPriceUSD = 0;
            let mintAName = "Unknown";
            try {
                const mintAPriceRes = await axios.get(`https://api.dexscreener.io/latest/dex/tokens/${mintA}`);
                const mintAPriceData = mintAPriceRes.data.pairs?.[0];
                if (mintAPriceData) {
                    mintAPriceUSD = Number(mintAPriceData.priceUsd) || 0;
                    mintAName = mintAPriceData.baseToken?.name || mintAPriceData.quoteToken?.name || "Unknown";
                }
            } catch (error) {
                console.warn(`⚠️  Could not fetch price for mintA: ${error.message}`);
            }

            // Get mintB price and name
            let mintBPriceUSD = 0;
            let mintBName = "Unknown";
            try {
                const mintBPriceRes = await axios.get(`https://api.dexscreener.io/latest/dex/tokens/${mintB}`);
                const mintBPriceData = mintBPriceRes.data.pairs?.[0];
                if (mintBPriceData) {
                    mintBPriceUSD = Number(mintBPriceData.priceUsd) || 0;
                    mintBName = mintBPriceData.baseToken?.name || mintBPriceData.quoteToken?.name || "Unknown";
                }
            } catch (error) {
                console.warn(`⚠️  Could not fetch price for mintB: ${error.message}`);
            }

            console.log(`   SOL Price: $${solPriceUSD.toFixed(6)}`);
            console.log(`   ${mintAName} Price: $${mintAPriceUSD.toFixed(6)}`);
            console.log(`   ${mintBName} Price: $${mintBPriceUSD.toFixed(6)}`);

            // 4️⃣ Save to MongoDB
            const balanceSnapshot = await WalletBalanceSnapshotModel.create({
                swapString,
                botId,
                walletAddress,
                mintA,
                mintAName,
                mintABalance,
                mintAPriceUSD,
                mintB,
                mintBName,
                mintBBalance,
                mintBPriceUSD,
                solBalance,
                solPriceUSD,
                from,
            });

            console.log(`✅ Balance snapshot saved to MongoDB`);

            // 5️⃣ Return response
            // return res.status(200).json({
            //     success: true,
            //     message: "Wallet balance snapshot created successfully",
            //     data: {
            //         walletAddress,
            //         [mintAName]: {
            //             balance: mintABalance,
            //             priceUSD: mintAPriceUSD,
            //             valueUSD: mintABalance * mintAPriceUSD,
            //         },
            //         [mintBName]: {
            //             balance: mintBBalance,
            //             priceUSD: mintBPriceUSD,
            //             valueUSD: mintBBalance * mintBPriceUSD,
            //         },
            //         solBalance: {
            //             balance: solBalance,
            //             priceUSD: solPriceUSD,
            //             valueUSD: solBalance * solPriceUSD,
            //         },
            //         snapshot: balanceSnapshot,
            //     },
            // });

            return balanceSnapshot;

        } catch (error) {
            console.error("❌ Error in getWalletBalanceSnapshot:", error);
            throw new Error("Error fetching wallet balance snapshot");
        }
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

    async getEncryptionPasswordFromAWS(req, res) {
        console.log("Entered getEncryptionPasswordFromAWS");

        const command = new GetSecretValueCommand({
            SecretId: "prod/dex-mm/wallet"
        });

        const response = await client.send(command);

        console.log("response", response);


        if (!response.SecretString) {
            return res.status(500).json({ error: "Secret not found" });
        }

        return res.status(200).json({ password: JSON.parse(response.SecretString).password });
    }

    // async getEncryptionPassword(req, res) {
    //     try {
    //       // Optional: extra protection
    //     //   if (req.headers["x-internal-token"] !== process.env.INTERNAL_API_TOKEN) {
    //     //     return res.status(403).json({ error: "Forbidden" });
    //     //   }
    //     console.log("Entered getEncryptionPassword");


    //     //   const password = await this.getEncryptionPasswordFromAWS();

    //     //   console.log("password", password);

    //     //   console.log("Entered getEncryptionPasswordFromAWS");

    //     const command = new GetSecretValueCommand({
    //       SecretId: "prod/dex-mm/wallet"
    //     });

    //     const response = await client.send(command);

    //     console.log("response", response);


    //     if (!response.SecretString) {
    //       return res.status(500).json({ error: "Secret not found" });
    //     }

    //      return res.status(200).json({ password: JSON.parse(response.SecretString).password });
    //     //   return res.status(200).json({ password });

    //     } catch (err) {
    //       console.error("❌ Error in getEncryptionPassword:", err);
    //       return res.status(500).json({ error: "Error getting encryption password" });
    //     }
    //   };

    async getEncryptionPassword(req, res) {
        try {
            console.log("Entered getEncryptionPassword");

            // Optional protection
            // if (req.headers["x-internal-token"] !== process.env.INTERNAL_API_TOKEN) {
            //   return res.status(403).json({ error: "Forbidden" });
            // }

            if (!cachedSecret) {
                await fetchEncryptionSecret();
            }

            return res.status(200).json({
                password: cachedSecret.password,
                lastFetchedAt,
            });

        } catch (err) {
            console.error("❌ Error in getEncryptionPassword:", err);
            return res.status(500).json({ error: "Error getting encryption password" });
        }
    }

    async getPrivateKeyFromWallet(req,res){
            try {
                const {walletAddress} = req.body
                console.log("walletAddress",walletAddress);
                
        // 🔐 Load encryption password from Secrets Manager
        const Password = await getEncryptionKeyFromSecretsManager();
        console.log("Password",Password);
        

        // 📥 Load encrypted wallet from S3
        const encryptedWallet = await getEncryptedWallet(walletAddress);
                console.log("encryptedWallet",encryptedWallet);


        // 🔓 Decrypt private key
        const decrypted = decryptPrivateKey(
            encryptedWallet,
            Password.toString()
        );
         console.log("decrypted",decrypted);


        // // 🧠 Parse secret key safely
        // const secretKeyArray =
        //     typeof decrypted === "string"
        //         ? JSON.parse(decrypted)
        //         : JSON.parse(decrypted.toString());
                
        //  console.log("secretKeyArray",secretKeyArray);

        // Convert array to Uint8Array
        const secretKey = Uint8Array.from(decrypted);
                 console.log("secretKey",secretKey);


        // Create keypair and encode to base58
        const keypair = Keypair.fromSecretKey(secretKey);
                         console.log("keypair",keypair);

        const privateKeyBase58 = bs58.encode(secretKey);
        console.log("privateKeyBase58",privateKeyBase58);
        

        console.log(`✅ Loaded private key for wallet: ${walletAddress}`);
        return privateKeyBase58;

    } catch (error) {
        console.error(`❌ Error reading wallet from S3: ${error.message}`);
        throw error;
    }
}
    

}

export default new BotController();