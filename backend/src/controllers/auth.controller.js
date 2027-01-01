const mongoose = require("mongoose");
const crypto = require("node:crypto");

const User = require("../models/user.model.js");
const AuthSession = require("../models/authSession.model.js");
const RevokedToken = require("../models/revokedToken.model.js");
const TrainerProfile = require("../models/trainerProfile.model.js");
const TraineeProfile = require("../models/traineeProfile.model.js");

const { hashPassword, comparePassword } = require("../utils/password.js");
const { generateToken, verifyToken, hashToken, cookieSecurityOptions } = require("../utils/token.js");
const generateEmailVerificationToken = require("../utils/emailVerification.js");
const sendEmail = require("../utils/email.js");
const normalizeEmail = require("../utils/normalizeEmail.js");
const { notifyAdmins } = require("../services/notification.service.js");

async function registerUser(req, res) {
    const session = await mongoose.startSession();

    let verificationLink;
    try {
        const { fullName, email, password, role } = req.body;

        const isUserAlreadyExists = await User.findOne({ email });

        if (isUserAlreadyExists) {
            return res.status(409).json({
                success: false,
                message: "User already exists",
            });
        }

        const hashedPassword = await hashPassword(password);

        const { verificationToken, hashedToken } =
            generateEmailVerificationToken();

        let newUser;

        // Create user and profile in one transaction
        await session.withTransaction(async () => {
            const [createdUser] = await User.create(
                [{
                    fullName,
                    email,
                    password: hashedPassword,
                    role,
                    emailStatus: "unverified",
                    approvalStatus: role === "trainer" ? "pending" : "approved",
                    accountStatus: "active",
                    emailVerificationToken: hashedToken,
                    emailVerificationExpires: Date.now() + 24 * 60 * 60 * 1000,
                }],
                { session }
            );

            newUser = createdUser;

            if (role === "trainer") {
                await TrainerProfile.create(
                    [{ userId: newUser._id }],
                    { session }
                );
            } else {
                await TraineeProfile.create(
                    [{ userId: newUser._id }],
                    { session }
                );
            }
        });

        // Transaction is committed before sending email
        verificationLink =
            `${process.env.CLIENT_URL}/verify-email?token=${verificationToken}`;

        try {
            await sendEmail({
                to: newUser.email,
                subject: "Verify Your Capacity Connect Account",
                html: `
                    <h2>Verify your email address</h2>
                    <p>Welcome to Capacity Connect.</p>
                    <p>Please click below to verify your email:</p>
                    <a href="${verificationLink}" target="_blank"
                       style="display:inline-block;padding:14px 28px;font-family:Arial,Helvetica,sans-serif;font-size:16px;font-weight:bold;color:#ffffff;text-decoration:none;">
                        Verify Email Address
                    </a>
                    <p>This link expires in 24 hours.</p>
                `,
            });

        } catch (emailError) {
            console.error("Verification email error:", emailError.message);

            return res.status(201).json({
                success: true,
                message: "Registration successful, but verification email could not be sent. Please request a new verification email.",
                emailSent: false,
                user: {
                    _id: newUser._id,
                    fullName: newUser.fullName,
                    email: newUser.email,
                    role: newUser.role,
                    emailStatus: newUser.emailStatus,
                    approvalStatus: newUser.approvalStatus,
                },
            });
        }

        return res.status(201).json({
            success: true,
            message: "Registration successful.",
            emailSent: true,
            user: {
                _id: newUser._id,
                fullName: newUser.fullName,
                email: newUser.email,
                role: newUser.role,
                emailStatus: newUser.emailStatus,
                approvalStatus: newUser.approvalStatus,
            },
        });

    } catch (error) {
        console.error("Error in register controller:", error);

        if (error.code === 11000) {
            return res.status(409).json({
                success: false,
                message: "User already exists",
            });
        }

        return res.status(500).json({
            success: false,
            message: "Internal server error",
        });

    } finally {
        await session.endSession();
    }
}

async function resendVerificationEmail(req, res) {
    const { email } = req.body;

    if (!email || typeof email !== "string") {
        return res.status(400).json({
            success: false,
            message: "Valid email is required",
        });
    }

    const genericResponse = {
        success: true,
        message:
            "If an unverified account exists, a verification email will be sent.",
    };

    let user;
    let verificationLink;
    try {
        user = await User.findOne({
            email: normalizeEmail(email),
        });
    } catch (error) {
        console.error("Resend verification database lookup failed");
        return res.status(500).json({
            success: false,
            message: "Unable to process verification resend",
        });
    }

    if (!user || user.emailStatus === "verified") {
        return res.status(200).json(genericResponse);
    }

    try {
        const { verificationToken, hashedToken } =
            generateEmailVerificationToken();

        user.emailVerificationToken = hashedToken;
        user.emailVerificationExpires =
            Date.now() + 24 * 60 * 60 * 1000;

        await user.save();

        if (user.role === "trainer") {
            await notifyAdmins({
                title: "New trainer registration",
                message: `${user.fullName} verified their trainer account and is awaiting approval.`,
                type: "trainer_approval",
                relatedId: user._id,
                event: "trainer-email-verified",
            });
        }

        verificationLink =
            `${process.env.CLIENT_URL}/verify-email?token=${verificationToken}`;
    } catch (error) {
        console.error("Resend verification token update failed");
        return res.status(500).json({
            success: false,
            message: "Unable to process verification resend",
        });
    }

    try {
        await sendEmail({
            to: user.email,
            subject: "Verify Your Capacity Connect Account",
            html: `
                <h2>Verify your email address</h2>
                <p>Please click below to verify your email:</p>
                <a href="${verificationLink}">Verify Email Address</a>
                <p>This link expires in 24 hours.</p>
            `,
        });
    } catch (error) {
        console.error("Verification resend email delivery failed");
    }

    return res.status(200).json(genericResponse);
}

async function verifyEmail(req, res) {
    try {
        const { token } = req.body;

        // Check whether token is provided
        if (!token) {
            return res.status(400).json({
                success: false,
                message: "Verification token is required",
            });
        }

        // Hash the received token
        const hashedToken = crypto
            .createHash("sha256")
            .update(token)
            .digest("hex");

        // Find user with matching token that has not expired
        const user = await User.findOne({
            emailVerificationToken: hashedToken,
            emailVerificationExpires: { $gt: Date.now() },
        }).select(
            "+emailVerificationToken +emailVerificationExpires"
        );

        // Check whether token is valid
        if (!user) {
            return res.status(400).json({
                success: false,
                message: "Invalid or expired verification link",
            });
        }

        // Verify email
        user.emailStatus = "verified";

        // Remove verification token and expiry
        user.emailVerificationToken = undefined;
        user.emailVerificationExpires = undefined;

        await user.save();

        return res.status(200).json({
            success: true,
            message: "Email verified successfully!",
        });

    } catch (error) {
        console.log("Error in verifyEmail:", error.message);
        return res.status(500).json({
            success: false,
            message: "Internal server error",
        });
    }
}

async function loginUser(req, res) {
    try {
        const { email, password } = req.body;

        // 1. Find user by email
        const user = await User.findOne({ email })
            .select("+tokenVersion");

        if (!user) {
            return res.status(401).json({
                success: false,
                message: "Invalid email or password",
            });
        }

        // 2. Compare entered password with hashed password
        const isPasswordCorrect = await comparePassword(
            password,
            user.password
        );

        if (!isPasswordCorrect) {
            return res.status(401).json({
                success: false,
                message: "Invalid email or password",
            });
        }

        // 3. Check email verification
        if (user.emailStatus !== "verified") {
            return res.status(403).json({
                success: false,
                message: "Please verify your email before logging in",
            });
        }

        // 4. Check account status
        if (user.accountStatus !== "active") {
            return res.status(403).json({
                success: false,
                message: "Your account has been suspended",
            });
        }

        // 5. Create an independent server-side session for this login.
        // Pending/rejected trainers may log in to complete or view their
        // verification/profile workflows; trainer course routes enforce approval.
        const sessionId = crypto.randomBytes(32).toString("hex");
        const expiresIn = process.env.JWT_EXPIRES_IN || "7d";
        const durationMatch = /^([0-9]+)([smhd])$/.exec(expiresIn);
        const durationMultipliers = { s: 1000, m: 60 * 1000, h: 60 * 60 * 1000, d: 24 * 60 * 60 * 1000 };
        const sessionLifetime = durationMatch
            ? Number(durationMatch[1]) * durationMultipliers[durationMatch[2]]
            : 7 * 24 * 60 * 60 * 1000;
        await AuthSession.create({
            sessionId,
            user: user._id,
            expiresAt: new Date(Date.now() + sessionLifetime),
        });
        generateToken(user._id, res, user.tokenVersion || 0, sessionId);

        // 6. Send user details without password
        return res.status(200).json({
            success: true,
            message: "Login successful",
            user: {
                _id: user._id,
                fullName: user.fullName,
                email: user.email,
                role: user.role,
                emailStatus: user.emailStatus,
                approvalStatus: user.approvalStatus,
                profileImage: user.profileImage || "",
            },
        });

    } catch (error) {
        console.log("Error in login controller:", error.message);
        return res.status(500).json({
            success: false,
            message: "Internal server error",
        });
    }
}

async function logoutUser(req, res) {
    try {
        const token = req.cookies?.token;
        if (token) {
            try {
                const decoded = verifyToken(token);
                if (decoded?.sessionId && decoded?.userId) {
                    await AuthSession.updateOne(
                        { sessionId: decoded.sessionId, user: decoded.userId, isRevoked: false, revokedAt: null },
                        { $set: { isRevoked: true, revokedAt: new Date() } }
                    );
                } else if (decoded?.userId) {
                    // Legacy JWTs have no session record. Store only a hash so
                    // this token is revoked without invalidating modern sessions.
                    const expiresAt = decoded.exp
                        ? new Date(decoded.exp * 1000)
                        : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
                    await RevokedToken.updateOne(
                        { tokenHash: hashToken(token) },
                        { $setOnInsert: { tokenHash: hashToken(token), user: decoded.userId, expiresAt } },
                        { upsert: true }
                    );
                }
            } catch (error) {
                // Cookie clearing remains safe for malformed or expired tokens.
            }
        }

        res.cookie("token", "", {
            maxAge: 0,
            httpOnly: true,
            ...cookieSecurityOptions(),
            path: "/",
        });

        return res.status(200).json({
            success: true,
            message: "Logged out successfully",
        });

    } catch (error) {
        console.log("Error in logout controller:", error.message);
        return res.status(500).json({
            success: false,
            message: "Internal server error",
        });
    }
}

async function logoutAllSessions(req, res) {
    try {
        const user = await User.findById(req.user._id).select("+tokenVersion +passwordChangedAt");
        if (!user) {
            return res.status(401).json({ success: false, message: "Unauthorized" });
        }

        user.tokenVersion = (user.tokenVersion || 0) + 1;
        user.passwordChangedAt = new Date();
        await user.save();

        await AuthSession.updateMany(
            { user: user._id, isRevoked: false, revokedAt: null },
            { $set: { isRevoked: true, revokedAt: new Date() } }
        );

        res.cookie("token", "", {
            maxAge: 0,
            httpOnly: true,
            ...cookieSecurityOptions(),
            path: "/",
        });

        return res.status(200).json({
            success: true,
            message: "All sessions logged out successfully",
        });
    } catch (error) {
        console.error("Logout-all failed:", error.message);
        return res.status(500).json({ success: false, message: "Internal server error" });
    }
}

async function getCurrentUser(req, res) {
    return res.status(200).json({
        success: true,
        user: {
            _id: req.user._id,
            fullName: req.user.fullName,
            email: req.user.email,
            role: req.user.role,
            emailStatus: req.user.emailStatus,
            approvalStatus: req.user.approvalStatus,
            accountStatus: req.user.accountStatus,
            profileImage: req.user.profileImage || "",
        },
    });
}

async function forgotPassword(req, res) {
    const genericMessage =
        "If an account exists with this email, a password reset link will be sent.";
    const email = normalizeEmail(req.body.email);
    let user;
    let resetLink;

    try {
        user = await User.findOne({ email });
    } catch (error) {
        console.error("Forgot-password database lookup failed");
        return res.status(500).json({
            success: false,
            message: "Unable to process password reset request",
        });
    }

    if (!user) {
        return res.status(200).json({
            success: true,
            message: genericMessage,
        });
    }

    try {
        // Generate a secure random token
        const resetToken = crypto.randomBytes(32).toString("hex");

        // Store only the hashed token
        const hashedToken = crypto
            .createHash("sha256")
            .update(resetToken)
            .digest("hex");

        user.passwordResetToken = hashedToken;
        user.passwordResetExpires = Date.now() + 15 * 60 * 1000;

        await user.save();

        resetLink =
            `${process.env.CLIENT_URL}/reset-password?token=${resetToken}`;
    } catch (error) {
        console.error("Forgot-password token update failed");
        return res.status(500).json({
            success: false,
            message: "Unable to process password reset request",
        });
    }

    try {
        await sendEmail({
            to: user.email,
            subject: "Reset Your Capacity Connect Password",
            html: `
                <h2>Password Reset Request</h2>
                <p>We received a request to reset your password.</p>
                <a href="${resetLink}" target="_blank"
                   style="display:inline-block;padding:14px 28px;font-family:Arial,Helvetica,sans-serif;font-size:16px;font-weight:bold;color:#ffffff;text-decoration:none;">
                    Reset Password
                </a>
                <p>This link expires in 15 minutes.</p>
                <p>If you did not request this, ignore this email.</p>
            `,
        });
    } catch (error) {
        console.error("Password reset email delivery failed");
    }

    return res.status(200).json({
        success: true,
        message: genericMessage,
    });
}

async function resetPassword(req, res) {
    try {
        const { token, newPassword } = req.body;

        // Hash the received reset token
        const hashedToken = crypto
            .createHash("sha256")
            .update(token)
            .digest("hex");

        // Find user with valid, unexpired reset token
        const user = await User.findOne({
            passwordResetToken: hashedToken,
            passwordResetExpires: { $gt: Date.now() },
        }).select("+passwordResetToken +passwordResetExpires +tokenVersion");

        if (!user) {
            return res.status(400).json({
                success: false,
                message: "Invalid or expired password reset link",
            });
        }

        // Hash and update the new password
        user.password = await hashPassword(newPassword);
        user.passwordChangedAt = new Date();
        user.tokenVersion = (user.tokenVersion || 0) + 1;

        // Clear reset token so it cannot be reused
        user.passwordResetToken = undefined;
        user.passwordResetExpires = undefined;

        await user.save();

        return res.status(200).json({
            success: true,
            message: "Password reset successfully. Please log in again.",
        });

    } catch (error) {
        console.log("Error in resetPassword:", error.message);

        return res.status(500).json({
            success: false,
            message: "Internal server error",
        });
    }
}

async function changePassword(req, res) {
    try {
        const currentPassword = String(req.body.currentPassword || "").trim();
        const newPassword = String(req.body.newPassword || "").trim();
        const user = await User.findById(req.user._id)
            .select("+password +tokenVersion");

        if (!user) {
            return res.status(401).json({ success: false, message: "Unauthorized" });
        }

        const currentPasswordMatches = await comparePassword(currentPassword, user.password);
        if (!currentPasswordMatches) {
            return res.status(400).json({ success: false, message: "Current password is incorrect" });
        }

        if (currentPassword === newPassword) {
            return res.status(400).json({
                success: false,
                message: "New password must be different from the current password",
            });
        }

        user.password = await hashPassword(newPassword);
        user.passwordChangedAt = new Date();
        user.tokenVersion = (user.tokenVersion || 0) + 1;
        await user.save();

        res.cookie("token", "", {
            maxAge: 0,
            httpOnly: true,
            ...cookieSecurityOptions(),
            path: "/",
        });

        return res.status(200).json({
            success: true,
            message: "Password changed successfully. Please log in again.",
        });
    } catch (error) {
        console.error("Change-password failed:", error.message);
        return res.status(500).json({ success: false, message: "Internal server error" });
    }
}

module.exports = {
    registerUser,
    resendVerificationEmail,
    verifyEmail,
    loginUser,
    logoutUser,
    logoutAllSessions,
    getCurrentUser,
    forgotPassword,
    resetPassword,
    changePassword
};
