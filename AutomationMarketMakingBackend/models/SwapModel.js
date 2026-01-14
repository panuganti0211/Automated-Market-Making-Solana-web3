import mongoose from "mongoose";

const SwapSchema = new mongoose.Schema({
  // botName: {type:String,required:true},
  swapString: { type: String, required: true },
  // swapAmountInDollar: {type:Number,required:true},
  buyAmount: { type: Number, required: true },
  sellAmount: { type: Number, required: true },
  poolId: { type: String, required: true },
  mintA: { type: String, required: true },
  mintB: { type: String, required: true },
  slippage: { type: String, required: true },
  thresholdPrice: { type: Number, required: true },
  swapType: { type: String, enum: ["single", "bundle"], default: "single", required: true },
  walletAddress: {type:String,required:true},
  privateKey: { type: String, required: true },
  // networkId: { type: String, required: true },
  buyCount: { type: Number },
  sellCount: { type: Number },
  // networkAddress: { type: String, required: true },
  tradeMode: {
    type: String,
    enum: ["inverse", "reverse"],
    default : "inverse",
    required: false
  },
  swapCount: {
    type: Number,
  },
  symbol: { type: String, required: true },
  mintASymbol: { type: String, required: true },
  mintBSymbol: { type: String, required: true },
  botStatus: { type: String, enum: ["active", "inactive","expired"], default: "active", required: true },
  pooltype: { type: String, required: true },
  mintAdecimals: { type: Number, required: true },
  mintBdecimals: { type: Number, required: true },

}, { timestamps: true });

export default mongoose.model("SwapModel", SwapSchema);

  