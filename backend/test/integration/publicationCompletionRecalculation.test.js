const test = require("node:test");
const assert = require("node:assert/strict");

const Course = require("../../src/models/course.model.js");
const CourseModule = require("../../src/models/courseModule.model.js");
const CourseTopic = require("../../src/models/courseTopic.model.js");
const Assessment = require("../../src/models/assessment.model.js");
const Enrollment = require("../../src/models/enrollment.model.js");
const Progress = require("../../src/models/progress.model.js");
const {
    calculateCourseCompletion,
} = require("../../src/services/courseCompletion.service.js");
const { publishCourseModule } = require("../../src/controllers/courseModule.controller.js");
const { publishCourseTopic } = require("../../src/controllers/courseTopic.controller.js");
const { publishAssessment } = require("../../src/controllers/assessment.controller.js");
const {
    mongoose,
    connectDatabase,
    closeDatabase,
    response,
    createUser,
    createCourse,
} = require("../helpers/testDatabase.js");

test.before(() => connectDatabase("publication completion recalculation tests"));
test.after(() => closeDatabase());
test.beforeEach(async () => {
    await Promise.all([
        mongoose.model("User").deleteMany({}),
        Course.deleteMany({}),
        CourseModule.deleteMany({}),
        CourseTopic.deleteMany({}),
        Assessment.deleteMany({}),
        Enrollment.deleteMany({}),
        Progress.deleteMany({}),
    ]);
});

const setupCompletedCourse = async () => {
    const trainer = await createUser("trainer", { approvalStatus: "approved" });
    const trainee = await createUser("trainee");
    const course = await createCourse(trainer, "published");
    const courseModule = await CourseModule.create({
        course: course._id,
        title: "Published module",
        order: 1,
        status: "published",
    });
    const topic = await CourseTopic.create({
        module: courseModule._id,
        title: "Published topic",
        order: 1,
        status: "published",
    });
    await Enrollment.create({ course: course._id, trainee: trainee._id, status: "enrolled" });
    await Progress.create({
        course: course._id,
        trainee: trainee._id,
        completedTopics: [topic._id],
    });
    const completion = await calculateCourseCompletion(course._id, trainee._id);
    assert.equal(completion.isComplete, true);
    assert.equal((await Enrollment.findOne({ course: course._id, trainee: trainee._id })).status, "completed");
    return { trainer, trainee, course, courseModule, topic };
};

test("publishing a module recalculates completion for enrolled trainees", async () => {
    const { trainer, trainee, course, courseModule } = await setupCompletedCourse();
    const draftModule = await CourseModule.create({
        course: course._id,
        title: "New module",
        order: 2,
        status: "draft",
    });
    await CourseTopic.create({
        module: draftModule._id,
        title: "New published topic",
        order: 1,
        status: "published",
    });

    const result = response();
    await publishCourseModule({ params: { moduleId: draftModule._id }, user: { _id: trainer._id } }, result);

    assert.equal(result.statusCode, 200);
    assert.equal((await CourseModule.findById(courseModule._id)).status, "published");
    assert.equal((await CourseModule.findById(draftModule._id)).status, "published");
    assert.equal((await Enrollment.findOne({ course: course._id, trainee: trainee._id })).status, "enrolled");
    assert.equal((await Progress.findOne({ course: course._id, trainee: trainee._id })).completionPercentage, 0);
});

test("publishing a topic recalculates completion for enrolled trainees", async () => {
    const { trainer, trainee, course, courseModule } = await setupCompletedCourse();
    const draftTopic = await CourseTopic.create({
        module: courseModule._id,
        title: "New topic",
        order: 2,
        status: "draft",
    });

    const result = response();
    await publishCourseTopic({ params: { topicId: draftTopic._id }, user: { _id: trainer._id } }, result);

    assert.equal(result.statusCode, 200);
    assert.equal((await CourseTopic.findById(draftTopic._id)).status, "published");
    assert.equal((await Enrollment.findOne({ course: course._id, trainee: trainee._id })).status, "enrolled");
    assert.equal((await Progress.findOne({ course: course._id, trainee: trainee._id })).completionPercentage, 0);
});

test("publishing a required assessment recalculates completion", async () => {
    const { trainer, trainee, course } = await setupCompletedCourse();
    const assessment = await Assessment.create({
        course: course._id,
        createdBy: trainer._id,
        title: "Required assessment",
        questions: [{ questionText: "Question", options: ["A", "B"], correctAnswer: 0, marks: 1 }],
        duration: 10,
        totalMarks: 1,
        passingMarks: 1,
        maxAttempts: 3,
        status: "draft",
        isRequired: true,
    });

    const result = response();
    await publishAssessment({ params: { assessmentId: assessment._id }, user: { _id: trainer._id } }, result);

    assert.equal(result.statusCode, 200);
    assert.equal((await Assessment.findById(assessment._id)).status, "published");
    assert.equal((await Enrollment.findOne({ course: course._id, trainee: trainee._id })).status, "enrolled");
    assert.equal((await Progress.findOne({ course: course._id, trainee: trainee._id })).completionPercentage, 0);
});

test("publication recalculation does not modify unrelated enrollments", async () => {
    const { trainer, course } = await setupCompletedCourse();
    const otherTrainee = await createUser("trainee");
    const unrelatedCourse = await createCourse(trainer, "published");
    await Enrollment.create({ course: unrelatedCourse._id, trainee: otherTrainee._id, status: "enrolled" });
    const unrelatedProgress = await Progress.create({ course: unrelatedCourse._id, trainee: otherTrainee._id });

    const draftTopic = await CourseTopic.create({
        module: (await CourseModule.findOne({ course: course._id }))._id,
        title: "New topic",
        order: 2,
        status: "draft",
    });
    const result = response();
    await publishCourseTopic({ params: { topicId: draftTopic._id }, user: { _id: trainer._id } }, result);

    assert.equal(result.statusCode, 200);
    const unchanged = await Progress.findById(unrelatedProgress._id);
    assert.equal(unchanged.completionPercentage, unrelatedProgress.completionPercentage);
    assert.equal((await Enrollment.findOne({ course: unrelatedCourse._id, trainee: otherTrainee._id })).status, "enrolled");
});

test("failed publication does not trigger completion recalculation", async () => {
    const { trainer, trainee, course, courseModule } = await setupCompletedCourse();
    const draftModule = await CourseModule.create({ course: course._id, title: "Draft", order: 2, status: "draft" });
    const draftTopic = await CourseTopic.create({ module: draftModule._id, title: "Draft topic", order: 1, status: "draft" });

    const result = response();
    await publishCourseTopic({ params: { topicId: draftTopic._id }, user: { _id: trainer._id } }, result);

    assert.equal(result.statusCode, 400);
    assert.equal((await CourseTopic.findById(draftTopic._id)).status, "draft");
    assert.equal((await Enrollment.findOne({ course: course._id, trainee: trainee._id })).status, "completed");
    assert.equal((await Progress.findOne({ course: course._id, trainee: trainee._id })).completionPercentage, 100);
});
