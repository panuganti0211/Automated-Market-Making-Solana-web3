import mongoose from "mongoose";
 
const liquidityPoolSchema = new mongoose.Schema({
  pairName: { type: String, required: false },
  tokenAddress: { type: String, required: true },
  pairAddress: { type: String, unique: true, required: true },  
  mintAlogoURI: { type: String, required: false },
  mintBlogoURI: { type: String, required: false },
  mintAAddress: { type: String, required: true },
  mintBAddress: { type: String, required: true },
  mintASymbol: { type: String, required: true },
  mintBSymbol: { type: String, required: true },
  mintAName: { type: String, required: true },
  mintBName: { type: String, required: true },
  pooltype: { type: Array },
  walletString :{type:String,required:false},
  feeRate: { type: Number, required: true },
  poolNumber: { type: String, required: true },
  tokenNumber: { type: String, required: true },
  tokenId: { type: mongoose.Types.ObjectId, ref: "Token", required: true },
  MWalletNumber: { type: String, required: true },
  mintADecimals: { type: Number, required: true },
  mintBDecimals: { type: Number, required: true },
}, { timestamps: true });
 
 
export default mongoose.model("LiquidityPools", liquidityPoolSchema);