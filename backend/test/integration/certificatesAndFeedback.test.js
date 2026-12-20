const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");

const mongoose = require("mongoose");
const cloudinary = require("../../src/config/cloudinary.js");
const User = require("../../src/models/user.model.js");
const Course = require("../../src/models/course.model.js");
const Certificate = require("../../src/models/certificate.model.js");
const Feedback = require("../../src/models/feedback.model.js");
const Enrollment = require("../../src/models/enrollment.model.js");
const Progress = require("../../src/models/progress.model.js");
const {
    downloadCertificate,
    verifyCertificate,
    generateCertificate,
} = require("../../src/controllers/certificate.controller.js");
const { generateCertificatePDF } = require("../../src/services/certificate.service.js");
const {
    getAdminCertificates,
    revokeCertificate,
    getAdminFeedback,
} = require("../../src/controllers/adminCertificateFeedback.controller.js");
const authorizeRoles = require("../../src/middleware/role.middleware.js");

let databaseName;

const response = () => ({
    statusCode: 200,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
});

const testUri = () => {
    if (!process.env.MONGO_TEST_URI) {
        throw new Error("MONGO_TEST_URI is required for Phase 5B real database tests");
    }
    const parsed = new URL(process.env.MONGO_TEST_URI);
    if (!["127.0.0.1", "localhost"].includes(parsed.hostname)) {
        throw new Error("MONGO_TEST_URI must use host 127.0.0.1 or localhost");
    }
    databaseName = `capacity_connect_test_${crypto.randomUUID().replaceAll("-", "")}`;
    parsed.pathname = `/${databaseName}`;
    return parsed.toString();
};

const createUser = async (role, suffix = role) => User.create({
    fullName: `${role} ${suffix}`,
    email: `${role}-${suffix}-${crypto.randomUUID()}@example.com`,
    password: "password123",
    role,
    emailStatus: "verified",
    approvalStatus: "approved",
    accountStatus: "active",
});

const createCourse = async (trainer) => Course.create({
    title: "Safety course",
    description: "Safety description",
    trainingRequirement: new mongoose.Types.ObjectId(),
    trainer: trainer._id,
    createdBy: trainer._id,
    status: "published",
});

const createCertificate = async ({ course, trainee, status = "issued" } = {}) =>
    Certificate.create({
        course: course._id,
        trainee: trainee._id,
        certificateId: `CC-${crypto.randomUUID()}`,
        certificateUrl: "https://legacy.example/certificate.pdf",
        publicId: "legacy/certificate",
        status,
        revokeReason: status === "revoked" ? "Policy breach" : null,
        revokedAt: status === "revoked" ? new Date() : null,
    });

test.before(async () => {
    await mongoose.connect(testUri(), { serverSelectionTimeoutMS: 5000 });
    await Promise.all([
        User.createIndexes(), Course.createIndexes(), Certificate.createIndexes(),
        Feedback.createIndexes(), Enrollment.createIndexes(), Progress.createIndexes(),
    ]);
});

test.after(async () => {
    if (mongoose.connection.readyState === 1 && mongoose.connection.db) {
        await mongoose.connection.db.dropDatabase();
    }
    if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
});

test.beforeEach(async () => {
    await Promise.all([
        User.deleteMany({}), Course.deleteMany({}), Certificate.deleteMany({}),
        Feedback.deleteMany({}), Enrollment.deleteMany({}), Progress.deleteMany({}),
    ]);
});

test("wrong roles are denied by the Phase 5B role requirements", () => {
    const res = response();
    authorizeRoles("admin")({ user: { role: "trainer" } }, res, () => {
        throw new Error("next must not be called");
    });
    assert.equal(res.statusCode, 403);
});

test("certificate and admin endpoints reject invalid IDs and return safe empty datasets", async () => {
    const downloadRes = response();
    await downloadCertificate({ params: { id: "bad" }, user: { _id: new mongoose.Types.ObjectId(), role: "admin" } }, downloadRes);
    assert.equal(downloadRes.statusCode, 400);

    const revokeRes = response();
    await revokeCertificate({ params: { id: "bad" }, body: { reason: "reason" }, user: { _id: new mongoose.Types.ObjectId() } }, revokeRes);
    assert.equal(revokeRes.statusCode, 400);

    const certList = response();
    await getAdminCertificates({ query: { page: 1, limit: 20 } }, certList);
    assert.equal(certList.statusCode, 200);
    assert.deepEqual(certList.body.data, []);
    assert.equal(certList.body.totalPages, 0);

    const feedbackList = response();
    await getAdminFeedback({ query: { page: 1, limit: 20 } }, feedbackList);
    assert.equal(feedbackList.statusCode, 200);
    assert.deepEqual(feedbackList.body.data, []);
    assert.equal(feedbackList.body.totalPages, 0);
});

test("certificate download enforces owner/revocation checks and signs authenticated files after checks", async () => {
    const trainer = await createUser("trainer");
    const owner = await createUser("trainee", "owner");
    const other = await createUser("trainee", "other");
    const admin = await createUser("admin");
    const course = await createCourse(trainer);
    const issued = await createCertificate({ course, trainee: owner });
    const revoked = await createCertificate({ course: await createCourse(trainer), trainee: owner, status: "revoked" });
    const originalSigner = cloudinary.utils.private_download_url;
    cloudinary.utils.private_download_url = () => "signed-url";
    try {
        const denied = response();
        await downloadCertificate({ params: { id: issued._id }, user: { _id: other._id, role: "trainee" } }, denied);
        assert.equal(denied.statusCode, 403);

        const ownerRevoked = response();
        await downloadCertificate({ params: { id: revoked._id }, user: { _id: owner._id, role: "trainee" } }, ownerRevoked);
        assert.equal(ownerRevoked.statusCode, 403);

        const adminDownload = response();
        await downloadCertificate({ params: { id: revoked._id }, user: { _id: admin._id, role: "admin" } }, adminDownload);
        assert.equal(adminDownload.statusCode, 200);
        assert.equal(adminDownload.body.data.url, "https://legacy.example/certificate.pdf");
    } finally {
        cloudinary.utils.private_download_url = originalSigner;
    }
});

test("new certificate PDF uploads use authenticated Cloudinary storage", async () => {
    const originalUpload = cloudinary.uploader.upload_stream;
    let uploadOptions;
    cloudinary.uploader.upload_stream = (options, callback) => {
        uploadOptions = options;
        return { end() { callback(null, { secure_url: "stored", public_id: "certificate" }); } };
    };
    try {
        await generateCertificatePDF({
            traineeName: "Trainee",
            courseName: "Course",
            certificateId: "CC-AUTHENTICATED",
            issuedAt: new Date(),
        });
        assert.equal(uploadOptions.type, "authenticated");
        assert.equal(uploadOptions.folder, "capacity-connect/certificates");
    } finally {
        cloudinary.uploader.upload_stream = originalUpload;
    }
});

test("concurrent certificate revocation is atomic and preserves the first request", async () => {
    const trainer = await createUser("trainer");
    const adminOne = await createUser("admin", "one");
    const adminTwo = await createUser("admin", "two");
    const trainee = await createUser("trainee");
    const course = await createCourse(trainer);
    const certificate = await createCertificate({ course, trainee });
    const calls = [adminOne, adminTwo].map((admin, index) => {
        const res = response();
        return revokeCertificate({
            params: { id: certificate._id },
            body: { reason: `reason-${index}` },
            user: { _id: admin._id, role: "admin" },
        }, res).then(() => res);
    });
    const results = await Promise.all(calls);
    assert.deepEqual(results.map((result) => result.statusCode).sort(), [200, 409]);
    const stored = await Certificate.findById(certificate._id);
    const winner = results.find((result) => result.statusCode === 200);
    assert.equal(stored.status, "revoked");
    assert.equal(stored.revokeReason, winner.body.data.revokeReason);
    assert.ok(stored.revokedAt);
    assert.equal(stored.revokedBy.toString(), winner.body.data.revokedBy.toString());
});

test("revoked certificates fail public verification and cannot be regenerated", async () => {
    const trainer = await createUser("trainer");
    const trainee = await createUser("trainee");
    const course = await createCourse(trainer);
    const certificate = await createCertificate({ course, trainee, status: "revoked" });
    const verifyRes = response();
    await verifyCertificate({ params: { certificateId: certificate.certificateId } }, verifyRes);
    assert.equal(verifyRes.statusCode, 200);
    assert.equal(verifyRes.body.data.status, "revoked");
    assert.equal(verifyRes.body.data.isValid, false);
    assert.equal(verifyRes.body.data.revokeReason, "Policy breach");
    assert.equal(verifyRes.body.data.url, undefined);

    await Enrollment.create({ course: course._id, trainee: trainee._id, status: "completed" });
    await Progress.create({ course: course._id, trainee: trainee._id, completionPercentage: 100, completedAt: new Date() });
    const generateRes = response();
    await generateCertificate({ params: { courseId: course._id }, user: { _id: trainee._id } }, generateRes);
    assert.equal(generateRes.statusCode, 409);
    assert.equal(await Certificate.countDocuments({ course: course._id, trainee: trainee._id }), 1);
});

test("valid certificate verification retains the existing response fields", async () => {
    const trainer = await createUser("trainer");
    const trainee = await createUser("trainee");
    const course = await createCourse(trainer);
    const certificate = await createCertificate({ course, trainee });
    const res = response();
    await verifyCertificate({ params: { certificateId: certificate.certificateId } }, res);
    assert.equal(res.statusCode, 200);
    assert.deepEqual(Object.keys(res.body.data).sort(), [
        "certificateId", "courseName", "issuedAt", "isValid", "status", "traineeName",
    ].sort());
    assert.equal(res.body.data.isValid, true);
    assert.equal(res.body.data.status, "issued");
});

test("admin certificate and feedback filters paginate without private trainee fields", async () => {
    const trainer = await createUser("trainer");
    const trainee = await createUser("trainee");
    const course = await createCourse(trainer);
    await createCertificate({ course, trainee });
    await Feedback.create({
        course: course._id,
        trainee: trainee._id,
        trainer: trainer._id,
        courseRating: 5,
        trainerRating: 4,
        comment: "Good",
        status: "visible",
    });
    const certRes = response();
    await getAdminCertificates({ query: { course: course._id.toString(), page: 1, limit: 1 } }, certRes);
    assert.equal(certRes.statusCode, 200);
    assert.equal(certRes.body.count, 1);
    assert.equal(certRes.body.data[0].certificateUrl, undefined);

    const feedbackRes = response();
    await getAdminFeedback({ query: { course: course._id.toString(), rating: 5, page: 1, limit: 1 } }, feedbackRes);
    assert.equal(feedbackRes.statusCode, 200);
    assert.equal(feedbackRes.body.count, 1);
    assert.equal(feedbackRes.body.data[0].trainee.email, undefined);
});
