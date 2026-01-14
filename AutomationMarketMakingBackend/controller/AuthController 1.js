import express from 'express';
import speakeasy from 'speakeasy';
import QRCode from 'qrcode';
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import requestIp from "request-ip";

import UserActivity from '../models/UserActivityModel.js';
import Permission from '../models/PermissionModel.js';
import userModel from "../models/userModel.js";


const cleanIp = (ip) => {
    if (!ip) return null;
    const cleaned = ip.replace(/^::ffff:/, '');
    if (cleaned === '127.0.0.1' || cleaned === '::1') return null;
    return cleaned;
};

// const getDeviceIp = (req) => {
//     // REAL client IP (from trusted proxy)
//     let ip = cleanIp(req.ip);
//     if (ip) return ip;

//     // Fallback: socket IP
//     ip = cleanIp(req.socket?.remoteAddress);
//     if (ip) return ip;

//     return 'unknown';
// };



// const getDeviceIp = (req) => {
//     const ip = req.ip?.replace(/^::ffff:/, '');
//     return ip || 'unknown';
// };

const getDeviceIp = (req) => req.ip;


export class AuthController {

    generateToken = (user) => {
        return jwt.sign(
            { userId: user._id, email: user.email, role: user.role },
            process.env.JWT_SECRET,
            { expiresIn: process.env.JWT_EXPIRES_IN }
        );
    };

    // logUserActivity = async (userId, name, action, description, req, role) => {
    //     try {
    //         const clientIp = requestIp.getClientIp(req);

    //         await UserActivity.create({
    //             userId,
    //             name,
    //             action,
    //             description,
    //             ipAddress: clientIp,
    //             role: role,
    //             userAgent: req.headers["user-agent"],
    //         });

    //     } catch (err) {
    //         console.error("Activity Log Error:", err.message);
    //     }
    // };


    logUserActivity = async (userId, name, action, description, req, role) => {
        try {
            await UserActivity.create({
                userId,
                name,
                action,
                description,
                ipAddress: getDeviceIp(req),
                role,
                userAgent: req.headers['user-agent'],
            });
        } catch (err) {
            console.error('Activity Log Error:', err.message);
        }
    };


    signup = async (req, res) => {
        try {
            const { name, email, password, role } = req.body;

            if (!name || !email || !password) {
                return res.status(400).json({ error: 'Name, email, and password are required' });
            }

            if (!role || (role !== 'superadmin' && role !== 'subadmin' && role !== 'admin')) {
                return res.status(400).json({ error: 'Role must be either superadmin or subadmin or admin' });
            }


            const userExists = await userModel.findOne({ email });
            if (userExists) {
                return res.status(401).json({
                    success: false,
                    message: "'Email already exists. Please login instead.'",
                });
            }

            // Hash password
            const salt = await bcrypt.genSalt(10);
            const hashedPassword = await bcrypt.hash(password, salt);




            // For superadmin: Generate QR code but DON'T save to DB yet
            if (role === 'superadmin') {
                // Generate secret for Google Authenticator
                const secret = speakeasy.generateSecret({
                    name: `Google Authenticator (${email})`,
                    issuer: 'Wallet Generation and Monitoring System',
                });

                // Generate QR code
                const qrCodeUrl = await QRCode.toDataURL(secret.otpauth_url);

                // Store registration data temporarily (in token payload)
                const registrationData = {
                    name,
                    email: email.toLowerCase(),
                    password: hashedPassword,
                    role,
                    secret: secret.base32,
                };

                // Generate temporary JWT token with registration data (for OTP verification only)
                const tempToken = jwt.sign(
                    {
                        registrationData,
                        isRegistration: true,
                        role: 'superadmin'
                    },
                    process.env.JWT_SECRET,
                    { expiresIn: '15m' } // Short expiry for registration
                );

                res.status(201).json({
                    message: 'Please scan QR code and verify OTP to complete registration',
                    tempToken, // Temporary token for OTP verification
                    qrCode: qrCodeUrl,
                    secret: secret.base32,
                    role: 'superadmin',
                    needsOTPVerification: true, // Indicate OTP verification is required
                });
            } else {
                // CREATE USER FIRST
                const newUser = await userModel.create({
                    name,
                    email,
                    password: hashedPassword,
                    role,
                });

                // CREATE PERMISSIONS WITH userId + name
                let permissionDoc = null;

                if (role === "admin") {
                    permissionDoc = await Permission.create({
                        userId: newUser._id,
                        name: newUser.name,
                        canCreate: true,
                        canRead: true,
                        canUpdate: true,
                        canDelete: true,
                    });
                }

                if (role === "subadmin") {
                    permissionDoc = await Permission.create({
                        userId: newUser._id,
                        name: newUser.name,
                        canCreate: false,
                        canRead: true,
                        canUpdate: false,
                        canDelete: false,
                    });
                }

                // LINK USER → PERMISSION
                newUser.permissions = permissionDoc._id;
                await newUser.save();

                await this.logUserActivity(
                    newUser._id,
                    newUser.name,
                    "SIGNUP",
                    "User signed up successfully",
                    req,
                    newUser.role
                );

                const token = this.generateToken(newUser);

                return res.status(201).json({
                    success: true,
                    message: "Signup successful",
                    newUser,
                    token,
                });
            }

        } catch (err) {
            console.error("Signup Error:", err);
            return res.status(500).json({
                success: false,
                message: "Internal server error",
            });
        }
    };


    verifyRegistration = async (req, res) => {
        try {
            const { tempToken, otp } = req.body;

            if (!tempToken || !otp) {
                return res.status(400).json({ error: 'Token and OTP are required' });
            }

            // Verify temporary token
            let decoded;
            try {
                decoded = jwt.verify(tempToken, process.env.JWT_SECRET);
            } catch (error) {
                return res.status(401).json({ error: 'Invalid or expired token. Please register again.' });
            }

            // Check if this is a registration token for superadmin
            if (!decoded.isRegistration || decoded.role !== 'superadmin') {
                return res.status(400).json({ error: 'Invalid token for registration verification' });
            }

            if (!decoded.registrationData) {
                return res.status(400).json({ error: 'Registration data not found. Please register again.' });
            }

            const { name, email, password, role, secret } = decoded.registrationData;

            // Check if user already exists (in case they try to register again)
            const existingUser = await userModel.findOne({ email: email.toLowerCase() });
            if (existingUser) {
                return res.status(400).json({ error: 'Email already exists. Please login instead.' });
            }

            // Verify OTP
            if (!secret) {
                return res.status(400).json({ error: 'Secret not found. Please register again.' });
            }

            const verified = speakeasy.totp.verify({
                secret: secret,
                encoding: 'base32',
                token: otp,
                window: 2,
            });

            if (!verified) {
                // OTP verification failed - don't save to DB
                return res.status(401).json({
                    error: 'Invalid OTP. Registration cancelled. Please try again.'
                });
            }

            // OTP verified - NOW save to DB
            const newUser = new userModel({
                name,
                email: email.toLowerCase(),
                password,
                role,
                secret: secret,
            });

            // CREATE PERMISSIONS WITH userId + name
            let permissionDoc = null;

            if (role === "superadmin") {
                permissionDoc = await Permission.create({
                    userId: newUser._id,
                    name: newUser.name,
                    canCreate: true,
                    canRead: true,
                    canUpdate: true,
                    canDelete: true,
                });
            }


            // LINK USER → PERMISSION
            newUser.permissions = permissionDoc._id;
            await newUser.save();

            await this.logUserActivity(
                newUser._id,
                newUser.name,
                "VERIFICATION",
                "User verified successfully",
                req,
                newUser.role
            );

            const token = this.generateToken(newUser);

            return res.status(201).json({
                success: true,
                message: "Verification successful",
                newUser,
                token,
            });

        } catch (error) {
            console.error('Verify registration error:', error);
            res.status(500).json({ error: 'Server error during verification' });
        }
    }


 login = async (req, res) => {
        try {
            const { email, password } = req.body;

            const user = await userModel.findOne({ email }).populate("permissions");;
            if (!user) {
                return res.status(401).json({
                    success: false,
                    message: "User not found",
                });
            }

            const isMatch = await bcrypt.compare(password, user.password);
            if (!isMatch) {
                return res.status(401).json({
                    success: false,
                    message: "Invalid password",
                });
            }

            // For superadmin: Generate QR code but DON'T save to DB yet
            if (user.role === 'superadmin' && !user.secret) {
                // Generate secret for Google Authenticator
                const secret = speakeasy.generateSecret({
                    name: `Google Authenticator (${email})`,
                    issuer: 'Wallet Generation and Monitoring System',
                });

                // Generate QR code
                const qrCodeUrl = await QRCode.toDataURL(secret.otpauth_url);

                // const updatedUser = await userModel.findOneAndUpdate(
                //     { email: email },
                //     { secret: secret.base32 },
                //     { new: true } // returns updated document
                // );
                // // console.log("updatedUser",updatedUser);



                const tempToken = jwt.sign(
                    { userId: user._id, email: user.email, isLogin: true, secret: secret.base32 },
                    process.env.JWT_SECRET,
                    { expiresIn: '1m' } // Short expiry for login
                );
                // CREATE PERMISSIONS WITH userId + name

                if (user.role === "superadmin") {
                    const permissionDoc = await Permission.findOneAndUpdate(
                        { userId: user._id }, // filter
                        {
                            name: user.name,
                            canCreate: true,
                            canRead: true,
                            canUpdate: true,
                            canDelete: true,
                        },
                        {
                            new: true,        // return updated document
                            upsert: false,    // do NOT create if not exists (change to true if needed)
                        }
                    );
                }


                res.status(201).json({
                    message: 'Please scan QR code and verify OTP to complete registration',
                    tempToken, // Temporary token for OTP verification
                    qrCode: qrCodeUrl,
                    secret: secret.base32,
                    role: 'superadmin',
                    needsOTPVerification: true, // Indicate OTP verification is required
                });
            } else if (user.role === "superadmin" && user.secret) {

                // Password verified, OTP required for superadmin
                // Generate temporary token for OTP verification
                const tempToken = jwt.sign(
                    { userId: user._id, email: user.email, isLogin: true },
                    process.env.JWT_SECRET,
                    { expiresIn: '1m' } // Short expiry for login
                );

                return res.status(200).json({
                    message: 'Password verified. Please enter OTP from Google Authenticator.',
                    tempToken, // Temporary token for OTP verification
                    user: {
                        id: user._id,
                        name: user.name,
                        email: user.email,
                        role: user.role,
                    },
                    requiresOTP: true, // OTP is required
                });
            } else {
                const token = this.generateToken(user);
                // Log activity
                await this.logUserActivity(user._id, user.name, "LOGIN", "User logged in successfully", req, user.role);

                let permissions = null;

                if (user.role === "admin") {
                    // FULL ACCESS (simple response)
                    permissions = {
                        canCreate: true,
                        canRead: true,
                        canUpdate: true,
                        canDelete: true,
                    };
                } else if (user.role === "subadmin") {
                    // RETURN PERMISSIONS EXACTLY AS STORED
                    if (user.permissions) {
                        permissions = {
                            canCreate: user.permissions.canCreate,
                            canRead: user.permissions.canRead,
                            canUpdate: user.permissions.canUpdate,
                            canDelete: user.permissions.canDelete,
                        };
                    } else {
                        // If no permissions doc found
                        permissions = {
                            canCreate: false,
                            canRead: false,
                            canUpdate: false,
                            canDelete: false,
                        };
                    }
                }

                return res.status(200).json({
                    success: true,
                    message: "Login successful",
                    user: {
                        id: user._id,
                        name: user.name,
                        email: user.email,
                        role: user.role,
                    },
                    token,
                    permissions,
                });
            }



        } catch (err) {
            console.error("Login Error:", err);
            return res.status(500).json({
                success: false,
                message: "Internal server error",
            });
        }
    };


    verifyLogin = async (req, res) => {
        try {
            console.log("/verify-login route hit");
            const { tempToken, otp } = req.body;

            if (!tempToken || !otp) {
                return res.status(400).json({ error: 'Token and OTP are required' });
            }

            // Verify temporary token
            let decoded;
            try {
                decoded = jwt.verify(tempToken, process.env.JWT_SECRET);
            } catch (error) {
                return res.status(401).json({ error: 'Invalid or expired token. Please login again.' });
            }

            // Check if this is a login token (either regular login or setup during login)
            if (!decoded) {
                return res.status(400).json({ error: 'Invalid token for login verification' });
            }

            // Get user
            const user = await userModel.findById(decoded.userId);
            if (!user) {
                return res.status(404).json({ error: 'User not found' });
            }

            // Check role - only superadmin can login
            if (user.role !== 'superadmin') {
                return res.status(403).json({
                    error: 'Access Denied',
                    message: 'Only superadmin users can login.'
                });
            }

            // Verify OTP
            // if (!user.secret) {
            //     return res.status(400).json({ error: 'Google Authenticator is not set up.' });
            // }
            console.log("decoded", decoded);
            let verified = "";

            if (!user.secret) {


                verified = speakeasy.totp.verify({
                    secret: decoded.secret,
                    encoding: 'base32',
                    token: otp,
                    window: 2,
                });

                const updatedUser = await userModel.findOneAndUpdate(
                    { email: user.email },
                    { secret: decoded.secret },
                    { new: true } // returns updated document
                );
                console.log("updatedUser", updatedUser);

            } else {



                verified = speakeasy.totp.verify({
                    secret: user.secret,
                    encoding: 'base32',
                    token: otp,
                    window: 2,
                });


            }




            if (!verified) {
                return res.status(401).json({ error: 'Invalid OTP. Please try again.' });
            }



            const token = this.generateToken(user);
            // Log activity
            await this.logUserActivity(user._id, user.name, "LOGIN", "User logged in successfully", req, user.role);

            let permissions = null;

            if (user.role === "superadmin") {
                // FULL ACCESS (simple response)
                permissions = {
                    canCreate: true,
                    canRead: true,
                    canUpdate: true,
                    canDelete: true,
                };
            }

            return res.status(200).json({
                success: true,
                message: "Login successful",
                user: {
                    id: user._id,
                    name: user.name,
                    email: user.email,
                    role: user.role,
                },
                token,
                permissions,
            });
        } catch (error) {
            console.error('Verify login error:', error);
            res.status(500).json({ error: 'Server error during login verification' });
        }
    }



    assignPermissions = async (req, res) => {
        try {
            const requester = req.user;
            const { userId, permissions } = req.body;

            // Target must be a subadmin
            const targetUser = await userModel.findById(userId);
            if (!targetUser || targetUser.role !== "subadmin") {
                return res.status(404).json({
                    success: false,
                    message: "Target user must be a subadmin"
                });
            }

            // ADMIN: full access
            if (requester.role === "admin") {
                // no restriction
            }

            // SUBADMIN logic
            else if (requester.role === "subadmin") {

                const requesterPerm = await Permission.findById(requester.permissions);

                if (!requesterPerm || !requesterPerm.canUpdate) {
                    return res.status(403).json({
                        success: false,
                        message: "You do not have permission to assign permissions"
                    });
                }

                // Subadmin cannot modify own permissions
                if (requester._id.toString() === userId) {
                    return res.status(403).json({
                        success: false,
                        message: "You cannot modify your own permissions"
                    });
                }
            }

            // Create the permission object
            const permissionObject = {
                name: targetUser.name,
                canCreate: permissions.includes("canCreate"),
                canRead: permissions.includes("canRead"),
                canUpdate: permissions.includes("canUpdate"),
                canDelete: permissions.includes("canDelete"),
            };

            let permDoc = await Permission.findOne({ userId });

            if (!permDoc) {
                permDoc = await Permission.create({
                    userId,
                    ...permissionObject
                });

                targetUser.permissions = permDoc._id;
                await targetUser.save();
            } else {
                Object.assign(permDoc, permissionObject);
                await permDoc.save();
            }

            await this.logUserActivity(
                requester._id,
                requester.name,
                "ASSIGN_PERMISSIONS",
                `${requester.role} assigned permissions to ${targetUser.name}`,
                req
            );

            return res.status(200).json({
                success: true,
                message: "Permissions updated successfully",
                permissions: permDoc
            });

        } catch (err) {
            console.error("Assign Permissions Error:", err);
            return res.status(500).json({
                success: false,
                message: "Internal server error",
                error: err.message
            });
        }
    };



    getUserActivity = async (req, res) => {
        try {
            const requester = req.user;
            const { userId, type, role: roleQuery } = req.query;

            const page = Number(req.query.page) || 1;
            const limit = Number(req.query.limit) || 10;
            const skip = (page - 1) * limit;

            let filter = {};

            // ==========================
            // 🔥 ROLE FILTER (admin/subadmin) 
            // ==========================
            if (roleQuery) {
                if (roleQuery !== "admin" && roleQuery !== "subadmin") {
                    return res.status(400).json({
                        success: false,
                        message: "Invalid role filter. Use role=admin or role=subadmin"
                    });
                }
            }

            // ==========================
            // 🔥 ADMIN — FULL ACCESS
            // ==========================
            if (requester.role === "admin") {

                // Apply role filter if passed
                if (roleQuery === "admin") {
                    filter.role = "admin";
                } else if (roleQuery === "subadmin") {
                    filter.role = "subadmin";
                }

                // If filtering specific user
                if (userId) {
                    filter.userId = userId;
                }
                else if (type === "admin") {
                    filter.userId = { $in: await userModel.distinct("_id", { role: "admin" }) };
                }
                else if (type === "subadmin") {
                    filter.userId = { $in: await userModel.distinct("_id", { role: "subadmin" }) };
                }

                // Admin can access all otherwise
            }

            // ==========================
            // 🔥 SUBADMIN — LIMITED ACCESS
            // ==========================
            else if (requester.role === "subadmin") {

                const perms = await Permission.findById(requester.permissions);
                if (!perms || !perms.canRead) {
                    return res.status(403).json({
                        success: false,
                        message: "You do not have permission to read activity."
                    });
                }

                // ❌ Subadmin tries role=admin -> BLOCK
                if (roleQuery === "admin") {
                    return res.status(403).json({
                        success: false,
                        message: "You cannot view admin activity."
                    });
                }

                // ✅ role=subadmin
                if (roleQuery === "subadmin") {
                    filter.role = "subadmin";
                }

                // Case A → specific user activity
                if (userId) {
                    const target = await userModel.findById(userId);

                    if (!target) {
                        return res.status(404).json({ success: false, message: "User not found" });
                    }

                    // ❌ Cannot view admin activity
                    if (target.role === "admin") {
                        return res.status(403).json({
                            success: false,
                            message: "You cannot view admin activity."
                        });
                    }

                    // ❌ Cannot view normal user activity
                    if (target.role !== "subadmin") {
                        return res.status(403).json({
                            success: false,
                            message: "You can only view subadmins' activity."
                        });
                    }

                    // Allowed
                    filter.userId = userId;
                }

                // Case B → type=subadmin
                else if (type === "subadmin") {
                    filter.userId = { $in: await userModel.distinct("_id", { role: "subadmin" }) };
                }

                // Case C → type=admin → BLOCK
                else if (type === "admin") {
                    return res.status(403).json({
                        success: false,
                        message: "You cannot view admin activity."
                    });
                }

                // Case D → no filter → only own activity
                else {
                    filter.userId = requester._id;
                }
            }

            // ==========================
            // 🔥 FETCH DATA
            // ==========================
            const total = await UserActivity.countDocuments(filter);

            const activities = await UserActivity.find(filter)
                .sort({ createdAt: -1 })
                .skip(skip)
                .limit(limit);

            // ==========================
            // 🔥 LOG REQUESTER ACTIVITY
            // ==========================
            await this.logUserActivity(
                requester._id,
                requester.name,
                "FETCH_ACTIVITY",
                `Fetched activity (${type || userId || roleQuery || "self/all"})`,
                req
            );

            // ==========================
            // 🔥 RESPONSE
            // ==========================
            return res.status(200).json({
                success: true,
                role: requester.role,
                appliedFilter: type || userId || roleQuery || "self/all",
                totalRecords: total,
                totalPages: Math.ceil(total / limit),
                page,
                limit,
                data: activities,
            });

        } catch (err) {
            console.error("Activity Fetch Error:", err);
            return res.status(500).json({
                success: false,
                message: "Error fetching user activity"
            });
        }
    };







    getAdminsAndSubAdmins = async (req, res) => {
        try {
            const requester = req.user;
            const { type, name } = req.query;

            const page = Number(req.query.page) || 1;
            const limit = Number(req.query.limit) || 10;
            const skip = (page - 1) * limit;

            let filter = {};

            if (requester.role === "admin") {
                if (type === "admin") filter.role = "admin";
                else if (type === "subadmin") filter.role = "subadmin";
            }

            else if (requester.role === "subadmin") {
                if (type === "admin") {
                    return res.status(403).json({
                        success: false,
                        message: "Subadmins cannot fetch admin users",
                    });
                }

                if (!type || type === "all") {
                    return res.status(403).json({
                        success: false,
                        message: "Subadmins can only view other subadmins",
                    });
                }

                filter.role = "subadmin";
            }

            else {
                return res.status(403).json({
                    success: false,
                    message: "You are not allowed to view users",
                });
            }

            // NAME SEARCH (case-insensitive)
            if (name) {
                filter.name = { $regex: "^" + name, $options: "i" };   //exact match
            }

            const total = await userModel.countDocuments(filter);

            const users = await userModel.find(filter)
                .sort({ createdAt: -1 })
                .skip(skip)
                .limit(limit)
                .populate("permissions");

            const filterApplied = filter.role || "all";

            let logDescription =
                name
                    ? `${requester.role} searched users by name: ${name}`
                    : filter.role
                        ? `${requester.role} fetched ${filter.role} users`
                        : `${requester.role} fetched all users`;

            const adminCount = await userModel.countDocuments({ role: "admin" });
            const subadminCount = await userModel.countDocuments({ role: "subadmin" });

            await this.logUserActivity(
                requester._id,
                requester.name,
                "FETCH_USERS",
                logDescription,
                req
            );

            return res.status(200).json({
                success: true,
                requestedBy: requester.role,
                filterApplied,
                totalRecords: total,
                totalPages: Math.ceil(total / limit),
                currentPage: page,
                limit,
                adminCount,
                subadminCount,
                data: users,
            });

        } catch (error) {
            console.log(error);
            return res.status(500).json({
                success: false,
                message: error.message,
            });
        }
    };


    deleteSubadmin = async (req, res) => {
        console.log('entered');

        try {
            const requester = req.user;
            const { subadminId } = req.body;

            if (!subadminId) {
                return res.status(400).json({
                    success: false,
                    message: "subadminId is required"
                });
            }

            // ADMIN → always allowed
            if (requester.role === "admin") {
                // pass through without checking permissions
            }

            // SUBADMIN → must have canDelete permission
            else if (requester.role === "subadmin") {

                const perms = await Permission.findById(requester.permissions);

                console.log(requester.permissions, "requester.permissions");


                if (!perms || !perms.canDelete) {
                    return res.status(403).json({
                        success: false,
                        message: "You do not have permission to delete subadmins"
                    });
                }

            } else {
                return res.status(403).json({
                    success: false,
                    message: "You are not allowed to delete users"
                });
            }

            const subadmin = await userModel.findOne({
                _id: subadminId,
                role: "subadmin"
            });

            if (!subadmin) {
                return res.status(404).json({
                    success: false,
                    message: "Subadmin not found or already deleted"
                });
            }

            // DELETE THE SUBADMIN
            await userModel.findByIdAndDelete(subadminId);

            await this.logUserActivity(
                requester._id,
                requester.name,
                "DELETE_SUBADMIN",
                `Deleted subadmin — ${subadmin.name}`,
                req
            );

            return res.status(200).json({
                success: true,
                message: "Subadmin deleted successfully"
            });

        } catch (error) {
            console.error("Delete subadmin error:", error);
            return res.status(500).json({
                success: false,
                message: "Internal server error"
            });
        }
    };


    logout = async (req, res) => {
        try {
            await this.logUserActivity(
                req.user._id,
                req.user.name,
                "LOGOUT",
                "Logged out",
                req
            );

            return res.status(200).json({
                success: true,
                message: "Logout successful"
            });

        } catch (err) {
            console.log(err);
            return res.status(500).json({
                success: false,
                message: "Something went wrong"
            });
        }
    };



}
export default new AuthController();
