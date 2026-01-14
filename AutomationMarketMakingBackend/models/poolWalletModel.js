import mongoose from "mongoose";
 
const poolWalletSchema = new mongoose.Schema({
    walletId: String,     // m2-T2-P2-W1
    walletString: String, // m2-T2-P2
    address: String,
    walletNumber: String,
    MWalletAddress: String,
    tokenAddress: String,
    pairAddress: String,
    tokenName: String,
    tokenSymbol: String,
    // swapType: {type: String, enum: ["single", "bundle"], default: "single"},
    poolMintAAddress: String,
    status:{type:Number,default:0},
    poolMintASymbol: String,
    poolMintADecimals: Number,
    poolMintBDecimals: Number,
    pooltype: Array,
    mintAlogoURI: String,
    mintBlogoURI: String,
  }, { timestamps: true });
 
  export default mongoose.model("poolWalletSchema", poolWalletSchema);
 