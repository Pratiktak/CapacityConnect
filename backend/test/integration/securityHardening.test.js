const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");

const mongoose = require("mongoose");
const User = require("../../src/models/user.model.js");
const Course = require("../../src/models/course.model.js");
const Enrollment = require("../../src/models/enrollment.model.js");
const CourseModule = require("../../src/models/courseModule.model.js");
const CourseTopic = require("../../src/models/courseTopic.model.js");
const LearningResource = require("../../src/models/learningResource.model.js");
const authRouter = require("../../src/routes/auth.route.js");
const { resetPasswordLimiter } = require("../../src/middleware/authRateLimit.middleware.js");
const { resetPassword } = require("../../src/controllers/auth.controller.js");
const { cookieSecurityOptions } = require("../../src/utils/token.js");
const { parseClientOrigins, createCorsOrigin } = require("../../src/app.js");
const {
    MIME_EXTENSION_ALLOWLIST,
    validateFile,
    configuredFileSize,
    isFileWithinLimit,
} = require("../../src/middleware/upload.middleware.js");
const cloudinary = require("../../src/config/cloudinary.js");
const { createLearningResource } = require("../../src/controllers/learningResource.controller.js");
const { getAdminDashboard } = require("../../src/controllers/adminDashboard.controller.js");

let databaseName;

const response = () => ({
    statusCode: 200,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
});

const testUri = () => {
    if (!process.env.MONGO_TEST_URI) {
        throw new Error("MONGO_TEST_URI is required for Phase 6B security tests");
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
        await Promise.all([
            User.deleteMany({}), Course.deleteMany({}), Enrollment.deleteMany({}),
            CourseModule.deleteMany({}), CourseTopic.deleteMany({}), LearningResource.deleteMany({}),
        ]);
});

test("reset-password has an attached rate limiter and cookie flags are environment configurable", () => {
    const resetRoute = authRouter.stack.find((layer) => layer.route?.path === "/reset-password");
    assert.ok(resetRoute);
    const handlers = resetRoute.route.stack.map((layer) => layer.handle);
    const limiterIndex = handlers.indexOf(resetPasswordLimiter);
    const finalHandlerIndex = handlers.indexOf(resetPassword);
    assert.notEqual(limiterIndex, -1);
    assert.notEqual(finalHandlerIndex, -1);
    assert.ok(limiterIndex < finalHandlerIndex);

    const original = {
        nodeEnv: process.env.NODE_ENV,
        secure: process.env.COOKIE_SECURE,
        sameSite: process.env.COOKIE_SAME_SITE,
    };
    try {
        process.env.NODE_ENV = "development";
        delete process.env.COOKIE_SECURE;
        delete process.env.COOKIE_SAME_SITE;
        assert.deepEqual(cookieSecurityOptions(), { secure: false, sameSite: "strict" });

        process.env.COOKIE_SECURE = "true";
        process.env.COOKIE_SAME_SITE = "lax";
        assert.deepEqual(cookieSecurityOptions(), { secure: true, sameSite: "lax" });
    } finally {
        if (original.nodeEnv === undefined) delete process.env.NODE_ENV;
        else process.env.NODE_ENV = original.nodeEnv;
        if (original.secure === undefined) delete process.env.COOKIE_SECURE;
        else process.env.COOKIE_SECURE = original.secure;
        if (original.sameSite === undefined) delete process.env.COOKIE_SAME_SITE;
        else process.env.COOKIE_SAME_SITE = original.sameSite;
    }
});

test("CORS allows exact configured origins, accepts no Origin, and rejects unknown origins", () => {
    assert.deepEqual(parseClientOrigins(" https://one.example, ,https://two.example "), [
        "https://one.example",
        "https://two.example",
    ]);
    const origin = createCorsOrigin(" https://one.example,https://two.example ");
    const check = (value) => new Promise((resolve, reject) => {
        origin(value, (error, allowed) => error ? reject(error) : resolve(allowed));
    });
    return Promise.all([
        check("https://one.example").then((allowed) => assert.equal(allowed, true)),
        check("https://two.example").then((allowed) => assert.equal(allowed, true)),
        check("https://unknown.example").then((allowed) => assert.equal(allowed, false)),
        check(undefined).then((allowed) => assert.equal(allowed, true)),
        check("").then((allowed) => assert.equal(allowed, true)),
    ]);
});

test("upload validation requires an allowed MIME and matching extension", () => {
    for (const [mime, extensions] of Object.entries(MIME_EXTENSION_ALLOWLIST)) {
        assert.equal(validateFile({ mimetype: mime, originalname: `file${extensions[0]}` }, Object.keys(MIME_EXTENSION_ALLOWLIST)), null);
    }
    assert.equal(validateFile({ mimetype: "image/png", originalname: "file.jpg" }, Object.keys(MIME_EXTENSION_ALLOWLIST)), "File extension does not match the uploaded MIME type");
    assert.equal(validateFile({ mimetype: "application/x-unknown", originalname: "file.bin" }, Object.keys(MIME_EXTENSION_ALLOWLIST)), "Unsupported file type");
    const previous = process.env.UPLOAD_MAX_FILE_SIZE_MB;
    process.env.UPLOAD_MAX_FILE_SIZE_MB = "1";
    try {
        assert.equal(configuredFileSize("UPLOAD_MAX_FILE_SIZE_MB"), 1024 * 1024);
        assert.equal(isFileWithinLimit(1024 * 1024 + 1, "UPLOAD_MAX_FILE_SIZE_MB"), false);
    } finally {
        if (previous === undefined) delete process.env.UPLOAD_MAX_FILE_SIZE_MB;
        else process.env.UPLOAD_MAX_FILE_SIZE_MB = previous;
    }
});

test("Cloudinary provider failures return a safe 502 response", async () => {
    const suffix = crypto.randomUUID();
    const trainer = await User.create({
        fullName: "Upload Trainer", email: `upload-${suffix}@example.com`, password: "password123",
        role: "trainer", emailStatus: "verified", approvalStatus: "approved", accountStatus: "active",
    });
    const course = await Course.create({
        title: "Upload Course", description: "Upload description", trainingRequirement: new mongoose.Types.ObjectId(),
        trainer: trainer._id, createdBy: trainer._id, status: "draft",
    });
    const module = await CourseModule.create({ course: course._id, title: "Module", order: 1, status: "published" });
    const topic = await CourseTopic.create({ module: module._id, title: "Topic", order: 1, status: "published" });
    const originalUploadStream = cloudinary.uploader.upload_stream;
    cloudinary.uploader.upload_stream = (options, callback) => {
        callback({ name: "ProviderError", http_code: 503, message: "provider-secret-account-detail" });
        return { end() {} };
    };
    try {
        const result = response();
        await createLearningResource({
            params: { topicId: topic._id.toString() },
            user: { _id: trainer._id },
            body: { title: "PDF", resourceType: "pdf" },
            file: { buffer: Buffer.from("pdf"), originalname: "lesson.pdf", mimetype: "application/pdf", size: 3 },
        }, result);
        assert.equal(result.statusCode, 502);
        assert.equal(result.body.message, "Learning resource file upload failed");
        assert.doesNotMatch(JSON.stringify(result.body), /provider-secret-account-detail/);
    } finally {
        cloudinary.uploader.upload_stream = originalUploadStream;
    }
});

test("admin dashboard omits email fields from recent records", async () => {
    const suffix = crypto.randomUUID();
    const trainer = await User.create({
        fullName: "Dashboard Trainer",
        email: `trainer-${suffix}@example.com`,
        password: "password123",
        role: "trainer",
        emailStatus: "verified",
        approvalStatus: "approved",
        accountStatus: "active",
    });
    const trainee = await User.create({
        fullName: "Dashboard Trainee",
        email: `trainee-${suffix}@example.com`,
        password: "password123",
        role: "trainee",
        emailStatus: "verified",
        approvalStatus: "approved",
        accountStatus: "active",
    });
    const course = await Course.create({
        title: "Dashboard Course",
        description: "Dashboard description",
        trainingRequirement: new mongoose.Types.ObjectId(),
        trainer: trainer._id,
        createdBy: trainer._id,
        status: "published",
    });
    await Enrollment.create({ course: course._id, trainee: trainee._id, status: "enrolled" });

    const result = response();
    await getAdminDashboard({}, result);
    assert.equal(result.statusCode, 200);
    const serialized = JSON.stringify(result.body);
    assert.doesNotMatch(serialized, /@example\.com/);
    assert.equal(result.body.data.recentUsers[0].email, undefined);
    assert.equal(result.body.data.recentCourses[0].trainer.email, undefined);
    assert.equal(result.body.data.recentEnrollments[0].trainee.email, undefined);
});
