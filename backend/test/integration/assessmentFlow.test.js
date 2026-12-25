const test = require("node:test");
const assert = require("node:assert/strict");
const Assessment = require("../../src/models/assessment.model.js");
const AssessmentAttempt = require("../../src/models/assessmentAttempt.model.js");
const Enrollment = require("../../src/models/enrollment.model.js");
const CourseModule = require("../../src/models/courseModule.model.js");
const CourseTopic = require("../../src/models/courseTopic.model.js");
const Progress = require("../../src/models/progress.model.js");
const { startAssessment, submitAssessment, getAssessmentAttemptResult } = require("../../src/controllers/assessmentAttempt.controller.js");
const { markTopicCompleted } = require("../../src/controllers/traineeProgress.controller.js");
const { calculateCourseCompletion } = require("../../src/services/courseCompletion.service.js");
const { mongoose, connectDatabase, closeDatabase, response, createUser, createCourse } = require("../helpers/testDatabase.js");

test.before(() => connectDatabase("Phase 6C assessment tests"));
test.after(() => closeDatabase());
test.beforeEach(async () => {
    await Promise.all([mongoose.model("User").deleteMany({}), mongoose.model("Course").deleteMany({}), Enrollment.deleteMany({}), Assessment.deleteMany({}), AssessmentAttempt.deleteMany({}), CourseModule.deleteMany({}), CourseTopic.deleteMany({}), Progress.deleteMany({})]);
});

test("assessment start/reuse, expiry, submission, duplicate submission, limits and answer reveal rules", async () => {
    const trainer = await createUser("trainer", { approvalStatus: "approved" });
    const trainee = await createUser("trainee");
    const course = await createCourse(trainer);
    await Enrollment.create({ course: course._id, trainee: trainee._id, status: "enrolled" });
    const assessment = await Assessment.create({
        course: course._id, createdBy: trainer._id, title: "Assessment", duration: 1, totalMarks: 1,
        passingMarks: 1, maxAttempts: 1, status: "published", dueDate: new Date(Date.now() + 60000),
        questions: [{ questionText: "Q", options: ["A", "B"], correctAnswer: 0, marks: 1 }],
    });

    const first = response();
    await startAssessment({ params: { assessmentId: assessment._id }, user: { _id: trainee._id } }, first);
    assert.equal(first.statusCode, 201);
    const second = response();
    await startAssessment({ params: { assessmentId: assessment._id }, user: { _id: trainee._id } }, second);
    assert.equal(second.statusCode, 201);
    assert.equal(second.body.attempt._id.toString(), first.body.attempt._id.toString());
    assert.equal(JSON.stringify(first.body), JSON.stringify({ ...first.body, correctAnswer: undefined }));

    const hidden = response();
    await getAssessmentAttemptResult({ params: { attemptId: first.body.attempt._id }, user: { _id: trainee._id } }, hidden);
    assert.equal(hidden.statusCode, 200);
    assert.equal(hidden.body.data.assessment.questions[0].correctAnswer, undefined);

    const submitted = response();
    await submitAssessment({ params: { attemptId: first.body.attempt._id }, body: { answers: [{ questionIndex: 0, selectedOption: 0 }] }, user: { _id: trainee._id } }, submitted);
    assert.equal(submitted.statusCode, 200);
    const duplicate = response();
    await submitAssessment({ params: { attemptId: first.body.attempt._id }, body: { answers: [{ questionIndex: 0, selectedOption: 0 }] }, user: { _id: trainee._id } }, duplicate);
    assert.equal(duplicate.statusCode, 400);

    const limited = response();
    await startAssessment({ params: { assessmentId: assessment._id }, user: { _id: trainee._id } }, limited);
    assert.equal(limited.statusCode, 400);
    const revealed = response();
    await getAssessmentAttemptResult({ params: { attemptId: first.body.attempt._id }, user: { _id: trainee._id } }, revealed);
    assert.equal(revealed.body.data.correctAnswersRevealed, true);
    assert.equal(revealed.body.data.assessment.questions[0].correctAnswer, 0);

    const expiredAssessment = await Assessment.create({
        course: course._id, createdBy: trainer._id, title: "Expired", duration: 1, totalMarks: 1,
        passingMarks: 1, status: "published", dueDate: new Date(Date.now() - 1000),
        questions: [{ questionText: "Q", options: ["A"], correctAnswer: 0, marks: 1 }],
    });
    const expired = response();
    await startAssessment({ params: { assessmentId: expiredAssessment._id }, user: { _id: trainee._id } }, expired);
    assert.equal(expired.statusCode, 400);
});

test("concurrent starts reuse one active attempt and preserve the attempt limit", async () => {
    const trainer = await createUser("trainer", { approvalStatus: "approved" });
    const trainee = await createUser("trainee");
    const course = await createCourse(trainer);
    await Enrollment.create({ course: course._id, trainee: trainee._id, status: "enrolled" });
    const assessment = await Assessment.create({
        course: course._id, createdBy: trainer._id, title: "Concurrent start", duration: 10,
        totalMarks: 1, passingMarks: 1, maxAttempts: 3, status: "published",
        questions: [{ questionText: "Q", options: ["A", "B"], correctAnswer: 0, marks: 1 }],
    });

    const results = await Promise.all([
        new Promise((resolve) => startAssessment({ params: { assessmentId: assessment._id }, user: { _id: trainee._id } }, response()).then(resolve)),
        new Promise((resolve) => startAssessment({ params: { assessmentId: assessment._id }, user: { _id: trainee._id } }, response()).then(resolve)),
    ]);
    assert.deepEqual(results.map((result) => result.statusCode).sort(), [201, 201]);
    assert.equal(results[0].body.attempt._id.toString(), results[1].body.attempt._id.toString());
    assert.equal(await AssessmentAttempt.countDocuments({ assessment: assessment._id, trainee: trainee._id, status: "in-progress" }), 1);
});

test("concurrent submissions allow one finalization and prevent answer overwrite", async () => {
    const trainer = await createUser("trainer", { approvalStatus: "approved" });
    const trainee = await createUser("trainee");
    const course = await createCourse(trainer);
    await Enrollment.create({ course: course._id, trainee: trainee._id, status: "enrolled" });
    const assessment = await Assessment.create({
        course: course._id, createdBy: trainer._id, title: "Concurrent submit", duration: 10,
        totalMarks: 1, passingMarks: 1, maxAttempts: 3, status: "published",
        questions: [{ questionText: "Q", options: ["A", "B"], correctAnswer: 0, marks: 1 }],
    });
    const started = response();
    await startAssessment({ params: { assessmentId: assessment._id }, user: { _id: trainee._id } }, started);
    const attemptId = started.body.attempt._id;

    const results = await Promise.all([
        new Promise((resolve) => submitAssessment({ params: { attemptId }, body: { answers: [{ questionIndex: 0, selectedOption: 0 }] }, user: { _id: trainee._id } }, response()).then(resolve)),
        new Promise((resolve) => submitAssessment({ params: { attemptId }, body: { answers: [{ questionIndex: 0, selectedOption: 1 }] }, user: { _id: trainee._id } }, response()).then(resolve)),
    ]);
    assert.equal(results.filter((result) => result.statusCode === 200).length, 1);
    assert.equal(results.filter((result) => [400, 409].includes(result.statusCode)).length, 1);

    const stored = await AssessmentAttempt.findById(attemptId).lean();
    assert.equal(stored.status, "evaluated");
    assert.equal(stored.answers.length, 1);
    const duplicate = response();
    await submitAssessment({ params: { attemptId }, body: { answers: [{ questionIndex: 0, selectedOption: 1 }] }, user: { _id: trainee._id } }, duplicate);
    assert.equal(duplicate.statusCode, 400);
    const afterDuplicate = await AssessmentAttempt.findById(attemptId).lean();
    assert.deepEqual(afterDuplicate.answers, stored.answers);
});

test("different attempts can finalize concurrently without corrupting progress", async () => {
    const trainer = await createUser("trainer", { approvalStatus: "approved" });
    const trainee = await createUser("trainee");
    const course = await createCourse(trainer);
    await Enrollment.create({ course: course._id, trainee: trainee._id, status: "enrolled" });
    const assessments = await Assessment.create([
        {
            course: course._id, createdBy: trainer._id, title: "Assessment one", duration: 10,
            totalMarks: 1, passingMarks: 1, maxAttempts: 3, status: "published",
            questions: [{ questionText: "Q", options: ["A"], correctAnswer: 0, marks: 1 }],
        },
        {
            course: course._id, createdBy: trainer._id, title: "Assessment two", duration: 10,
            totalMarks: 1, passingMarks: 1, maxAttempts: 3, status: "published",
            questions: [{ questionText: "Q", options: ["A"], correctAnswer: 0, marks: 1 }],
        },
    ]);
    const started = await Promise.all(assessments.map(async (assessment) => {
        const result = response();
        await startAssessment({ params: { assessmentId: assessment._id }, user: { _id: trainee._id } }, result);
        return result.body.attempt._id;
    }));
    const results = await Promise.all(started.map((attemptId) => new Promise((resolve) =>
        submitAssessment({ params: { attemptId }, body: { answers: [{ questionIndex: 0, selectedOption: 0 }] }, user: { _id: trainee._id } }, response()).then(resolve)
    )));
    assert.deepEqual(results.map((result) => result.statusCode).sort(), [200, 200]);
    const progress = await Progress.findOne({ course: course._id, trainee: trainee._id }).lean();
    assert.ok(progress);
    assert.equal(await AssessmentAttempt.countDocuments({ trainee: trainee._id, status: "evaluated" }), 2);
});

test("topic completion racing assessment submission converges to completed enrollment", async () => {
    const trainer = await createUser("trainer", { approvalStatus: "approved" });
    const trainee = await createUser("trainee");
    const course = await createCourse(trainer);
    const module = await CourseModule.create({ course: course._id, title: "Module", order: 1, status: "published" });
    const topic = await CourseTopic.create({ module: module._id, title: "Topic", order: 1, status: "published" });
    await Enrollment.create({ course: course._id, trainee: trainee._id, status: "enrolled" });
    const assessment = await Assessment.create({
        course: course._id, module: module._id, createdBy: trainer._id, title: "Required", duration: 10,
        totalMarks: 1, passingMarks: 1, maxAttempts: 3, isRequired: true, status: "published",
        questions: [{ questionText: "Q", options: ["A"], correctAnswer: 0, marks: 1 }],
    });
    const started = response();
    await startAssessment({ params: { assessmentId: assessment._id }, user: { _id: trainee._id } }, started);
    const attemptId = started.body.attempt._id;

    const [topicResult, assessmentResult] = await Promise.all([
        new Promise((resolve) => markTopicCompleted({ params: { topicId: topic._id }, user: { _id: trainee._id } }, response()).then(resolve)),
        new Promise((resolve) => submitAssessment({ params: { attemptId }, body: { answers: [{ questionIndex: 0, selectedOption: 0 }] }, user: { _id: trainee._id } }, response()).then(resolve)),
    ]);
    assert.equal(topicResult.statusCode, 200);
    assert.equal(assessmentResult.statusCode, 200);

    const progress = await Progress.findOne({ course: course._id, trainee: trainee._id }).lean();
    const enrollment = await Enrollment.findOne({ course: course._id, trainee: trainee._id }).lean();
    assert.equal(progress.completionPercentage, 100);
    assert.equal(progress.topicCompletionPercentage, 100);
    assert.equal(enrollment.status, "completed");
});

test("completion recalculation failure does not permit regrading on retry", async () => {
    const trainer = await createUser("trainer", { approvalStatus: "approved" });
    const trainee = await createUser("trainee");
    const course = await createCourse(trainer);
    await Enrollment.create({ course: course._id, trainee: trainee._id, status: "enrolled" });
    const assessment = await Assessment.create({
        course: course._id, createdBy: trainer._id, title: "Retry completion", duration: 10,
        totalMarks: 1, passingMarks: 1, maxAttempts: 3, status: "published",
        questions: [{ questionText: "Q", options: ["A"], correctAnswer: 0, marks: 1 }],
    });
    const started = response();
    await startAssessment({ params: { assessmentId: assessment._id }, user: { _id: trainee._id } }, started);
    const attemptId = started.body.attempt._id;
    const originalFindOneAndUpdate = Progress.findOneAndUpdate;
    let failOnce = true;
    Progress.findOneAndUpdate = function (...args) {
        if (failOnce) {
            failOnce = false;
            return Promise.reject(new Error("simulated completion write failure"));
        }
        return originalFindOneAndUpdate.apply(this, args);
    };
    try {
        const first = response();
        await submitAssessment({ params: { attemptId }, body: { answers: [{ questionIndex: 0, selectedOption: 0 }] }, user: { _id: trainee._id } }, first);
        assert.equal(first.statusCode, 500);
    } finally {
        Progress.findOneAndUpdate = originalFindOneAndUpdate;
    }

    const stored = await AssessmentAttempt.findById(attemptId).lean();
    assert.equal(stored.status, "evaluated");
    const retry = response();
    await submitAssessment({ params: { attemptId }, body: { answers: [{ questionIndex: 0, selectedOption: 0 }] }, user: { _id: trainee._id } }, retry);
    assert.equal(retry.statusCode, 400);
    assert.equal((await AssessmentAttempt.countDocuments({ trainee: trainee._id, assessment: assessment._id })), 1);
});

test("concurrent completion recalculation preserves the best passing attempt", async () => {
    const trainer = await createUser("trainer", { approvalStatus: "approved" });
    const trainee = await createUser("trainee");
    const course = await createCourse(trainer);
    const module = await CourseModule.create({ course: course._id, title: "Module", order: 1, status: "published" });
    const topic = await CourseTopic.create({ module: module._id, title: "Topic", order: 1, status: "published" });
    const assessment = await Assessment.create({
        course: course._id, createdBy: trainer._id, title: "Best attempt", duration: 10,
        totalMarks: 10, passingMarks: 6, maxAttempts: 3, isRequired: true, status: "published",
        questions: [{ questionText: "Q", options: ["A"], correctAnswer: 0, marks: 10 }],
    });
    await Enrollment.create({ course: course._id, trainee: trainee._id, status: "enrolled" });
    await Progress.create({ course: course._id, trainee: trainee._id, completedTopics: [topic._id] });
    await AssessmentAttempt.create([
        { assessment: assessment._id, trainee: trainee._id, totalMarks: 10, score: 0, percentage: 0, isPassed: false, status: "evaluated", submittedAt: new Date() },
        { assessment: assessment._id, trainee: trainee._id, totalMarks: 10, score: 10, percentage: 100, isPassed: true, status: "evaluated", submittedAt: new Date() },
    ]);

    const results = await Promise.all([
        calculateCourseCompletion(course._id, trainee._id),
        calculateCourseCompletion(course._id, trainee._id),
    ]);
    assert.equal(results.every((result) => result.isComplete), true);
    assert.equal(results.at(-1).assessmentResults[0].bestScore, 10);
    assert.equal((await Enrollment.findOne({ course: course._id, trainee: trainee._id })).status, "completed");
});
