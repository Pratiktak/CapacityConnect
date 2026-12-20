const test = require("node:test");
const assert = require("node:assert/strict");

const { isInfrastructureError } = require("../../src/services/adminStatusLock.service.js");

test("classifies Mongoose buffering timeout as infrastructure failure", () => {
    assert.equal(isInfrastructureError({
        name: "MongooseError",
        message: "Operation `users.findOne()` buffering timed out after 10ms",
    }), true);
});

test("classifies MongoServerSelectionError as infrastructure failure", () => {
    assert.equal(isInfrastructureError({ name: "MongoServerSelectionError" }), true);
});

test("classifies MongoNetworkError as infrastructure failure", () => {
    assert.equal(isInfrastructureError({ name: "MongoNetworkError" }), true);
});

test("classifies MongoNetworkTimeoutError as infrastructure failure", () => {
    assert.equal(isInfrastructureError({ name: "MongoNetworkTimeoutError" }), true);
});

test("classifies network error codes as infrastructure failure", () => {
    for (const code of ["ECONNREFUSED", "ECONNRESET", "ETIMEDOUT", "ENOTFOUND"]) {
        assert.equal(isInfrastructureError({ code }), true, code);
    }
});

test("classifies TransientTransactionError labels as infrastructure failure", () => {
    assert.equal(isInfrastructureError({
        hasErrorLabel(label) { return label === "TransientTransactionError"; },
    }), true);
    assert.equal(isInfrastructureError({
        errorLabels: ["TransientTransactionError"],
    }), true);
});

test("does not classify lock contention or fencing conflicts as infrastructure failure", () => {
    assert.equal(isInfrastructureError({ name: "LockContentionError", code: "LOCK_BUSY" }), false);
    assert.equal(isInfrastructureError({ name: "FencingConflictError" }), false);
    assert.equal(isInfrastructureError({ name: "MongoServerError", code: 112 }), false);
});
