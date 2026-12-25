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
const { csrfProtection } = require("../../src/middleware/csrf.middleware.js");
const { createCsrfToken, verifyCsrfToken, validateCookieConfiguration } = require("../../src/utils/token.js");
const {
    MIME_EXTENSION_ALLOWLIST,
    validateFile,
    validateFileContent,
    detectFileMimeType,
    fileSizeLimit,
    validateUploadedFile,
    allowedUploadMimeTypes,
    documentMimeTypes,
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

const crc32 = (buffer) => {
    let crc = 0xffffffff;
    for (const byte of buffer) {
        crc ^= byte;
        for (let bit = 0; bit < 8; bit += 1) {
            crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
        }
    }
    return (crc ^ 0xffffffff) >>> 0;
};

const createStoredZip = (entries) => {
    const localParts = [];
    const centralParts = [];
    let offset = 0;
    for (const [name, value] of Object.entries(entries)) {
        const nameBuffer = Buffer.from(name);
        const data = Buffer.from(value);
        const local = Buffer.alloc(30 + nameBuffer.length + data.length);
        local.writeUInt32LE(0x04034b50, 0);
        local.writeUInt16LE(20, 4);
        local.writeUInt16LE(0, 6);
        local.writeUInt16LE(0, 8);
        local.writeUInt32LE(crc32(data), 14);
        local.writeUInt32LE(data.length, 18);
        local.writeUInt32LE(data.length, 22);
        local.writeUInt16LE(nameBuffer.length, 26);
        nameBuffer.copy(local, 30);
        data.copy(local, 30 + nameBuffer.length);
        localParts.push(local);

        const central = Buffer.alloc(46 + nameBuffer.length);
        central.writeUInt32LE(0x02014b50, 0);
        central.writeUInt16LE(20, 4);
        central.writeUInt16LE(20, 6);
        central.writeUInt32LE(crc32(data), 16);
        central.writeUInt32LE(data.length, 20);
        central.writeUInt32LE(data.length, 24);
        central.writeUInt16LE(nameBuffer.length, 28);
        central.writeUInt32LE(offset, 42);
        nameBuffer.copy(central, 46);
        centralParts.push(central);
        offset += local.length;
    }

    const central = Buffer.concat(centralParts);
    const end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50, 0);
    end.writeUInt16LE(centralParts.length, 8);
    end.writeUInt16LE(centralParts.length, 10);
    end.writeUInt32LE(central.length, 12);
    end.writeUInt32LE(offset, 16);
    return Buffer.concat([...localParts, central, end]);
};

const officeFixture = (kind) => {
    const isWord = kind === "word";
    const document = isWord ? "word/document.xml" : "ppt/presentation.xml";
    const relationships = isWord ? "word/_rels/document.xml.rels" : "ppt/_rels/presentation.xml.rels";
    const relationshipTarget = isWord ? "../document.xml" : "../presentation.xml";
    const contentType = isWord
        ? "wordprocessingml.document.main+xml"
        : "presentationml.presentation.main+xml";
    return createStoredZip({
        "[Content_Types].xml": `<Types><Override PartName="/${document}" ContentType="application/vnd.openxmlformats-officedocument.${contentType}"/></Types>`,
        "_rels/.rels": `<Relationships><Relationship Target="/${document}" Type="officeDocument"/></Relationships>`,
        [document]: isWord ? "<document/>" : "<presentation/>",
        [relationships]: `<Relationships><Relationship Target="${relationshipTarget}"/></Relationships>`,
    });
};

const pdfFixture = () => Buffer.from("%PDF-1.7\n1 0 obj\n<<>>\nendobj\nstartxref\n9\n%%EOF\n");
const jpegFixture = () => Buffer.from([
    0xff, 0xd8, 0xff, 0xc0, 0x00, 0x08, 0x08, 0x00, 0x01, 0x00, 0x01, 0x01,
    0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00, 0x11, 0x22,
    0xff, 0xd9,
]);
const isoFixture = (brand, mediaType) => {
    const ftyp = Buffer.alloc(16);
    ftyp.writeUInt32BE(16, 0);
    ftyp.write("ftyp", 4, "ascii");
    ftyp.write(brand, 8, "ascii");
    const media = Buffer.alloc(8);
    media.writeUInt32BE(8, 0);
    media.write(mediaType, 4, "ascii");
    return Buffer.concat([ftyp, media]);
};
const mpegFixture = () => Buffer.from([0x00, 0x00, 0x01, 0xb3, 0x10, 0x00, 0x10, 0x00, 0x00, 0x00, 0x00, 0x00]);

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

const csrfResponse = () => ({
    statusCode: 200,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
});

const runCsrf = (method, origin, token) => new Promise((resolve, reject) => {
    const req = {
        method,
        cookies: { token: "authenticated-cookie" },
        get(name) {
            if (name.toLowerCase() === "origin") return origin;
            if (name.toLowerCase() === "x-csrf-token") return token;
            return undefined;
        },
    };
    const res = csrfResponse();
    csrfProtection(req, res, () => resolve({ res, continued: true }));
    if (res.statusCode !== 200) resolve({ res, continued: false });
    else if (res.body) reject(new Error("unexpected CSRF response"));
});

test("CSRF protection accepts only a valid token from a trusted origin", async () => {
    const originalClientUrl = process.env.CLIENT_URL;
    const originalJwtSecret = process.env.JWT_SECRET;
    process.env.CLIENT_URL = "https://frontend.example";
    process.env.JWT_SECRET = "security-hardening-csrf-test-secret";
    try {
        const token = createCsrfToken();
        assert.equal(verifyCsrfToken(token), true);
        assert.equal((await runCsrf("POST", "https://frontend.example", token)).continued, true);
        assert.equal((await runCsrf("POST", "https://frontend.example", undefined)).res.statusCode, 403);
        assert.equal((await runCsrf("POST", "https://frontend.example", "invalid")).res.statusCode, 403);
        assert.equal((await runCsrf("POST", "https://attacker.example", token)).res.statusCode, 403);
        assert.equal((await runCsrf("GET", "https://attacker.example", undefined)).continued, true);
    } finally {
        process.env.CLIENT_URL = originalClientUrl;
        if (originalJwtSecret === undefined) delete process.env.JWT_SECRET;
        else process.env.JWT_SECRET = originalJwtSecret;
    }
});

test("SameSite=None requires Secure cookies", () => {
    const originalSecure = process.env.COOKIE_SECURE;
    const originalSameSite = process.env.COOKIE_SAME_SITE;
    try {
        process.env.COOKIE_SAME_SITE = "none";
        process.env.COOKIE_SECURE = "false";
        assert.throws(() => validateCookieConfiguration(), /COOKIE_SAME_SITE=None requires COOKIE_SECURE=true/);
        process.env.COOKIE_SECURE = "true";
        assert.deepEqual(validateCookieConfiguration(), { secure: true, sameSite: "none" });
    } finally {
        if (originalSecure === undefined) delete process.env.COOKIE_SECURE;
        else process.env.COOKIE_SECURE = originalSecure;
        if (originalSameSite === undefined) delete process.env.COOKIE_SAME_SITE;
        else process.env.COOKIE_SAME_SITE = originalSameSite;
    }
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

test("upload validation checks supported file signatures", () => {
    const fixtures = [
        ["application/pdf", ".pdf", pdfFixture()],
        ["image/png", ".png", Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])],
        ["image/jpeg", ".jpg", jpegFixture()],
        ["application/msword", ".doc", Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])],
        ["application/vnd.ms-powerpoint", ".ppt", Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])],
        ["application/vnd.openxmlformats-officedocument.wordprocessingml.document", ".docx", officeFixture("word")],
        ["application/vnd.openxmlformats-officedocument.presentationml.presentation", ".pptx", officeFixture("ppt")],
        ["video/mp4", ".mp4", isoFixture("isom", "mdat")],
        ["video/quicktime", ".mov", isoFixture("qt  ", "moov")],
        ["video/mpeg", ".mpg", mpegFixture()],
    ];

    for (const [mimetype, extension, buffer] of fixtures) {
        const file = { mimetype, originalname: `fixture${extension}`, buffer, size: buffer.length };
        assert.equal(validateFileContent(file, Object.keys(MIME_EXTENSION_ALLOWLIST)), null, mimetype);
        assert.equal(detectFileMimeType(buffer) === "application/x-ole-office" ? true : detectFileMimeType(buffer) === mimetype, true, mimetype);
    }
    assert.equal(validateFileContent({ mimetype: "application/pdf", originalname: "spoof.pdf", buffer: Buffer.from("not a pdf") }, Object.keys(MIME_EXTENSION_ALLOWLIST)), "File signature could not be verified");
    assert.equal(validateFileContent({ mimetype: "application/pdf", originalname: "spoof.pdf", buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]) }, Object.keys(MIME_EXTENSION_ALLOWLIST)), "File content does not match the declared MIME type");
    assert.equal(validateFileContent({ mimetype: "application/pdf", originalname: "empty.pdf", buffer: Buffer.alloc(0) }, Object.keys(MIME_EXTENSION_ALLOWLIST)), "Uploaded file is empty or unreadable");
    assert.equal(validateFileContent({ mimetype: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", originalname: "arbitrary.docx", buffer: createStoredZip({ "random.txt": "word/" }) }, Object.keys(MIME_EXTENSION_ALLOWLIST)), "File signature could not be verified");
    assert.equal(validateFileContent({ mimetype: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", originalname: "missing-rels.docx", buffer: createStoredZip({ "[Content_Types].xml": "wordprocessingml.document.main+xml", "_rels/.rels": "word/document.xml", "word/document.xml": "<document/>" }) }, Object.keys(MIME_EXTENSION_ALLOWLIST)), "File signature could not be verified");
    assert.equal(validateFileContent({ mimetype: "application/vnd.openxmlformats-officedocument.presentationml.presentation", originalname: "missing-parts.pptx", buffer: createStoredZip({ "[Content_Types].xml": "presentationml.presentation.main+xml", "_rels/.rels": "ppt/presentation.xml", "ppt/presentation.xml": "<presentation/>" }) }, Object.keys(MIME_EXTENSION_ALLOWLIST)), "File signature could not be verified");
    assert.equal(validateFileContent({ mimetype: "application/pdf", originalname: "truncated.pdf", buffer: Buffer.from("%PDF-1.7\nendobj\n") }, Object.keys(MIME_EXTENSION_ALLOWLIST)), "File signature could not be verified");
    assert.equal(validateFileContent({ mimetype: "image/jpeg", originalname: "truncated.jpg", buffer: jpegFixture().subarray(0, -2) }, Object.keys(MIME_EXTENSION_ALLOWLIST)), "File signature could not be verified");
    assert.equal(validateFileContent({ mimetype: "video/mp4", originalname: "truncated.mp4", buffer: isoFixture("isom", "mdat").subarray(0, -1) }, Object.keys(MIME_EXTENSION_ALLOWLIST)), "File signature could not be verified");
    assert.equal(validateFileContent({ mimetype: "video/quicktime", originalname: "truncated.mov", buffer: isoFixture("qt  ", "moov").subarray(0, -1) }, Object.keys(MIME_EXTENSION_ALLOWLIST)), "File signature could not be verified");
    assert.equal(validateFileContent({ mimetype: "video/mp4", originalname: "wrong-brand.mp4", buffer: isoFixture("qt  ", "moov") }, Object.keys(MIME_EXTENSION_ALLOWLIST)), "File content does not match the declared MIME type");
    assert.equal(validateFileContent({ mimetype: "video/quicktime", originalname: "wrong-brand.mov", buffer: isoFixture("isom", "mdat") }, Object.keys(MIME_EXTENSION_ALLOWLIST)), "File content does not match the declared MIME type");
    assert.equal(validateFileContent({ mimetype: "video/mpeg", originalname: "truncated.mpg", buffer: Buffer.from([0x00, 0x00, 0x01, 0xb3, 0x00, 0x00, 0x00, 0x00]) }, Object.keys(MIME_EXTENSION_ALLOWLIST)), "File signature could not be verified");
});

test("rejected files stop before Cloudinary and file-specific limits apply", () => {
    let nextCalled = false;
    const res = response();
    validateUploadedFile(documentMimeTypes, "DOCUMENT_UPLOAD_MAX_FILE_SIZE_MB")({
        file: {
            mimetype: "application/pdf",
            originalname: "invalid.pdf",
            buffer: Buffer.from("not a pdf"),
            size: 10,
        },
    }, res, () => { nextCalled = true; });
    assert.equal(res.statusCode, 400);
    assert.equal(nextCalled, false);

    let validNextCalled = false;
    const validRes = response();
    validateUploadedFile(documentMimeTypes, "DOCUMENT_UPLOAD_MAX_FILE_SIZE_MB")({
        file: {
            mimetype: "application/pdf",
            originalname: "valid.pdf",
            buffer: pdfFixture(),
            size: pdfFixture().length,
        },
    }, validRes, () => { validNextCalled = true; });
    assert.equal(validNextCalled, true);

    let oversizedNextCalled = false;
    const oversizedRes = response();
    validateUploadedFile(documentMimeTypes, "DOCUMENT_UPLOAD_MAX_FILE_SIZE_MB")({
        file: {
            mimetype: "image/png",
            originalname: "large.png",
            buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
            size: 11 * 1024 * 1024,
        },
    }, oversizedRes, () => { oversizedNextCalled = true; });
    assert.equal(oversizedRes.statusCode, 413);
    assert.equal(oversizedNextCalled, false);

    const largeImage = {
        mimetype: "image/png",
        originalname: "large.png",
        buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
        size: 11 * 1024 * 1024,
    };
    assert.equal(fileSizeLimit(largeImage, "DOCUMENT_UPLOAD_MAX_FILE_SIZE_MB"), 10 * 1024 * 1024);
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
