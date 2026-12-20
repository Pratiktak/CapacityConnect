const test = require("node:test");
const assert = require("node:assert/strict");
const { validationResult } = require("express-validator");

const Course = require("../../src/models/course.model.js");
const Enrollment = require("../../src/models/enrollment.model.js");
const CourseModule = require("../../src/models/courseModule.model.js");
const CourseTopic = require("../../src/models/courseTopic.model.js");
const LearningResource = require("../../src/models/learningResource.model.js");
const Assessment = require("../../src/models/assessment.model.js");
const Progress = require("../../src/models/progress.model.js");
const User = require("../../src/models/user.model.js");
const authorizeRoles = require("../../src/middleware/role.middleware.js");
const {
    getAdminCourses,
    getAdminCourseById,
    unpublishAdminCourse,
    archiveAdminCourse,
    getAdminEnrollments,
    getAdminEnrollmentById,
} = require("../../src/controllers/admin.controller.js");
const {
    adminCourseListValidator,
    adminEnrollmentListValidator,
    adminCourseParamValidator,
    adminEnrollmentParamValidator,
} = require("../../src/validators/adminCourseEnrollment.validator.js");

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

const runValidation = async (chains, req) => {
    for (const chain of chains) {
        await chain.run(req);
    }
    return validationResult(req).array();
};

test("admin course list validator accepts filters and pagination", async () => {
    const req = {
        query: {
            search: "javascript",
            page: "2",
            limit: "25",
            status: "published",
            trainer: "507f1f77bcf86cd799439011",
            requirement: "507f1f77bcf86cd799439012",
        },
        params: {},
        body: {},
    };
    assert.deepEqual(await runValidation(adminCourseListValidator, req), []);
});

test("admin course and enrollment validators reject invalid values", async () => {
    const courseReq = {
        query: { page: "0", limit: "101", status: "unknown", trainer: "bad" },
        params: {},
        body: {},
    };
    const enrollmentReq = {
        query: { page: "-1", limit: "abc", course: "bad", trainee: "bad", status: "unknown" },
        params: {},
        body: {},
    };

    assert.ok((await runValidation(adminCourseListValidator, courseReq)).length >= 4);
    assert.ok((await runValidation(adminEnrollmentListValidator, enrollmentReq)).length >= 5);
});

test("admin course detail validator rejects invalid ObjectId", async () => {
    const req = {
        params: { courseId: "bad" },
        query: {},
        body: {},
    };
    assert.ok((await runValidation(adminCourseParamValidator, req)).length > 0);
});

test("admin enrollment detail validator rejects invalid ObjectId", async () => {
    const req = {
        params: { enrollmentId: "bad" },
        query: {},
        body: {},
    };
    assert.ok((await runValidation(adminEnrollmentParamValidator, req)).length > 0);
});

test("getAdminCourses applies explicit filters and pagination", async () => {
    const originalFind = Course.find;
    const originalCount = Course.countDocuments;
    let capturedFilter;
    let capturedSkip;
    let capturedLimit;

    Course.find = (filter) => {
        capturedFilter = filter;
        return {
            populate() {
                return this;
            },
            sort() {
                return this;
            },
            skip(skip) {
                capturedSkip = skip;
                return this;
            },
            limit(limit) {
                capturedLimit = limit;
                return Promise.resolve([]);
            },
        };
    };
    Course.countDocuments = async () => 21;

    try {
        const res = createResponse();
        await getAdminCourses({
            query: {
                search: "javascript",
                status: "published",
                trainer: "507f1f77bcf86cd799439011",
                requirement: "507f1f77bcf86cd799439012",
                page: "2",
                limit: "10",
            },
        }, res);

        assert.equal(res.statusCode, 200);
        assert.equal(res.body.count, 21);
        assert.equal(res.body.page, 2);
        assert.equal(res.body.limit, 10);
        assert.equal(res.body.totalPages, 3);
        assert.equal(capturedFilter.status, "published");
        assert.equal(capturedFilter.trainer, "507f1f77bcf86cd799439011");
        assert.equal(capturedFilter.trainingRequirement, "507f1f77bcf86cd799439012");
        assert.ok(capturedFilter.$or);
        assert.equal(capturedSkip, 10);
        assert.equal(capturedLimit, 10);
    } finally {
        Course.find = originalFind;
        Course.countDocuments = originalCount;
    }
});

test("getAdminCourses rejects invalid pagination", async () => {
    const res = createResponse();
    await getAdminCourses({ query: { page: "0", limit: "101" } }, res);
    assert.equal(res.statusCode, 400);
});

test("getAdminCourseById returns detail and summaries without assessment answers", async () => {
    const originals = {
        courseFindById: Course.findById,
        moduleFind: CourseModule.find,
        topicFind: CourseTopic.find,
        topicDistinct: CourseTopic.distinct,
        assessmentFind: Assessment.find,
        resourceAggregate: LearningResource.aggregate,
        resourceFind: LearningResource.find,
        enrollmentCount: Enrollment.countDocuments,
        progressCount: Progress.countDocuments,
    };

    Course.findById = () => ({
        populate() {
            return this;
        },
        then(resolve) {
            return Promise.resolve({
                _id: "course-1",
                title: "Course",
                trainer: { fullName: "Trainer", email: "trainer@example.com" },
            }).then(resolve);
        },
    });
    CourseModule.find = () => ({
        select() { return this; },
        sort() { return Promise.resolve([]); },
    });
    CourseTopic.find = () => ({
        select() { return this; },
        sort() { return Promise.resolve([]); },
    });
    CourseTopic.distinct = async () => [];
    Assessment.find = () => ({
        select(selection) {
            assert.doesNotMatch(selection, /correctAnswer|options|questions/i);
            return this;
        },
        sort() { return Promise.resolve([]); },
    });
    LearningResource.aggregate = async () => [];
    LearningResource.find = () => ({
        select(selection) {
            assert.doesNotMatch(selection, /publicId|fileUrl|externalUrl/i);
            return this;
        },
        sort() { return Promise.resolve([]); },
    });
    Enrollment.countDocuments = async () => 5;
    Progress.countDocuments = async () => 3;

    try {
        const res = createResponse();
        await getAdminCourseById({ params: { courseId: "507f1f77bcf86cd799439011" } }, res);
        assert.equal(res.statusCode, 200);
        assert.equal(res.body.data.summary.enrollmentCount, 5);
        assert.equal(res.body.data.summary.progressRecordCount, 3);
        assert.doesNotMatch(JSON.stringify(res.body), /publicId|fileUrl|correctAnswer/i);
    } finally {
        Course.findById = originals.courseFindById;
        CourseModule.find = originals.moduleFind;
        CourseTopic.find = originals.topicFind;
        CourseTopic.distinct = originals.topicDistinct;
        Assessment.find = originals.assessmentFind;
        LearningResource.aggregate = originals.resourceAggregate;
        LearningResource.find = originals.resourceFind;
        Enrollment.countDocuments = originals.enrollmentCount;
        Progress.countDocuments = originals.progressCount;
    }
});

test("getAdminCourseById returns 404 for missing course", async () => {
    const original = Course.findById;
    Course.findById = () => ({
        populate() { return this; },
        then(resolve) { return Promise.resolve(null).then(resolve); },
    });
    try {
        const res = createResponse();
        await getAdminCourseById({ params: { courseId: "507f1f77bcf86cd799439011" } }, res);
        assert.equal(res.statusCode, 404);
    } finally {
        Course.findById = original;
    }
});

test("unpublishAdminCourse allows published to approved transition", async () => {
    const original = Course.findById;
    let saved = false;
    Course.findById = async () => ({
        status: "published",
        save: async () => { saved = true; },
    });
    try {
        const res = createResponse();
        await unpublishAdminCourse({ params: { courseId: "507f1f77bcf86cd799439011" } }, res);
        assert.equal(res.statusCode, 200);
        assert.equal(saved, true);
        assert.equal(res.body.data.status, "approved");
    } finally {
        Course.findById = original;
    }
});

test("unpublishAdminCourse rejects invalid status transitions", async () => {
    const original = Course.findById;
    Course.findById = async () => ({ status: "draft" });
    try {
        const res = createResponse();
        await unpublishAdminCourse({ params: { courseId: "507f1f77bcf86cd799439011" } }, res);
        assert.equal(res.statusCode, 409);
    } finally {
        Course.findById = original;
    }
});

test("archiveAdminCourse preserves records and does not change them", async () => {
    const originalCourseFind = Course.findById;
    const originalEnrollmentUpdate = Enrollment.updateMany;
    const originalProgressUpdate = Progress.updateMany;
    let saved = false;
    Course.findById = async () => ({
        status: "published",
        save: async () => { saved = true; },
    });
    Enrollment.updateMany = async () => { throw new Error("must not update enrollments"); };
    Progress.updateMany = async () => { throw new Error("must not update progress"); };

    try {
        const res = createResponse();
        await archiveAdminCourse({ params: { courseId: "507f1f77bcf86cd799439011" } }, res);
        assert.equal(res.statusCode, 200);
        assert.equal(saved, true);
        assert.equal(res.body.data.status, "archived");
    } finally {
        Course.findById = originalCourseFind;
        Enrollment.updateMany = originalEnrollmentUpdate;
        Progress.updateMany = originalProgressUpdate;
    }
});

test("archiveAdminCourse rejects already archived course", async () => {
    const original = Course.findById;
    Course.findById = async () => ({ status: "archived" });
    try {
        const res = createResponse();
        await archiveAdminCourse({ params: { courseId: "507f1f77bcf86cd799439011" } }, res);
        assert.equal(res.statusCode, 409);
    } finally {
        Course.findById = original;
    }
});

test("getAdminEnrollments applies course trainee and status filters", async () => {
    const originalFind = Enrollment.find;
    const originalCount = Enrollment.countDocuments;
    let capturedFilter;

    Enrollment.find = (filter) => {
        capturedFilter = filter;
        return {
            populate() { return this; },
            sort() { return this; },
            skip() { return this; },
            limit() { return Promise.resolve([]); },
        };
    };
    Enrollment.countDocuments = async () => 4;

    try {
        const res = createResponse();
        await getAdminEnrollments({
            query: {
                course: "507f1f77bcf86cd799439011",
                trainee: "507f1f77bcf86cd799439012",
                status: "enrolled",
                page: "1",
                limit: "20",
            },
        }, res);

        assert.equal(res.statusCode, 200);
        assert.equal(capturedFilter.course, "507f1f77bcf86cd799439011");
        assert.equal(capturedFilter.trainee, "507f1f77bcf86cd799439012");
        assert.equal(capturedFilter.status, "enrolled");
    } finally {
        Enrollment.find = originalFind;
        Enrollment.countDocuments = originalCount;
    }
});

test("getAdminEnrollmentById includes progress and public information", async () => {
    const originalEnrollmentFind = Enrollment.findById;
    const originalProgressFind = Progress.findOne;

    Enrollment.findById = () => ({
        populate() { return this; },
        then(resolve) {
            return Promise.resolve({
                _id: "enrollment-1",
                status: "enrolled",
                course: { _id: "course-1", title: "Course" },
                trainee: { _id: "trainee-1", fullName: "Trainee", email: "trainee@example.com" },
            }).then(resolve);
        },
    });
    Progress.findOne = () => ({
        select(selection) {
            assert.doesNotMatch(selection, /password|token/i);
            return Promise.resolve({
                completionPercentage: 50,
                topicCompletionPercentage: 50,
            });
        },
    });

    try {
        const res = createResponse();
        await getAdminEnrollmentById({
            params: { enrollmentId: "507f1f77bcf86cd799439011" },
        }, res);
        assert.equal(res.statusCode, 200);
        assert.equal(res.body.data.progress.completionPercentage, 50);
        assert.doesNotMatch(JSON.stringify(res.body), /password|passwordReset|emailVerification|tokenVersion/i);
    } finally {
        Enrollment.findById = originalEnrollmentFind;
        Progress.findOne = originalProgressFind;
    }
});

test("getAdminEnrollmentById returns 404 for missing enrollment", async () => {
    const original = Enrollment.findById;
    Enrollment.findById = () => ({
        populate() { return this; },
        then(resolve) { return Promise.resolve(null).then(resolve); },
    });
    try {
        const res = createResponse();
        await getAdminEnrollmentById({ params: { enrollmentId: "507f1f77bcf86cd799439011" } }, res);
        assert.equal(res.statusCode, 404);
    } finally {
        Enrollment.findById = original;
    }
});

test("admin role middleware permits admin and denies trainee", () => {
    const adminMiddleware = authorizeRoles("admin");
    const adminRes = createResponse();
    let adminNext = false;
    adminMiddleware({ user: { role: "admin" } }, adminRes, () => {
        adminNext = true;
    });
    assert.equal(adminNext, true);

    const traineeMiddleware = authorizeRoles("admin");
    const traineeRes = createResponse();
    let traineeNext = false;
    traineeMiddleware({ user: { role: "trainee" } }, traineeRes, () => {
        traineeNext = true;
    });
    assert.equal(traineeNext, false);
    assert.equal(traineeRes.statusCode, 403);
});

test("unpublish and archive return 404 for missing courses", async () => {
    const original = Course.findById;
    Course.findById = async () => null;
    try {
        const unpublishRes = createResponse();
        await unpublishAdminCourse({ params: { courseId: "507f1f77bcf86cd799439011" } }, unpublishRes);
        assert.equal(unpublishRes.statusCode, 404);

        const archiveRes = createResponse();
        await archiveAdminCourse({ params: { courseId: "507f1f77bcf86cd799439011" } }, archiveRes);
        assert.equal(archiveRes.statusCode, 404);
    } finally {
        Course.findById = original;
    }
});
