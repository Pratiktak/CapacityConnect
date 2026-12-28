const test = require("node:test");
const assert = require("node:assert/strict");

process.env.JWT_SECRET = "auth-session-revocation-test-secret";
process.env.JWT_EXPIRES_IN = "1h";
process.env.COOKIE_SECURE = "false";

const User = require("../../src/models/user.model.js");
const AuthSession = require("../../src/models/authSession.model.js");
const RevokedToken = require("../../src/models/revokedToken.model.js");
const { hashPassword } = require("../../src/utils/password.js");
const { loginUser, logoutUser, logoutAllSessions } = require("../../src/controllers/auth.controller.js");
const { protectRoute } = require("../../src/middleware/auth.middleware.js");
const { generateToken, verifyToken } = require("../../src/utils/token.js");
const { connectDatabase, closeDatabase, response } = require("../helpers/testDatabase.js");

const requestFor = (token) => ({ cookies: { token } });

test.before(() => connectDatabase("auth session revocation tests"));
test.after(() => closeDatabase());
test.beforeEach(async () => {
    await Promise.all([User.deleteMany({}), AuthSession.deleteMany({}), RevokedToken.deleteMany({})]);
});

test("logout revokes only the current session and rejects token reuse", async () => {
    const user = await User.create({
        fullName: "Session Test User",
        email: "session-test@example.com",
        password: await hashPassword("password123"),
        role: "trainee",
        emailStatus: "verified",
        approvalStatus: "approved",
        accountStatus: "active",
    });

    const firstLogin = response();
    const secondLogin = response();
    await loginUser({ body: { email: user.email, password: "password123" } }, firstLogin);
    await loginUser({ body: { email: user.email, password: "password123" } }, secondLogin);
    assert.equal(firstLogin.statusCode, 200);
    assert.equal(secondLogin.statusCode, 200);

    const sessions = await AuthSession.find({ user: user._id, isRevoked: false });
    assert.equal(sessions.length, 2);
    assert.notEqual(sessions[0].sessionId, sessions[1].sessionId);

    const logoutResponse = response();
    await logoutUser(requestFor(firstLogin.cookies.token.value), logoutResponse);
    assert.equal(logoutResponse.statusCode, 200);

    const revokedRequest = response();
    await protectRoute(requestFor(firstLogin.cookies.token.value), revokedRequest, () => {});
    assert.equal(revokedRequest.statusCode, 401);

    const activeRequest = response();
    await protectRoute(requestFor(secondLogin.cookies.token.value), activeRequest, () => {});
    assert.equal(activeRequest.statusCode, 200);
});

test("repeated logout is safe and malformed tokens are not accepted", async () => {
    const firstLogout = response();
    await logoutUser(requestFor("not-a-jwt"), firstLogout);
    assert.equal(firstLogout.statusCode, 200);

    const secondLogout = response();
    await logoutUser(requestFor("not-a-jwt"), secondLogout);
    assert.equal(secondLogout.statusCode, 200);
});

test("legacy logout revokes only the legacy token and preserves modern sessions", async () => {
    const user = await User.create({
        fullName: "Legacy Session User",
        email: "legacy-session@example.com",
        password: await hashPassword("password123"),
        role: "trainee",
        emailStatus: "verified",
        approvalStatus: "approved",
        accountStatus: "active",
    });

    const modernLogin = response();
    await loginUser({ body: { email: user.email, password: "password123" } }, modernLogin);
    const legacyLogin = response();
    generateToken(user._id, legacyLogin, 0);

    await logoutUser(requestFor(legacyLogin.cookies.token.value), response());

    const legacyRequest = response();
    await protectRoute(requestFor(legacyLogin.cookies.token.value), legacyRequest, () => {});
    assert.equal(legacyRequest.statusCode, 401);

    const modernRequest = response();
    await protectRoute(requestFor(modernLogin.cookies.token.value), modernRequest, () => {});
    assert.equal(modernRequest.statusCode, 200);
});

test("missing, expired, mismatched, and already-revoked sessions are rejected", async () => {
    const user = await User.create({
        fullName: "Session Validation User",
        email: "session-validation@example.com",
        password: await hashPassword("password123"),
        role: "trainee",
        emailStatus: "verified",
        approvalStatus: "approved",
        accountStatus: "active",
    });

    const missingSession = response();
    generateToken(user._id, missingSession, 0);
    await protectRoute(requestFor(missingSession.cookies.token.value), missingSession, () => {});
    assert.equal(missingSession.statusCode, 200);

    const expiredLogin = response();
    await loginUser({ body: { email: user.email, password: "password123" } }, expiredLogin);
    const expiredDecoded = verifyToken(expiredLogin.cookies.token.value);
    await AuthSession.updateOne({ sessionId: expiredDecoded.sessionId }, { $set: { expiresAt: new Date(Date.now() - 1000) } });
    const expiredResponse = response();
    await protectRoute(requestFor(expiredLogin.cookies.token.value), expiredResponse, () => {});
    assert.equal(expiredResponse.statusCode, 401);

    const mismatchedLogin = response();
    await loginUser({ body: { email: user.email, password: "password123" } }, mismatchedLogin);
    const mismatchedDecoded = verifyToken(mismatchedLogin.cookies.token.value);
    const otherUser = await User.create({
        fullName: "Other User",
        email: "other-session@example.com",
        password: await hashPassword("password123"),
        role: "trainee",
        emailStatus: "verified",
        approvalStatus: "approved",
        accountStatus: "active",
    });
    await AuthSession.updateOne({ sessionId: mismatchedDecoded.sessionId }, { $set: { user: otherUser._id } });
    const mismatchedResponse = response();
    await protectRoute(requestFor(mismatchedLogin.cookies.token.value), mismatchedResponse, () => {});
    assert.equal(mismatchedResponse.statusCode, 401);

    const revokedLogin = response();
    await loginUser({ body: { email: user.email, password: "password123" } }, revokedLogin);
    const revokedDecoded = verifyToken(revokedLogin.cookies.token.value);
    await AuthSession.updateOne({ sessionId: revokedDecoded.sessionId }, { $set: { isRevoked: true, revokedAt: new Date() } });
    const revokedResponse = response();
    await protectRoute(requestFor(revokedLogin.cookies.token.value), revokedResponse, () => {});
    assert.equal(revokedResponse.statusCode, 401);
});

test("session creation failure prevents JWT issuance", async () => {
    const user = await User.create({
        fullName: "Creation Failure User",
        email: "creation-failure@example.com",
        password: await hashPassword("password123"),
        role: "trainee",
        emailStatus: "verified",
        approvalStatus: "approved",
        accountStatus: "active",
    });
    const originalCreate = AuthSession.create;
    AuthSession.create = async () => { throw new Error("session storage unavailable"); };
    try {
        const loginResponse = response();
        await loginUser({ body: { email: user.email, password: "password123" } }, loginResponse);
        assert.equal(loginResponse.statusCode, 500);
        assert.equal(loginResponse.cookies.token, undefined);
    } finally {
        AuthSession.create = originalCreate;
    }
});

test("concurrent logout requests are idempotent", async () => {
    const user = await User.create({
        fullName: "Concurrent Logout User",
        email: "concurrent-logout@example.com",
        password: await hashPassword("password123"),
        role: "trainee",
        emailStatus: "verified",
        approvalStatus: "approved",
        accountStatus: "active",
    });
    const loginResponse = response();
    await loginUser({ body: { email: user.email, password: "password123" } }, loginResponse);
    const token = loginResponse.cookies.token.value;
    const responses = [response(), response()];
    await Promise.all(responses.map((res) => logoutUser(requestFor(token), res)));
    assert.deepEqual(responses.map((res) => res.statusCode), [200, 200]);
    assert.equal(await AuthSession.countDocuments({ user: user._id, isRevoked: true }), 1);
});

test("logout-all revokes every session for one user only", async () => {
    const user = await User.create({
        fullName: "Logout All User",
        email: "logout-all@example.com",
        password: await hashPassword("password123"),
        role: "trainee",
        emailStatus: "verified",
        approvalStatus: "approved",
        accountStatus: "active",
    });
    const otherUser = await User.create({
        fullName: "Unaffected User",
        email: "unaffected@example.com",
        password: await hashPassword("password123"),
        role: "trainee",
        emailStatus: "verified",
        approvalStatus: "approved",
        accountStatus: "active",
    });

    const firstLogin = response();
    const secondLogin = response();
    const otherLogin = response();
    await loginUser({ body: { email: user.email, password: "password123" } }, firstLogin);
    await loginUser({ body: { email: user.email, password: "password123" } }, secondLogin);
    await loginUser({ body: { email: otherUser.email, password: "password123" } }, otherLogin);

    const logoutAllResponse = response();
    await logoutAllSessions({ user: { _id: user._id } }, logoutAllResponse);
    assert.equal(logoutAllResponse.statusCode, 200);

    for (const token of [firstLogin.cookies.token.value, secondLogin.cookies.token.value]) {
        const rejected = response();
        await protectRoute(requestFor(token), rejected, () => {});
        assert.equal(rejected.statusCode, 401);
    }

    const unaffected = response();
    await protectRoute(requestFor(otherLogin.cookies.token.value), unaffected, () => {});
    assert.equal(unaffected.statusCode, 200);

    const unauthenticated = response();
    await protectRoute({ cookies: {} }, unauthenticated, () => {});
    assert.equal(unauthenticated.statusCode, 401);
});
