import mongoose from "mongoose";
 
const UserSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
    },
    email: {
      type: String,
      unique: true,
      required: true,
    },
    password: {
      type: String,
      required: true,
    },
    role: {
      type: String,
      enum: ["admin", "subadmin", "superadmin"],
      default: "subadmin",
    },
    secret: {
      type: String,
      default: null,
    },
    permissions: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Permission",
      default: null,
    }
  },
  { timestamps: true }
);
 
export default mongoose.models.User || mongoose.model("User", UserSchema);
