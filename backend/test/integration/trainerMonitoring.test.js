const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const net = require("node:net");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");

process.env.JWT_SECRET = "phase4-monitoring-test-secret";
process.env.CLIENT_URL = "http://localhost:3000";

const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const app = require("../../src/app.js");
const User = require("../../src/models/user.model.js");
const Course = require("../../src/models/course.model.js");
const Enrollment = require("../../src/models/enrollment.model.js");
const Progress = require("../../src/models/progress.model.js");
const Assessment = require("../../src/models/assessment.model.js");
const AssessmentAttempt = require("../../src/models/assessmentAttempt.model.js");

let mongod;
let dbPath;
let databaseName;
let baseUrl;
let server;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const availablePort = async () => {
    const listener = net.createServer();
    await new Promise((resolve, reject) => {
        listener.once("error", reject);
        listener.listen(0, "127.0.0.1", resolve);
    });
    const port = listener.address().port;
    await new Promise((resolve, reject) => listener.close((error) => error ? reject(error) : resolve()));
    return port;
};

const assertLocalMongoUri = (value, variableName) => {
    let parsed;
    try {
        parsed = new URL(value);
    } catch {
        throw new Error(`${variableName} must be a valid MongoDB URI`);
    }
    if (!parsed.hostname || !["127.0.0.1", "localhost"].includes(parsed.hostname)) {
        throw new Error(`${variableName} must use host 127.0.0.1 or localhost`);
    }
    return parsed;
};

const uriForDatabase = (value, name) => {
    const parsed = new URL(value);
    parsed.pathname = `/${name}`;
    return parsed.toString();
};

const startMongo = async () => {
    databaseName = `capacity_connect_test_${crypto.randomUUID().replaceAll("-", "")}`;
    const externalUri = process.env.MONGO_TEST_URI;
    if (externalUri) {
        assertLocalMongoUri(externalUri, "MONGO_TEST_URI");
        await mongoose.connect(uriForDatabase(externalUri, databaseName), { serverSelectionTimeoutMS: 5000 });
        return;
    }

    dbPath = fs.mkdtempSync(path.join(os.tmpdir(), "capacity-connect-phase4-monitoring-"));
    const port = await availablePort();
    let spawnError;
    let exitDetails;
    mongod = spawn("mongod", ["--bind_ip", "127.0.0.1", "--port", String(port), "--dbpath", dbPath, "--quiet"], {
        stdio: ["ignore", "ignore", "ignore"],
    });
    mongod.once("error", (error) => { spawnError = error; });
    mongod.once("exit", (code, signal) => { exitDetails = { code, signal }; });
    const uri = `mongodb://127.0.0.1:${port}/${databaseName}`;
    const deadline = Date.now() + 20000;
    while (Date.now() < deadline) {
        if (spawnError) {
            throw new Error(`Disposable mongod failed to start (${spawnError.message}). Set MONGO_TEST_URI to a reachable local MongoDB instead.`);
        }
        if (exitDetails || mongod.exitCode !== null || mongod.signalCode !== null) {
            const detail = exitDetails ? `code=${exitDetails.code}, signal=${exitDetails.signal}` : "process exited";
            throw new Error(`Disposable mongod failed to start (${detail}). Set MONGO_TEST_URI to a reachable local MongoDB instead.`);
        }
        try {
            await mongoose.connect(uri, { serverSelectionTimeoutMS: 500 });
            return;
        } catch {
            if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
            await wait(100);
        }
    }
    throw new Error("Disposable MongoDB did not start within 20 seconds. Set MONGO_TEST_URI to a reachable local MongoDB instead.");
};

const stopMongo = async () => {
    if (mongoose.connection.readyState === 1 && mongoose.connection.db) {
        await mongoose.connection.db.dropDatabase();
    }
    if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
    if (mongod && mongod.exitCode === null) {
        mongod.kill("SIGTERM");
        await new Promise((resolve) => {
            const timeout = setTimeout(() => {
                if (mongod.exitCode === null) mongod.kill("SIGKILL");
                resolve();
            }, 5000);
            mongod.once("exit", () => {
                clearTimeout(timeout);
                resolve();
            });
        });
    }
    if (dbPath) fs.rmSync(dbPath, { recursive: true, force: true });
    mongod = undefined;
    dbPath = undefined;
    databaseName = undefined;
};

const request = (route, token) => new Promise((resolve, reject) => {
    const parsed = new URL(route, baseUrl);
    const req = http.request({
        hostname: parsed.hostname,
        port: parsed.port,
        path: parsed.pathname + parsed.search,
        method: "GET",
        headers: { Cookie: `token=${token}` },
    }, (res) => {
        let body = "";
        res.setEncoding("utf8");
        res.on("data", (chunk) => { body += chunk; });
        res.on("end", () => resolve({ status: res.statusCode, body: JSON.parse(body) }));
    });
    req.on("error", reject);
    req.end();
});

const tokenFor = (userId) => jwt.sign({ userId: userId.toString(), tokenVersion: 0 }, process.env.JWT_SECRET);

const clearData = async () => {
    await Promise.all([
        User.deleteMany({}), Course.deleteMany({}), Enrollment.deleteMany({}),
        Progress.deleteMany({}), Assessment.deleteMany({}), AssessmentAttempt.deleteMany({}),
    ]);
};

const seed = async ({ empty = false } = {}) => {
    const trainer = await User.create({ fullName: "Owner Trainer", email: `owner-${crypto.randomUUID()}@example.com`, password: "password123", role: "trainer", emailStatus: "verified", approvalStatus: "approved" });
    const otherTrainer = await User.create({ fullName: "Other Trainer", email: `other-${crypto.randomUUID()}@example.com`, password: "password123", role: "trainer", emailStatus: "verified", approvalStatus: "approved" });
    const traineeOne = await User.create({ fullName: "Trainee One", email: `one-${crypto.randomUUID()}@example.com`, password: "password123", role: "trainee", emailStatus: "verified" });
    const traineeTwo = await User.create({ fullName: "Trainee Two", email: `two-${crypto.randomUUID()}@example.com`, password: "password123", role: "trainee", emailStatus: "verified" });
    const course = await Course.create({ title: "Monitoring Course", description: "Course", trainingRequirement: new mongoose.Types.ObjectId(), trainer: trainer._id, createdBy: trainer._id, status: "published" });
    const otherCourse = await Course.create({ title: "Other Course", description: "Course", trainingRequirement: new mongoose.Types.ObjectId(), trainer: otherTrainer._id, createdBy: otherTrainer._id, status: "published" });
    if (!empty) {
        await Enrollment.create([
            { course: course._id, trainee: traineeOne._id, status: "completed" },
            { course: course._id, trainee: traineeTwo._id, status: "enrolled" },
        ]);
        await Progress.create([
            { course: course._id, trainee: traineeOne._id, completionPercentage: 100, topicCompletionPercentage: 100 },
            { course: course._id, trainee: traineeTwo._id, completionPercentage: 50, topicCompletionPercentage: 50 },
        ]);
        const assessment = await Assessment.create({ course: course._id, createdBy: trainer._id, title: "Assessment", questions: [{ questionText: "Q", options: ["A", "B"], correctAnswer: 1, marks: 1 }], duration: 10, totalMarks: 1, passingMarks: 1 });
        await AssessmentAttempt.create([
            { assessment: assessment._id, trainee: traineeOne._id, answers: [{ questionIndex: 0, selectedOption: 1 }], totalMarks: 1, score: 1, percentage: 80, isPassed: true, status: "evaluated", submittedAt: new Date() },
            { assessment: assessment._id, trainee: traineeOne._id, answers: [{ questionIndex: 0, selectedOption: 0 }], totalMarks: 1, score: 0, percentage: 60, isPassed: false, status: "evaluated", submittedAt: new Date() },
        ]);
        return { trainer, otherTrainer, traineeOne, course, otherCourse, assessment };
    }
    return { trainer, otherTrainer, traineeOne, course, otherCourse };
};

test.before(async () => {
    await startMongo();
    server = app.listen(0);
    await new Promise((resolve) => server.once("listening", resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
    if (server) await new Promise((resolve) => server.close(resolve));
    await stopMongo();
});

test.beforeEach(clearData);

test("trainer monitoring validates IDs, ownership, pagination and empty analytics", async () => {
    const empty = await seed({ empty: true });
    const token = tokenFor(empty.trainer._id);
    assert.equal((await request("/api/trainer/my-courses/not-an-id/enrollments", token)).status, 400);
    assert.equal((await request(`/api/trainer/my-courses/${empty.otherCourse._id}/enrollments`, token)).status, 404);
    const enrollments = await request(`/api/trainer/my-courses/${empty.course._id}/enrollments?limit=1`, token);
    assert.equal(enrollments.status, 200);
    assert.deepEqual(enrollments.body.data, []);
    const analytics = await request(`/api/trainer/my-courses/${empty.course._id}/analytics`, token);
    assert.equal(analytics.status, 200);
    assert.deepEqual(analytics.body.data, { enrolledTrainees: 0, completedTrainees: 0, averageCompletionPercentage: 0, averageAssessmentScore: 0, passRate: 0 });
});

test("trainer monitoring uses real seeded data and does not leak correct answers", async () => {
    const seeded = await seed();
    const token = tokenFor(seeded.trainer._id);
    const enrollments = await request(`/api/trainer/my-courses/${seeded.course._id}/enrollments?limit=1`, token);
    assert.equal(enrollments.status, 200);
    assert.equal(enrollments.body.count, 2);
    assert.equal(enrollments.body.data.length, 1);
    const progress = await request(`/api/trainer/my-courses/${seeded.course._id}/progress`, token);
    assert.equal(progress.status, 200);
    assert.equal(progress.body.data.length, 2);
    const attempts = await request(`/api/trainer/my-courses/${seeded.course._id}/assessments/${seeded.assessment._id}/attempts`, token);
    assert.equal(attempts.status, 200);
    assert.equal(attempts.body.data.length, 2);
    assert.equal(JSON.stringify(attempts.body).includes("correctAnswer"), false);
    const analytics = await request(`/api/trainer/my-courses/${seeded.course._id}/analytics`, token);
    assert.equal(analytics.status, 200);
    assert.equal(analytics.body.data.enrolledTrainees, 2);
    assert.equal(analytics.body.data.completedTrainees, 1);
    assert.equal(analytics.body.data.averageCompletionPercentage, 75);
    assert.equal(analytics.body.data.averageAssessmentScore, 70);
    assert.equal(analytics.body.data.passRate, 50);
});

test("trainer monitoring list routes honor page, limit and defaults", async () => {
    const seeded = await seed();
    const token = tokenFor(seeded.trainer._id);
    const base = `/api/trainer/my-courses/${seeded.course._id}`;

    const enrollmentPageOne = await request(`${base}/enrollments?page=1&limit=1`, token);
    const enrollmentPageTwo = await request(`${base}/enrollments?page=2&limit=1`, token);
    const enrollmentDefault = await request(`${base}/enrollments`, token);
    assert.equal(enrollmentPageOne.body.data.length, 1);
    assert.equal(enrollmentPageTwo.body.data.length, 1);
    assert.notEqual(enrollmentPageOne.body.data[0]._id, enrollmentPageTwo.body.data[0]._id);
    assert.equal(enrollmentPageOne.body.count, 2);
    assert.equal(enrollmentDefault.body.data.length, 2);

    const progressPageOne = await request(`${base}/progress?page=1&limit=1`, token);
    const progressPageTwo = await request(`${base}/progress?page=2&limit=1`, token);
    const progressDefault = await request(`${base}/progress`, token);
    assert.equal(progressPageOne.body.data.length, 1);
    assert.equal(progressPageTwo.body.data.length, 1);
    assert.notEqual(progressPageOne.body.data[0].trainee, progressPageTwo.body.data[0].trainee);
    assert.equal(progressPageOne.body.count, 2);
    assert.equal(progressDefault.body.data.length, 2);

    const attemptsPageOne = await request(`${base}/assessments/${seeded.assessment._id}/attempts?page=1&limit=1`, token);
    const attemptsPageTwo = await request(`${base}/assessments/${seeded.assessment._id}/attempts?page=2&limit=1`, token);
    const attemptsDefault = await request(`${base}/assessments/${seeded.assessment._id}/attempts`, token);
    assert.equal(attemptsPageOne.body.data.length, 1);
    assert.equal(attemptsPageTwo.body.data.length, 1);
    assert.notEqual(attemptsPageOne.body.data[0]._id, attemptsPageTwo.body.data[0]._id);
    assert.equal(attemptsPageOne.body.count, 2);
    assert.equal(attemptsDefault.body.data.length, 2);
});
