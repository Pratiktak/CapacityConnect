const test = require("node:test");
const assert = require("node:assert/strict");
process.env.JWT_SECRET = "phase6c-auth-test-secret";
process.env.JWT_EXPIRES_IN = "1h";
process.env.CLIENT_URL = "http://localhost:3000";
process.env.COOKIE_SECURE = "false";
process.env.COOKIE_SAME_SITE = "strict";
const emailPath = require.resolve("../../src/utils/email.js");
const authPath = require.resolve("../../src/controllers/auth.controller.js");
delete require.cache[authPath];
const emailModule = require.cache[emailPath];
const sentEmails = [];
require.cache[emailPath] = { id: emailPath, filename: emailPath, loaded: true, exports: async (email) => { sentEmails.push(email); } };
const { registerUser, verifyEmail, resendVerificationEmail, loginUser, forgotPassword, resetPassword } = require(authPath);
if (emailModule) require.cache[emailPath] = emailModule; else delete require.cache[emailPath];
const { protectRoute } = require("../../src/middleware/auth.middleware.js");
const { User, connectDatabase, closeDatabase, response, createUser } = require("../helpers/testDatabase.js");

test.before(() => connectDatabase("Phase 6C auth tests"));
test.after(() => closeDatabase());
test.beforeEach(async () => { sentEmails.length = 0; await User.deleteMany({}); });

test("auth critical flow covers register, verify, resend, login, forgot/reset, old-session rejection and suspension", async () => {
    const registered = response();
    await registerUser({ body: { fullName: "New User", email: "newuser@example.com", password: "password123", role: "trainee" } }, registered);
    assert.equal(registered.statusCode, 201);
    const created = await User.findOne({ email: "newuser@example.com" }).select("+emailVerificationToken +emailVerificationExpires");
    assert.ok(created?.emailVerificationToken);
    const resent = response();
    await resendVerificationEmail({ body: { email: "newuser@example.com" } }, resent);
    assert.equal(resent.statusCode, 200);
    const verificationToken = sentEmails.at(-1).html.match(/token=([^"&<]+)/)[1];
    const resentUser = await User.findOne({ email: "newuser@example.com" }).select("+emailVerificationToken");
    assert.match(resentUser.emailVerificationToken, /^[a-f0-9]{64}$/);
    assert.notEqual(resentUser.emailVerificationToken, verificationToken);

    const verified = response();
    await verifyEmail({ body: { token: verificationToken } }, verified);
    assert.equal(verified.statusCode, 200);

    const loggedIn = response();
    await loginUser({ body: { email: "newuser@example.com", password: "password123" } }, loggedIn);
    assert.equal(loggedIn.statusCode, 200);
    const oldToken = loggedIn.cookies.token.value;

    const forgot = response();
    await forgotPassword({ body: { email: "newuser@example.com" } }, forgot);
    assert.equal(forgot.statusCode, 200);
    const resetToken = sentEmails.at(-1).html.match(/token=([^"&<]+)/)[1];
    const resetStoredUser = await User.findOne({ email: "newuser@example.com" }).select("+passwordResetToken");
    assert.match(resetStoredUser.passwordResetToken, /^[a-f0-9]{64}$/);
    assert.notEqual(resetStoredUser.passwordResetToken, resetToken);
    const reset = response();
    await resetPassword({ body: { token: resetToken, newPassword: "newpassword123" } }, reset);
    assert.equal(reset.statusCode, 200);

    const oldSession = response();
    await protectRoute({ cookies: { token: oldToken } }, oldSession, () => { throw new Error("stale session accepted"); });
    assert.equal(oldSession.statusCode, 401);

    const user = await User.findOne({ email: "newuser@example.com" });
    await User.updateOne({ _id: user._id }, { $set: { accountStatus: "suspended" } });
    const currentLogin = response();
    await loginUser({ body: { email: "newuser@example.com", password: "newpassword123" } }, currentLogin);
    assert.equal(currentLogin.statusCode, 403);
});

test("resend verification remains generic for an unknown account", async () => {
    const result = response();
    await resendVerificationEmail({ body: { email: "missing@example.com" } }, result);
    assert.equal(result.statusCode, 200);
    assert.equal(sentEmails.length, 0);
    await createUser("trainee");
});
