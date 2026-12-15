const User = require("../models/user.model.js");
const { verifyToken } = require("../utils/token.js");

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
            .select("_id fullName email role emailStatus approvalStatus accountStatus passwordChangedAt");

        if (!user) {
            return res.status(401).json({
                success: false,
                message: "User not found",
            });
        }

        // Reject JWTs issued before the password was changed
        if (
            user.passwordChangedAt &&
            decoded.iat * 1000 < user.passwordChangedAt.getTime()
        ) {
            return res.status(401).json({
                success: false,
                message: "Session expired. Please log in again.",
            });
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
        console.log("Error in protectRoute middleware:", error.message);
        return res.status(401).json({
            success: false,
            message: "Unauthorized - Invalid or expired token",
        });
    }
};

module.exports = { protectRoute };