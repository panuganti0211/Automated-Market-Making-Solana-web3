// mainController.js
import bs58 from "bs58";
import fs from "fs/promises";
import fsSync from "fs";
import path from "path";
import MainWalletModel from "../models/MainWalletModel.js";
import Token from "../models/tokenModel.js";
import axios from "axios";
import LiquidityPools from "../models/poolModel.js";
import WalletString from "../models/walletStringModel.js";
import poolWalletSchema from "../models/poolWalletModel.js";
import Network from "../models/networkModel.js";
import { AuthController } from "../controller/AuthController 1.js";
import Permission from "../models/PermissionModel.js";
import BinanceSolPriceModel from "../models/BinanceSolPriceModel.js";
import SwapModel from "../models/SwapModel.js";
import { WalletSoltoPairController } from "./walletSoltoPair 3.js";
import BotController from "./BotController.js";
import SettingsModel from "../models/settingModel.js";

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
  transfer,
  closeAccount,
  TOKEN_PROGRAM_ID,
  TOKEN_2022_PROGRAM_ID,
  ASSOCIATED_TOKEN_PROGRAM_ID,
  transferChecked,
  getMint,
} from "@solana/spl-token";




import { vaultClient } from "../utils/vault.js";

const RPC_URL =
  `https://mainnet.helius-rpc.com/?api-key=${process.env.HELIUS_KEY}`;

// import logUserActivity  from '../controller/AuthController 1.js';

const authController = new AuthController();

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



/**
 * Read private key from walletAddress folder by wallet address
 * @param {string} walletAddress - The public key/wallet address
 * @returns {string} Base58 encoded private key
 */





class MainController {

  constructor() {
    // Queue to store expired bots for processing
    this.expiredBotsQueue = [];
    this.isProcessingQueue = false;
  }
  async createAndUpdateMainWallet(req, res) {
    try {
      const requester = req.user;
      console.log("requester", requester);

      const { _id, MWalletAddress, privateKey } = req.body;
      console.log(" _id, MWalletAddress, privateKey", _id, MWalletAddress, privateKey);


      if (!MWalletAddress || !privateKey) {
        return res.status(400).json({
          success: false,
          message: "MWalletAddress and privateKey are required",
        });
      }

      // 🔹 Validate public key (Solana)
      try {
        new PublicKey(MWalletAddress);
      } catch (err) {
        return res.status(400).json({
          success: false,
          message: "Invalid MWalletAddress",
        });
      }

      // 🔹 Validate private key (base58)
      let secretKey;
      let keypair;
      try {
        secretKey = bs58.decode(privateKey);
        keypair = Keypair.fromSecretKey(secretKey);
      } catch (err) {
        return res.status(400).json({
          success: false,
          message: "Invalid private key",
        });
      }

      // 🔐 Get encryption password from Secrets Manager
      const Password = await getEncryptionKeyFromSecretsManager();

      // 🔑 Encrypt private key bytes
      const privateKeyBytes = Array.from(keypair.secretKey);
      const privateKeyString = JSON.stringify(privateKeyBytes);
      const encryptedPrivateKey = encryptSecretKey(
        privateKeyString,
        Password.toString()
      );

      // ☁️ Upload encrypted wallet to S3
      await uploadEncryptedWallet(MWalletAddress, encryptedPrivateKey);

      // 🔄 CASE 1: UPDATE EXISTING WALLET
      if (_id) {
        const updatedWallet = await MainWalletModel.findByIdAndUpdate(
          _id,
          {
            MWalletAddress,
            // Note: privateKey is no longer stored in DB, it's stored in S3
            // Using a placeholder to satisfy model requirement (should be made optional in model)
            privateKey: "stored_in_s3",
            updatedAt: new Date(),
          },
          { new: true }
        );

        if (!updatedWallet) {
          return res.status(404).json({
            success: false,
            message: "Wallet not found for update",
          });
        }

          await authController.logUserActivity(
          requester._id,
          requester.name,
          "UPDATEMAINWALLET",
          "mainwallet updated successfully",
          req,
          requester.role
        );

        return res.status(200).json({
          success: true,
          message: "Wallet updated successfully and encrypted key stored in S3",
          data: updatedWallet,
        });
      }

      // ⭐ CASE 2: CREATE NEW WALLET (with duplicate check)

      // ❌ CHECK 1: Address already exists?
      const addressExists = await MainWalletModel.findOne({ MWalletAddress });
      if (addressExists) {
        return res.status(400).json({
          success: false,
          message: "This MWalletAddress already exists",
        });
      }

      // Note: We no longer check for duplicate privateKey in DB since it's stored in S3

      // 🚀 AUTO-GENERATE NEXT M NUMBER (m1 → m2 → m3)
      const lastWallet = await MainWalletModel.findOne().sort({
        createdAt: -1,
      });

      let nextNumber = 1;
      if (lastWallet?.MWalletNumber) {
        const numericPart = parseInt(
          lastWallet.MWalletNumber.replace("M", ""),
          10
        );
        nextNumber = numericPart + 1;
      }

      const newWallet = await MainWalletModel.create({
        MWalletAddress,
        // Note: privateKey is no longer stored in DB, it's stored in S3
        // Using a placeholder to satisfy model requirement (should be made optional in model)
        privateKey: "stored_in_s3",
        MWalletNumber: `M${nextNumber}`,
        MWalletbalance: 0,
        createdBy: requester._id,
      });

      await authController.logUserActivity(
        requester._id,
        requester.name,
        "CREATEMAINWALLET",
        "mainwallet created successfully",
        req,
        req.user.role
      );

      return res.status(200).json({
        success: true,
        message: "New main wallet created successfully",
        data: newWallet,
      });
    } catch (error) {
      console.error("Error creating/updating main wallet:", error);
      return res.status(500).json({
        success: false,
        message: "Error processing main wallet",
      });
    }
  }

  async getMainWallets(req, res) {
    try {
      const requester = req.user;
      console.log("requester", requester);

      const { MWalletNumber, page = 1, limit = 10 } = req.query;

      const pageNumber = parseInt(page, 10);
      const pageLimit = parseInt(limit, 10);
      const skip = (pageNumber - 1) * pageLimit;

      // CASE 1: Fetch single wallet by MWalletNumber (no pagination)
      if (MWalletNumber) {
        const mWallet = await MainWalletModel.findOne({ MWalletNumber }).sort({
          createdAt: -1,
        });
        if (!mWallet) {
          return res.status(404).json({
            success: false,
            message: "Main wallet not found for the given MWalletNumber",
          });
        }
        return res.status(200).json({
          success: true,
          message: "Main wallet fetched successfully",
          data: mWallet,
        });
      }

      // CASE 2: Fetch all wallets with pagination
      const totalWallets = await MainWalletModel.countDocuments();

      const mWallets = await MainWalletModel.find()
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(pageLimit);

      const totalPages = Math.ceil(totalWallets / pageLimit);

      await authController.logUserActivity(
        requester._id,
        requester.name,
        "GETMAINWALLETS",
        "mainwallets fetched successfully",
        req
      );

      return res.status(200).json({
        success: true,
        message: "All main wallets fetched successfully",
        pagination: {
          totalWallets,
          totalPages,
          currentPage: pageNumber,
          pageLimit,
        },
        data: mWallets,
      });
    } catch (error) {
      console.error(error);
      return res.status(500).json({
        success: false,
        message: "Internal Server Error",
      });
    }
  }




  async createToken(req, res) {
    try {
      const requester = req.user;
      const { chainId, tokenAddress, MWalletRef } = req.body;

      console.log("req.body", req.body);

      // 1️⃣ Required validation
      if (!chainId || !tokenAddress) {
        return res.status(400).json({
          success: false,
          message: " tokenAddress and chainId are required.",
        });
      }

      // 2️⃣ Validate chainId exists in active networks
      const activeNetwork = await Network.findOne({ chainId, status: true });
      if (!activeNetwork) {
        return res.status(400).json({
          success: false,
          message: "Invalid chainId or network is not active.",
        });
      }

      // 3️⃣ Validate Solana token address
      try {
        new PublicKey(tokenAddress);
      } catch (err) {
        return res.status(400).json({
          success: false,
          message: "Invalid tokenAddress",
        });
      }

      // const

      // 4️⃣ Check duplicate tokenAddress
      const exists = await Token.findOne({ tokenAddress });
      if (exists) {
        return res.status(400).json({
          success: false,
          message: "Token with this tokenAddress already exists.",
        });
      }

      const url = `https://api.dexscreener.com/token-pairs/v1/${chainId}/${tokenAddress}`;
      const response = await axios.get(url);
      // console.log("response",response);

      const data = response.data[0].baseToken;
      const tokenLogo = response.data[0].info
        ? response.data[0].info.imageUrl
        : "";
      console.log("data", data);
      console.log("tokenLogo", tokenLogo);
      const tokenName = data.name;
      const tokenSymbol = data.symbol;

      console.log(tokenName, tokenSymbol);

      // 5️⃣ Auto-generate token number (T1, T2, T3...)
      const lastToken = await Token.findOne().sort({ createdAt: -1 });

      let nextTokenNumber = "T1";
      if (lastToken?.tokenNumber) {
        const lastNum = parseInt(lastToken.tokenNumber.replace("T", ""));
        nextTokenNumber = `T${lastNum + 1}`;
      }

      console.log(chainId, tokenAddress, MWalletRef);

      const MWallet = await MainWalletModel.findById(MWalletRef);
      console.log("MWallet", MWallet);

      if (!MWallet) {
        return res.status(400).json({
          success: false,
          message: "Main wallet not found",
        });
      }


      // 6️⃣ Create token
      const newToken = await Token.create({
        tokenName,
        tokenSymbol,
        chainId,
        tokenAddress,
        tokenNumber: nextTokenNumber,
        tokenLogo: tokenLogo,
        MWalletNumber: MWallet.MWalletNumber,
        MWalletRef: MWalletRef,
      });

      await authController.logUserActivity(
        requester._id,
        requester.name,
        "CREATETOKEN",
        "Token created successfully",
        req,
        requester.role
      );

      return res.status(201).json({
        success: true,
        message: "Token created successfully",
        data: newToken,
      });
    } catch (error) {
      console.error("Error creating token:", error);
      return res.status(500).json({
        success: false,
        message: "Internal server error",
      });
    }
  }


  async getTokens(req, res) {
    try {
      const user = req.user;

      // ROLE CHECK → ADMIN HAS FULL ACCESS
      if (user.role === "admin" || user.role === "superadmin") {
        console.log("Admin or Superadmin allowed to read tokens");
      }

      // SUBADMIN → LOAD PERMISSIONS MANUALLY
      else if (user.role === "subadmin") {
        const permissionDoc = await Permission.findById(user.permissions);

        if (!permissionDoc || !permissionDoc.canRead) {
          return res.status(403).json({
            success: false,
            message: "Subadmin does not have permission to read tokens",
          });
        }
      }

      // NORMAL USER → BLOCK
      else {
        return res.status(403).json({
          success: false,
          message: "You are not allowed to view tokens",
        });
      }

      // MAIN LOGIC — Fetch tokens
      const requester = user;
      const {
        tokenAddress,
        tokenNumber,
        MWalletNumber,
        page = 1,
        limit = 10,
      } = req.query;

      const pageNumber = parseInt(page, 10);
      const pageLimit = parseInt(limit, 10);

      const filter = {};
      if (tokenAddress) filter.tokenAddress = tokenAddress;
      if (tokenNumber) filter.tokenNumber = tokenNumber;
      if (MWalletNumber) filter.MWalletNumber = MWalletNumber;

      const skip = (pageNumber - 1) * pageLimit;

      const tokens = await Token.find(filter)
        .skip(skip)
        .limit(pageLimit)
        .sort({ createdAt: -1 });

      const totalTokens = await Token.countDocuments(filter);
      const totalPages = Math.ceil(totalTokens / pageLimit);

      await authController.logUserActivity(
        requester._id,
        requester.name,
        "GETTOKENS",
        "Tokens retrieved successfully",
        req,
        requester.role
      );

      return res.status(200).json({
        success: true,
        message:
          tokens.length > 0
            ? "Tokens retrieved successfully"
            : "No tokens found matching the criteria",
        pagination: {
          totalTokens,
          totalPages,
          currentPage: pageNumber,
          pageLimit,
        },
        data: tokens,
      });
    } catch (error) {
      console.error("Error fetching tokens:", error);
      return res.status(500).json({
        success: false,
        message: "Internal server error",
      });
    }
  }

  async getPoolTypes(req, res) {
    try {
      const poolTypes = await LiquidityPools.distinct("pooltype");
      return res.status(200).json({
        success: true,
        message: "Pool types fetched successfully",
        data: poolTypes,
      });
    } catch (error) {
      console.error("Error fetching pool types:", error);
      return res.status(500).json({
        success: false,
        message: "Internal server error",
      });
    }
  }


  async saveLiquidityPools(req, res) {
    try {
      const { tokenAddress } = req.body;

      if (!tokenAddress) {
        return res.status(400).json({
          success: false,
          message: "tokenAddress is required",
        });
      }

      // Validate Solana address
      try {
        new PublicKey(tokenAddress);
      } catch (err) {
        return res.status(400).json({
          success: false,
          message: "Invalid tokenAddress",
        });
      }

      // Fetch token details
      const token = await Token.findOne({ tokenAddress });

      if (!token) {
        return res.status(404).json({
          success: false,
          message: "Token not found. Create token first.",
        });
      }

      // API call
      const url = `https://api-v3.raydium.io/pools/info/list-v2?mint1=${tokenAddress}&sortType=desc&size=100`;
      const response = await fetch(url);
      const data = await response.json();

      const pools = data?.data?.data || [];

      if (pools.length === 0) {
        return res.status(200).json({
          success: true,
          message: "No pools found",
          totalSaved: 0,
          data: [],
        });
      }

      let totalSaved = 0;
      const savedPools = [];

      for (const pair of pools) {
        // 🔥 Auto pool number
        const lastPool = await LiquidityPools.findOne().sort({ createdAt: -1 });

        let nextPoolNumber = "P1";
        if (lastPool?.poolNumber) {
          const num = parseInt(lastPool.poolNumber.replace("P", ""));
          nextPoolNumber = `P${num + 1}`;
        }

        const poolData = {
          pairName: pair?.mintA?.name || "Unknown",
          tokenAddress,
          tokenRef: token._id,
          pairAddress: pair.id,
          logoURI: pair?.mintA?.logoURI || "",
          symbol: pair?.mintA?.symbol || "",
          mintAAddress: pair?.mintA?.address || "",
          pooltype: pair?.pooltype?.[0] || "Unknown",
          lpPercentage: pair?.feeRate || 0,
          poolNumber: nextPoolNumber,
          tokenNumber: token.tokenNumber,
        };

        const saved = await LiquidityPools.findOneAndUpdate(
          { pairAddress: pair.id },
          poolData,
          { upsert: true, new: true }
        );

        savedPools.push(saved);
        totalSaved++;
      }

      return res.status(200).json({
        success: true,
        message: "Pools saved successfully",
        totalSaved,
        data: savedPools,
      });
    } catch (error) {
      console.error("Error saving liquidity pools:", error);
      return res.status(500).json({
        success: false,
        message: "Internal server error",
      });
    }
  }


  async addLiquidityPool(req, res) {
    const requester = req.user;

    console.log("req.body");

    const { pairAddress, tokenId } = req.body;

    console.log("req.body", req.body);

    try {
      // 1️⃣ Required validation
      if (!pairAddress) {
        return res.status(400).json({
          success: false,
          message: "All fields are required pairAddress",
        });
      }

      // const chainId = token.chainId;

      // const url=`https://api.dexscreener.com/latest/dex/pairs/${chainId}/${pairAddress}`
      const url = `https://api-v3.raydium.io/pools/info/ids?ids=${pairAddress}`;
      const response = await axios.get(url);
      // console.log("response",response);
      const data = response.data.data;
      const poolData = data[0];

      console.log("data", poolData);
      const tokenAddress = poolData.mintB.address;
      console.log("tokenAddress", tokenAddress);
      const mintBlogoURI = poolData.mintB.logoURI;
      const mintAlogoURI = poolData.mintA.logoURI;
      const pooltype = poolData.pooltype;
      const feeRate = poolData.feeRate;
      const mintBAddress = poolData.mintB.address;
      const mintAAddress = poolData.mintA.address;
      const mintASymbol = poolData.mintA.symbol;
      const mintBSymbol = poolData.mintB.symbol;
      const mintAName = poolData.mintA.name;
      const mintBName = poolData.mintB.name;
      const mintADecimals = poolData.mintA.decimals;
      const mintBDecimals = poolData.mintB.decimals;

      console.log(
        "mintASymbol",
        mintASymbol,
        "mintBSymbol",
        mintBSymbol,
        "mintAName",
        mintAName,
        "mintBName",
        mintBName
      );

      const token = await Token.findById(tokenId);
      if (!token) {
        return res.status(400).json({
          success: false,
          message: "Token not found",
        });
      }

      console.log("token", token);


      // 2️⃣ Check if liquidity pool already exists
      const existingPool = await LiquidityPools.findOne({ pairAddress });

      if (existingPool) {
        return res.status(400).json({
          success: false,
          message: "Liquidity pool with this pairAddress already exists.",
        });
      }

      const lastPool = await LiquidityPools.findOne().sort({ createdAt: -1 });

      let nextPoolNumber = "P1";
      if (lastPool?.poolNumber) {
        const lastNum = parseInt(lastPool.poolNumber.replace("P", ""));
        nextPoolNumber = `P${lastNum + 1}`;
      }

      // 3️⃣ Create new liquidity pool
      const newLiquidityPool = await LiquidityPools.create({
        tokenAddress: tokenAddress,
        pairAddress: pairAddress,
        mintBlogoURI: mintBlogoURI,
        mintAlogoURI: mintAlogoURI,
        mintAAddress: mintAAddress,
        mintBAddress: mintBAddress,
        mintASymbol: mintASymbol,
        mintBSymbol: mintBSymbol,
        mintAName: mintAName,
        mintBName: mintBName,
        pooltype: pooltype,
        feeRate: feeRate,
        poolNumber: nextPoolNumber,
        walletString: `${token.MWalletNumber}-${token.tokenNumber}-${nextPoolNumber}`,
        tokenNumber: token.tokenNumber,
        tokenId: token._id,
        MWalletNumber: token.MWalletNumber,
        mintADecimals: mintADecimals,
        mintBDecimals: mintBDecimals,
      });

      await authController.logUserActivity(
        requester._id,
        requester.name,
        "CREATELIQUIDITYPOOL",
        "Liquidity pool created successfully",
        req
      );

      return res.status(201).json({
        success: true,
        message: "Liquidity pool created successfully",
        data: newLiquidityPool,
      });
    } catch (error) {
      console.error("Error adding liquidity pool:", error);
      return res.status(500).json({
        success: false,
        message: "Internal server error",
      });
    }
  }


  async getPools(req, res) {
    try {
      const requester = req.user;
      const {
        poolId,
        tokenId,
        tokenAddress,
        poolType,
        poolNumber,
        tokenNumber,
        page = 1,
        limit = 10,
      } = req.query;

      const pageNumber = parseInt(page, 10);
      const pageLimit = parseInt(limit, 10);

      const filter = {};

      if (poolId) filter._id = poolId;
      if (tokenId) filter.tokenId = tokenId;
      if (poolType) filter.pooltype = poolType;
      if (poolNumber) filter.poolNumber = poolNumber;
      if (tokenNumber) filter.tokenNumber = tokenNumber;
      if (tokenAddress) filter.tokenAddress = tokenAddress;

      const skip = (pageNumber - 1) * pageLimit;

      const pools = await LiquidityPools.find(filter)
        .skip(skip)
        .limit(pageLimit);
      // .populate('tokens');

      const totalPools = await LiquidityPools.countDocuments(filter);
      const totalPages = Math.ceil(totalPools / pageLimit);

      await authController.logUserActivity(
        requester._id,
        requester.name,
        "GETLIQUIDITYPOOLS",
        "Liquidity pools fetched successfully",
        req
      );

      return res.status(200).json({
        success: true,
        message:
          pools.length > 0
            ? "Pools retrieved successfully"
            : "No pools found matching the criteria",
        pagination: {
          totalPools,
          totalPages,
          currentPage: pageNumber,
          pageLimit,
        },
        data: pools,
      });
    } catch (error) {
      console.error("Error fetching pools:", error);
      return res.status(500).json({
        success: false,
        message: "Server error",
        error: error.message,
      });
    }
  }



  async getTokensWithPools(req, res) {
    try {
      const user = req.user;
      const { tokenAddress, tokenNumber, page = 1, limit = 10 } = req.query;


      // FILTERS (MWalletNumber removed)
      const filter = {};
      if (tokenAddress) filter.tokenAddress = tokenAddress;
      if (tokenNumber) filter.tokenNumber = tokenNumber;

      const pageNumber = parseInt(page);
      const pageLimit = parseInt(limit);
      const skip = (pageNumber - 1) * pageLimit;

      // FETCH TOKENS
      const tokens = await Token.find(filter)
        .skip(skip)
        .limit(pageLimit)
        .sort({ createdAt: -1 });

      const totalTokens = await Token.countDocuments(filter);
      const totalPages = Math.ceil(totalTokens / pageLimit);

      const finalResult = [];
      for (const token of tokens) {
        const pools = await LiquidityPools.find({
          tokenNumber: token.tokenNumber,
        });

        // If tokenNumber is provided -> return ONLY unique pool TYPES
        if (tokenNumber) {
          const uniqueTypes = new Set();

          for (const p of pools) {
            p.pooltype.forEach((t) => uniqueTypes.add(t));
          }

          finalResult.push({
            tokenName: token.tokenName,
            tokenSymbol: token.tokenSymbol,
            tokenAddress: token.tokenAddress,
            tokenNumber: token.tokenNumber,
            poolTypes: Array.from(uniqueTypes), // <-- return only unique types
            uniquePoolTypesCount: uniqueTypes.size,
          });
        } else {
          // Otherwise → return global unique pool types per token
          const usedTypes = new Set();
          for (const p of pools) {
            p.pooltype.forEach((t) => usedTypes.add(t));
          }

          finalResult.push({
            tokenName: token.tokenName,
            tokenSymbol: token.tokenSymbol,
            tokenAddress: token.tokenAddress,
            tokenNumber: token.tokenNumber,
            pools: Array.from(usedTypes),
            uniquePoolsCount: usedTypes.size,
          });
        }
      }

      // CUSTOM MESSAGE (MWalletNumber removed)
      const message = tokenNumber
        ? "Fetched specific token with all pools"
        : "Fetched all tokens with unique pools";

      // ACTIVITY LOG
      await authController.logUserActivity(
        user._id,
        user.name,
        "GET_TOKENS",
        message,
        req,
        user.role
      );

      return res.status(200).json({
        success: true,
        message,
        totalTokens,
        totalPages,
        currentPage: pageNumber,
        pageLimit,
        data: finalResult,
      });
    } catch (error) {
      console.error("Error fetching tokens:", error);
      return res.status(500).json({
        success: false,
        message: "Internal server error",
      });
    }
  }

  async getTokensLiquidityPools(req, res) {
    try {
      const { tokenAddress, tokenNumber, pooltype, MWalletRef } = req.query;

      const filter = {};

      // 1️⃣ Build the filter based on query params
      if (tokenAddress) filter.tokenAddress = tokenAddress;
      if (tokenNumber) filter.tokenNumber = tokenNumber;
      if (MWalletRef) filter.MWalletRef = MWalletRef;
      if (pooltype) filter.pooltype = pooltype;

      // 2️⃣ Fetch filtered liquidity pools
      const liquidityPools = await LiquidityPools.find(filter);

      // 3️⃣ Get total liquidity pools count in the DB
      const totalLiquidityPools = await LiquidityPools.countDocuments();

      // 4️⃣ Get the filtered liquidity pools count
      const filteredLiquidityPools = liquidityPools.length;

      // 5️⃣ Send response with data
      return res.status(200).json({
        success: true,
        message: "Tokens and liquidity pools fetched successfully",
        totalLiquidityPools,
        filteredLiquidityPools,
        data: liquidityPools, // data is returned directly without nesting
      });
    } catch (error) {
      console.error("Error fetching tokens and liquidity pools:", error);
      return res.status(500).json({
        success: false,
        message: "Internal server error",
      });
    }
  }

  async createWalletString(req, res) {
    try {
      const requester = req.user;
      const { MWalletNumber, tokenNumber, poolNumber, count } = req.body;

      if (!MWalletNumber || !tokenNumber || !poolNumber || !count) {
        return res.status(400).json({
          success: false,
          message:
            "MWalletNumber, tokenNumber, poolNumber and count are required",
        });
      }

      const MWallet = await MainWalletModel.findOne({ MWalletNumber });
      if (!MWallet) {
        return res
          .status(400)
          .json({ success: false, message: "Main wallet not found" });
      }

      const token = await Token.findOne({ MWalletNumber, tokenNumber });
      if (!token) {
        return res
          .status(400)
          .json({ success: false, message: "Token not found" });
      }

      const pool = await LiquidityPools.findOne({ tokenNumber, poolNumber });
      if (!pool) {
        return res
          .status(400)
          .json({ success: false, message: "Pool not found" });
      }

      // Base: M1-T1-P1
      const walletStringBase = `${MWalletNumber}-${tokenNumber}-${poolNumber}`;

      // ⭐ GLOBAL W-NUMBER CHECK inside same MWalletAddress
      const lastWallet = await poolWalletSchema
        .findOne({ MWalletAddress: MWallet.MWalletAddress })
        .sort({ createdAt: -1 });

      let startIndex = 1;
      if (lastWallet) {
        const lastNum = parseInt(lastWallet.walletId.split("-W")[1]);
        startIndex = lastNum + 1;
      }

      let walletIds = [];

      for (let i = 0; i < count; i++) {
        const walletId = `${walletStringBase}-W${startIndex + i}`;
        walletIds.push(walletId);
      }
      await authController.logUserActivity(
        requester._id,
        requester.name,
        "CREATEWALLETSTRING",
        "Wallet string created successfully",
        req
      );

      return res.status(200).json({
        success: true,
        message: "Wallet strings generated successfully",
        walletStringBase,
        count,
        walletIds,
        MWalletAddress: MWallet.MWalletAddress,
        tokenAddress: token.tokenAddress,
        pairAddress: pool.pairAddress,
      });
    } catch (error) {
      console.error("Error creating wallet string:", error);
      return res.status(500).json({
        success: false,
        message: "Internal server error",
      });
    }
  }


  async updateWalletStatus(req, res) {
    try {
      const { walletIds } = req.body;

      // Validate walletIds is an array
      if (!walletIds || !Array.isArray(walletIds) || walletIds.length === 0) {
        return res.status(400).json({
          success: false,
          message: "walletIds array is required and must not be empty"
        });
      }

      // Update all wallets with the provided walletIds (status is static: 1)
      const updateResult = await poolWalletSchema.updateMany(
        { walletId: { $in: walletIds } },
        { status: 1 }
      );

      if (updateResult.matchedCount === 0) {
        return res.status(404).json({
          success: false,
          message: "No wallets found with the provided walletIds"
        });
      }

      return res.status(200).json({
        success: true,
        message: "Wallet statuses updated successfully",
        data: {
          totalRequested: walletIds.length,
          walletsFound: updateResult.matchedCount,
          walletsUpdated: updateResult.modifiedCount,
          status: 1,
          walletIds: walletIds
        }
      });
    } catch (error) {
      console.error("Error updating wallet status:", error);
      return res.status(500).json({
        success: false,
        message: "Error updating wallet status",
        error: error.message
      });
    }
  }




  async generatePoolWallets(req, res) {
    try {
      const requester = req.user;
      const { walletIds } = req.body;

      if (!walletIds || !Array.isArray(walletIds) || walletIds.length === 0) {
        return res.status(400).json({
          success: false,
          message: "walletIds array is required",
        });
      }

      // Extract walletString (m2-T1-P1)
      const walletString = walletIds[0].split("-W")[0];
      const [MWalletNumber, tokenNumber, poolNumber] = walletString.split("-");

      // Validate Main Wallet
      const MWallet = await MainWalletModel.findOne({ MWalletNumber });
      if (!MWallet) {
        return res.status(400).json({
          success: false,
          message: "Main wallet not found",
        });
      }

      // Validate Token
      const token = await Token.findOne({ tokenNumber });
      if (!token) {
        return res.status(400).json({
          success: false,
          message: "Token not found",
        });
      }

      // Validate Pool
      const pool = await LiquidityPools.findOne({ poolNumber, tokenNumber });
      if (!pool) {
        return res.status(400).json({
          success: false,
          message: "Pool not found",
        });
      }



      let wallets = [];

      // LOOP over walletIds
      for (let walletId of walletIds) {
        // If wallet already exists → block creation
        const exists = await poolWalletSchema.findOne({ walletId });
        if (exists) {
          return res.status(400).json({
            success: false,
            message: `Wallet Id already exists`,
          });
        }


        const Password =await getEncryptionKeyFromSecretsManager();
     
                console.log("Password",Password);
                console.log("Password.toString()",Password.toString());



        // Generate Solana Wallet
        const keypair = Keypair.generate();
        const address = keypair.publicKey.toBase58();
        const privateKeyBytes = Array.from(keypair.secretKey);
        console.log("privateKeyBytes",privateKeyBytes);
        

        const encryptedPrivateKey = encryptSecretKey(
          privateKeyBytes,
          Password.toString()
        );
        console.log("encryptedPrivateKey",encryptedPrivateKey);


           // 🔓 Decrypt private key
      const decrypted = decryptPrivateKey(
        encryptedPrivateKey,
        Password.toString()
      );
      console.log("decrypted",decrypted);




        // Upload encrypted wallet to S3
        // console.log(`☁️ Uploading encrypted wallet to S3 for ${address}...`);
        const s3Key = await uploadEncryptedWallet(address, encryptedPrivateKey);




        // Insert into DB
        await poolWalletSchema.create({
          walletId,
          walletString,
          address,
          MWalletAddress: MWallet.MWalletAddress,
          tokenAddress: token.tokenAddress,
          pairAddress: pool.pairAddress,
          tokenName: token.tokenName,
          tokenSymbol: token.tokenSymbol,
          poolMintAAddress: pool.mintAAddress,
          poolMintASymbol: pool.mintASymbol,
          status: 0,
          // swapType: swapType,
          poolMintADecimals: pool.mintADecimals,
          poolMintBDecimals: pool.mintBDecimals,
          pooltype: pool.pooltype,
          mintAlogoURI: pool.mintAlogoURI,
          mintBlogoURI: pool.mintBlogoURI,
        });

        // Build response for each wallet
        wallets.push({
          walletId,
          address,
          MWalletAddress: MWallet.MWalletAddress,
          tokenAddress: token.tokenAddress,
          pairAddress: pool.pairAddress,
          tokenName: token.tokenName,
          tokenSymbol: token.tokenSymbol,
          status: 0,
          // swapType: swapType,
          poolMintAAddress: pool.mintAAddress,
          poolMintASymbol: pool.mintASymbol,
          poolMintADecimals: pool.mintADecimals,
          poolMintBDecimals: pool.mintBDecimals,
          pooltype: pool.pooltype,
          mintAlogoURI: pool.mintAlogoURI,
          mintBlogoURI: pool.mintBlogoURI,
        });
      }

      await authController.logUserActivity(
        requester._id,
        requester.name,
        "GENERATEPOOLWALLETS",
        "Wallets generated successfully",
        req
      );

      return res.status(200).json({
        success: true,
        message: `${wallets.length} new wallets generated`,
        // walletString,
        wallets,
      });
    } catch (error) {
      console.error("Error generating wallets:", error);
      return res.status(500).json({
        success: false,
        message: "Error generating wallets",
        error: error.message,
      });
    }
  }

  async fetchWalletPrivateKey(req, res) {
    try {
      // const requester = req.user;
      const { address } = req.query;

      if (!address) {
        return res.status(400).json({
          success: false,
          message: "Public key (address) is required",
        });
      }

      // 🔐 Load encryption password from Secrets Manager
      const Password = await getEncryptionKeyFromSecretsManager();

      // 📥 Load encrypted wallet from S3
      const encryptedWallet = await getEncryptedWallet(address);

      // 🔓 Decrypt private key
      const decrypted = decryptPrivateKey(
        encryptedWallet,
        Password.toString()
      );

      // 🧠 Parse secret key safely
      const privateKeyArray =
        typeof decrypted === "string"
          ? JSON.parse(decrypted)
          : JSON.parse(decrypted.toString());

      if (!privateKeyArray) {
        return res.status(404).json({
          success: false,
          message: "No private key found for this wallet",
        });
      }

      // Convert to Keypair
      const keypair = Keypair.fromSecretKey(Uint8Array.from(privateKeyArray));


      return res.status(200).json({
        success: true,
        message: "Private key fetched successfully from S3",
        address: keypair.publicKey.toBase58(),
        privateKey: privateKeyArray, // return only if needed
      });
    } catch (err) {
      console.error("Error fetching private key from S3:", err.response?.body || err);

      return res.status(500).json({
        success: false,
        message: "Error fetching private key from S3",
        error: err.message,
      });
    }
  }

  async getPublicKeyFromFile(req, res) {
    try {
      const { address } = req.body;

      if (!address) {
        return res.status(400).json({
          success: false,
          message: "address is required",
        });
      }

      const filePath = path.join(WALLET_FOLDER, `${address}.json`);

      // Read private key file
      let data;
      try {
        data = await fs.readFile(filePath, "utf8");
      } catch (err) {
        return res.status(404).json({
          success: false,
          message: "Private key file not found",
        });
      }

      // Convert to Uint8Array
      const secretKeyArray = JSON.parse(data);
      console.log("secretKeyArray", secretKeyArray);
      const secretKeyUint8 = Uint8Array.from(secretKeyArray);
      console.log("secretKeyUint8", secretKeyUint8);

      // Convert to Keypair
      const keypair = Keypair.fromSecretKey(secretKeyUint8);
      console.log("keypair", keypair);
      // Get Public Key
      const publicKey = keypair.publicKey.toBase58();
      console.log("publicKey", publicKey);

      return res.status(200).json({
        success: true,
        message: "Public key fetched successfully",
        address,
        publicKey,
      });
    } catch (error) {
      console.error("Error getting public key from file:", error);
      return res.status(500).json({
        success: false,
        message: "Error getting public key from file",
        error: error.message,
      });
    }
  }



  async addNetwork(req, res) {
    try {
      const requester = req.user;
      const { networkId, chainId, status } = req.body;

      // Validation
      if (!chainId || typeof status !== "boolean") {
        return res.status(400).json({
          success: false,
          message: "chainId and status are required",
        });
      }

      let network;
      let isUpdate = false;

      // If networkId is provided, update existing network
      if (networkId) {
        network = await Network.findById(networkId);

        if (!network) {
          return res.status(404).json({
            success: false,
            message: "Network not found",
          });
        }

        // Check if chainId already exists in another network
        const chainExists = await Network.findOne({
          chainId,
          _id: { $ne: networkId }
        });

        if (chainExists) {
          return res.status(400).json({
            success: false,
            message: "This chainId already exists in another network",
          });
        }

        // Update the network
        network.chainId = chainId;
        network.status = status;
        await network.save();
        isUpdate = true;

        await authController.logUserActivity(
          requester._id,
          requester.name,
          "UPDATENETWORK",
          "Network updated successfully",
          req,
          requester.role
        );

        return res.status(200).json({
          success: true,
          message: "Network updated successfully",
          data: network,
        });
      } else {
        // Create new network - check if chainId already exists
        const chainExists = await Network.findOne({ chainId });

        if (chainExists) {
          return res.status(400).json({
            success: false,
            message: "This chainId already exists",
          });
        }

        // Create new network
        network = await Network.create({
          chainId,
          status,
        });

        await authController.logUserActivity(
          requester._id,
          requester.name,
          "CREATENETWORK",
          "Network created successfully",
          req,
          requester.role
        );

        return res.status(201).json({
          success: true,
          message: "Network created successfully",
          data: network,
        });
      }
    } catch (err) {
      return res.status(500).json({
        success: false,
        message: "Internal Server Error",
        error: err.message,
      });
    }
  }



  async getNetworks(req, res) {
    try {
      const requester = req.user;
      const { networkId, page = 1, limit = 10, status } = req.query;

      const pageNum = Number(page);
      const limitNum = Number(limit);

      if (networkId) {
        const network = await Network.findById(networkId);

        if (!network) {
          return res.status(404).json({
            success: false,
            message: "Network not found."
          });
        }

        await authController.logUserActivity(
          requester._id,
          requester.name,
          "GETNETWORK",
          "Single network fetched successfully",
          req,
          requester.role
        );

        return res.status(200).json({
          success: true,
          message: "Network fetched successfully",
          data: network
        });
      }

      // Build filter object based on status query parameter
      const filter = {};
      if (status !== undefined) {
        // Convert string to boolean if needed
        filter.status = status === 'true' || status === true;
      }

      const skip = (pageNum - 1) * limitNum;

      const [networks, totalRecords, activeNetworks] = await Promise.all([
        Network.find(filter).skip(skip).limit(limitNum),
        Network.countDocuments(filter),
        Network.find({ status: true })
      ]);

      await authController.logUserActivity(
        requester._id,
        requester.name,
        "GETNETWORK",
        "All networks fetched successfully",
        req,
        requester.role
      );

      return res.status(200).json({
        success: true,
        message: "All networks fetched successfully",
        currentPage: pageNum,
        limit: limitNum,
        totalPages: Math.ceil(totalRecords / limitNum),
        totalNetworks: totalRecords,
        activeNetworks: activeNetworks.length,
        inactiveNetworks: totalRecords - activeNetworks.length,
        data: networks
      });

    } catch (err) {
      return res.status(500).json({
        success: false,
        message: "Internal Server Error",
        error: err.message
      });
    }
  }


  async loadWallet(req, res) {
    try {
      await fs.access(WALLET_FILE); // check file exists
      const fileData = await fs.readFile(WALLET_FILE, "utf8");
      const wallets = JSON.parse(fileData);

      if (!Array.isArray(wallets) || wallets.length === 0) {
        return res.status(404).json({
          success: false,
          message: "No wallets found.",
        });
      }

      const { address } = req.query;

      //  CASE 1: address NOT provided → return ALL wallets
      if (!address) {
        return res.status(200).json({
          success: true,
          message: "All wallets fetched successfully.",
          total: wallets.length,
          wallets,
        });
      }

      //  CASE 2: address provided → return that specific wallet
      const wallet = wallets.find((w) => w.address === address);

      if (!wallet) {
        return res.status(404).json({
          success: false,
          message: "Wallet not found for given address.",
        });
      }

      // decode & verify secret key
      const secretKey = bs58.decode(wallet.secretKeyBase58);
      const keypair = Keypair.fromSecretKey(secretKey);

      return res.status(200).json({
        success: true,
        message: "Wallet fetched successfully.",
        address: keypair.publicKey.toBase58(),
        wallet,
      });
    } catch (error) {
      console.error("Error loading wallet:", error);
      return res.status(500).json({
        success: false,
        message: "Error loading wallet",
      });
    }
  }

  async reconcilation(req, res) {
    try {
      const requester = req.user;
      const { page = 1, limit = 10 } = req.query;

      const pageNumber = parseInt(page, 10);
      const pageLimit = parseInt(limit, 10);
      const skip = (pageNumber - 1) * pageLimit;

      // Get total count for pagination
      const totalWallets = await poolWalletSchema.countDocuments();

      // Apply pagination to the query
      const walletInfo = await poolWalletSchema
        .find()
        .select("walletId address")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(pageLimit);

      const finalData = [];

      for (const item of walletInfo) {
        const walletId = item.walletId;

        const [MWalletNumber, tokenNumber, poolNumber, walletNumber] =
          walletId.split("-");

        const MWallet = await MainWalletModel.findOne({ MWalletNumber });
        const token = await Token.findOne({ tokenNumber });
        const pool = await LiquidityPools.findOne({ poolNumber });
        const wallet = await poolWalletSchema.findOne({ walletId });

        finalData.push({
          walletId,
          MWalletNumber,
          tokenNumber,
          poolNumber,
          walletNumber,
          MWallet,
          token,
          pool,
          wallet,
        });
      }

      const totalPages = Math.ceil(totalWallets / pageLimit);

      await authController.logUserActivity(
        requester._id,
        requester.name,
        "RECONCILATIONWALLETS",
        "Wallet reconciliation complete",
        req
      );

      return res.status(200).json({
        success: true,
        message:
          finalData.length > 0
            ? "Wallet reconciliation complete"
            : "No wallets found for reconciliation",
        pagination: {
          totalWallets,
          totalPages,
          currentPage: pageNumber,
          pageLimit,
        },
        data: finalData,
      });
    } catch (error) {
      console.error("Error:", error);
      return res.status(500).json({
        success: false,
        message: "Error in reconciliation",
      });
    }
  }


  async getWalletInfo(req, res) {
    try {
      const { page = 1, limit = 10, walletId, ...filters } = req.query;

      const pageNumber = parseInt(page);
      const limitNumber = parseInt(limit);

      if (isNaN(pageNumber) || isNaN(limitNumber)) {
        return res.status(400).json({ message: "Invalid page or limit value" });
      }

      // If walletId is present → fetch only that wallet
      if (walletId) {
        const wallet = await poolWalletSchema.findById(walletId);
        if (!wallet) {
          return res.status(404).json({ message: "Wallet not found" });
        }

        return res.status(200).json({
          success: true,
          message: "Wallet fetched successfully",
          data: wallet,
        });
      }

      // Fields that are numeric in the database
      const numericFields = ["status", "poolMintADecimals", "poolMintBDecimals"];

      // Build filter conditions
      const filterConditions = {};

      for (let key in filters) {
        if (filters[key] !== undefined && filters[key] !== "") {

          if (numericFields.includes(key)) {
            // Convert numeric filters
            filterConditions[key] = Number(filters[key]);
          } else {
            // Regex filter for string fields
            filterConditions[key] = {
              $regex: filters[key],
              $options: "i"
            };
          }
        }
      }

      // Fetch paginated wallets (most recent first)
      const wallets = await poolWalletSchema.find(filterConditions)
        .sort({ createdAt: -1 }) // Sort by newest first
        .skip((pageNumber - 1) * limitNumber)
        .limit(limitNumber);

      const totalWallets = await poolWalletSchema.countDocuments(filterConditions);
      const totalPages = Math.ceil(totalWallets / limitNumber);

      return res.status(200).json({
        success: true,
        message: "All wallets fetched successfully",
        pagination: {
          totalWallets,
          totalPages,
          currentPage: pageNumber,
          pageLimit: limitNumber,
        },
        data: wallets,
      });

    } catch (error) {
      console.error("Error getting wallet info:", error);
      return res.status(500).json({
        success: false,
        message: "Error getting wallet info",
        error: error.message
      });
    }
  }



  async addSymbol(req, res) {
    try {
      const requester = req.user;
      const { symbol } = req.body;

      if (!symbol) {
        return res.status(400).json({
          success: false,
          message: "Symbol is required",
        });
      }

      const existingSymbol = await BinanceSolPriceModel.findOne({ Symbol: symbol });

      if (existingSymbol) {
        return res.status(400).json({
          success: false,
          message: "Symbol already exists",
        });
      }

      const newSymbol = new BinanceSolPriceModel({ Symbol: symbol });
      await newSymbol.save();

      await authController.logUserActivity(
        requester._id,
        requester.name,
        "ADD_SYMBOL",
        `${requester.name} added symbol ${symbol}`,
        req,
        requester.role
      );

      return res.status(200).json({
        success: true,
        message: "Symbol added successfully",
      });
    } catch (error) {
      console.error("Error adding symbol:", error);
      return res.status(500).json({
        success: false,
        message: "Error adding symbol",
      });
    }
  }


  async getSymbols(req, res) {
    try {
      const requester = req.user;
      const { symbol } = req.query;

      let symbols;
      if (symbol) {
        // Get specific symbol
        symbols = await BinanceSolPriceModel.find({ Symbol: symbol });
      } else {
        // Get all symbols
        symbols = await BinanceSolPriceModel.find();
      }

      await authController.logUserActivity(
        requester._id,
        requester.name,
        "GET_SYMBOLS",
        `Symbols fetched successfully ${symbol ? symbol : "all"}`,
        req,
        requester.role
      );
      return res.status(200).json({
        success: true,
        message: symbol ? "Symbol fetched successfully" : "All symbols fetched successfully",
        data: symbols,
      });
    } catch (error) {
      console.error("Error fetching symbols:", error);
      return res.status(500).json({
        success: false,
        message: "Error fetching symbols",
      });
    }
  }




  async transferAllBalancesToNewWallett(
    fromWalletAddress,
    toWalletAddress,
    swapString,
    botId
  ) {
    const FEE_BUFFER = 5_000; // lamports
    const sleep = (ms) => new Promise((res) => setTimeout(res, ms));
  
    const withTimeout = (promise, timeoutMs, errorMessage) =>
      Promise.race([
        promise,
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error(errorMessage)), timeoutMs)
        ),
      ]);
  
    const connection = new Connection(RPC_URL, "confirmed");
  
    /* ------------------ LOAD & DECRYPT WALLET ------------------ */
  

        const decryptedWallet = await getPrivateKeyFromWallet(fromWalletAddress);
        console.log("decryptedWallet",decryptedWallet);
        
  
    const fromWallet = Keypair.fromSecretKey(
      Uint8Array.from(decryptedWallet.decrypted)
    );
  
    const toPubkey = new PublicKey(toWalletAddress);
  
    console.log("🔑 FROM:", fromWallet.publicKey.toBase58());
    console.log("🎯 TO  :", toPubkey.toBase58());
  
    /* ------------------ FETCH TOKEN ACCOUNTS ------------------ */
  
    console.log("📡 Fetching token accounts...");
    let legacyTokens = { value: [] };
    let token2022Tokens = { value: [] };
  
    try {
      legacyTokens = await withTimeout(
        connection.getParsedTokenAccountsByOwner(
          fromWallet.publicKey,
          { programId: TOKEN_PROGRAM_ID }
        ),
        30000,
        "Timeout fetching legacy tokens"
      );
      console.log(`   ✅ Found ${legacyTokens.value.length} legacy token(s)`);
    } catch (e) {
      console.error("❌ Legacy token fetch failed:", e.message);
    }
  
    try {
      token2022Tokens = await withTimeout(
        connection.getParsedTokenAccountsByOwner(
          fromWallet.publicKey,
          { programId: TOKEN_2022_PROGRAM_ID }
        ),
        30000,
        "Timeout fetching token-2022 tokens"
      );
      console.log(`   ✅ Found ${token2022Tokens.value.length} token-2022 token(s)`);
    } catch (e) {
      console.error("❌ Token-2022 fetch failed:", e.message);
    }
  
    const allTokenAccounts = [
      ...legacyTokens.value,
      ...token2022Tokens.value,
    ];
  
    console.log(`📊 Total token accounts found: ${allTokenAccounts.length}`);
  
    let successful = 0;
    let failed = 0;
    let solTransferSuccess = false;
  
    /* ------------------ TOKEN TRANSFERS ------------------ */
  
    for (const acc of allTokenAccounts) {
      const info = acc.account.data.parsed.info;
      const rawAmount = info.tokenAmount.amount;
  
      if (rawAmount === "0") continue;
  
      const sourceTokenAccount = new PublicKey(acc.pubkey);
      const mintPubkey = new PublicKey(info.mint);
  
      const isToken2022 =
        acc.account.owner.toBase58() ===
        TOKEN_2022_PROGRAM_ID.toBase58();
  
      const tokenProgram = isToken2022
        ? TOKEN_2022_PROGRAM_ID
        : TOKEN_PROGRAM_ID;
  
      console.log(
        `🪙 Transferring ${info.mint} | ${isToken2022 ? "TOKEN_2022" : "LEGACY"}`
      );
  
      try {
        /* ---- Ensure destination ATA ---- */
  
        const destinationATA = await getAssociatedTokenAddress(
          mintPubkey,
          toPubkey,
          false,
          tokenProgram,
          ASSOCIATED_TOKEN_PROGRAM_ID
        );
  
        try {
          await getAccount(
            connection,
            destinationATA,
            undefined,
            tokenProgram
          );
        } catch {
          const balance = await connection.getBalance(fromWallet.publicKey);
          if (balance < 0.01 * 1e9) {
            console.warn("⚠️ Low SOL — skipping token");
            failed++;
            continue;
          }
  
          const createIx = createAssociatedTokenAccountInstruction(
            fromWallet.publicKey,
            destinationATA,
            toPubkey,
            mintPubkey,
            tokenProgram,
            ASSOCIATED_TOKEN_PROGRAM_ID
          );
  
          const tx = new Transaction().add(createIx);
          tx.feePayer = fromWallet.publicKey;
          tx.recentBlockhash = (
            await connection.getLatestBlockhash()
          ).blockhash;
  
          tx.sign(fromWallet);
  
          const sig = await connection.sendRawTransaction(tx.serialize());
          await connection.confirmTransaction(sig, "confirmed");
        }
  
        /* ---- Transfer (checked) ---- */
  
        const mintInfo = await getMint(
          connection,
          mintPubkey,
          undefined,
          tokenProgram
        );
  
        await transferChecked(
          connection,
          fromWallet,
          sourceTokenAccount,
          mintPubkey,
          destinationATA,
          fromWallet.publicKey,
          BigInt(rawAmount),
          mintInfo.decimals,
          [],
          undefined,
          tokenProgram
        );
  
        /* ---- Close source ATA (best effort) ---- */
  
        try {
          const refreshed = await getAccount(
            connection,
            sourceTokenAccount,
            undefined,
            tokenProgram
          );
  
          if (refreshed.amount === 0n) {
            await closeAccount(
              connection,
              fromWallet,
              sourceTokenAccount,
              fromWallet.publicKey,
              fromWallet.publicKey,
              [],
              tokenProgram
            );
          }
        } catch {}
  
        console.log("✅ Token transferred");
        successful++;
        await sleep(500);
      } catch (e) {
        console.error(`❌ Token transfer failed for ${info.mint}:`, e.message);
        failed++;
      }
    }
  
    /* ------------------ FINAL SOL SWEEP ------------------ */
  
    console.log("💰 Checking SOL balance...");
    try {
      const balance = await connection.getBalance(fromWallet.publicKey);
      const transferable = balance - FEE_BUFFER;
  
      if (transferable > 0) {
        const tx = new Transaction().add(
          SystemProgram.transfer({
            fromPubkey: fromWallet.publicKey,
            toPubkey,
            lamports: transferable,
          })
        );
  
        tx.feePayer = fromWallet.publicKey;
        tx.recentBlockhash = (
          await connection.getLatestBlockhash()
        ).blockhash;
  
        tx.sign(fromWallet);
  
        const sig = await connection.sendRawTransaction(tx.serialize());
        await connection.confirmTransaction(sig, "confirmed");
  
        console.log(`✅ SOL transferred: ${transferable / 1e9} SOL`);
        console.log(`🔗 https://solscan.io/tx/${sig}`);
  
        solTransferSuccess = true;
        successful++;
      }
    } catch (e) {
      console.error("❌ SOL transfer failed:", e.message);
      failed++;
    }
  
    /* ------------------ RESULT ------------------ */
  
    let status = "success";
    if (failed > 0 && successful > 0) status = "partial";
    if (failed > 0 && successful === 0) status = "failed";
  
    console.log(`📊 Transfer Summary: ${successful} successful, ${failed} failed`);
  
    return {
      status,
      successful,
      failed,
      signature: solTransferSuccess ? "SOL transferred" : null,
    };
  }


  /**
 * Internal helper method to create wallet string (extracted from createWalletString route handler)
 * @param {string} MWalletNumber - Main wallet number
 * @param {string} tokenNumber - Token number
 * @param {string} poolNumber - Pool number
 * @param {number} count - Number of wallet strings to create
 * @returns {Promise<Object>} - Object with walletIds array
     */

  async _createWalletStringInternal(MWalletNumber, tokenNumber, poolNumber, count = 1) {
    try {
      // Validate Main Wallet
      const MWallet = await MainWalletModel.findOne({ MWalletNumber });
      if (!MWallet) {
        throw new Error("Main wallet not found");
      }

      // Validate Token
      const token = await Token.findOne({ MWalletNumber, tokenNumber });
      if (!token) {
        throw new Error("Token not found");
      }

      // Validate Pool
      const pool = await LiquidityPools.findOne({ tokenNumber, poolNumber });
      if (!pool) {
        throw new Error("Pool not found");
      }

      // Base: M1-T1-P1
      const walletStringBase = `${MWalletNumber}-${tokenNumber}-${poolNumber}`;

      // ⭐ GLOBAL W-NUMBER CHECK inside same MWalletAddress
      const lastWallet = await poolWalletSchema
        .findOne({ MWalletAddress: MWallet.MWalletAddress })
        .sort({ createdAt: -1 });

      let startIndex = 1;
      if (lastWallet && lastWallet.walletId) {
        const lastNum = parseInt(lastWallet.walletId.split("-W")[1]);
        startIndex = lastNum + 1;
      }

      let walletIds = [];

      for (let i = 0; i < count; i++) {
        const walletId = `${walletStringBase}-W${startIndex + i}`;
        walletIds.push(walletId);
      }

      return {
        success: true,
        walletIds,
        walletStringBase,
        MWalletAddress: MWallet.MWalletAddress,
        tokenAddress: token.tokenAddress,
        pairAddress: pool.pairAddress
      };
    } catch (error) {
      console.error("Error in _createWalletStringInternal:", error);
      throw error;
    }
  }


  /**
   * Internal helper method to generate pool wallets (extracted from generatePoolWallets route handler)
   * @param {Array<string>} walletIds - Array of wallet IDs to generate
   * @returns {Promise<Object>} - Object with generated wallets
   */
  async _generatePoolWalletsInternal(walletIds) {
    try {
      if (!walletIds || !Array.isArray(walletIds) || walletIds.length === 0) {
        throw new Error("walletIds array is required");
      }

      // Extract walletString (M1-T1-P1) from first walletId
      const walletString = walletIds[0].split("-W")[0];
      const [MWalletNumber, tokenNumber, poolNumber] = walletString.split("-");

      // Validate Main Wallet
      const MWallet = await MainWalletModel.findOne({ MWalletNumber });
      if (!MWallet) {
        throw new Error("Main wallet not found");
      }

      // Validate Token
      const token = await Token.findOne({ tokenNumber });
      if (!token) {
        throw new Error("Token not found");
      }

      // Validate Pool
      const pool = await LiquidityPools.findOne({ poolNumber, tokenNumber });
      if (!pool) {
        throw new Error("Pool not found");
      }



      let wallets = [];

      // LOOP over walletIds
      for (let walletId of walletIds) {
 // If wallet already exists → block creation
        const exists = await poolWalletSchema.findOne({ walletId });
        if (exists) {
          return res.status(400).json({
            success: false,
            message: `Wallet Id already exists`,
          });
        }


        const Password =await getEncryptionKeyFromSecretsManager();
       
                console.log("Password",Password);
                console.log("Password.toString()",Password.toString());



        // Generate Solana Wallet
        const keypair = Keypair.generate();
        const address = keypair.publicKey.toBase58();
        const privateKeyBytes = Array.from(keypair.secretKey);
        console.log("privateKeyBytes",privateKeyBytes);
        

        const encryptedPrivateKey = encryptSecretKey(
          privateKeyBytes,
          Password.toString()
        );
        console.log("encryptedPrivateKey",encryptedPrivateKey);


           // 🔓 Decrypt private key
      const decrypted = decryptPrivateKey(
        encryptedPrivateKey,
        Password.toString()
      );
      console.log("decrypted",decrypted);


        // Upload encrypted wallet to S3
        // console.log(`☁️ Uploading encrypted wallet to S3 for ${address}...`);
        const s3Key = await uploadEncryptedWallet(address, encryptedPrivateKey);

        // Insert into DB
        await poolWalletSchema.create({
          walletId,
          walletString,
          address,
          MWalletAddress: MWallet.MWalletAddress,
          tokenAddress: token.tokenAddress,
          pairAddress: pool.pairAddress,
          tokenName: token.tokenName,
          tokenSymbol: token.tokenSymbol,
          poolMintAAddress: pool.mintAAddress,
          poolMintASymbol: pool.mintASymbol,
          status: 2,
          // swapType: swapType,
          poolMintADecimals: pool.mintADecimals,
          poolMintBDecimals: pool.mintBDecimals,
          pooltype: pool.pooltype,
          mintAlogoURI: pool.mintAlogoURI,
          mintBlogoURI: pool.mintBlogoURI,
        });

        // Build response for each wallet
        wallets.push({
          walletId,
          address,
          MWalletAddress: MWallet.MWalletAddress,
          tokenAddress: token.tokenAddress,
          pairAddress: pool.pairAddress,
          tokenName: token.tokenName,
          tokenSymbol: token.tokenSymbol,
          status: 2,
          // swapType: swapType,
          poolMintAAddress: pool.mintAAddress,
          poolMintASymbol: pool.mintASymbol,
          poolMintADecimals: pool.mintADecimals,
          poolMintBDecimals: pool.mintBDecimals,
          pooltype: pool.pooltype,
          mintAlogoURI: pool.mintAlogoURI,
          mintBlogoURI: pool.mintBlogoURI,
        });
      }
  return {
        success: true,
        wallets,
        message: `${wallets.length} new wallets generated`
      };
    } catch (error) {
      console.error("Error in _generatePoolWalletsInternal:", error);
      throw error;
    }
  }



  /**
 * Parse HH-MM-SS format to milliseconds
 * @param {string} timeFormat - Time in HH-MM-SS format (e.g., "24-00-00" for 24 hours)
 * @returns {number} - Time in milliseconds
 */
  _parseExpiryTime(timeFormat) {
    try {
      const parts = timeFormat.split("-");
      if (parts.length !== 3) {
        throw new Error("Invalid time format. Expected HH-MM-SS");
      }

      const hours = parseInt(parts[0], 10) || 0;
      const minutes = parseInt(parts[1], 10) || 0;
      const seconds = parseInt(parts[2], 10) || 0;

      if (isNaN(hours) || isNaN(minutes) || isNaN(seconds)) {
        throw new Error("Invalid time format. All parts must be numbers");
      }

      const totalMs = (hours * 60 * 60 * 1000) + (minutes * 60 * 1000) + (seconds * 1000);
      return totalMs;
    } catch (error) {
      console.error(`❌ Error parsing expiry time ${timeFormat}:`, error.message);
      // Default to 24 hours if parsing fails
      return 24 * 60 * 60 * 1000;
    }
  }

  /**
   * Check and expire bots that have reached their timeline
   * Adds expired bots to queue for processing
   * @param {string} expiryTime - Expiry time in HH-MM-SS format (e.g., "24-00-00" for 24 hours)
   * @returns {Promise<Object>} - Result object with expired bots count
   */
  async checkAndExpireBots(expiryTime = "24-00-00") {
    try {
      const setting = await SettingsModel.findOne({ status: true });
      console.log("setting", setting);



      if (!setting.botExpiryTime) {
        return console.log("stopped bot expiry checker ");

      }
      // Parse expiry time from HH-MM-SS format to milliseconds
      const timelineMs = this._parseExpiryTime(setting.botExpiryTime);

      // Fetch all active bots
      const activeBots = await SwapModel.find(
        { botStatus: "active" }
      );
      console.log("activeBots", activeBots);


      if (activeBots.length === 0) {
        console.log('✅ No active bots to check');
        return { expiredCount: 0, checkedCount: 0, queuedCount: 0 };
      }

      const now = new Date();
      const expiredBots = [];

      console.log(`🔍 Checking ${activeBots.length} active bot(s) for expiration...`);
      console.log(`⏰ Expiry Time: ${setting.botExpiryTime} (HH-MM-SS format)`);

      // Check each bot
      for (const bot of activeBots) {
        const botCreatedAt = new Date(bot.createdAt);
        const expirationTime = new Date(botCreatedAt.getTime() + timelineMs);

        // Check if bot has reached expiration time
        if (now >= expirationTime) {
          // Store bot document directly for easier access
          console.log("bot.toObject()", bot.toObject());

          expiredBots.push(bot.toObject());
        }
      }

      // Add expired bots to queue
      if (expiredBots.length > 0) {
        // Mark bots as inactive first
        const botIds = expiredBots.map(bot => bot._id);
        await SwapModel.updateMany(
          { _id: { $in: botIds } },
          { botStatus: "expired" }
        );

        // Add to queue
        this.expiredBotsQueue.push(...expiredBots);

        console.log(`✅ Found ${expiredBots.length} expired bot(s), added to queue`);
        console.log(`📋 Queue size: ${this.expiredBotsQueue.length}`);

        // Trigger queue processing if not already processing
        if (!this.isProcessingQueue) {
          this.processExpiredBotsQueue().catch(err => {
            console.error('❌ Error processing expired bots queue:', err.message);
          });
        }

        return {
          expiredCount: expiredBots.length,
          checkedCount: activeBots.length,
          queuedCount: this.expiredBotsQueue.length
        };
      } else {
        console.log(`✅ No bots expired. All ${activeBots.length} active bot(s) are still within timeline.`);
        return { expiredCount: 0, checkedCount: activeBots.length, queuedCount: 0 };
      }

    } catch (error) {
      console.error('❌ Error checking and expiring bots:', error.message);
      throw error;
    }
  }




  /**
   * Process expired bots from queue
   * Processes each bot one by one in a loop
   */
  async processExpiredBotsQueue() {
    if (this.isProcessingQueue) {
      console.log('⏸️ Queue processing already in progress, skipping...');
      return;
    }

    if (this.expiredBotsQueue.length === 0) {
      console.log('✅ Queue is empty, nothing to process');
      return;
    }

    this.isProcessingQueue = true;
    console.log(`🔄 Starting to process ${this.expiredBotsQueue.length} expired bot(s) from queue...`);

    const walletGenerationResults = [];
    let processedCount = 0;
    let failedCount = 0;

    try {
      // Process queue: for (const bot of activeBots) loop
      const activeBots = [...this.expiredBotsQueue]; // Copy queue to process
      this.expiredBotsQueue = []; // Clear queue

      for (const bot of activeBots) {
        try {
          console.log(`\n🔄 Processing expired bot: ${bot.swapString}`);

          // Split swapString to extract MWalletNumber, tokenNumber, poolNumber
          // Format: M1-T1-P1-W1
          const swapStringParts = bot.swapString.split("-");
          if (swapStringParts.length < 3) {
            console.error(`❌ Invalid swapString format: ${bot.swapString}`);
            walletGenerationResults.push({
              botId: bot._id.toString(),
              swapString: bot.swapString,
              success: false,
              error: "Invalid swapString format"
            });
            failedCount++;
            continue;
          }
          const walletId = bot.swapString;

          const updatedWallet = await poolWalletSchema.findOneAndUpdate(
            { walletId },
            { $set: { status: 3 } },
            { new: true }
          );

          if (!updatedWallet) {
            console.log("Old wallet not found");
            return false;
          }



          const MWalletNumber = swapStringParts[0]; // M1
          const tokenNumber = swapStringParts[1];   // T1
          const poolNumber = swapStringParts[2];    // P1

          console.log(`   - Extracted: MWalletNumber=${MWalletNumber}, tokenNumber=${tokenNumber}, poolNumber=${poolNumber}`);

          // Step 1: Create wallet string with count = 1
          const walletStringResult = await this._createWalletStringInternal(
            MWalletNumber,
            tokenNumber,
            poolNumber,
            1 // count = 1
          );

          if (!walletStringResult.success || !walletStringResult.walletIds || walletStringResult.walletIds.length === 0) {
            throw new Error("Failed to create wallet string");
          }

          const newWalletId = walletStringResult.walletIds[0];
          console.log(`   ✅ Created new walletId: ${newWalletId}`);

          // Step 2: Generate pool wallet
          const generateResult = await this._generatePoolWalletsInternal([newWalletId]);

          if (!generateResult.success || !generateResult.wallets || generateResult.wallets.length === 0) {
            throw new Error("Failed to generate pool wallet");
          }

          const newWalletAddress = generateResult.wallets[0].address;
          console.log(`   ✅ Generated new wallet: ${newWalletAddress}`);

          // Step 3: Transfer all balances from old wallet to new wallet
          console.log(`   💰 Transferring all balances from old wallet to new wallet...`);

          try {
            // Get old wallet info from bot
            const oldWalletAddress = bot.walletAddress;

            if (oldWalletAddress && newWalletAddress) {
              // Add timeout wrapper to prevent hanging (5 minutes max)
              const transferPromise = this.transferAllBalancesToNewWallett(
                oldWalletAddress,
                newWalletAddress,
                bot.swapString,
                bot._id.toString()
              );

              const timeoutPromise = new Promise((_, reject) => {
                setTimeout(() => reject(new Error("Transfer timeout after 5 minutes")), 5 * 60 * 1000);
              });

              let transferResult;
              try {
                transferResult = await Promise.race([transferPromise, timeoutPromise]);
              } catch (transferError) {
                console.error(`   ❌ Transfer error or timeout:`, transferError.message);
                transferResult = {
                  status: "failed",
                  successful: 0,
                  failed: 1,
                  error: transferError.message
                };
              }

              console.log(`   📊 Balance transfer result: ${transferResult.successful} successful, ${transferResult.failed} failed`);

              // Only create bot if transfer was fully successful (status === "success" and failed === 0)
              if (transferResult.status === "success" && transferResult.failed === 0) {
                console.log(`   ✅ All transfers successful, creating new bot...`);

                console.log("bot", bot);

                // Create swap bot - matching SwapModel schema exactly
                const swap = await SwapModel.create({
                  swapString: newWalletId,
                  buyAmount: bot.buyAmount,
                  sellAmount: bot.sellAmount,
                  poolId: bot.poolId,
                  mintA: bot.mintA,
                  mintB: bot.mintB,
                  slippage: bot.slippage,
                  thresholdPrice: bot.thresholdPrice,
                  swapType: bot.swapType,
                  walletAddress: newWalletAddress,
                  privateKey: "stored in s3",
                  symbol: bot.symbol,
                  buyCount: bot.buyCount,
                  sellCount: bot.sellCount,
                  tradeMode: bot.tradeMode,
                  swapCount: bot.swapCount,
                  mintASymbol: bot.mintASymbol,
                  mintBSymbol: bot.mintBSymbol,
                  botStatus: bot.botStatus || "active",
                  pooltype: bot.pooltype,
                  mintAdecimals: bot.mintAdecimals,
                  mintBdecimals: bot.mintBdecimals,
                });

                console.log("✅ swapBot created", swap);


                if (swap) {
                  await BotController.getWalletBalanceSnapshot(swap._id.toString(), "processExpiredBotsQueue");
                  console.log("Wallet balance snapshot created successfully");
                } else {
                  console.log("Wallet balance snapshot creation failed");
                }

              } else {
                console.warn(`   ⚠️ Balance transfer incomplete or failed. Status: ${transferResult.status}, Failed: ${transferResult.failed}. Bot creation skipped.`);
              }
            } else {
              console.warn(`   ⚠️ Old wallet address or private key not found, skipping balance transfer`);
            }
          } catch (transferError) {
            console.error(`   ❌ Error during balance transfer: ${transferError.message}`);
            // Don't fail the whole process if transfer fails
          }

          walletGenerationResults.push({
            botId: bot._id.toString(),
            swapString: bot.swapString,
            newWalletId: newWalletId,
            newWalletAddress: newWalletAddress,
            success: true
          });

          console.log(`   - Bot ID: ${bot._id}, SwapString: ${bot.swapString}, Created: ${bot.createdAt}`);
          console.log(`   - New Wallet ID: ${newWalletId}, Address: ${newWalletAddress}`);

          processedCount++;

        } catch (error) {
          console.error(`❌ Error processing expired bot ${bot.swapString}:`, error.message);
          walletGenerationResults.push({
            botId: bot._id.toString(),
            swapString: bot.swapString,
            success: false,
            error: error.message
          });
          failedCount++;
        }
      }

      console.log(`\n✅ Queue processing completed:`);
      console.log(`   - Processed: ${processedCount}`);
      console.log(`   - Failed: ${failedCount}`);
      console.log(`   - Total: ${activeBots.length}`);

    } catch (error) {
      console.error('❌ Error in processExpiredBotsQueue:', error.message);
    } finally {
      this.isProcessingQueue = false;
    }

    return {
      processedCount,
      failedCount,
      walletGenerationResults
    };
  }

  /**
   * Start the bot expiration checker interval
   * @param {string} expiryTime - Expiry time in HH-MM-SS format (e.g., "24-00-00" for 24 hours)
   * @returns {NodeJS.Timeout} - The interval ID
   */
  startBotExpirationChecker(expiryTime = "24-00-00") {
    // const checkInterval = 00 * 00 * 1000; // 10 minutes = 10 * 60 * 1000 ms

    console.log(`🚀 Starting bot expiration checker...`);
    console.log(`   Check interval: 10 minutes`);
    console.log(`   Expiry time: ${expiryTime} (HH-MM-SS format)`);

    // Run immediately on start
    this.checkAndExpireBots(expiryTime).catch(err => {
      console.error('❌ Error in initial bot expiration check:', err.message);
    });



    // Store interval ID so it can be cleared if needed
    this.botExpirationIntervalId = intervalId;

    return intervalId;
  }

  /**
   * Stop the bot expiration checker interval
   */
  stopBotExpirationChecker() {
    if (this.botExpirationIntervalId) {
      clearInterval(this.botExpirationIntervalId);
      this.botExpirationIntervalId = null;
      console.log('🛑 Bot expiration checker stopped');
    }
  }





}


export const saveWalletSecret = async (name, secretValue) => {
  const command = new CreateSecretCommand({
    Name: name,
    SecretString: JSON.stringify(secretValue),
  });

  try {
    await client.send(command);
  } catch (err) {
    if (err.name === "ResourceExistsException") {
      const updateCmd = new PutSecretValueCommand({
        SecretId: name,
        SecretString: JSON.stringify(secretValue),
      });
      await client.send(updateCmd);
    } else {
      throw err;
    }
  }
};

export const getWalletSecret = async (secretName) => {
  const cmd = new GetSecretValueCommand({ SecretId: secretName });
  const result = await client.send(cmd);
  return JSON.parse(result.SecretString);
};










export default new MainController();
