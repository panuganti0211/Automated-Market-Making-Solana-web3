import mongoose from "mongoose";
 


const networkSchema = new mongoose.Schema(
    {
        chainId: {
            type: String,
            required: true,
            unique: true, // chainId must be unique
        },
        status: {
            type: Boolean,
            default: true,
        },
    },
    { timestamps: true }
);
 
export default mongoose.model("Network", networkSchema);