const test = require("node:test");
const assert = require("node:assert/strict");

const adminRouter = require("../../src/routes/admin.route.js");
const Course = require("../../src/models/course.model.js");
const CourseModule = require("../../src/models/courseModule.model.js");
const CourseTopic = require("../../src/models/courseTopic.model.js");
const LearningResource = require("../../src/models/learningResource.model.js");
const Assessment = require("../../src/models/assessment.model.js");
const {
    createCourseModule,
    publishCourseModule,
} = require("../../src/controllers/courseModule.controller.js");
const {
    createCourseTopic,
    publishCourseTopic,
} = require("../../src/controllers/courseTopic.controller.js");
const {
    createLearningResource,
} = require("../../src/controllers/learningResource.controller.js");
const {
    createAssessment,
} = require("../../src/controllers/assessment.controller.js");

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

test("admin courses/pending route precedes courses/:courseId detail route", () => {
    const courseRoutes = adminRouter.stack
        .filter((layer) => layer.route)
        .filter((layer) =>
            ["get"].includes(Object.keys(layer.route.methods)[0]) &&
            (layer.route.path === "/courses/pending" ||
                layer.route.path === "/courses/:courseId")
        );

    assert.equal(courseRoutes[0].route.path, "/courses/pending");
    assert.equal(courseRoutes[1].route.path, "/courses/:courseId");
});

test("module creation under archived course returns 409", async () => {
    const originalFindOne = Course.findOne;
    const originalCreate = CourseModule.create;
    let createCalled = false;

    Course.findOne = async () => ({
        _id: "course-1",
        status: "archived",
    });
    CourseModule.create = async () => {
        createCalled = true;
        throw new Error("module creation must be blocked");
    };

    try {
        const res = createResponse();
        await createCourseModule({
            params: { courseId: "507f1f77bcf86cd799439011" },
            body: { title: "Module", order: 1 },
            user: { _id: "trainer-1" },
        }, res);

        assert.equal(res.statusCode, 409);
        assert.equal(createCalled, false);
    } finally {
        Course.findOne = originalFindOne;
        CourseModule.create = originalCreate;
    }
});

test("topic creation under archived course returns 409", async () => {
    const originalFindModule = CourseModule.findById;
    const originalFindCourse = Course.findOne;
    const originalCreate = CourseTopic.create;
    let createCalled = false;

    CourseModule.findById = async () => ({
        _id: "module-1",
        course: "course-1",
    });
    Course.findOne = async () => ({
        _id: "course-1",
        status: "archived",
    });
    CourseTopic.create = async () => {
        createCalled = true;
        throw new Error("topic creation must be blocked");
    };

    try {
        const res = createResponse();
        await createCourseTopic({
            params: { moduleId: "507f1f77bcf86cd799439011" },
            body: { title: "Topic", order: 1 },
            user: { _id: "trainer-1" },
        }, res);

        assert.equal(res.statusCode, 409);
        assert.equal(createCalled, false);
    } finally {
        CourseModule.findById = originalFindModule;
        Course.findOne = originalFindCourse;
        CourseTopic.create = originalCreate;
    }
});

test("resource creation under archived course returns 409", async () => {
    const originalFindTopic = CourseTopic.findById;
    const originalFindModule = CourseModule.findById;
    const originalFindCourse = Course.findOne;
    const originalCreate = LearningResource.create;
    let createCalled = false;

    CourseTopic.findById = async () => ({
        _id: "topic-1",
        module: "module-1",
        status: "published",
    });
    CourseModule.findById = async () => ({
        _id: "module-1",
        course: "course-1",
        status: "published",
    });
    Course.findOne = async () => ({
        _id: "course-1",
        status: "archived",
    });
    LearningResource.create = async () => {
        createCalled = true;
        throw new Error("resource creation must be blocked");
    };

    try {
        const res = createResponse();
        await createLearningResource({
            params: { topicId: "507f1f77bcf86cd799439011" },
            body: {
                title: "Resource",
                resourceType: "link",
                externalUrl: "https://example.com/resource",
            },
            user: { _id: "trainer-1" },
        }, res);

        assert.equal(res.statusCode, 409);
        assert.equal(createCalled, false);
    } finally {
        CourseTopic.findById = originalFindTopic;
        CourseModule.findById = originalFindModule;
        Course.findOne = originalFindCourse;
        LearningResource.create = originalCreate;
    }
});

test("assessment creation under archived course returns 409", async () => {
    const originalFindCourse = Course.findOne;
    const originalCreate = Assessment.create;
    let createCalled = false;

    Course.findOne = async () => ({
        _id: "course-1",
        status: "archived",
    });
    Assessment.create = async () => {
        createCalled = true;
        throw new Error("assessment creation must be blocked");
    };

    try {
        const res = createResponse();
        await createAssessment({
            params: { courseId: "507f1f77bcf86cd799439011" },
            body: {
                title: "Assessment",
                questions: [{
                    questionText: "Question?",
                    options: ["A", "B"],
                    correctAnswer: 0,
                    marks: 1,
                }],
                duration: 10,
                totalMarks: 1,
                passingMarks: 1,
            },
            user: { _id: "trainer-1" },
        }, res);

        assert.equal(res.statusCode, 409);
        assert.equal(createCalled, false);
    } finally {
        Course.findOne = originalFindCourse;
        Assessment.create = originalCreate;
    }
});

test("module publishing under archived course returns 409", async () => {
    const originalFindModule = CourseModule.findById;
    const originalFindCourse = Course.findOne;
    let saveCalled = false;

    CourseModule.findById = async () => ({
        _id: "module-1",
        course: "course-1",
        status: "draft",
        save: async () => { saveCalled = true; },
    });
    Course.findOne = async () => ({
        _id: "course-1",
        status: "archived",
    });

    try {
        const res = createResponse();
        await publishCourseModule({
            params: { moduleId: "507f1f77bcf86cd799439011" },
            user: { _id: "trainer-1" },
        }, res);

        assert.equal(res.statusCode, 409);
        assert.equal(saveCalled, false);
    } finally {
        CourseModule.findById = originalFindModule;
        Course.findOne = originalFindCourse;
    }
});

test("topic publishing under archived course returns 409", async () => {
    const originalFindTopic = CourseTopic.findById;
    const originalFindModule = CourseModule.findById;
    const originalFindCourse = Course.findOne;
    let saveCalled = false;

    CourseTopic.findById = async () => ({
        _id: "topic-1",
        module: "module-1",
        status: "draft",
        save: async () => { saveCalled = true; },
    });
    CourseModule.findById = async () => ({
        _id: "module-1",
        course: "course-1",
        status: "published",
    });
    Course.findOne = async () => ({
        _id: "course-1",
        status: "archived",
    });

    try {
        const res = createResponse();
        await publishCourseTopic({
            params: { topicId: "507f1f77bcf86cd799439011" },
            user: { _id: "trainer-1" },
        }, res);

        assert.equal(res.statusCode, 409);
        assert.equal(saveCalled, false);
    } finally {
        CourseTopic.findById = originalFindTopic;
        CourseModule.findById = originalFindModule;
        Course.findOne = originalFindCourse;
    }
});

test("non-archived module and topic creation behavior remains unchanged", async () => {
    const originalFindCourse = Course.findOne;
    const originalCreateModule = CourseModule.create;
    const originalFindModule = CourseModule.findById;
    const originalCreateTopic = CourseTopic.create;

    Course.findOne = async () => ({
        _id: "course-1",
        status: "draft",
    });
    CourseModule.create = async (data) => ({ _id: "module-1", ...data });
    CourseModule.findById = async () => ({
        _id: "module-1",
        course: "course-1",
    });
    CourseTopic.create = async (data) => ({ _id: "topic-1", ...data });

    try {
        const moduleRes = createResponse();
        await createCourseModule({
            params: { courseId: "507f1f77bcf86cd799439011" },
            body: { title: "Module", order: 1 },
            user: { _id: "trainer-1" },
        }, moduleRes);
        assert.equal(moduleRes.statusCode, 201);

        const topicRes = createResponse();
        await createCourseTopic({
            params: { moduleId: "507f1f77bcf86cd799439011" },
            body: { title: "Topic", order: 1 },
            user: { _id: "trainer-1" },
        }, topicRes);
        assert.equal(topicRes.statusCode, 201);
    } finally {
        Course.findOne = originalFindCourse;
        CourseModule.create = originalCreateModule;
        CourseModule.findById = originalFindModule;
        CourseTopic.create = originalCreateTopic;
    }
});
