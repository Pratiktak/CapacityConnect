const test = require("node:test");
const assert = require("node:assert/strict");
const Assessment = require("../../src/models/assessment.model.js");
const AssessmentAttempt = require("../../src/models/assessmentAttempt.model.js");
const Enrollment = require("../../src/models/enrollment.model.js");
const { startAssessment, submitAssessment, getAssessmentAttemptResult } = require("../../src/controllers/assessmentAttempt.controller.js");
const { mongoose, connectDatabase, closeDatabase, response, createUser, createCourse } = require("../helpers/testDatabase.js");

test.before(() => connectDatabase("Phase 6C assessment tests"));
test.after(() => closeDatabase());
test.beforeEach(async () => {
    await Promise.all([mongoose.model("User").deleteMany({}), mongoose.model("Course").deleteMany({}), Enrollment.deleteMany({}), Assessment.deleteMany({}), AssessmentAttempt.deleteMany({})]);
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
