const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const { validationResult } = require("express-validator");

const mongoose = require("mongoose");
const User = require("../../src/models/user.model.js");
const Course = require("../../src/models/course.model.js");
const Certificate = require("../../src/models/certificate.model.js");
const Announcement = require("../../src/models/announcement.model.js");
const Achievement = require("../../src/models/achievement.model.js");
const announcementRouter = require("../../src/routes/announcement.route.js");
const {
    getAnnouncementById,
    updateAnnouncement,
} = require("../../src/controllers/announcement.controller.js");
const {
    getAchievements,
    getAchievementById,
} = require("../../src/controllers/achievement.controller.js");
const { publicHome } = require("../../src/controllers/publicHome.controller.js");
const authorizeRoles = require("../../src/middleware/role.middleware.js");
const { achievementCreateValidator } = require("../../src/validators/achievement.validator.js");

let databaseName;

const response = () => ({
    statusCode: 200,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
});

const testUri = () => {
    if (!process.env.MONGO_TEST_URI) throw new Error("MONGO_TEST_URI is required for Phase 5C real database tests");
    const parsed = new URL(process.env.MONGO_TEST_URI);
    if (!["127.0.0.1", "localhost"].includes(parsed.hostname)) throw new Error("MONGO_TEST_URI must use host 127.0.0.1 or localhost");
    databaseName = `capacity_connect_test_${crypto.randomUUID().replaceAll("-", "")}`;
    parsed.pathname = `/${databaseName}`;
    return parsed.toString();
};

const createUser = (role, suffix = role, accountStatus = "active") => User.create({
    fullName: `${role} ${suffix}`,
    email: `${role}-${suffix}-${crypto.randomUUID()}@example.com`,
    password: "password123",
    role,
    emailStatus: "verified",
    approvalStatus: "approved",
    accountStatus,
});

const createCourse = (trainer, status = "published") => Course.create({
    title: `Course ${crypto.randomUUID()}`,
    description: "Public course description",
    trainingRequirement: new mongoose.Types.ObjectId(),
    trainer: trainer._id,
    createdBy: trainer._id,
    status,
});

const runValidation = async (chains, req) => {
    for (const chain of chains) await chain.run(req);
    return validationResult(req).array();
};

test.before(async () => {
    await mongoose.connect(testUri(), { serverSelectionTimeoutMS: 5000 });
    await Promise.all([
        User.createIndexes(), Course.createIndexes(), Certificate.createIndexes(),
        Announcement.createIndexes(), Achievement.createIndexes(),
    ]);
});

test.after(async () => {
    if (mongoose.connection.readyState === 1 && mongoose.connection.db) await mongoose.connection.db.dropDatabase();
    if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
});

test.beforeEach(async () => {
    await Promise.all([
        User.deleteMany({}), Course.deleteMany({}), Certificate.deleteMany({}),
        Announcement.deleteMany({}), Achievement.deleteMany({}),
    ]);
});

test("achievement admin routes deny non-admin roles", () => {
    const res = response();
    authorizeRoles("admin")({ user: { role: "trainee" } }, res, () => {
        throw new Error("authorization unexpectedly passed");
    });
    assert.equal(res.statusCode, 403);
});

test("announcement admin fixed route precedes the parameter route", () => {
    const paths = announcementRouter.stack.filter((layer) => layer.route).map((layer) => layer.route.path);
    assert.ok(paths.indexOf("/admin/all") < paths.indexOf("/:announcementId"));
});

test("non-admin announcement reads enforce audience, publication and expiry", async () => {
    const admin = await createUser("admin");
    const trainee = await createUser("trainee");
    const trainer = await createUser("trainer");
    const draft = await Announcement.create({ title: "Draft", message: "Draft", createdBy: admin._id });
    const trainerOnly = await Announcement.create({ title: "Trainer", message: "Trainer", createdBy: admin._id, status: "published", targetAudience: "trainer" });
    const expired = await Announcement.create({ title: "Expired", message: "Expired", createdBy: admin._id, status: "published", expiresAt: new Date(Date.now() - 1000) });

    for (const user of [trainee, trainer]) {
        const draftRes = response();
        await getAnnouncementById({ params: { announcementId: draft._id }, user }, draftRes);
        assert.equal(draftRes.statusCode, 404);
        const expiredRes = response();
        await getAnnouncementById({ params: { announcementId: expired._id }, user }, expiredRes);
        assert.equal(expiredRes.statusCode, 404);
    }
    const trainerRes = response();
    await getAnnouncementById({ params: { announcementId: trainerOnly._id }, user: trainer }, trainerRes);
    assert.equal(trainerRes.statusCode, 200);
    const traineeRes = response();
    await getAnnouncementById({ params: { announcementId: trainerOnly._id }, user: trainee }, traineeRes);
    assert.equal(traineeRes.statusCode, 404);
});

test("announcement editing is draft-only and expiry must be future", async () => {
    const admin = await createUser("admin");
    const published = await Announcement.create({ title: "Published", message: "Published", createdBy: admin._id, status: "published" });
    const conflict = response();
    await updateAnnouncement({ params: { announcementId: published._id }, body: { title: "Changed" } }, conflict);
    assert.equal(conflict.statusCode, 409);

    const draft = await Announcement.create({ title: "Draft", message: "Draft", createdBy: admin._id });
    const invalid = response();
    await updateAnnouncement({ params: { announcementId: draft._id }, body: { expiresAt: "not-a-date" } }, invalid);
    assert.equal(invalid.statusCode, 400);
});

test("achievement public endpoints exclude drafts and archived items", async () => {
    const admin = await createUser("admin");
    const published = await Achievement.create({ title: "Published", description: "Visible", status: "published", createdBy: admin._id });
    const draft = await Achievement.create({ title: "Draft", description: "Hidden", status: "draft", createdBy: admin._id });
    const archived = await Achievement.create({ title: "Archived", description: "Hidden", status: "archived", createdBy: admin._id });
    const list = response();
    await getAchievements({ query: {} }, list);
    assert.deepEqual(list.body.data.map((item) => item.title), ["Published"]);
    for (const item of [draft, archived]) {
        const res = response();
        await getAchievementById({ params: { achievementId: item._id } }, res);
        assert.equal(res.statusCode, 404);
    }
    const publishedRes = response();
    await getAchievementById({ params: { achievementId: published._id } }, publishedRes);
    assert.equal(publishedRes.statusCode, 200);
});

test("image URL validation rejects unsafe schemes, credentials, HTML and long values", async () => {
    const values = [
        "javascript:alert(1)", "data:text/html,<script>alert(1)</script>", "file:///tmp/image.png",
        "https://user:password@example.com/image.png", "https://example.com/<script>alert(1)</script>",
        `https://example.com/${"a".repeat(2040)}`,
    ];
    for (const imageUrl of values) {
        const errors = await runValidation(achievementCreateValidator, {
            body: { title: "Title", description: "Description", imageUrl }, params: {}, query: {},
        });
        assert.ok(errors.length > 0, imageUrl);
    }
});

test("public homepage is privacy-safe, capped and returns zero counts when empty", async () => {
    const empty = response();
    await publicHome({}, empty);
    assert.equal(empty.statusCode, 200);
    assert.deepEqual(empty.body.data.counts, { publishedCourses: 0, trainees: 0, issuedCertificates: 0 });

    const trainer = await createUser("trainer");
    const trainee = await createUser("trainee");
    const admin = await createUser("admin");
    await Announcement.create({ title: "Public", message: "Public", createdBy: admin._id, status: "published", targetAudience: "all" });
    await Announcement.create({ title: "Draft", message: "Draft", createdBy: admin._id, status: "draft" });
    await Achievement.create({ title: "Public achievement", description: "Visible", status: "published", createdBy: admin._id });
    await Achievement.create({ title: "Private achievement", description: "Hidden", status: "draft", createdBy: admin._id });
    for (let i = 0; i < 12; i++) await createCourse(trainer);
    await Certificate.create({ course: new mongoose.Types.ObjectId(), trainee: trainee._id, certificateId: `CC-${crypto.randomUUID()}`, certificateUrl: "legacy", status: "revoked" });
    await Certificate.create({ course: new mongoose.Types.ObjectId(), trainee: trainee._id, certificateId: `CC-${crypto.randomUUID()}`, certificateUrl: "legacy" });

    const res = response();
    await publicHome({}, res);
    const serialized = JSON.stringify(res.body);
    assert.equal(res.statusCode, 200);
    assert.ok(res.body.data.courses.length <= 10);
    assert.doesNotMatch(serialized, /@example\.com/);
    assert.doesNotMatch(serialized, /createdBy|trainerId|userId|__v/);
    assert.doesNotMatch(serialized, /Private achievement|Draft/);
    assert.equal(res.body.data.counts.issuedCertificates, 1);
});

test("invalid announcement and achievement IDs are rejected", async () => {
    const announcementRes = response();
    await getAnnouncementById({ params: { announcementId: "invalid" }, user: { role: "trainee" } }, announcementRes);
    assert.equal(announcementRes.statusCode, 400);
    const achievementRes = response();
    await getAchievementById({ params: { achievementId: "invalid" } }, achievementRes);
    assert.equal(achievementRes.statusCode, 400);
});
