const express = require("express");

const { registerUser, resendVerificationEmail, verifyEmail, loginUser, logoutUser, getCurrentUser, forgotPassword, resetPassword } = require("../controllers/auth.controller.js");
const { registerValidator, loginValidator, resendVerificationValidator , forgotPasswordValidator, resetPasswordValidator, verifyEmailValidator} = require("../validators/auth.validator.js");
const { protectRoute } = require("../middleware/auth.middleware.js");
const validate = require("../middleware/validate.middleware.js");
const { registerLimiter, resendVerificationLimiter, loginLimiter, forgotPasswordLimiter, resetPasswordLimiter } = require("../middleware/authRateLimit.middleware.js");

const router = express.Router();

router.post("/register", registerLimiter, registerValidator, validate, registerUser);
router.post("/resend-verification", resendVerificationLimiter, resendVerificationValidator, validate, resendVerificationEmail);
router.post("/verify-email", verifyEmailValidator, validate, verifyEmail);
router.post("/login", loginLimiter, loginValidator, validate, loginUser);
router.post("/forgot-password", forgotPasswordLimiter, forgotPasswordValidator, validate, forgotPassword);
router.post("/reset-password", resetPasswordLimiter, resetPasswordValidator, validate, resetPassword);
router.post("/logout", logoutUser);
router.get("/me", protectRoute, getCurrentUser);

module.exports = router;
