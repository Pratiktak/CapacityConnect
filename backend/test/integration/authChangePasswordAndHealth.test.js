const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const express = require("express");
const { validationResult } = require("express-validator");

process.env.JWT_SECRET = "change-password-integration-secret";
process.env.JWT_EXPIRES_IN = "1h";
process.env.COOKIE_SECURE = "false";
process.env.COOKIE_SAME_SITE = "strict";

const app = require("../../src/app.js");
const authRouter = require("../../src/routes/auth.route.js");
const { protectRoute } = require("../../src/middleware/auth.middleware.js");
const {
    changePasswordLimiter,
} = require("../../src/middleware/authRateLimit.middleware.js");
const {
    changePasswordValidator,
} = require("../../src/validators/auth.validator.js");
const validate = require("../../src/middleware/validate.middleware.js");
const {
    changePassword,
    loginUser,
} = require("../../src/controllers/auth.controller.js");
const { hashPassword } = require("../../src/utils/password.js");
const {
    User,
    connectDatabase,
    closeDatabase,
    response,
} = require("../helpers/testDatabase.js");

const request = (server, method, path, body) => new Promise((resolve, reject) => {
    const address = server.address();
    const payload = body === undefined ? "" : JSON.stringify(body);
    const req = http.request({
        hostname: "127.0.0.1",
        port: address.port,
        method,
        path,
        headers: body === undefined
            ? {}
            : { "content-type": "application/json", "content-length": Buffer.byteLength(payload) },
    }, (res) => {
        let data = "";
        res.setEncoding("utf8");
        res.on("data", (chunk) => { data += chunk; });
        res.on("end", () => resolve({ statusCode: res.statusCode, headers: res.headers, body: data }));
    });
    req.on("error", reject);
    req.end(payload);
});

const start = (handler) => new Promise((resolve) => {
    const server = http.createServer(handler);
    server.listen(0, "127.0.0.1", () => resolve(server));
});

const stop = (server) => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
});

const runValidation = async (body) => {
    const req = { body, query: {}, params: {} };
    for (const middleware of changePasswordValidator) {
        await new Promise((resolve, reject) => {
            const next = (error) => error ? reject(error) : resolve();
            const result = middleware(req, {}, next);
            if (result && typeof result.then === "function") result.then(resolve, reject);
        });
    }
    return { req, errors: validationResult(req).array() };
};

const validateResponse = async (body) => {
    const result = response();
    const { req, errors } = await runValidation(body);
    assert.equal(errors.length > 0, true);
    validate(req, result, () => { throw new Error("invalid input continued"); });
    return result;
};

const makeUser = async () => User.create({
    fullName: "Change Password User",
    email: `change-${Date.now()}-${Math.random()}@example.com`,
    password: await hashPassword("CurrentPassword123"),
    role: "trainee",
    emailStatus: "verified",
    approvalStatus: "approved",
    accountStatus: "active",
});

test.before(() => connectDatabase("change-password integration tests"));
test.after(() => closeDatabase());
test.beforeEach(() => User.deleteMany({}));

test("change-password route is protected, limited, and ordered correctly", async () => {
    const route = authRouter.stack.find((layer) => layer.route?.path === "/change-password");
    assert.ok(route);
    assert.equal(route.route.stack[0].handle, protectRoute);
    assert.equal(route.route.stack[1].handle, changePasswordLimiter);
    assert.equal(route.route.stack.at(-1).handle, changePassword);

    const limiterApp = express();
    limiterApp.post("/", changePasswordLimiter, (req, res) => res.status(200).json({ success: true }));
    const server = await start(limiterApp);
    try {
        const results = [];
        for (let index = 0; index < 6; index += 1) results.push(await request(server, "POST", "/"));
        assert.deepEqual(results.map((result) => result.statusCode), [200, 200, 200, 200, 200, 429]);
    } finally {
        await stop(server);
    }
});

test("unauthenticated change-password requests return 401", async () => {
    const result = response();
    await protectRoute({ cookies: {} }, result, () => { throw new Error("unauthenticated request continued"); });
    assert.equal(result.statusCode, 401);
});

test("change-password validation trims values and rejects invalid passwords", async () => {
    assert.equal((await validateResponse({ currentPassword: "CurrentPassword123", newPassword: "        ", confirmPassword: "        " })).statusCode, 400);
    assert.equal((await validateResponse({ currentPassword: "CurrentPassword123", newPassword: "short", confirmPassword: "short" })).statusCode, 400);
    assert.equal((await validateResponse({ currentPassword: "CurrentPassword123", newPassword: "NewPassword123", confirmPassword: "DifferentPassword123" })).statusCode, 400);
    const trimmed = await runValidation({ currentPassword: " CurrentPassword123 ", newPassword: " NewPassword123 ", confirmPassword: " NewPassword123 " });
    assert.equal(trimmed.errors.length, 0);
    assert.equal(trimmed.req.body.newPassword, "NewPassword123");
});

test("wrong current password returns 400", async () => {
    const user = await makeUser();
    const result = response();
    await changePassword({ user, body: { currentPassword: "WrongPassword123", newPassword: "NewPassword123", confirmPassword: "NewPassword123" } }, result);
    assert.equal(result.statusCode, 400);
    assert.equal(result.body.message, "Current password is incorrect");
});

test("new password equal to current password returns 400", async () => {
    const user = await makeUser();
    const result = response();
    await changePassword({ user, body: { currentPassword: "CurrentPassword123", newPassword: "CurrentPassword123", confirmPassword: "CurrentPassword123" } }, result);
    assert.equal(result.statusCode, 400);
});

test("successful change updates credentials, revokes sessions, and clears cookie", async () => {
    const user = await makeUser();
    const loggedIn = response();
    await loginUser({ body: { email: user.email, password: "CurrentPassword123" } }, loggedIn);
    assert.equal(loggedIn.statusCode, 200);
    const oldToken = loggedIn.cookies.token.value;

    const changed = response();
    await changePassword({ user, body: { currentPassword: " CurrentPassword123 ", newPassword: " NewPassword123 ", confirmPassword: " NewPassword123 " } }, changed);
    assert.equal(changed.statusCode, 200);
    assert.equal(changed.cookies.token.value, "");

    const oldLogin = response();
    await loginUser({ body: { email: user.email, password: "CurrentPassword123" } }, oldLogin);
    assert.equal(oldLogin.statusCode, 401);

    const newLogin = response();
    await loginUser({ body: { email: user.email, password: "NewPassword123" } }, newLogin);
    assert.equal(newLogin.statusCode, 200);

    const stored = await User.findById(user._id).select("+password +tokenVersion +passwordChangedAt");
    assert.ok(stored.passwordChangedAt);
    assert.equal(stored.tokenVersion, 1);
    assert.equal(await require("bcryptjs").compare("NewPassword123", stored.password), true);

    const staleSession = response();
    await protectRoute({ cookies: { token: oldToken } }, staleSession, () => { throw new Error("stale token accepted"); });
    assert.equal(staleSession.statusCode, 401);
});

test("health endpoint returns only the public health contract", async () => {
    const server = await start(app);
    try {
        const result = await request(server, "GET", "/health");
        assert.equal(result.statusCode, 200);
        const body = JSON.parse(result.body);
        assert.deepEqual(Object.keys(body).sort(), ["service", "status", "success", "timestamp"]);
        assert.deepEqual({ success: body.success, status: body.status, service: body.service }, {
            success: true,
            status: "ok",
            service: "capacity-connect-backend",
        });
        assert.ok(!Number.isNaN(Date.parse(body.timestamp)));
    } finally {
        await stop(server);
    }
});
