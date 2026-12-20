const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");

const mongoose = require("mongoose");
const User = require("../../src/models/user.model.js");
const Course = require("../../src/models/course.model.js");
const Enrollment = require("../../src/models/enrollment.model.js");
const Progress = require("../../src/models/progress.model.js");
const Assessment = require("../../src/models/assessment.model.js");
const AssessmentAttempt = require("../../src/models/assessmentAttempt.model.js");
const Certificate = require("../../src/models/certificate.model.js");
const authorizeRoles = require("../../src/middleware/role.middleware.js");
const {
    getCourseReport,
    getEnrollmentReport,
    getAssessmentReport,
    getCompletionReport,
    getTraineePerformance,
} = require("../../src/controllers/adminReports.controller.js");

let databaseName;

const response = () => ({
    statusCode: 200,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
});

const testUri = () => {
    if (!process.env.MONGO_TEST_URI) throw new Error("MONGO_TEST_URI is required for Phase 5D real database tests");
    const parsed = new URL(process.env.MONGO_TEST_URI);
    if (!["127.0.0.1", "localhost"].includes(parsed.hostname)) throw new Error("MONGO_TEST_URI must use host 127.0.0.1 or localhost");
    databaseName = `capacity_connect_test_${crypto.randomUUID().replaceAll("-", "")}`;
    parsed.pathname = `/${databaseName}`;
    return parsed.toString();
};

const createUser = (role, suffix = role) => User.create({
    fullName: `${role} ${suffix}`,
    email: `${role}-${suffix}-${crypto.randomUUID()}@example.com`,
    password: "password123",
    role,
    emailStatus: "verified",
    approvalStatus: "approved",
    accountStatus: "active",
});

const createCourse = (trainer, status, createdAt = new Date()) => Course.create({
    title: `${status} course ${crypto.randomUUID()}`,
    description: "Report course",
    trainingRequirement: new mongoose.Types.ObjectId(),
    trainer: trainer._id,
    createdBy: trainer._id,
    status,
    createdAt,
});

const createEnrollment = (course, trainee, status, createdAt = new Date()) => Enrollment.create({
    course: course._id,
    trainee: trainee._id,
    status,
    createdAt,
    enrolledAt: createdAt,
    completedAt: status === "completed" ? createdAt : null,
});

test.before(async () => {
    await mongoose.connect(testUri(), { serverSelectionTimeoutMS: 5000 });
    await Promise.all([
        User.createIndexes(), Course.createIndexes(), Enrollment.createIndexes(),
        Progress.createIndexes(), Assessment.createIndexes(), AssessmentAttempt.createIndexes(),
        Certificate.createIndexes(),
    ]);
});

test.after(async () => {
    if (mongoose.connection.readyState === 1 && mongoose.connection.db) await mongoose.connection.db.dropDatabase();
    if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
});

test.beforeEach(async () => {
    await Promise.all([
        User.deleteMany({}), Course.deleteMany({}), Enrollment.deleteMany({}), Progress.deleteMany({}),
        Assessment.deleteMany({}), AssessmentAttempt.deleteMany({}), Certificate.deleteMany({}),
    ]);
});

test("admin report role denial, invalid IDs and invalid date ranges", async () => {
    const denied = response();
    authorizeRoles("admin")({ user: { role: "trainer" } }, denied, () => { throw new Error("unexpected authorization"); });
    assert.equal(denied.statusCode, 403);

    const invalidTrainee = response();
    await getTraineePerformance({ params: { traineeId: "invalid" }, query: {} }, invalidTrainee);
    assert.equal(invalidTrainee.statusCode, 400);

    const invalidDate = response();
    await getCourseReport({ query: { startDate: "2030-02-01", endDate: "2030-01-01" } }, invalidDate);
    assert.equal(invalidDate.statusCode, 400);
});

test("empty reports return safe zero values", async () => {
    const courses = response();
    await getCourseReport({ query: {} }, courses);
    assert.deepEqual(courses.body.data, { totalCourses: 0, byStatus: [] });
    const enrollments = response();
    await getEnrollmentReport({ query: {} }, enrollments);
    assert.equal(enrollments.body.data.distinctTrainees, 0);
    assert.deepEqual(enrollments.body.data.byStatus, []);
    const assessments = response();
    await getAssessmentReport({ query: {} }, assessments);
    assert.equal(assessments.body.data.totalAttempts, 0);
    assert.equal(assessments.body.data.passRate, 0);
    const completion = response();
    await getCompletionReport({ query: {} }, completion);
    assert.deepEqual(completion.body.data, { totalEnrollments: 0, completedEnrollments: 0, inProgressEnrollments: 0, completionRate: 0, averageCompletionPercentage: 0 });
});

test("reports use exact seeded metrics without double-counting trainees", async () => {
    const trainer = await createUser("trainer");
    const traineeOne = await createUser("trainee", "one");
    const traineeTwo = await createUser("trainee", "two");
    const coursePublished = await createCourse(trainer, "published");
    const courseDraft = await createCourse(trainer, "draft");
    await createEnrollment(coursePublished, traineeOne, "completed");
    await createEnrollment(coursePublished, traineeTwo, "enrolled");
    await createEnrollment(courseDraft, traineeOne, "enrolled");
    await Progress.create({ course: coursePublished._id, trainee: traineeOne._id, completionPercentage: 100, completedAt: new Date() });
    await Progress.create({ course: coursePublished._id, trainee: traineeTwo._id, completionPercentage: 50 });

    const assessment = await Assessment.create({
        course: coursePublished._id,
        createdBy: trainer._id,
        title: "Assessment",
        questions: [{ questionText: "Q", options: ["A", "B"], correctAnswer: 0, marks: 1 }],
        duration: 30,
        totalMarks: 100,
        passingMarks: 50,
        status: "published",
    });
    await AssessmentAttempt.create([
        { assessment: assessment._id, trainee: traineeOne._id, totalMarks: 100, score: 80, percentage: 80, isPassed: true, status: "evaluated", submittedAt: new Date() },
        { assessment: assessment._id, trainee: traineeOne._id, totalMarks: 100, score: 40, percentage: 40, isPassed: false, status: "evaluated", submittedAt: new Date() },
        { assessment: assessment._id, trainee: traineeTwo._id, totalMarks: 100, score: 60, percentage: 60, isPassed: true, status: "submitted", submittedAt: new Date() },
    ]);

    const courseReport = response();
    await getCourseReport({ query: { status: "published" } }, courseReport);
    assert.equal(courseReport.body.data.totalCourses, 1);
    assert.deepEqual(courseReport.body.data.byStatus, [{ status: "published", count: 1 }]);

    const enrollmentReport = response();
    await getEnrollmentReport({ query: { course: coursePublished._id.toString(), page: 1, limit: 1 } }, enrollmentReport);
    assert.equal(enrollmentReport.body.data.distinctTrainees, 2);
    assert.equal(enrollmentReport.body.data.courseSummaryCount, 1);
    assert.equal(enrollmentReport.body.data.courseSummaries.length, 1);

    const assessmentReport = response();
    await getAssessmentReport({ query: { course: coursePublished._id.toString() } }, assessmentReport);
    assert.equal(assessmentReport.body.data.totalAttempts, 3);
    assert.equal(assessmentReport.body.data.participatingTrainees, 2);
    assert.equal(assessmentReport.body.data.passedAttempts, 2);
    assert.equal(assessmentReport.body.data.failedAttempts, 1);
    assert.equal(assessmentReport.body.data.averageScore, 60);
    assert.equal(assessmentReport.body.data.passRate, (2 / 3) * 100);

    const completionReport = response();
    await getCompletionReport({ query: { course: coursePublished._id.toString() } }, completionReport);
    assert.deepEqual(completionReport.body.data, { totalEnrollments: 2, completedEnrollments: 1, inProgressEnrollments: 1, completionRate: 50, averageCompletionPercentage: 75 });
});

test("date filtering and pagination affect report records", async () => {
    const trainer = await createUser("trainer");
    await createCourse(trainer, "published", new Date("2025-01-01"));
    await createCourse(trainer, "draft", new Date("2026-01-01"));
    const responseData = response();
    await getCourseReport({ query: { startDate: "2025-01-01", endDate: "2025-12-31", page: 1, limit: 1 } }, responseData);
    assert.equal(responseData.body.data.totalCourses, 1);
    assert.equal(responseData.body.data.byStatus[0].status, "published");
});

test("trainee performance returns progress, results and certificates without sensitive fields", async () => {
    const trainer = await createUser("trainer");
    const trainee = await createUser("trainee");
    const course = await createCourse(trainer, "published");
    await createEnrollment(course, trainee, "completed");
    await Progress.create({ course: course._id, trainee: trainee._id, completionPercentage: 100, completedAt: new Date() });
    const assessment = await Assessment.create({
        course: course._id,
        createdBy: trainer._id,
        title: "Private assessment",
        questions: [{ questionText: "Q", options: ["A"], correctAnswer: 0 }],
        duration: 20,
        totalMarks: 10,
        passingMarks: 5,
    });
    await AssessmentAttempt.create({ assessment: assessment._id, trainee: trainee._id, totalMarks: 10, score: 8, percentage: 80, isPassed: true, status: "evaluated" });
    await Certificate.create({ course: course._id, trainee: trainee._id, certificateId: `CC-${crypto.randomUUID()}`, certificateUrl: "legacy" });

    const result = response();
    await getTraineePerformance({ params: { traineeId: trainee._id.toString() }, query: {} }, result);
    assert.equal(result.statusCode, 200);
    const serialized = JSON.stringify(result.body);
    assert.equal(result.body.data.enrollments[0].progress.completionPercentage, 100);
    assert.equal(result.body.data.assessmentResults[0].percentage, 80);
    assert.equal(result.body.data.certificates.length, 1);
    assert.doesNotMatch(serialized, /correctAnswer|password|@example\.com|answers/);
});

test("missing trainee returns 404", async () => {
    const result = response();
    await getTraineePerformance({ params: { traineeId: new mongoose.Types.ObjectId().toString() }, query: {} }, result);
    assert.equal(result.statusCode, 404);
});
