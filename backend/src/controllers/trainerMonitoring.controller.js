const mongoose = require("mongoose");
const Course = require("../models/course.model.js");
const Enrollment = require("../models/enrollment.model.js");
const Progress = require("../models/progress.model.js");
const Assessment = require("../models/assessment.model.js");
const AssessmentAttempt = require("../models/assessmentAttempt.model.js");

const getPagination = (query) => ({
    page: Number.isInteger(query.page) ? query.page : 1,
    limit: Number.isInteger(query.limit) ? query.limit : 20,
});

const ownedCourse = async (courseId, trainerId) => Course.findOne({
    _id: courseId,
    trainer: trainerId,
}).select("_id title status");

const getTrainerCourseEnrollments = async (req, res) => {
    const course = await ownedCourse(req.params.courseId, req.user._id);
    if (!course) return res.status(404).json({ success: false, message: "Course not found or access denied" });

    const { page, limit } = getPagination(req.query);
    const filter = { course: course._id, status: { $in: ["enrolled", "completed"] } };
    const [data, total] = await Promise.all([
        Enrollment.find(filter)
            .select("_id trainee status enrolledAt completedAt createdAt updatedAt")
            .populate("trainee", "_id fullName email profileImage")
            .sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
        Enrollment.countDocuments(filter),
    ]);
    return res.status(200).json({ success: true, message: "Course enrollments fetched successfully", count: total, page, limit, totalPages: Math.ceil(total / limit), data });
};

const getTrainerCourseProgress = async (req, res) => {
    const course = await ownedCourse(req.params.courseId, req.user._id);
    if (!course) return res.status(404).json({ success: false, message: "Course not found or access denied" });

    const { page, limit } = getPagination(req.query);
    const enrollmentFilter = { course: course._id, status: { $in: ["enrolled", "completed"] } };
    const [enrollments, total] = await Promise.all([
        Enrollment.find(enrollmentFilter).select("trainee status").sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
        Enrollment.countDocuments(enrollmentFilter),
    ]);
    const traineeIds = enrollments.map((item) => item.trainee);
    const progress = await Progress.find({ course: course._id, trainee: { $in: traineeIds } })
        .select("trainee completionPercentage topicCompletionPercentage completedModules completedTopics lastAccessedAt completedAt");
    const progressByTrainee = new Map(progress.map((item) => [item.trainee.toString(), item]));
    const data = enrollments.map((enrollment) => ({
        trainee: enrollment.trainee,
        enrollmentStatus: enrollment.status,
        progress: progressByTrainee.get(enrollment.trainee.toString()) || null,
    }));
    return res.status(200).json({ success: true, message: "Course progress fetched successfully", count: total, page, limit, totalPages: Math.ceil(total / limit), data });
};

const getTrainerAssessmentAttempts = async (req, res) => {
    const course = await ownedCourse(req.params.courseId, req.user._id);
    if (!course) return res.status(404).json({ success: false, message: "Course not found or access denied" });
    const assessment = await Assessment.findOne({ _id: req.params.assessmentId, course: course._id })
        .select("_id title description totalMarks passingMarks duration dueDate isRequired maxAttempts");
    if (!assessment) return res.status(404).json({ success: false, message: "Assessment not found or access denied" });

    const { page, limit } = getPagination(req.query);
    const filter = { assessment: assessment._id };
    const [attempts, total] = await Promise.all([
        AssessmentAttempt.find(filter)
            .select("_id trainee answers score totalMarks isPassed percentage expiresAt startedAt submittedAt status createdAt")
            .populate("trainee", "_id fullName email profileImage")
            .sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
        AssessmentAttempt.countDocuments(filter),
    ]);
    return res.status(200).json({ success: true, message: "Assessment attempts fetched successfully", assessment, count: total, page, limit, totalPages: Math.ceil(total / limit), data: attempts });
};

const getTrainerCourseAnalytics = async (req, res) => {
    const course = await ownedCourse(req.params.courseId, req.user._id);
    if (!course) return res.status(404).json({ success: false, message: "Course not found or access denied" });

    const courseId = new mongoose.Types.ObjectId(req.params.courseId);
    const [enrollmentStats, progressStats, assessmentStats] = await Promise.all([
        Enrollment.aggregate([
            { $match: { course: courseId, status: { $in: ["enrolled", "completed"] } } },
            { $group: { _id: null, enrolledTrainees: { $sum: 1 }, completedTrainees: { $sum: { $cond: [{ $eq: ["$status", "completed"] }, 1, 0] } } } },
        ]),
        Progress.aggregate([
            { $match: { course: courseId } },
            { $group: { _id: null, averageCompletionPercentage: { $avg: "$completionPercentage" } } },
        ]),
        AssessmentAttempt.aggregate([
            { $match: { status: { $in: ["submitted", "evaluated"] } } },
            { $lookup: { from: "assessments", localField: "assessment", foreignField: "_id", as: "assessment" } },
            { $unwind: "$assessment" },
            { $match: { "assessment.course": courseId } },
            { $group: { _id: null, averageAssessmentScore: { $avg: "$percentage" }, passed: { $sum: { $cond: ["$isPassed", 1, 0] } }, attempts: { $sum: 1 } } },
        ]),
    ]);
    const enrollment = enrollmentStats[0] || { enrolledTrainees: 0, completedTrainees: 0 };
    const progress = progressStats[0] || { averageCompletionPercentage: 0 };
    const assessment = assessmentStats[0] || { averageAssessmentScore: 0, passed: 0, attempts: 0 };
    return res.status(200).json({
        success: true,
        message: "Course analytics fetched successfully",
        data: {
            enrolledTrainees: enrollment.enrolledTrainees,
            completedTrainees: enrollment.completedTrainees,
            averageCompletionPercentage: Number(progress.averageCompletionPercentage || 0),
            averageAssessmentScore: Number(assessment.averageAssessmentScore || 0),
            passRate: assessment.attempts ? (assessment.passed / assessment.attempts) * 100 : 0,
        },
    });
};

module.exports = {
    getTrainerCourseEnrollments,
    getTrainerCourseProgress,
    getTrainerAssessmentAttempts,
    getTrainerCourseAnalytics,
};
