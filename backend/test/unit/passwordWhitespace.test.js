const test = require("node:test");
const assert = require("node:assert/strict");
const { validationResult } = require("express-validator");

const {
    registerValidator,
    resetPasswordValidator,
    changePasswordValidator,
} = require("../../src/validators/auth.validator.js");
const { hashPassword, comparePassword } = require("../../src/utils/password.js");

const runValidation = async (validator, body) => {
    const req = { body, query: {}, params: {} };

    for (const middleware of validator) {
        await new Promise((resolve, reject) => {
            const next = (error) => error ? reject(error) : resolve();
            const result = middleware(req, {}, next);
            if (result && typeof result.then === "function") result.then(resolve, reject);
        });
    }

    return { req, errors: validationResult(req).array() };
};

test("registration trims password before minimum-length validation", async () => {
    const tooShortAfterTrim = await runValidation(registerValidator, {
        fullName: "Whitespace User",
        email: "whitespace@example.com",
        password: "       1234567 ",
        role: "trainee",
    });
    assert.ok(tooShortAfterTrim.errors.some((error) => error.path === "password"));

    const valid = await runValidation(registerValidator, {
        fullName: "Whitespace User",
        email: "whitespace@example.com",
        password: " password123 ",
        role: "trainee",
    });
    assert.deepEqual(valid.errors, []);
    assert.equal(valid.req.body.password, "password123");
});

test("reset-password trims new and confirmation values before validation", async () => {
    const tooShortAfterTrim = await runValidation(resetPasswordValidator, {
        token: "reset-token",
        newPassword: "       1234567 ",
        confirmPassword: " 1234567 ",
    });
    assert.ok(tooShortAfterTrim.errors.some((error) => error.path === "newPassword"));

    const matchingWhitespace = await runValidation(resetPasswordValidator, {
        token: "reset-token",
        newPassword: " newpassword123 ",
        confirmPassword: "newpassword123",
    });
    assert.deepEqual(matchingWhitespace.errors, []);
    assert.equal(matchingWhitespace.req.body.newPassword, "newpassword123");
    assert.equal(matchingWhitespace.req.body.confirmPassword, "newpassword123");

    const mismatch = await runValidation(resetPasswordValidator, {
        token: "reset-token",
        newPassword: " newpassword123 ",
        confirmPassword: " otherpassword123 ",
    });
    assert.ok(mismatch.errors.some((error) => error.path === "confirmPassword"));
});

test("change-password keeps trimmed confirmation and minimum-length behavior", async () => {
    const tooShortAfterTrim = await runValidation(changePasswordValidator, {
        currentPassword: " CurrentPassword123 ",
        newPassword: "       1234567 ",
        confirmPassword: " 1234567 ",
    });
    assert.ok(tooShortAfterTrim.errors.some((error) => error.path === "newPassword"));

    const matchingWhitespace = await runValidation(changePasswordValidator, {
        currentPassword: " CurrentPassword123 ",
        newPassword: " NewPassword123 ",
        confirmPassword: "NewPassword123",
    });
    assert.deepEqual(matchingWhitespace.errors, []);
    assert.equal(matchingWhitespace.req.body.newPassword, "NewPassword123");
    assert.equal(matchingWhitespace.req.body.confirmPassword, "NewPassword123");
});

test("trimmed password hashing remains compatible with existing accounts", async () => {
    const storedHash = await hashPassword("ExistingPassword123");
    assert.equal(await comparePassword(" ExistingPassword123 ", storedHash), true);
    assert.equal(await comparePassword("ExistingPassword12", storedHash), false);
});
