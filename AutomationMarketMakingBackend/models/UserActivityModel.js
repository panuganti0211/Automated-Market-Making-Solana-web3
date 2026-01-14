import mongoose from "mongoose";

const UserActivitySchema = new mongoose.Schema(
    {
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },
        name: {
            type: String,
            default: ""
        },
        action: {
            type: String,
            required: true
        },            
        description: { type: String },
        ipAddress: { type: String },
        userAgent: { type: String },
        role: {
            type: String,
            enum: ["admin", "subadmin","superadmin"],
            default: "subadmin",
        },
    },
    { timestamps: true }
);

export default mongoose.model("UserActivity", UserActivitySchema);



// import mongoose from "mongoose";

// const UserActivitySchema = new mongoose.Schema(
//   {
//     userId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
//     action: { type: String, required: true },
//     endpoint: { type: String },
//     method: { type: String },
//     body: { type: Object },
//     ipAddress: { type: String },
//     userAgent: { type: String }
//   },
//   { timestamps: true }
// );

// export default mongoose.model("UserActivity", UserActivitySchema);
