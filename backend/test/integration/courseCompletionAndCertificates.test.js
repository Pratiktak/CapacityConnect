const test = require("node:test");
const assert = require("node:assert/strict");
const CourseModule = require("../../src/models/courseModule.model.js");
const CourseTopic = require("../../src/models/courseTopic.model.js");
const Assessment = require("../../src/models/assessment.model.js");
const AssessmentAttempt = require("../../src/models/assessmentAttempt.model.js");
const Enrollment = require("../../src/models/enrollment.model.js");
const Progress = require("../../src/models/progress.model.js");
const Certificate = require("../../src/models/certificate.model.js");
const cloudinary = require("../../src/config/cloudinary.js");
const { calculateCourseCompletion } = require("../../src/services/courseCompletion.service.js");
const { getCourseModules } = require("../../src/controllers/traineeCourse.controller.js");
const { generateCertificate } = require("../../src/controllers/certificate.controller.js");
const { mongoose, connectDatabase, closeDatabase, response, createUser, createCourse } = require("../helpers/testDatabase.js");

test.before(() => connectDatabase("Phase 6C completion tests"));
test.after(() => closeDatabase());
test.beforeEach(async () => {
    await Promise.all([mongoose.model("User").deleteMany({}), mongoose.model("Course").deleteMany({}), CourseModule.deleteMany({}), CourseTopic.deleteMany({}), Assessment.deleteMany({}), AssessmentAttempt.deleteMany({}), Enrollment.deleteMany({}), Progress.deleteMany({}), Certificate.deleteMany({})]);
});

test("completion requires all topics and passed required assessments, then blocks duplicate certificates while preserving content access", async () => {
    const trainer = await createUser("trainer", { approvalStatus: "approved" });
    const trainee = await createUser("trainee");
    const course = await createCourse(trainer);
    const module = await CourseModule.create({ course: course._id, title: "Module", order: 1, status: "published" });
    const topic = await CourseTopic.create({ module: module._id, title: "Topic", order: 1, status: "published" });
    const assessment = await Assessment.create({
        course: course._id, createdBy: trainer._id, title: "Required", duration: 10, totalMarks: 1,
        passingMarks: 1, maxAttempts: 2, status: "published", isRequired: true,
        questions: [{ questionText: "Q", options: ["A"], correctAnswer: 0, marks: 1 }],
    });
    await Enrollment.create({ course: course._id, trainee: trainee._id, status: "enrolled" });

    let completion = await calculateCourseCompletion(course._id, trainee._id);
    assert.equal(completion.isComplete, false);
    await Progress.updateOne({ course: course._id, trainee: trainee._id }, { $set: { completedTopics: [topic._id] } });
    await AssessmentAttempt.create({ assessment: assessment._id, trainee: trainee._id, totalMarks: 1, score: 0, isPassed: false, status: "evaluated", submittedAt: new Date() });
    completion = await calculateCourseCompletion(course._id, trainee._id);
    assert.equal(completion.isComplete, false);

    await AssessmentAttempt.updateMany({ assessment: assessment._id, trainee: trainee._id }, { $set: { score: 1, isPassed: true, percentage: 100 } });
    completion = await calculateCourseCompletion(course._id, trainee._id);
    assert.equal(completion.isComplete, true);
    assert.equal((await Enrollment.findOne({ course: course._id, trainee: trainee._id })).status, "completed");

    const content = response();
    await getCourseModules({ params: { courseId: course._id }, user: { _id: trainee._id } }, content);
    assert.equal(content.statusCode, 200);

    const originalUploadStream = cloudinary.uploader.upload_stream;
    cloudinary.uploader.upload_stream = (options, callback) => {
        callback(null, { secure_url: "https://signed.example", public_id: "cert-1" });
        return { end() {} };
    };
    try {
        const generated = response();
        await generateCertificate({ params: { courseId: course._id }, user: { _id: trainee._id } }, generated);
        assert.equal(generated.statusCode, 201);
        const duplicate = response();
        await generateCertificate({ params: { courseId: course._id }, user: { _id: trainee._id } }, duplicate);
        assert.equal(duplicate.statusCode, 409);
    } finally {
        cloudinary.uploader.upload_stream = originalUploadStream;
    }
});
