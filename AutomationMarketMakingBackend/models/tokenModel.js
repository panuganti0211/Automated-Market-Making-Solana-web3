import mongoose from "mongoose";
 
const TokenSchema = new mongoose.Schema({
    tokenName: String,
    tokenLogo: String,
    chainId: String,
    tokenSymbol: String,
    tokenAddress: String,
    tokenNumber: String, // T1, T2 …
    MWalletNumber: String,

    createdBy: {
      type: mongoose.Types.ObjectId,
      ref: "User"
    },

    
    MWalletRef: {
      type: mongoose.Types.ObjectId,
      ref: "MainWallet",
      required: true
    }
  }, { timestamps: true });
  
  export default mongoose.model("Token", TokenSchema);
  