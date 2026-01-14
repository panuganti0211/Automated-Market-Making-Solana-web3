import mongoose from "mongoose";

const BinanceSolPriceSchema = new mongoose.Schema({
    Symbol: {
        type: String,
        required: true
    },
}, { timestamps: true });
 
export default mongoose.model("BinanceSolPriceSymbol", BinanceSolPriceSchema);