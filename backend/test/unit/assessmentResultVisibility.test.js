const test = require("node:test");
const assert = require("node:assert/strict");

const AssessmentAttempt = require("../../src/models/assessmentAttempt.model.js");
const Assessment = require("../../src/models/assessment.model.js");
const { getAssessmentAttemptResult } = require("../../src/controllers/assessmentAttempt.controller.js");

const response = () => ({
    statusCode: 200,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
});

const query = (value) => ({
    select() { return this; },
    populate() { return this; },
    sort() { return this; },
    then(resolve, reject) { return Promise.resolve(value).then(resolve, reject); },
});

test("trainee attempt result hides correct answers before reveal", async () => {
    const originalAttempt = AssessmentAttempt.findOne;
    const originalAssessment = Assessment.findById;
    const originalCount = AssessmentAttempt.countDocuments;
    AssessmentAttempt.findOne = () => query({ _id: "attempt-1", assessment: "assessment-1" });
    Assessment.findById = () => query({
        _id: "assessment-1",
        title: "Quiz",
        maxAttempts: 3,
        dueDate: null,
        questions: [{ questionText: "Q", options: ["A", "B"], correctAnswer: 1 }],
        toObject() { return this; },
    });
    AssessmentAttempt.countDocuments = async () => 1;
    try {
        const res = response();
        await getAssessmentAttemptResult({
            params: { attemptId: "507f1f77bcf86cd799439011" },
            user: { _id: "trainee-1" },
        }, res);
        assert.equal(res.statusCode, 200);
        assert.equal(res.body.data.correctAnswersRevealed, false);
        assert.equal(res.body.data.assessment.questions[0].correctAnswer, undefined);
    } finally {
        AssessmentAttempt.findOne = originalAttempt;
        Assessment.findById = originalAssessment;
        AssessmentAttempt.countDocuments = originalCount;
    }
});

test("trainee attempt result reveals answers after attempt exhaustion", async () => {
    const originalAttempt = AssessmentAttempt.findOne;
    const originalAssessment = Assessment.findById;
    const originalCount = AssessmentAttempt.countDocuments;
    AssessmentAttempt.findOne = () => query({ _id: "attempt-1", assessment: "assessment-1" });
    Assessment.findById = () => query({
        _id: "assessment-1",
        title: "Quiz",
        maxAttempts: 2,
        dueDate: null,
        questions: [{ questionText: "Q", options: ["A", "B"], correctAnswer: 1 }],
        toObject() { return this; },
    });
    AssessmentAttempt.countDocuments = async () => 2;
    try {
        const res = response();
        await getAssessmentAttemptResult({
            params: { attemptId: "507f1f77bcf86cd799439011" },
            user: { _id: "trainee-1" },
        }, res);
        assert.equal(res.statusCode, 200);
        assert.equal(res.body.data.correctAnswersRevealed, true);
        assert.equal(res.body.data.assessment.questions[0].correctAnswer, 1);
    } finally {
        AssessmentAttempt.findOne = originalAttempt;
        Assessment.findById = originalAssessment;
        AssessmentAttempt.countDocuments = originalCount;
    }
});

test("trainee attempt result does not disclose another trainee's attempt", async () => {
    const originalAttempt = AssessmentAttempt.findOne;
    AssessmentAttempt.findOne = () => query(null);
    try {
        const res = response();
        await getAssessmentAttemptResult({
            params: { attemptId: "507f1f77bcf86cd799439011" },
            user: { _id: "trainee-2" },
        }, res);
        assert.equal(res.statusCode, 404);
    } finally {
        AssessmentAttempt.findOne = originalAttempt;
    }
});
