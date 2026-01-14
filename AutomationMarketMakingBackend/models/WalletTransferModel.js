// import mongoose from "mongoose";

// const WalletTransferSchema = new mongoose.Schema({
//     swapString: {type:String,required:true},
//     botId: {type:String,required:true},
//     poolId: {type:String,required:true},
//     mintA: {type:String,required:true},
//     // mintASymbol :{type:String,required:true},
//     mintB: {type:String,required:true},
//     // mintBSymbol :{type:String,required:true},
//     slippage: {type:String,required:true},
//     amountIn: {type:Number,required:true},
//     amountOut: {type:Number,required:true},
//     pooltype: {type:String,required:true},
//     initialSol:{type:Number,required:true},
//     finalSol:{type:Number,required:true},
//     signature:{type:String,required:true}

//   }, { timestamps: true });
  
//   export default mongoose.model("WalletTransferSchema", WalletTransferSchema);
  

import mongoose from "mongoose";

const WalletTransferSchema = new mongoose.Schema({
    swapString: {type:String,required:true},
    botId: {type:String,required:true},
    poolId: {type:String,required:true},
    mintA: {type:String,required:true},
    mintAPriceUSD: {type:Number,required:true},
    mintB: {type:String,required:true},
    mintBPriceUSD :{type:Number,required:true},
    // slippage: {type:String,required:true},
    amountIn: {type:Number,required:true},
    amountOut: {type:Number,required:true},
    pooltype: {type:String,required:true},
    initialSol:{type:Number,required:true},
    finalSol:{type:Number,required:true},
    signature:{type:String,required:true},

  }, { timestamps: true });
  
  export default mongoose.model("WalletTransferSchema", WalletTransferSchema);
  