const { rateLimit } = require("express-rate-limit");

const publicHomeLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: 60,
    standardHeaders: "draft-8",
    legacyHeaders: false,
});

module.exports = { publicHomeLimiter };
