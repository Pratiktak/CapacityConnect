const test = require("node:test");
const assert = require("node:assert/strict");

const trainerRouter = require("../../src/routes/trainer.route.js");
const Course = require("../../src/models/course.model.js");
const CourseModule = require("../../src/models/courseModule.model.js");
const CourseTopic = require("../../src/models/courseTopic.model.js");
const LearningResource = require("../../src/models/learningResource.model.js");
const Assessment = require("../../src/models/assessment.model.js");
const AssessmentAttempt = require("../../src/models/assessmentAttempt.model.js");
const Progress = require("../../src/models/progress.model.js");
const Enrollment = require("../../src/models/enrollment.model.js");
const Certificate = require("../../src/models/certificate.model.js");

const { updateTrainerCourse, deleteTrainerCourse } =
    require("../../src/controllers/course.controller.js");
const { updateTrainerModule, deleteTrainerModule, reorderTrainerModule, unpublishTrainerModule } =
    require("../../src/controllers/courseModule.controller.js");
const { updateTrainerTopic, deleteTrainerTopic, reorderTrainerTopic, unpublishTrainerTopic } =
    require("../../src/controllers/courseTopic.controller.js");
const { updateTrainerResource, deleteTrainerResource } =
    require("../../src/controllers/learningResource.controller.js");
const { updateTrainerAssessment, deleteTrainerAssessment, unpublishTrainerAssessment, archiveTrainerAssessment } =
    require("../../src/controllers/assessment.controller.js");

const createResponse = () => ({
    statusCode: 200,
    status(code) {
        this.statusCode = code;
        return this;
    },
    json(payload) {
        this.body = payload;
        return this;
    },
});

test("trainer Phase 4C CRUD routes are mounted", () => {
    const paths = new Set(trainerRouter.stack
        .filter((layer) => layer.route)
        .map((layer) => `${Object.keys(layer.route.methods)[0]}:${layer.route.path}`));

    for (const route of [
        "patch:/courses/:courseId",
        "delete:/courses/:courseId",
        "patch:/modules/:moduleId",
        "delete:/modules/:moduleId",
        "patch:/modules/:moduleId/reorder",
        "patch:/modules/:moduleId/unpublish",
        "patch:/topics/:topicId",
        "delete:/topics/:topicId",
        "patch:/topics/:topicId/reorder",
        "patch:/topics/:topicId/unpublish",
        "patch:/resources/:resourceId",
        "delete:/resources/:resourceId",
        "patch:/assessments/:assessmentId",
        "delete:/assessments/:assessmentId",
        "patch:/assessments/:assessmentId/unpublish",
        "patch:/assessments/:assessmentId/archive",
    ]) {
        assert.ok(paths.has(route), `missing ${route}`);
    }
});

test("published course permits only text corrections", async () => {
    const originalFindOne = Course.findOne;
    let status = "published";
    let saved;
    Course.findOne = async () => ({
        status,
        title: "Old",
        description: "Old",
        learningObjectives: [],
        save: async function () { saved = this; },
    });

    try {
        const res = createResponse();
        await updateTrainerCourse({
            params: { courseId: "507f1f77bcf86cd799439011" },
            body: { title: "New", description: "New description", learningObjectives: ["Obj"], duration: 99 },
            user: { _id: "507f1f77bcf86cd799439012" },
        }, res);
        assert.equal(res.statusCode, 200);
        assert.equal(saved.title, "New");
        assert.equal(saved.duration, undefined);
    } finally {
        Course.findOne = originalFindOne;
    }
});

test("submitted course editing and archived course editing are blocked", async () => {
    const originalFindOne = Course.findOne;
    Course.findOne = async (_filter) => ({
        status: "submitted",
        save: async () => {},
    });

    try {
        const submitted = createResponse();
        await updateTrainerCourse({
            params: { courseId: "507f1f77bcf86cd799439011" },
            body: { title: "New" },
            user: { _id: "trainer-1" },
        }, submitted);
        assert.equal(submitted.statusCode, 409);

        Course.findOne = async () => ({
            status: "archived",
            save: async () => {},
        });
        const archived = createResponse();
        await updateTrainerCourse({
            params: { courseId: "507f1f77bcf86cd799439011" },
            body: { title: "New" },
            user: { _id: "trainer-1" },
        }, archived);
        assert.equal(archived.statusCode, 409);
    } finally {
        Course.findOne = originalFindOne;
    }
});

test("course deletion is blocked by learner dependencies", async () => {
    const originals = {
        findOne: Course.findOne,
        assessmentFind: Assessment.find,
        enrollmentCount: Enrollment.countDocuments,
        progressCount: Progress.countDocuments,
        attemptCount: AssessmentAttempt.countDocuments,
        certificateCount: Certificate.countDocuments,
    };
    Course.findOne = async () => ({
        _id: { toString: () => "course-1" },
        status: "draft",
    });
    Assessment.find = () => ({
        distinct: async () => ["assessment-1"],
    });
    Enrollment.countDocuments = async () => 1;
    Progress.countDocuments = async () => 0;
    AssessmentAttempt.countDocuments = async () => 0;
    Certificate.countDocuments = async () => 0;

    try {
        const res = createResponse();
        await deleteTrainerCourse({
            params: { courseId: "507f1f77bcf86cd799439011" },
            user: { _id: "trainer-1" },
        }, res);
        assert.equal(res.statusCode, 409);
    } finally {
        Course.findOne = originals.findOne;
        Assessment.find = originals.assessmentFind;
        Enrollment.countDocuments = originals.enrollmentCount;
        Progress.countDocuments = originals.progressCount;
        AssessmentAttempt.countDocuments = originals.attemptCount;
        Certificate.countDocuments = originals.certificateCount;
    }
});

test("module update, reorder and unpublish respect ownership and course state", async () => {
    const originalFindModule = CourseModule.findById;
    const originalFindCourse = Course.findOne;

    CourseModule.findById = async () => ({
        _id: { toString: () => "module-1" },
        course: "course-1",
        status: "draft",
        save: async () => {},
    });
    Course.findOne = async () => ({
        _id: "course-1",
        status: "archived",
    });

    try {
        const updateRes = createResponse();
        await updateTrainerModule({
            params: { moduleId: "507f1f77bcf86cd799439011" },
            body: { title: "New" },
            user: { _id: "trainer-1" },
        }, updateRes);
        assert.equal(updateRes.statusCode, 409);

        const reorderRes = createResponse();
        await reorderTrainerModule({
            params: { moduleId: "507f1f77bcf86cd799439011" },
            body: { order: 1 },
            user: { _id: "trainer-1" },
        }, reorderRes);
        assert.equal(reorderRes.statusCode, 409);

        const unpublishRes = createResponse();
        await unpublishTrainerModule({
            params: { moduleId: "507f1f77bcf86cd799439011" },
            user: { _id: "trainer-1" },
        }, unpublishRes);
        assert.equal(unpublishRes.statusCode, 409);
    } finally {
        CourseModule.findById = originalFindModule;
        Course.findOne = originalFindCourse;
    }
});

test("topic progress blocks delete and unpublish on published courses", async () => {
    const originals = {
        findTopic: CourseTopic.findById,
        findModule: CourseModule.findById,
        findCourse: Course.findOne,
        progressFindOne: Progress.findOne,
        assessmentFind: Assessment.find,
        attemptExists: AssessmentAttempt.exists,
    };

    CourseTopic.findById = async () => ({
        _id: { toString: () => "topic-1" },
        module: "module-1",
        status: "published",
    });
    CourseModule.findById = async () => ({
        _id: "module-1",
        course: "course-1",
    });
    Course.findOne = async () => ({
        _id: "course-1",
        status: "published",
    });
    Progress.findOne = () => ({
        select: async () => ({ _id: "progress-1" }),
    });
    Assessment.find = () => ({
        distinct: async () => [],
    });
    AssessmentAttempt.exists = async () => null;

    try {
        const deleteRes = createResponse();
        await deleteTrainerTopic({
            params: { topicId: "507f1f77bcf86cd799439011" },
            user: { _id: "trainer-1" },
        }, deleteRes);
        assert.equal(deleteRes.statusCode, 409);

        const unpublishRes = createResponse();
        await unpublishTrainerTopic({
            params: { topicId: "507f1f77bcf86cd799439011" },
            user: { _id: "trainer-1" },
        }, unpublishRes);
        assert.equal(unpublishRes.statusCode, 409);
    } finally {
        CourseTopic.findById = originals.findTopic;
        CourseModule.findById = originals.findModule;
        Course.findOne = originals.findCourse;
        Progress.findOne = originals.progressFindOne;
        Assessment.find = originals.assessmentFind;
        AssessmentAttempt.exists = originals.attemptExists;
    }
});

test("resource metadata update rejects archived course", async () => {
    const originals = {
        findResource: LearningResource.findById,
        findTopic: CourseTopic.findById,
        findModule: CourseModule.findById,
        findCourse: Course.findOne,
    };
    LearningResource.findById = async () => ({
        _id: "resource-1",
        topic: "topic-1",
    });
    CourseTopic.findById = async () => ({
        _id: "topic-1",
        module: "module-1",
    });
    CourseModule.findById = async () => ({
        _id: "module-1",
        course: "course-1",
    });
    Course.findOne = async () => ({
        _id: "course-1",
        status: "archived",
    });

    try {
        const res = createResponse();
        await updateTrainerResource({
            params: { resourceId: "507f1f77bcf86cd799439011" },
            body: { title: "New title" },
            user: { _id: "trainer-1" },
        }, res);
        assert.equal(res.statusCode, 409);
    } finally {
        LearningResource.findById = originals.findResource;
        CourseTopic.findById = originals.findTopic;
        CourseModule.findById = originals.findModule;
        Course.findOne = originals.findCourse;
    }
});

test("assessment questions cannot change after attempts", async () => {
    const originals = {
        findAssessment: Assessment.findOne,
        findCourse: Course.findOne,
        attemptExists: AssessmentAttempt.exists,
    };
    Assessment.findOne = async () => ({
        _id: { toString: () => "assessment-1" },
        course: "course-1",
        status: "published",
    });
    Course.findOne = async () => ({
        _id: "course-1",
        status: "published",
    });
    AssessmentAttempt.exists = async () => ({ _id: "attempt-1" });

    try {
        const updateRes = createResponse();
        await updateTrainerAssessment({
            params: { assessmentId: "507f1f77bcf86cd799439011" },
            body: { questions: [{ questionText: "Changed" }] },
            user: { _id: "trainer-1" },
        }, updateRes);
        assert.equal(updateRes.statusCode, 409);

        const deleteRes = createResponse();
        await deleteTrainerAssessment({
            params: { assessmentId: "507f1f77bcf86cd799439011" },
            user: { _id: "trainer-1" },
        }, deleteRes);
        assert.equal(deleteRes.statusCode, 409);

        const unpublishRes = createResponse();
        await unpublishTrainerAssessment({
            params: { assessmentId: "507f1f77bcf86cd799439011" },
            user: { _id: "trainer-1" },
        }, unpublishRes);
        assert.equal(unpublishRes.statusCode, 409);

        const archiveRes = createResponse();
        await archiveTrainerAssessment({
            params: { assessmentId: "507f1f77bcf86cd799439011" },
            user: { _id: "trainer-1" },
        }, archiveRes);
        assert.equal(archiveRes.statusCode, 409);
    } finally {
        Assessment.findOne = originals.findAssessment;
        Course.findOne = originals.findCourse;
        AssessmentAttempt.exists = originals.attemptExists;
    }
});
