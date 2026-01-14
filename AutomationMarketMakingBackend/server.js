
import express from "express";
import dotenv from "dotenv";
import cors from "cors";
import bodyParser from "body-parser";
import connectToDb from "./db/config.js";
import mainRoutes from "./routes/mainRoutes.js";
import authRoutes from "./routes/authRoutes.js";
import WebSocket from "ws";
import botRoutes from "./routes/botRoutes.js";
import swapRoutes from "./routes/swapRoutes.js"
import { set } from "mongoose";
import SingleSwapModel from "./models/SwapModel.js";
import { swapCpmmTokens } from "./controller/cpmm.js";
import { swapCLMMToken } from "./controller/manualSwap.js";
import axios from "axios";
import poolWalletModel from "./models/poolWalletModel.js";
import fs from "fs/promises";
import path from "path";
import bs58 from "bs58";
import BundleRaydiumSwapcpmm from "./controller/bundleswapcpmm.js";
import mainController from "./controller/mainController.js"
import botController from "./controller/BotController.js";
// import { executeBundleSwap } from "./controller/bundleswapcpmm.js";

const bundleRaydiumSwapcpmm = new BundleRaydiumSwapcpmm();

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3005;

// Enable trust proxy to get real client IP
app.set('trust proxy', true);

app.use(cors());
// app.use(bodyParser.json());
app.use(express.json());

// Connect DB
connectToDb();

////////////////////////We///////////////////////////////////

// Variables to store prices
let currentPrice = null;
let previousPrice = null;



// Price tracking per bot: botId -> { currentPrice, previousPrice }
const botPrices = new Map(); // botId -> { currentPrice: number, previousPrice: number }

// Swap lock mechanism to prevent concurrent swaps for the same bot
const swapLocks = new Map(); // botId -> boolean

async function checkBots() {
  const bots = await SingleSwapModel.find({ botStatus: "active" });
  console.log("bots", bots);

  for (const bot of bots) {
    const botId = bot._id.toString(); // Use bot's MongoDB ID as unique identifier

    // Check if this bot is already swapping
    if (swapLocks.get(botId)) {
      console.log(`⏸️ Bot ${botId} is already swapping, skipping...`);
      continue; // Skip this bot, it's busy
    }

    // Check if bot has symbol
    if (!bot.symbol) {
      console.log(`⚠️ Bot ${botId} missing symbol, skipping...`);
      continue;
    }

    let status = "hold"; // Default status

    try {
      // Fetch price from Binance using the bot's symbol
      const url = `https://api.binance.com/api/v3/ticker/price?symbol=${bot.symbol}`;
      const res = await axios.get(url);
      
      if (!res.data || !res.data.price) {
        console.error(`❌ Price not found for symbol: ${bot.symbol} (Bot ${botId})`);
        continue;
      }

      const currentPriceUsd = parseFloat(res.data.price);

      // Get or initialize price tracking for this bot
      let priceData = botPrices.get(botId);
      if (!priceData) {
        priceData = { currentPrice: 0, previousPrice: 0 };
        botPrices.set(botId, priceData);
      }

      // Update prices
      if (priceData.currentPrice === 0) {
        priceData.previousPrice = currentPriceUsd;
      } else {
        priceData.previousPrice = priceData.currentPrice;
      }

      priceData.currentPrice = currentPriceUsd;

      console.log(`💰 Bot ${botId} (${bot.symbol}): currentPrice=${priceData.currentPrice}, previousPrice=${priceData.previousPrice}`);

      if (priceData.previousPrice !== null && priceData.currentPrice !== null) {

        // Determine if we should swap and prepare swap parameters
        let shouldSwap = false;
        let swapParams = null;
        console.log(
          `Bot ${botId} - currentPrice: ${priceData.currentPrice}, previousPrice: ${priceData.previousPrice}`
        );

        console.log("bot.thresholdPrice", bot.thresholdPrice);

        const priceChange = priceData.currentPrice - priceData.previousPrice;
        // const priceChangePercent = (priceChange / previousPrice) * 100;
        console.log("priceChange", priceChange);
       

        if(bot.tradeMode === "inverse")
          {

        if (priceChange >= bot.thresholdPrice) {
          status = "sell"; // Price increased, signal to sell
          console.log("status", status);
          shouldSwap = true;
          swapParams = {
            poolId: bot.poolId,
            inputMintAddress: bot.mintB,
            outputMintAddress: bot.mintA,
            // amount: bot.swapAmountInDollar,
            buyAmount: bot.buyAmount,
            sellAmount: bot.sellAmount,
            status: status,
            slippage: parseFloat(bot.slippage),
            mintASymbol: bot.mintASymbol,
            mintBSymbol: bot.mintBSymbol,
            pooltype: bot.pooltype,
            mintAdecimals: bot.mintAdecimals,
            mintBdecimals: bot.mintBdecimals,
            buyCount: bot.buyCount,
            sellCount: bot.sellCount,
            swapType: bot.swapType,
            walletAddress: bot.walletAddress,
          };
        } else if (priceChange <= -bot.thresholdPrice) {
          status = "buy"; // Price decreased, signal to buy
          console.log("status", status);
          shouldSwap = true;
          swapParams = {
            poolId: bot.poolId,
            inputMintAddress: bot.mintA,
            outputMintAddress: bot.mintB,
            // amount: bot.swapAmountInDollar,
            buyAmount: bot.buyAmount,
            sellAmount: bot.sellAmount,
            slippage: parseFloat(bot.slippage),
            status: status,
            mintASymbol: bot.mintASymbol,
            mintBSymbol: bot.mintBSymbol,
            pooltype: bot.pooltype,
            mintAdecimals: bot.mintAdecimals,
            mintBdecimals: bot.mintBdecimals,
            buyCount: bot.buyCount,
            sellCount: bot.sellCount,
            swapType: bot.swapType,
            walletAddress: bot.walletAddress,
          };
        } else {
          status = "hold"; // Price unchanged
        }

      } else if(bot.tradeMode === "reverse"){

        if (priceChange >= bot.thresholdPrice) {
          status = "buy"; // Price increased, signal to buy (reverse mode)
          console.log("status", status);
          shouldSwap = true;
          swapParams = {
            poolId: bot.poolId,
            inputMintAddress: bot.mintA,
            outputMintAddress: bot.mintB,
            // amount: bot.swapAmountInDollar,
            buyAmount: bot.buyAmount,
            sellAmount: bot.sellAmount,
            slippage: parseFloat(bot.slippage),
            status: status,
            mintASymbol: bot.mintASymbol,
            mintBSymbol: bot.mintBSymbol,
            pooltype: bot.pooltype,
            mintAdecimals: bot.mintAdecimals,
            mintBdecimals: bot.mintBdecimals,
            buyCount: bot.buyCount,
            sellCount: bot.sellCount,
            swapType: bot.swapType,
            walletAddress: bot.walletAddress,
          };
        } else if(priceChange <= -bot.thresholdPrice){
          status = "sell"; // Price decreased, signal to sell (reverse mode)
          console.log("status", status);
          shouldSwap = true;
          swapParams = {
            poolId: bot.poolId,
            inputMintAddress: bot.mintB,
            outputMintAddress: bot.mintA,
            // amount: bot.swapAmountInDollar,
            buyAmount: bot.buyAmount,
            sellAmount: bot.sellAmount,
            slippage: parseFloat(bot.slippage),
            status: status,
            mintASymbol: bot.mintASymbol,
            mintBSymbol: bot.mintBSymbol,
            pooltype: bot.pooltype,
            mintAdecimals: bot.mintAdecimals,
            mintBdecimals: bot.mintBdecimals,
            buyCount: bot.buyCount,
            sellCount: bot.sellCount,
            swapType: bot.swapType,
            walletAddress: bot.walletAddress,
          };
        } else {
          status = "hold"; // Price unchanged
        }
      }

        if (shouldSwap && swapParams) {
          swapLocks.set(botId, true);
          console.log(`🔒 Locked bot ${botId} for swap (${status})`);

          try {
            // Check if swapType is "single" and swapCount exists
            const swapCount = bot.swapType === "single" && bot.swapCount && typeof bot.swapCount === "number" && bot.swapCount > 0 
              ? bot.swapCount 
              : 1;

            console.log(`🔄 Executing ${swapCount} swap(s) for bot ${botId} (${status})`);

            // Execute swap swapCount times
            for (let i = 0; i < swapCount; i++) {
              console.log(`⚡ Swap ${i + 1}/${swapCount} for bot ${botId}`);

              if (bot.pooltype === "Cpmm" && bot.swapType === "single") {
                console.log("⚡ Running CPMM swap for bot", botId);
                await swapCpmmTokens(swapParams);
              } else if (bot.pooltype === "Clmm") {
                console.log("⚡ Running CLMM swap for bot", botId);
                await swapCLMMToken(swapParams);
              } else if (bot.swapType === "bundle" && bot.pooltype === "Cpmm") {
                console.log("⚡ Running Bundle swap for bot", botId);
                await bundleRaydiumSwapcpmm.executeBundleSwap(swapParams);
              } else {
                console.log(
                  `❌ Unknown pool type: ${bot.pooltype} for bot ${botId}`
                );
                break; // Exit loop if unknown pool type
              }

              // Add a small delay between swaps to avoid rate limiting (optional)
              if (i < swapCount - 1) {
                await new Promise(resolve => setTimeout(resolve, 1000)); // 1 second delay
              }
            }

            console.log(`✅ All ${swapCount} swap(s) completed for bot ${botId}`);
          } catch (swapError) {
            console.error(
              `❌ Swap failed for bot ${botId}:`,
              swapError.message
            );
          } finally {
            swapLocks.set(botId, false);
            console.log(`🔓 Unlocked bot ${botId}`);
          }
        }
      }
    } catch (error) {
      console.error(`❌ Error processing bot ${bot._id}:`, error.message);
      // Make sure to unlock if we locked it (safety measure)
      if (swapLocks.get(botId)) {
        swapLocks.set(botId, false);
        console.log(`🔓 Force unlocked bot ${botId} after error`);
      }
    }

    }
  }

setInterval(async () => {
//  console.log(`Server is running on port ${PORT}`);
 await checkBots();
 console.log("Calling bot expiry");
 await mainController.checkAndExpireBots();
 await botController.walletReset();
}, 60000);

// Routes
app.use("/api/main", mainRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/bot", botRoutes);
app.use("/api/swap",swapRoutes)


app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});
