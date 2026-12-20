const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const CourseModule = require("../../src/models/courseModule.model.js");
const CourseTopic = require("../../src/models/courseTopic.model.js");
const Assessment = require("../../src/models/assessment.model.js");
const AssessmentAttempt = require("../../src/models/assessmentAttempt.model.js");
const Enrollment = require("../../src/models/enrollment.model.js");
const Certificate = require("../../src/models/certificate.model.js");
const Notification = require("../../src/models/notification.model.js");
const authorizeRoles = require("../../src/middleware/role.middleware.js");
const { updateTrainerCourse } = require("../../src/controllers/course.controller.js");
const { updateTrainerModule } = require("../../src/controllers/courseModule.controller.js");
const { updateTrainerTopic } = require("../../src/controllers/courseTopic.controller.js");
const { updateTrainerResource } = require("../../src/controllers/learningResource.controller.js");
const { updateTrainerAssessment } = require("../../src/controllers/assessment.controller.js");
const { cancelEnrollment } = require("../../src/controllers/enrollment.controller.js");
const { getAssessmentAttemptResult } = require("../../src/controllers/assessmentAttempt.controller.js");
const { downloadCertificate } = require("../../src/controllers/certificate.controller.js");
const { deleteNotification } = require("../../src/controllers/notification.controller.js");
const { connectDatabase, closeDatabase, response, createUser, createCourse } = require("../helpers/testDatabase.js");

test.before(() => connectDatabase("Phase 6C RBAC tests"));
test.after(() => closeDatabase());
test.beforeEach(async () => {
    await Promise.all([
        mongoose.model("User").deleteMany({}), mongoose.model("Course").deleteMany({}),
        CourseModule.deleteMany({}), CourseTopic.deleteMany({}), Assessment.deleteMany({}),
        AssessmentAttempt.deleteMany({}), Enrollment.deleteMany({}), Certificate.deleteMany({}),
        Notification.deleteMany({}),
    ]);
});

test("trainee/trainer are denied admin routes and trainers cannot edit another trainer's content", async () => {
    const denied = response();
    authorizeRoles("admin")({ user: { role: "trainer" } }, denied, () => {});
    assert.equal(denied.statusCode, 403);
    authorizeRoles("admin")({ user: { role: "trainee" } }, denied, () => {});
    assert.equal(denied.statusCode, 403);

    const owner = await createUser("trainer", { approvalStatus: "approved" });
    const otherTrainer = await createUser("trainer", { approvalStatus: "approved" });
    const course = await createCourse(owner);
    const module = await CourseModule.create({ course: course._id, title: "Module", order: 1 });
    const topic = await CourseTopic.create({ module: module._id, title: "Topic", order: 1 });
    const resource = await require("../../src/models/learningResource.model.js").create({
        topic: topic._id, uploadedBy: owner._id, title: "Resource", resourceType: "pdf",
    });
    const assessment = await Assessment.create({
        course: course._id, module: module._id, createdBy: owner._id, title: "Assessment",
        questions: [{ questionText: "Q", options: ["A", "B"], correctAnswer: 0, marks: 1 }],
        duration: 10, totalMarks: 1, passingMarks: 1, status: "published",
    });

    for (const call of [
        (result) => updateTrainerCourse({ params: { courseId: course._id }, body: { title: "x" }, user: { _id: otherTrainer._id } }, result),
        (result) => updateTrainerModule({ params: { moduleId: module._id }, body: { title: "x" }, user: { _id: otherTrainer._id } }, result),
        (result) => updateTrainerTopic({ params: { topicId: topic._id }, body: { title: "x" }, user: { _id: otherTrainer._id } }, result),
        (result) => updateTrainerResource({ params: { resourceId: resource._id }, body: { title: "x" }, user: { _id: otherTrainer._id } }, result),
        (result) => updateTrainerAssessment({ params: { assessmentId: assessment._id }, body: { title: "x" }, user: { _id: otherTrainer._id } }, result),
    ]) {
        const result = response();
        await call(result);
        assert.ok([403, 404].includes(result.statusCode));
    }
});

test("trainees cannot access another trainee's enrollment, attempt, certificate or notification", async () => {
    const trainer = await createUser("trainer", { approvalStatus: "approved" });
    const owner = await createUser("trainee");
    const other = await createUser("trainee");
    const course = await createCourse(trainer);
    const enrollment = await Enrollment.create({ course: course._id, trainee: owner._id, status: "enrolled" });
    const assessment = await Assessment.create({
        course: course._id, createdBy: trainer._id, title: "Assessment",
        questions: [{ questionText: "Q", options: ["A"], correctAnswer: 0, marks: 1 }],
        duration: 10, totalMarks: 1, passingMarks: 1, status: "published",
    });
    const attempt = await AssessmentAttempt.create({ assessment: assessment._id, trainee: owner._id, totalMarks: 1 });
    const certificate = await Certificate.create({
        course: course._id,
        trainee: owner._id,
        certificateId: `CC-${Date.now()}`,
        certificateUrl: "https://example.invalid/cert.pdf",
        publicId: "test/cert.pdf",
    });
    const notification = await Notification.create({ recipient: owner._id, title: "n", message: "n", type: "general" });

    const checks = [
        [cancelEnrollment, { enrollmentId: enrollment._id }, 404],
        [getAssessmentAttemptResult, { attemptId: attempt._id }, 404],
        [downloadCertificate, { id: certificate._id }, 403],
        [deleteNotification, { notificationId: notification._id }, 404],
    ];
    for (const [controller, params, expected] of checks) {
        const result = response();
        await controller({ params, user: { _id: other._id, role: "trainee" } }, result);
        assert.equal(result.statusCode, expected);
    }
});
