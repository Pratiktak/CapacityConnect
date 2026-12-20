const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");

const mongoose = require("mongoose");
const cloudinary = require("../../src/config/cloudinary.js");
const CloudinaryCleanupTask = require("../../src/models/cloudinaryCleanupTask.model.js");
const { uploadFile } = require("../../src/utils/uploadToCloudinary.js");
const { processOneCleanupTask } = require("../../src/services/cloudinaryCleanup.service.js");

let databaseName;

const testUri = () => {
    if (!process.env.MONGO_TEST_URI) {
        throw new Error("MONGO_TEST_URI is required for Phase 6C security tests");
    }
    const parsed = new URL(process.env.MONGO_TEST_URI);
    if (!["127.0.0.1", "localhost"].includes(parsed.hostname)) {
        throw new Error("MONGO_TEST_URI must use host 127.0.0.1 or localhost");
    }
    databaseName = `capacity_connect_test_${crypto.randomUUID().replaceAll("-", "")}`;
    parsed.pathname = `/${databaseName}`;
    return parsed.toString();
};

test.before(async () => {
    await mongoose.connect(testUri(), { serverSelectionTimeoutMS: 5000 });
});

test.after(async () => {
    if (mongoose.connection.readyState === 1 && mongoose.connection.db) {
        await mongoose.connection.db.dropDatabase();
    }
    if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
});

test.beforeEach(async () => {
    await CloudinaryCleanupTask.deleteMany({});
});

test("Cloudinary upload logs only the fixed allowlisted summary", async () => {
    const originalUploadStream = cloudinary.uploader.upload_stream;
    const originalConsoleError = console.error;
    const logs = [];
    cloudinary.uploader.upload_stream = (options, callback) => {
        callback({
            name: "CloudinaryError",
            http_code: 503,
            code: "E_UPLOAD",
            message: "provider-secret-account-detail https://secret.example/key",
        });
        return { end() {} };
    };
    console.error = (...args) => logs.push(args.join(" "));
    try {
        await assert.rejects(
            uploadFile(Buffer.from("file"), "raw", "file.pdf"),
            (error) => error.name === "CloudinaryUploadError" && error.message === "Cloudinary upload failed"
        );
    } finally {
        cloudinary.uploader.upload_stream = originalUploadStream;
        console.error = originalConsoleError;
    }

    const output = logs.join("\n");
    assert.match(output, /CloudinaryError/);
    assert.match(output, /http=503/);
    assert.match(output, /code=E_UPLOAD/);
    assert.match(output, /op=upload/);
    assert.doesNotMatch(output, /provider-secret-account-detail|secret\.example/);
});

test("cleanup lastError stores only a sanitized summary", async () => {
    const task = await CloudinaryCleanupTask.create({
        publicId: `cleanup-${crypto.randomUUID()}`,
        resourceType: "raw",
        reason: "document_deletion",
        status: "pending",
        active: true,
        armed: true,
        lifecycle: "cleanup_pending",
        nextRetryAt: new Date(Date.now() - 1000),
    });

    const result = await processOneCleanupTask({
        destroyAsset: async () => {
            throw {
                name: "CloudinaryError",
                http_code: "503 provider-secret",
                code: "bad code with spaces",
                message: "provider-secret-account-detail",
            };
        },
    });
    assert.equal(result.result, "failed");

    const stored = await CloudinaryCleanupTask.findById(task._id).select("lastError");
    assert.equal(stored.lastError, "CloudinaryError name=CloudinaryError http=unknown code=unknown op=cleanup");
    assert.doesNotMatch(stored.lastError, /provider-secret-account-detail/);
});
