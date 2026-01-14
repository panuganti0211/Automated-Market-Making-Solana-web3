import mongoose from "mongoose";
 
const SettingsSchema = new mongoose.Schema({
    slippage : {
        type : Number,
        default : 0
    },
    thresholdPrice : {
        type : Number,
        default : 0
    },
    status : {
        type : Boolean,
        default : false
    } ,
    botExpiryTime : {
        type : String,
        default:false
    },
    walletResetThreshold:{
        type:Number,
        default:null
    }
}, {timestamps: true});
 
 
export default mongoose.model("SettingsModel", SettingsSchema);