import mongoose from "mongoose";

const PermissionSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    name: {type: String, default:""},
    canCreate: { type: Boolean, default: false },
    canRead:   { type: Boolean, default: true },
    canUpdate: { type: Boolean, default: false },
    canDelete: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export default mongoose.model("Permission", PermissionSchema);
