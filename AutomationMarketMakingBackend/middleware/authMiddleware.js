

import jwt from "jsonwebtoken";
import User from "../models/userModel.js";
import Permission from "../models/PermissionModel.js";

/**
 * ================================
 * API KEY AUTH (Backend → Backend)
 * ================================
 */
export const apiKeyAuth = (req, res, next) => {
  try {
    const apiKey = req.headers["x-api-key"];

    if (!apiKey) {
      return res.status(401).json({
        success: false,
        message: "API key missing",
      });
    } 

    if (apiKey !== process.env.WALLET_GEN_API_KEY) {
      return res.status(403).json({
        success: false,
        message: "Invalid API key",
      });
    }

    // Mark request as trusted backend request
    req.isBackendRequest = true;
    next();
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: "API key authentication failed",
    });
  }
};

/**
 * ================================
 * JWT AUTH (User / Admin / Subadmin)
 * ================================
 */
export const auth = async (req, res, next) => {
  try {
    // ✅ Backend request → skip JWT validation
    if (req.isBackendRequest) {
      return next();
    }

    const token = req.headers.authorization?.split(" ")[1];
    if (!token) {
      return res.status(401).json({
        success: false,
        message: "No token provided",
      });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.userId);

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "User not found",
      });
    }

    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({
      success: false,
      message: "Invalid token",
    });
  }
};

/**
 * =============================================
 * ADMIN / SUBADMIN PERMISSION VALIDATION
 * =============================================
 */
export const validateAdminOrSubadminPermission = (action) => {
  return async (req, res, next) => {
    try {
      // ✅ Backend request → full access
      if (req.isBackendRequest) {
        return next();
      }

      const user = req.user;

      // Admin → full access
      if (user.role === "admin") {
        return next();
      }

          // Admin → full access
      if (user.role === "superadmin") {
        return next();
      }


      // Block non-subadmins
      if (user.role !== "subadmin") {
        return res.status(403).json({
          success: false,
          message: "Only admins and subadmins can access this resource",
        });
      }

      // Fetch subadmin permissions
      const perms = await Permission.findById(user.permissions);

      console.log(perms, "perms");
      

      if (!perms) {
        return res.status(403).json({
          success: false,
          message: "Permissions not assigned to this subadmin",
        });
      }

      // Check specific permission
      if (!perms[action]) {
        return res.status(403).json({
          success: false,
          message: `You don't have permission to ${action}`,
        });
      }

      next();
    } catch (err) {
      console.error("Permission Check Error:", err);
      return res.status(500).json({
        success: false,
        message: "Permission middleware failed",
      });
    }
  };
};


