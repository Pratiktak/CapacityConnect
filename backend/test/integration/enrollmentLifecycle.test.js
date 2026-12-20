const test = require("node:test");
const assert = require("node:assert/strict");
const Enrollment = require("../../src/models/enrollment.model.js");
const { requestEnrollment, cancelEnrollment } = require("../../src/controllers/enrollment.controller.js");
const { updateEnrollmentStatus } = require("../../src/controllers/admin.controller.js");
const { mongoose, connectDatabase, closeDatabase, response, createUser, createCourse } = require("../helpers/testDatabase.js");

test.before(() => connectDatabase("Phase 6C enrollment tests"));
test.after(() => closeDatabase());
test.beforeEach(async () => {
    await Promise.all([mongoose.model("User").deleteMany({}), mongoose.model("Course").deleteMany({}), Enrollment.deleteMany({})]);
});

test("enrollment request, duplicate rejection, approval, rejection, cancellation and re-request transitions", async () => {
    const trainer = await createUser("trainer", { approvalStatus: "approved" });
    const trainee = await createUser("trainee");
    const admin = await createUser("admin");
    const course = await createCourse(trainer);
    const request = async () => {
        const result = response();
        await requestEnrollment({ params: { courseId: course._id }, user: { _id: trainee._id } }, result);
        return result;
    };

    assert.equal((await request()).statusCode, 201);
    assert.equal((await request()).statusCode, 409);
    let enrollment = await Enrollment.findOne({ course: course._id, trainee: trainee._id });

    const rejected = response();
    await updateEnrollmentStatus({ params: { enrollmentId: enrollment._id }, body: { status: "rejected" }, user: { _id: admin._id } }, rejected);
    assert.equal(rejected.statusCode, 200);
    assert.equal((await request()).statusCode, 200);

    enrollment = await Enrollment.findOne({ _id: enrollment._id });
    const approved = response();
    await updateEnrollmentStatus({ params: { enrollmentId: enrollment._id }, body: { status: "enrolled" }, user: { _id: admin._id } }, approved);
    assert.equal(approved.statusCode, 200);

    const cancelAfterApproval = response();
    await cancelEnrollment({ params: { enrollmentId: enrollment._id }, user: { _id: trainee._id } }, cancelAfterApproval);
    assert.equal(cancelAfterApproval.statusCode, 400);

    await Enrollment.updateOne({ _id: enrollment._id }, { $set: { status: "cancelled" } });
    assert.equal((await request()).statusCode, 200);
    assert.equal((await Enrollment.findById(enrollment._id)).status, "pending");
});
