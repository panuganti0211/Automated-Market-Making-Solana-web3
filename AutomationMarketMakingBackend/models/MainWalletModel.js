import mongoose from "mongoose";
 
const MainWalletSchema = new mongoose.Schema({
    MWalletAddress: {
        type: String,
        required: true
    },
    MWalletbalance: {
        type: Number,
        default: null
    },
    privateKey: {
        type: String,
        required: true
    },
    MWalletNumber: {
        type: String,
        default: null
    },
    createdBy: {
        type: mongoose.Types.ObjectId,
        ref: "User"
      },
}, { timestamps: true });
 
 
export default mongoose.model("MainWallet", MainWalletSchema);