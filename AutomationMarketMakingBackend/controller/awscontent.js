import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { Keypair } from "@solana/web3.js";
import poolWalletSchema from "../models/poolWalletSchema.js";
import MainWalletModel from "../models/MainWalletModel.js";
import Token from "../models/Token.js";
import LiquidityPools from "../models/LiquidityPools.js";

// Initialize S3 client with credentials
const s3Client = new S3Client({
  region: process.env.AWS_REGION ,
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID,       // your AWS Access Key ID
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY // your AWS Secret Access Key
  }
});

// Function to upload wallet to S3
const uploadWalletToS3 = async (address, privateKeyArray) => {
  const s3Key = `wallets/${address}.json`;
  const command = new PutObjectCommand({
    Bucket: process.env.AWS_BUCKET_NAME,
    Key: s3Key,
    Body: JSON.stringify(privateKeyArray), // store as [120,34,53,...]
    ContentType: "application/json"
  });
  await s3Client.send(command);
  return s3Key;
};

export async function generatePoolWallets(req, res) {
  try {
    const { walletIds } = req.body;

    if (!walletIds || !Array.isArray(walletIds) || walletIds.length === 0) {
      return res.status(400).json({
        success: false,
        message: "walletIds array is required",
      });
    }

    const walletString = walletIds[0].split("-W")[0];
    const [MWalletNumber, tokenNumber, poolNumber] = walletString.split("-");

    const MWallet = await MainWalletModel.findOne({ MWalletNumber });
    if (!MWallet) return res.status(400).json({ success: false, message: "Main wallet not found" });

    const token = await Token.findOne({ tokenNumber });
    if (!token) return res.status(400).json({ success: false, message: "Token not found" });

    const pool = await LiquidityPools.findOne({ poolNumber, tokenNumber });
    if (!pool) return res.status(400).json({ success: false, message: "Pool not found" });

    let wallets = [];

    for (let walletId of walletIds) {
      const walletNumber = parseInt(walletId.split("-W")[1]);

      const exists = await poolWalletSchema.findOne({ walletString, walletNumber });
      if (exists) return res.status(400).json({
        success: false,
        message: `Wallet Number W${walletNumber} already exists for ${walletString}`
      });

      // Generate Solana wallet
      const keypair = Keypair.generate();
      const address = keypair.publicKey.toBase58();
      const privateKeyBytes = Array.from(keypair.secretKey);

      // Upload private key to S3
      const s3Key = await uploadWalletToS3(address, privateKeyBytes);

      // Save metadata in DB
      await poolWalletSchema.create({
        walletId,
        walletString,
        walletNumber: "W" + walletNumber,
        address,
        privateKeyPath: s3Key,  // store S3 path
        MWalletAddress: MWallet.MWalletAddress,
        tokenAddress: token.tokenAddress,
        pairAddress: pool.pairAddress
      });

      wallets.push({
        walletId,
        address,
        MWalletAddress: MWallet.MWalletAddress,
        walletNumber,
        tokenAddress: token.tokenAddress,
        pairAddress: pool.pairAddress,
        tokenName: token.tokenName,
        tokenSymbol: token.tokenSymbol
      });
    }

    return res.status(200).json({
      success: true,
      message: `${wallets.length} new wallets generated`,
      wallets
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



// AWS_ACCESS_KEY_ID
// AWS_SECRET_ACCESS_KEY
// AWS_BUCKET_NAME
// AWS_REGION

import { S3Client, GetObjectCommand } from "@aws-sdk/client-s3";



// Function to fetch wallet private key from S3
export const getWalletFromS3 = async (address) => {
  try {
    const s3Key = `wallets/${address}.json`;

    const command = new GetObjectCommand({
      Bucket: process.env.AWS_BUCKET_NAME,
      Key: s3Key
    });

    const response = await s3Client.send(command);

    // Convert the stream to string
    const bodyContents = await response.Body.transformToString("utf-8");

    // Parse JSON array of private key bytes
    const privateKeyArray = JSON.parse(bodyContents);

    return privateKeyArray; // returns [120,34,53,...]
  } catch (error) {
    console.error("Error fetching wallet from S3:", error);
    throw new Error("Failed to fetch wallet");
  }
};


const privateKeyBytes = await getWalletFromS3("YOUR_WALLET_ADDRESS");
console.log(privateKeyBytes); // [120, 34, 53, ...]
