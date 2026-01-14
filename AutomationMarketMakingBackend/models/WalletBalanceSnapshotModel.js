import mongoose from "mongoose";

const WalletBalanceSnapshotSchema = new mongoose.Schema({
  swapString: {
    type: String,
    required: true,
  },
  botId: {
    type: String,
    required: true,
  },
  walletAddress: {
    type: String,
    required: true,
  },
  mintA: {
    type: String,
    required: true,
  },
  mintAName: {
    type: String,
    required: true,
  },
  mintABalance: {
    type: Number,
    required: true,
  },
  mintAPriceUSD: {
    type: Number,
    required: true,
  },
  mintB: {
    type: String,
    required: true,
  },
  mintBName: {
    type: String,
    required: true,
  },
  mintBBalance: {
    type: Number,
    required: true,
  },
  mintBPriceUSD: {
    type: Number,
    required: true,
  },
  solBalance: {
    type: Number,
    required: true,
  },
  solPriceUSD: {
    type: Number,
    required: true,
  },
  from: {
    type: String,
    required: true,
  }
}, { timestamps: true });

export default mongoose.model("WalletBalanceSnapshot", WalletBalanceSnapshotSchema);

