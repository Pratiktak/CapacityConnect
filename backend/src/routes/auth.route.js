const express = require("express");

const { registerUser, resendVerificationEmail, verifyEmail, loginUser, logoutUser, logoutAllSessions, getCurrentUser, forgotPassword, resetPassword, changePassword } = require("../controllers/auth.controller.js");
const { registerValidator, loginValidator, resendVerificationValidator , forgotPasswordValidator, resetPasswordValidator, verifyEmailValidator, changePasswordValidator} = require("../validators/auth.validator.js");
const { protectRoute } = require("../middleware/auth.middleware.js");
const validate = require("../middleware/validate.middleware.js");
const { registerLimiter, resendVerificationLimiter, loginLimiter, forgotPasswordLimiter, resetPasswordLimiter, changePasswordLimiter } = require("../middleware/authRateLimit.middleware.js");
const {
    startGoogleOAuth,
    googleOAuthCallback,
    startGitHubOAuth,
    githubOAuthCallback,
} = require("../controllers/oauth.controller.js");

const router = express.Router();

router.post("/register", registerLimiter, registerValidator, validate, registerUser);
router.post("/resend-verification", resendVerificationLimiter, resendVerificationValidator, validate, resendVerificationEmail);
router.post("/verify-email", verifyEmailValidator, validate, verifyEmail);
router.post("/login", loginLimiter, loginValidator, validate, loginUser);
router.post("/forgot-password", forgotPasswordLimiter, forgotPasswordValidator, validate, forgotPassword);
router.post("/reset-password", resetPasswordLimiter, resetPasswordValidator, validate, resetPassword);
router.patch("/change-password", protectRoute, changePasswordLimiter, changePasswordValidator, validate, changePassword);
// Revokes the current server-side session when the JWT contains a session ID.
// Legacy JWTs are invalidated through tokenVersion for compatibility.
router.post("/logout", logoutUser);
router.post("/logout-all", protectRoute, logoutAllSessions);
router.get("/me", protectRoute, getCurrentUser);
router.get("/oauth/google/start", loginLimiter, startGoogleOAuth);
router.get("/oauth/google/callback", googleOAuthCallback);
router.get("/oauth/github/start", loginLimiter, startGitHubOAuth);
router.get("/oauth/github/callback", githubOAuthCallback);

module.exports = router;
