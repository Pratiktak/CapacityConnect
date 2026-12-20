const test = require("node:test");
const assert = require("node:assert/strict");

const {
    calculateRetryDelaySeconds,
    safeErrorDescription,
    isStaleUnarmedEligible,
    startCloudinaryCleanupWorker,
    stopCloudinaryCleanupWorker,
} = require("../../src/services/cloudinaryCleanup.service.js");
const CloudinaryCleanupTask =
    require("../../src/models/cloudinaryCleanupTask.model.js");
const {
    generateAuthenticatedPublicId,
} = require("../../src/utils/uploadToCloudinary.js");

test("authenticated public IDs include UUID and sanitized filename", () => {
    const first = generateAuthenticatedPublicId("My Credential.pdf");
    const second = generateAuthenticatedPublicId("My Credential.pdf");

    assert.match(first, /^[0-9a-f-]{36}-My-Credential$/);
    assert.notStrictEqual(first, second);
});

test("retry delay starts at 60 seconds and is capped", () => {
    assert.equal(calculateRetryDelaySeconds(1), 60);
    assert.equal(calculateRetryDelaySeconds(2), 120);
    assert.equal(calculateRetryDelaySeconds(3), 240);
    assert.equal(calculateRetryDelaySeconds(10), 3600);
});

test("stale unarmed upload compensation becomes eligible only after grace", () => {
    const now = new Date("2026-01-01T00:10:00.000Z");
    const task = {
        armed: false,
        active: true,
        reason: "upload_compensation",
        lifecycle: "uploaded",
        cleanupEligibleAt: new Date("2026-01-01T00:10:00.000Z"),
    };

    assert.equal(isStaleUnarmedEligible(task, now), true);
    task.cleanupEligibleAt = new Date("2026-01-01T00:11:00.000Z");
    assert.equal(isStaleUnarmedEligible(task, now), false);
});

test("unarmed document deletion task is not treated as stale upload compensation", () => {
    assert.equal(isStaleUnarmedEligible({
        armed: false,
        active: true,
        reason: "document_deletion",
        lifecycle: "cleanup_pending",
        cleanupEligibleAt: new Date(0),
    }, new Date()), false);
});

test("cleanup worker can restart after it has stopped", async () => {
    const originalFindOneAndUpdate = CloudinaryCleanupTask.findOneAndUpdate;
    let taskPolls = 0;
    CloudinaryCleanupTask.findOneAndUpdate = async () => {
        taskPolls += 1;
        return null;
    };

    try {
        const firstTimer = startCloudinaryCleanupWorker({ intervalMs: 60_000 });
        assert.ok(firstTimer);
        await stopCloudinaryCleanupWorker();
        assert.equal(taskPolls, 1);

        const secondTimer = startCloudinaryCleanupWorker({ intervalMs: 60_000 });
        assert.ok(secondTimer);
        await stopCloudinaryCleanupWorker();
        assert.equal(taskPolls, 2);
    } finally {
        await stopCloudinaryCleanupWorker();
        CloudinaryCleanupTask.findOneAndUpdate = originalFindOneAndUpdate;
    }
});

test("safe error description redacts common credential markers", () => {
    const description = safeErrorDescription(
        new Error("api_key=secret api_secret=password signed_url=https://example.test")
    );

    assert.doesNotMatch(description, /secret|password|signed_url/i);
    assert.ok(description.length > 0);
});
