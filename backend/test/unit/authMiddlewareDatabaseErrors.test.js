const test = require("node:test");
const assert = require("node:assert/strict");
const jwt = require("jsonwebtoken");

const User = require("../../src/models/user.model.js");
const { protectRoute } = require("../../src/middleware/auth.middleware.js");

process.env.JWT_SECRET = "auth-middleware-database-error-test-secret";

const response = () => ({
    statusCode: 200,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
});

test("protectRoute returns 503 for database errors and 401 for invalid tokens", async () => {
    const originalFindById = User.findById;
    const validToken = jwt.sign({ userId: "507f1f77bcf86cd799439011" }, process.env.JWT_SECRET);
    User.findById = () => ({
        select: () => Promise.reject(new Error("database unavailable")),
    });
    try {
        const databaseResponse = response();
        await protectRoute({
            cookies: { token: validToken },
        }, databaseResponse, () => {});
        assert.equal(databaseResponse.statusCode, 503);

        const invalidResponse = response();
        await protectRoute({
            cookies: { token: "invalid-token" },
        }, invalidResponse, () => {});
        assert.equal(invalidResponse.statusCode, 401);
    } finally {
        User.findById = originalFindById;
    }
});
