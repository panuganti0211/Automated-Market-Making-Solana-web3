import mongoose from "mongoose";
 
const WalletStringSchema = new mongoose.Schema({

MWalletNumber:String,
tokenNumber:String,
poolNumber:String,
walletString:String,
MWalletAddress:String,
tokenAddress:String,
pairAddress:String,

}, { timestamps: true });

export default mongoose.model("WalletString", WalletStringSchema);
