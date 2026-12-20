const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");

const TrainerProfile =
    require("../../src/models/trainerProfile.model.js");
const CloudinaryCleanupTask =
    require("../../src/models/cloudinaryCleanupTask.model.js");
const CredentialOperationResult =
    require("../../src/models/credentialOperationResult.model.js");
const {
    MAX_ACTIVE_OPERATIONS,
    OPERATION_LEASE_MS,
    MAX_TRANSACTION_ATTEMPTS,
    deriveCredentialPublicId,
} = require("../../src/services/credentialOperation.service.js");

test("trainer profile defines active credential operation reservations", () => {
    const activeOperationCount =
        TrainerProfile.schema.path("activeOperationCount");
    const operations =
        TrainerProfile.schema.path("credentialOperations");

    assert.ok(activeOperationCount);
    assert.equal(activeOperationCount.options.max, 3);
    assert.ok(operations);
    assert.equal(
        operations.schema.path("operationId").instance,
        "String"
    );
    assert.equal(
        operations.schema.path("leaseExpiresAt").instance,
        "Date"
    );
});

test("credential documents persist operationId", () => {
    const documents = TrainerProfile.schema.path("documents");
    assert.equal(
        documents.schema.path("operationId").instance,
        "String"
    );
    assert.equal(
        documents.schema.path("publicId").instance,
        "String"
    );
    assert.equal(documents.schema.path("version").options.default, 0);
});

test("credential operations retain the approved lease, capacity and public ID rules", () => {
    const operationId = "e7196885-f019-4df3-93eb-51124cc27042";
    const trainerOne = "64a1a1a1a1a1a1a1a1a1a1a1";
    const trainerTwo = "64b2b2b2b2b2b2b2b2b2b2b2";

    assert.equal(MAX_ACTIVE_OPERATIONS, 3);
    assert.equal(OPERATION_LEASE_MS, 5 * 60 * 1000);
    assert.equal(MAX_TRANSACTION_ATTEMPTS, 3);
    assert.notEqual(
        deriveCredentialPublicId(trainerOne, operationId, "../My Credential.pdf"),
        deriveCredentialPublicId(trainerTwo, operationId, "../My Credential.pdf")
    );
    assert.match(
        deriveCredentialPublicId(trainerOne, operationId, "../My Credential.pdf"),
        new RegExp(`${trainerOne}-${operationId}-My-Credential$`)
    );
    assert.equal(
        TrainerProfile.schema.path("credentialOperations").schema
            .path("oldResourceType").options.enum.join(","),
        "raw,image"
    );
});

test("cleanup task persists operation, lease and document version fields", () => {
    assert.ok(CloudinaryCleanupTask.schema.path("operationId"));
    assert.ok(CloudinaryCleanupTask.schema.path("documentId"));
    assert.ok(CloudinaryCleanupTask.schema.path("documentVersion"));
    assert.ok(CloudinaryCleanupTask.schema.path("leaseToken"));
    assert.ok(CloudinaryCleanupTask.schema.path("leaseExpiresAt"));
});

test("credential operation result is the durable idempotency record", () => {
    const operationId =
        CredentialOperationResult.schema.path("operationId");
    assert.ok(operationId);
    assert.equal(operationId.options.unique, undefined);
    assert.ok(
        CredentialOperationResult.schema.path("requestFingerprint")
    );
    assert.ok(
        CredentialOperationResult.schema.path("fileHash")
    );
    assert.ok(
        CredentialOperationResult.schema.path("metadata")
    );

    const resultIndexes =
        CredentialOperationResult.schema.indexes();
    assert.ok(resultIndexes.some(([keys, options]) =>
        keys.trainerId === 1 &&
        keys.operationId === 1 &&
        options.unique === true
    ));
});

test("embedded replacement uniqueness is enforced by atomic updates, not a unique index", () => {
    const profileIndexes = TrainerProfile.schema.indexes();
    const documentIndex = profileIndexes.find(([keys]) =>
        keys["credentialOperations.documentId"] === 1 &&
        keys["credentialOperations.state"] === 1
    );

    assert.ok(documentIndex);
    assert.notEqual(documentIndex[1].unique, true);
});

test("active operation states and counter invariant are validated", async () => {
    const activeStates =
        TrainerProfile.ACTIVE_CREDENTIAL_OPERATION_STATES;

    assert.deepEqual(
        activeStates,
        ["uploading", "uploaded", "committing"]
    );

    const mismatched = new TrainerProfile({
        userId: new mongoose.Types.ObjectId(),
        activeOperationCount: 1,
        credentialOperations: [],
    });

    await assert.rejects(
        mismatched.validate(),
        /activeOperationCount/
    );

    const negative = new TrainerProfile({
        userId: new mongoose.Types.ObjectId(),
        activeOperationCount: -1,
    });

    await assert.rejects(
        negative.validate(),
        /activeOperationCount/
    );
});
