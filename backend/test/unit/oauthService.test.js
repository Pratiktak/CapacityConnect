const test = require("node:test");
const assert = require("node:assert/strict");
const {
    createPkce,
    parseGoogleProfile,
} = require("../../src/services/oauth.service.js");

test("OAuth PKCE creates verifier and S256 challenge", () => {
    const pkce = createPkce();
    assert.ok(pkce.verifier.length >= 43);
    assert.ok(pkce.challenge.length >= 43);
    assert.notEqual(pkce.verifier, pkce.challenge);
});

test("Google profile parsing normalizes verified email", () => {
    const profile = parseGoogleProfile({
        sub: "google-1",
        email: "Trainer@Example.com",
        email_verified: true,
        name: "Trainer User",
    });
    assert.equal(profile.providerId, "google-1");
    assert.equal(profile.email, "trainer@example.com");
    assert.equal(profile.emailVerified, true);
});
