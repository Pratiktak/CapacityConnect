const User = require("../models/user.model.js");
const AuthSession = require("../models/authSession.model.js");
const RevokedToken = require("../models/revokedToken.model.js");
const { verifyToken, hashToken } = require("../utils/token.js");

const requireApprovedTrainer = (req, res, next) => {
    if (req.user.role === "admin" || req.user.role !== "trainer") {
        return next();
    }

    if (req.user.approvalStatus !== "approved") {
        return res.status(403).json({
            success: false,
            message: "Your trainer account is not approved",
        });
    }

    return next();
};

const protectRoute = async (req, res, next) => {
    try {
        // 1. Get token from cookies
        const token = req.cookies?.token;

        if (!token) {
            return res.status(401).json({
                success: false,
                message: "Unauthorized - No token provided",
            });
        }

        // 2. Verify JWT
        const decoded = verifyToken(token);

        if (!decoded || !decoded.userId) {
            return res.status(401).json({
                success: false,
                message: "Unauthorized - Invalid token",
            });
        }

        // 3. Find user in database
        const user = await User.findById(decoded.userId)
            .select("_id fullName email role emailStatus approvalStatus accountStatus profileImage passwordChangedAt tokenVersion");

        if (!user) {
            return res.status(401).json({
                success: false,
                message: "User not found",
            });
        }

        // Reject JWTs issued before the password was changed
        const passwordChangedSeconds = user.passwordChangedAt
            ? Math.floor(user.passwordChangedAt.getTime() / 1000)
            : null;

        const versionMismatch = decoded.tokenVersion !== undefined &&
            decoded.tokenVersion !== (user.tokenVersion || 0);

        const legacyPasswordChanged = decoded.tokenVersion === undefined &&
            passwordChangedSeconds !== null &&
            decoded.iat <= passwordChangedSeconds;

        if (versionMismatch || legacyPasswordChanged) {
            return res.status(401).json({
                success: false,
                message: "Session expired. Please log in again.",
            });
        }

        if (!decoded.sessionId) {
            const revokedToken = await RevokedToken.findOne({
                tokenHash: hashToken(token),
                user: user._id,
                expiresAt: { $gt: new Date() },
            }).select("_id");

            if (revokedToken) {
                return res.status(401).json({
                    success: false,
                    message: "Session expired. Please log in again.",
                });
            }
        }

        if (decoded.sessionId) {
            const authSession = await AuthSession.findOne({
                sessionId: decoded.sessionId,
                user: user._id,
                isRevoked: false,
                revokedAt: null,
                expiresAt: { $gt: new Date() },
            }).select("_id sessionId user expiresAt revokedAt isRevoked");

            if (!authSession) {
                return res.status(401).json({
                    success: false,
                    message: "Session expired. Please log in again.",
                });
            }

            req.authSession = authSession;
        }

        // 4. Check email verification
        if (user.emailStatus !== "verified") {
            return res.status(403).json({
                success: false,
                message: "Please verify your email",
            });
        }

        // 5. Check account status
        if (user.accountStatus !== "active") {
            return res.status(403).json({
                success: false,
                message: "Your account is suspended",
            });
        }

        // 6. Attach user to request
        req.user = user;

        // 7. Continue to next middleware/controller
        next();

    } catch (error) {
        const invalidToken = [
            "JsonWebTokenError",
            "TokenExpiredError",
            "NotBeforeError",
        ].includes(error?.name);
        const invalidTokenUserId = error?.name === "CastError" &&
            error?.path === "_id";

        if (invalidToken || invalidTokenUserId) {
            return res.status(401).json({
                success: false,
                message: "Unauthorized - Invalid or expired token",
            });
        }

        console.error("Authentication database/server error:", error);
        return res.status(503).json({
            success: false,
            message: "Authentication service temporarily unavailable",
        });
    }
};

module.exports = { protectRoute, requireApprovedTrainer };
