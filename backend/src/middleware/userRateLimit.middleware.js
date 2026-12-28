const { rateLimit } = require("express-rate-limit");

const WINDOW_MS = 15 * 60 * 1000;

const userKeyGenerator = (req) => `user:${String(req.user._id)}`;

const createUserRateLimiter = (limit, message) => rateLimit({
    windowMs: WINDOW_MS,
    limit,
    keyGenerator: userKeyGenerator,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, res) => res.status(429).json({
        success: false,
        message,
    }),
});

const trainerMatchLimiter = createUserRateLimiter(
    20,
    "Too many trainer match calculations. Please try again after 15 minutes."
);

const trainerDocumentUploadLimiter = createUserRateLimiter(
    20,
    "Too many trainer document uploads. Please try again after 15 minutes."
);

const learningResourceUploadLimiter = createUserRateLimiter(
    20,
    "Too many learning resource uploads. Please try again after 15 minutes."
);

const profileImageUploadLimiter = createUserRateLimiter(
    20,
    "Too many profile image uploads. Please try again after 15 minutes."
);

const achievementImageUploadLimiter = createUserRateLimiter(
    20,
    "Too many achievement image uploads. Please try again after 15 minutes."
);

const adminReportsLimiter = createUserRateLimiter(
    60,
    "Too many report requests. Please try again after 15 minutes."
);

module.exports = {
    WINDOW_MS,
    createUserRateLimiter,
    trainerMatchLimiter,
    trainerDocumentUploadLimiter,
    learningResourceUploadLimiter,
    profileImageUploadLimiter,
    achievementImageUploadLimiter,
    adminReportsLimiter,
};
