const test = require("node:test");
const assert = require("node:assert/strict");

const {
    MAX_TRANSACTION_ATTEMPTS,
    runTransaction,
} = require("../../src/services/credentialOperation.service.js");

const makeLabeledError = (label, message = label) => {
    const error = new Error(message);
    error.hasErrorLabel = (candidate) => candidate === label;
    return error;
};

const makeFakeSession = ({ unknownCommitErrors = 0 } = {}) => {
    const session = {
        transactionStarts: 0,
        commitCalls: 0,
        abortCalls: 0,
        endCalls: 0,
        committedTransactionIds: [],
        transactionActive: false,
        startTransaction() {
            this.transactionStarts += 1;
            this.currentTransactionId = this.transactionStarts;
            this.transactionActive = true;
        },
        inTransaction() {
            return this.transactionActive;
        },
        async commitTransaction() {
            this.commitCalls += 1;
            this.committedTransactionIds.push(this.currentTransactionId);
            if (unknownCommitErrors > 0) {
                unknownCommitErrors -= 1;
                throw makeLabeledError("UnknownTransactionCommitResult");
            }
            this.transactionActive = false;
        },
        async abortTransaction() {
            this.abortCalls += 1;
            this.transactionActive = false;
        },
        async endSession() {
            this.endCalls += 1;
        },
    };
    return session;
};

test("retries transient transaction errors by rerunning the callback", async () => {
    const session = makeFakeSession();
    let callbackCalls = 0;
    const result = await runTransaction(async () => {
        callbackCalls += 1;
        if (callbackCalls < 3) {
            throw makeLabeledError("TransientTransactionError");
        }
        return "committed";
    }, { startSession: async () => session });

    assert.equal(result, "committed");
    assert.equal(callbackCalls, 3);
    assert.equal(session.transactionStarts, 3);
    assert.equal(session.abortCalls, 2);
    assert.equal(session.commitCalls, 1);
    assert.equal(session.endCalls, 1);
});

test("stops after exactly three transient transaction attempts", async () => {
    const session = makeFakeSession();
    let callbackCalls = 0;
    await assert.rejects(
        runTransaction(async () => {
            callbackCalls += 1;
            throw makeLabeledError("TransientTransactionError");
        }, { startSession: async () => session }),
        { statusCode: 503 }
    );

    assert.equal(MAX_TRANSACTION_ATTEMPTS, 3);
    assert.equal(callbackCalls, 3);
    assert.equal(session.transactionStarts, 3);
    assert.equal(session.abortCalls, 3);
    assert.equal(session.commitCalls, 0);
    assert.equal(session.endCalls, 1);
});

test("does not retry non-transient transaction errors", async () => {
    const session = makeFakeSession();
    const failure = new Error("non-transient failure");
    let callbackCalls = 0;
    await assert.rejects(
        runTransaction(async () => {
            callbackCalls += 1;
            throw failure;
        }, { startSession: async () => session }),
        (error) => error === failure
    );

    assert.equal(callbackCalls, 1);
    assert.equal(session.transactionStarts, 1);
    assert.equal(session.abortCalls, 1);
    assert.equal(session.commitCalls, 0);
    assert.equal(session.endCalls, 1);
});

test("retries unknown commit results on the same transaction", async () => {
    const session = makeFakeSession({ unknownCommitErrors: 2 });
    let callbackCalls = 0;
    const result = await runTransaction(async () => {
        callbackCalls += 1;
        return "committed";
    }, { startSession: async () => session });

    assert.equal(result, "committed");
    assert.equal(callbackCalls, 1);
    assert.equal(session.transactionStarts, 1);
    assert.equal(session.commitCalls, 3);
    assert.deepEqual(session.committedTransactionIds, [1, 1, 1]);
    assert.equal(session.abortCalls, 0);
    assert.equal(session.endCalls, 1);
});
