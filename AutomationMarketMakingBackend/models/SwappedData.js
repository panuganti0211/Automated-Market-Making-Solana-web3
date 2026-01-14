import mongoose from "mongoose";

const SwappedDataSchema = new mongoose.Schema(
  {
    poolId: { type: String, required: true },
    inputMintAddress: { type: String, required: true },
    outputMintAddress: { type: String, required: true },
    // amount: { type: Number, required: true },
    buyAmount: { type: Number },
    sellAmount: { type: Number },
    slippage: { type: Number, required: true },
    pooltype: { type: String, required: true },
    mintASymbol: { type: String, required: true },
    mintBSymbol: { type: String, required: true },
    status: { type: String, required: true },
    swapType: { type: String},
    buyCount: { type: Number },
    sellCount: { type: Number },
    transactionId: { type: String, required: true },
    amountIn: { type: Number },  // BN stored as string
    amountOutMin: { type: Number }, // BN stored as string
    observationId: { type: String },
    remainingAccounts: { type: Array, default: [] },
    ownerInfo: { type: Object, default: {} },
    txVersion: { type: String },

    // -- You can always add more --
  },
  { timestamps: true }
);

export default mongoose.model("SwappedData", SwappedDataSchema);