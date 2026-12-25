const { createCsrfToken, verifyCsrfToken } = require("../utils/token.js");
const { isTrustedOrigin } = require("../utils/origin.js");

const UNSAFE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const CSRF_HEADER = "X-CSRF-Token";

const csrfTokenHeader = (req, res, next) => {
    res.setHeader(CSRF_HEADER, createCsrfToken());
    next();
};

const csrfProtection = (req, res, next) => {
    if (!UNSAFE_METHODS.has(req.method) || !req.cookies?.token) {
        return next();
    }

    const origin = req.get("origin");
    if (!isTrustedOrigin(origin)) {
        return res.status(403).json({
            success: false,
            message: "Untrusted request origin",
        });
    }

    const token = req.get(CSRF_HEADER);
    if (!token || !verifyCsrfToken(token)) {
        return res.status(403).json({
            success: false,
            message: "Invalid or missing CSRF token",
        });
    }

    return next();
};

module.exports = { csrfProtection, csrfTokenHeader, CSRF_HEADER };
