const test = require("node:test");
const assert = require("node:assert/strict");

const User = require("../../src/models/user.model.js");
const Course = require("../../src/models/course.model.js");
const Enrollment = require("../../src/models/enrollment.model.js");
const TrainingRequirement = require("../../src/models/traningRequirement.model.js");
const {
    getPendingTrainers,
    getAllTrainers,
    getPendingCourses,
    getPendingEnrollments,
} = require("../../src/controllers/admin.controller.js");
const { getAllTrainingRequirements } = require("../../src/controllers/trainingRequirement.controller.js");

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

const listQuery = (rows, capture) => ({
    select() { return this; },
    populate() { return this; },
    sort() { return this; },
    skip(value) {
        capture.skip = value;
        return this;
    },
    limit(value) {
        capture.limit = value;
        return Promise.resolve(rows);
    },
});

const assertPaginatedEndpoint = async ({ handler, Model, responseKey, expectedFilter }) => {
    const originalFind = Model.find;
    const originalCountDocuments = Model.countDocuments;
    const rows = [{ _id: "row-1" }];
    const capture = {};
    Model.find = (filter) => {
        capture.filter = filter;
        return listQuery(rows, capture);
    };
    Model.countDocuments = async (filter) => {
        capture.countFilter = filter;
        return 41;
    };

    try {
        const defaultResponse = createResponse();
        await handler({ query: {} }, defaultResponse);
        assert.equal(defaultResponse.statusCode, 200);
        assert.deepEqual(defaultResponse.body[responseKey], rows);
        assert.equal(defaultResponse.body.count, 41);
        assert.equal(defaultResponse.body.page, 1);
        assert.equal(defaultResponse.body.limit, 20);
        assert.equal(defaultResponse.body.totalPages, 3);
        assert.deepEqual(capture.filter, expectedFilter);
        assert.deepEqual(capture.countFilter, expectedFilter);
        assert.equal(capture.skip, 0);
        assert.equal(capture.limit, 20);

        const pageTwoResponse = createResponse();
        await handler({ query: { page: "2", limit: "10" } }, pageTwoResponse);
        assert.equal(pageTwoResponse.statusCode, 200);
        assert.equal(pageTwoResponse.body.page, 2);
        assert.equal(pageTwoResponse.body.limit, 10);
        assert.equal(pageTwoResponse.body.totalPages, 5);
        assert.equal(capture.skip, 10);
        assert.equal(capture.limit, 10);

        const invalidResponse = createResponse();
        await handler({ query: { page: "1", limit: "101" } }, invalidResponse);
        assert.equal(invalidResponse.statusCode, 400);
        assert.equal(invalidResponse.body.message, "Invalid pagination parameters");
    } finally {
        Model.find = originalFind;
        Model.countDocuments = originalCountDocuments;
    }
};

test("pending trainers use pagination metadata and preserve trainers key", async () => {
    await assertPaginatedEndpoint({
        handler: getPendingTrainers,
        Model: User,
        responseKey: "trainers",
        expectedFilter: { role: "trainer", approvalStatus: "pending", emailStatus: "verified" },
    });
});

test("all trainers use pagination metadata and preserve trainers key", async () => {
    await assertPaginatedEndpoint({
        handler: getAllTrainers,
        Model: User,
        responseKey: "trainers",
        expectedFilter: { role: "trainer" },
    });
});

test("pending courses use pagination metadata and preserve courses key", async () => {
    await assertPaginatedEndpoint({
        handler: getPendingCourses,
        Model: Course,
        responseKey: "courses",
        expectedFilter: { status: "submitted" },
    });
});

test("pending enrollments use pagination metadata and preserve enrollments key", async () => {
    await assertPaginatedEndpoint({
        handler: getPendingEnrollments,
        Model: Enrollment,
        responseKey: "enrollments",
        expectedFilter: { status: "pending" },
    });
});

test("training requirements use pagination metadata and preserve trainingRequirements key", async () => {
    await assertPaginatedEndpoint({
        handler: getAllTrainingRequirements,
        Model: TrainingRequirement,
        responseKey: "trainingRequirements",
        expectedFilter: {},
    });
});

test("pagination rejects invalid page values consistently", async () => {
    for (const handler of [
        getPendingTrainers,
        getAllTrainers,
        getPendingCourses,
        getPendingEnrollments,
        getAllTrainingRequirements,
    ]) {
        const response = createResponse();
        await handler({ query: { page: "0", limit: "20" } }, response);
        assert.equal(response.statusCode, 400);
        assert.equal(response.body.message, "Invalid pagination parameters");
    }
});
