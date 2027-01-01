const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const http = require("node:http");

process.env.JWT_SECRET = "pagination-express5-test-secret";
process.env.CLIENT_URL = "http://localhost:3000";

const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const app = require("../../src/app.js");
const User = require("../../src/models/user.model.js");
const Course = require("../../src/models/course.model.js");
const CloudinaryCleanupTask = require("../../src/models/cloudinaryCleanupTask.model.js");

let databaseName;
let server;
let baseUrl;

const responseFor = (route, token) => new Promise((resolve, reject) => {
    const parsed = new URL(route, baseUrl);
    const request = http.request({
        hostname: parsed.hostname,
        port: parsed.port,
        path: parsed.pathname + parsed.search,
        method: "GET",
        headers: { Cookie: `token=${token}` },
    }, (response) => {
        let body = "";
        response.setEncoding("utf8");
        response.on("data", (chunk) => { body += chunk; });
        response.on("end", () => resolve({ status: response.statusCode, body: JSON.parse(body) }));
    });
    request.on("error", reject);
    request.end();
});

const localUri = () => {
    if (!process.env.MONGO_TEST_URI) throw new Error("MONGO_TEST_URI is required for pagination integration tests");
    const parsed = new URL(process.env.MONGO_TEST_URI);
    if (!["127.0.0.1", "localhost"].includes(parsed.hostname)) throw new Error("MONGO_TEST_URI must use host 127.0.0.1 or localhost");
    databaseName = `capacity_connect_test_${crypto.randomUUID().replaceAll("-", "")}`;
    parsed.pathname = `/${databaseName}`;
    return parsed.toString();
};

const createUser = (role) => User.create({
    fullName: `${role} user`,
    email: `${role}-${crypto.randomUUID()}@example.com`,
    password: "password123",
    role,
    emailStatus: "verified",
    approvalStatus: "approved",
});

test.before(async () => {
    await mongoose.connect(localUri(), { serverSelectionTimeoutMS: 5000 });
    server = app.listen(0);
    await new Promise((resolve) => server.once("listening", resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
    if (server) await new Promise((resolve) => server.close(resolve));
    if (mongoose.connection.readyState === 1 && mongoose.connection.db) await mongoose.connection.db.dropDatabase();
    if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
});

test.beforeEach(async () => {
    await Promise.all([User.deleteMany({}), Course.deleteMany({}), CloudinaryCleanupTask.deleteMany({})]);
});

test("course and cleanup list routes honor Express 5 page/limit strings and retain total counts", async () => {
    const trainer = await createUser("trainer");
    const trainee = await createUser("trainee");
    const admin = await createUser("admin");
    await Course.create([
        { title: "Course one", description: "Course", trainingRequirement: new mongoose.Types.ObjectId(), trainer: trainer._id, createdBy: trainer._id, status: "published" },
        { title: "Course two", description: "Course", trainingRequirement: new mongoose.Types.ObjectId(), trainer: trainer._id, createdBy: trainer._id, status: "published" },
    ]);
    await CloudinaryCleanupTask.create([
        { publicId: `cleanup-${crypto.randomUUID()}`, resourceType: "raw", reason: "document_deletion" },
        { publicId: `cleanup-${crypto.randomUUID()}`, resourceType: "raw", reason: "document_deletion" },
    ]);
    const traineeToken = jwt.sign({ userId: trainee._id.toString(), tokenVersion: 0 }, process.env.JWT_SECRET);
    const adminToken = jwt.sign({ userId: admin._id.toString(), tokenVersion: 0 }, process.env.JWT_SECRET);

    for (const query of ["?page=1&limit=1", "?page=2&limit=1"]) {
        const result = await responseFor(`/api/trainee/courses${query}`, traineeToken);
        assert.equal(result.status, 200);
        assert.equal(result.body.totalCourses, 2);
        assert.equal(result.body.data.length, 1);
    }
    const defaultCourses = await responseFor("/api/trainee/courses", traineeToken);
    assert.equal(defaultCourses.body.totalCourses, 2);
    assert.equal(defaultCourses.body.data.length, 2);

    for (const query of ["?page=1&limit=1", "?page=2&limit=1"]) {
        const result = await responseFor(`/api/admin/cloudinary-cleanup${query}`, adminToken);
        assert.equal(result.status, 200);
        assert.equal(result.body.count, 2);
        assert.equal(result.body.data.length, 1);
    }
    const defaultCleanup = await responseFor("/api/admin/cloudinary-cleanup", adminToken);
    assert.equal(defaultCleanup.body.count, 2);
    assert.equal(defaultCleanup.body.data.length, 2);
});

test("trainee course list combines search, level and pagination", async () => {
    const trainer = await createUser("trainer");
    const trainee = await createUser("trainee");
    await Course.create([
        { title: "JavaScript beginner one", description: "Course", level: "beginner", trainingRequirement: new mongoose.Types.ObjectId(), trainer: trainer._id, createdBy: trainer._id, status: "published" },
        { title: "JavaScript beginner two", description: "Course", level: "beginner", trainingRequirement: new mongoose.Types.ObjectId(), trainer: trainer._id, createdBy: trainer._id, status: "published" },
        { title: "JavaScript advanced", description: "Course", level: "advanced", trainingRequirement: new mongoose.Types.ObjectId(), trainer: trainer._id, createdBy: trainer._id, status: "published" },
    ]);
    const traineeToken = jwt.sign({ userId: trainee._id.toString(), tokenVersion: 0 }, process.env.JWT_SECRET);

    const result = await responseFor("/api/trainee/courses?search=javascript&level=beginner&page=1&limit=1", traineeToken);
    assert.equal(result.status, 200);
    assert.equal(result.body.totalCourses, 2);
    assert.equal(result.body.data.length, 1);
    assert.equal(result.body.data[0].level, "beginner");
    assert.ok(result.body.data.every((course) => course.level === "beginner"));

    const secondPage = await responseFor("/api/trainee/courses?search=javascript&level=beginner&page=2&limit=1", traineeToken);
    assert.equal(secondPage.status, 200);
    assert.equal(secondPage.body.totalCourses, 2);
    assert.equal(secondPage.body.data.length, 1);
    assert.equal(secondPage.body.data[0].level, "beginner");

    const invalidLevel = await responseFor("/api/trainee/courses?level=expert", traineeToken);
    assert.equal(invalidLevel.status, 400);
});
