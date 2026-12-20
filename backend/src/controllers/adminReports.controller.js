const mongoose = require("mongoose");
const User = require("../models/user.model.js");
const Course = require("../models/course.model.js");
const Enrollment = require("../models/enrollment.model.js");
const Progress = require("../models/progress.model.js");
const Assessment = require("../models/assessment.model.js");
const AssessmentAttempt = require("../models/assessmentAttempt.model.js");
const Certificate = require("../models/certificate.model.js");

const pageData = (query) => ({ page: Number(query.page || 1), limit: Number(query.limit || 20) });
const validPage = ({ page, limit }) => Number.isSafeInteger(page) && page > 0 && Number.isSafeInteger(limit) && limit > 0 && limit <= 100;

const buildDateFilter = (query, field) => {
    const start = query.startDate ? new Date(query.startDate) : null;
    const end = query.endDate ? new Date(query.endDate) : null;
    if ((start && Number.isNaN(start.getTime())) || (end && Number.isNaN(end.getTime())) || (start && end && start > end)) return null;
    if (!start && !end) return {};
    const filter = {};
    if (start) filter.$gte = start;
    if (end) filter.$lte = end;
    return { [field]: filter };
};

const objectId = (value) => new mongoose.Types.ObjectId(value);
const addObjectIdFilter = (filter, query, name) => {
    if (query[name]) filter[name] = objectId(query[name]);
};

const getCourseReport = async (req, res) => {
    try {
        const pagination = pageData(req.query);
        if (!validPage(pagination)) return res.status(400).json({ success: false, message: "Invalid pagination parameters" });
        const dateFilter = buildDateFilter(req.query, "createdAt");
        if (!dateFilter) return res.status(400).json({ success: false, message: "Invalid date range" });
        const filter = { ...dateFilter };
        addObjectIdFilter(filter, req.query, "_id");
        if (req.query.course) filter._id = objectId(req.query.course);
        if (req.query.trainer) filter.trainer = objectId(req.query.trainer);
        if (req.query.status) filter.status = req.query.status;

        // Course counts are grouped by status; each course contributes once because _id is unique.
        const grouped = await Course.aggregate([
            { $match: filter },
            { $group: { _id: "$status", count: { $sum: 1 } } },
            { $sort: { _id: 1 } },
        ]);
        const total = grouped.reduce((sum, item) => sum + item.count, 0);
        return res.status(200).json({ success: true, message: "Course report fetched successfully", data: { totalCourses: total, byStatus: grouped.map((item) => ({ status: item._id, count: item.count })) } });
    } catch (error) {
        console.error("Course report error:", error);
        return res.status(500).json({ success: false, message: "Failed to fetch course report" });
    }
};

const getEnrollmentReport = async (req, res) => {
    try {
        const pagination = pageData(req.query);
        if (!validPage(pagination)) return res.status(400).json({ success: false, message: "Invalid pagination parameters" });
        const dateFilter = buildDateFilter(req.query, "createdAt");
        if (!dateFilter) return res.status(400).json({ success: false, message: "Invalid date range" });
        const filter = { ...dateFilter };
        addObjectIdFilter(filter, req.query, "course");
        addObjectIdFilter(filter, req.query, "trainee");
        if (req.query.status) filter.status = req.query.status;

        // Enrollment status counts, course summaries and distinct trainee totals use one enrollment per unique course/trainee index.
        const [result] = await Enrollment.aggregate([
            { $match: filter },
            { $facet: {
                byStatus: [
                    { $group: { _id: "$status", enrollmentCount: { $sum: 1 }, trainees: { $addToSet: "$trainee" } } },
                    { $project: { _id: 0, status: "$_id", enrollmentCount: 1, distinctTrainees: { $size: "$trainees" } } },
                    { $sort: { status: 1 } },
                ],
                courseSummaries: [
                    { $group: { _id: "$course", enrollmentCount: { $sum: 1 }, trainees: { $addToSet: "$trainee" } } },
                    { $lookup: { from: "courses", localField: "_id", foreignField: "_id", as: "course" } },
                    { $unwind: { path: "$course", preserveNullAndEmptyArrays: true } },
                    { $project: { _id: 0, courseId: "$_id", courseTitle: "$course.title", enrollmentCount: 1, distinctTrainees: { $size: "$trainees" } } },
                    { $sort: { enrollmentCount: -1, courseTitle: 1 } },
                    { $skip: (pagination.page - 1) * pagination.limit },
                    { $limit: pagination.limit },
                ],
                courseSummaryTotal: [{ $group: { _id: "$course" } }, { $count: "count" }],
                distinctTrainees: [{ $group: { _id: "$trainee" } }, { $count: "count" }],
                traineeSummaries: [
                    { $group: { _id: "$trainee", enrollmentCount: { $sum: 1 }, courses: { $addToSet: "$course" } } },
                    { $lookup: { from: "users", localField: "_id", foreignField: "_id", as: "trainee" } },
                    { $unwind: { path: "$trainee", preserveNullAndEmptyArrays: true } },
                    { $project: { _id: 0, traineeId: "$_id", traineeName: "$trainee.fullName", enrollmentCount: 1, distinctCourses: { $size: "$courses" } } },
                    { $sort: { enrollmentCount: -1, traineeName: 1 } },
                    { $skip: (pagination.page - 1) * pagination.limit },
                    { $limit: pagination.limit },
                ],
            } },
        ]);
        return res.status(200).json({ success: true, message: "Enrollment report fetched successfully", data: { byStatus: result?.byStatus || [], distinctTrainees: result?.distinctTrainees?.[0]?.count || 0, courseSummaryCount: result?.courseSummaryTotal?.[0]?.count || 0, courseSummaries: result?.courseSummaries || [], traineeSummaries: result?.traineeSummaries || [], page: pagination.page, limit: pagination.limit } });
    } catch (error) {
        console.error("Enrollment report error:", error);
        return res.status(500).json({ success: false, message: "Failed to fetch enrollment report" });
    }
};

const getAssessmentReport = async (req, res) => {
    try {
        const pagination = pageData(req.query);
        if (!validPage(pagination)) return res.status(400).json({ success: false, message: "Invalid pagination parameters" });
        const dateFilter = buildDateFilter(req.query, "createdAt");
        if (!dateFilter) return res.status(400).json({ success: false, message: "Invalid date range" });
        const match = { ...dateFilter };
        if (req.query.status) match.status = req.query.status;
        const assessmentMatch = {};
        // The lookup is unwound before this match, so assessment filters must
        // target the joined assessment document rather than root attempt fields.
        if (req.query.course) assessmentMatch["assessment.course"] = objectId(req.query.course);
        if (req.query.assessment) assessmentMatch["assessment._id"] = objectId(req.query.assessment);

        // Attempt metrics count attempts separately, while participating trainees are deduplicated by trainee _id.
        const [result] = await AssessmentAttempt.aggregate([
            { $match: match },
            { $lookup: { from: "assessments", localField: "assessment", foreignField: "_id", as: "assessment" } },
            { $unwind: "$assessment" },
            { $match: assessmentMatch },
            { $facet: {
                metrics: [{ $group: { _id: null, totalAttempts: { $sum: 1 }, participatingTrainees: { $addToSet: "$trainee" }, submittedAttempts: { $sum: { $cond: [{ $in: ["$status", ["submitted", "evaluated"]] }, 1, 0] } }, passedAttempts: { $sum: { $cond: [{ $and: [{ $in: ["$status", ["submitted", "evaluated"]] }, "$isPassed"] }, 1, 0] } }, scoreTotal: { $sum: { $cond: [{ $in: ["$status", ["submitted", "evaluated"]] }, "$percentage", 0] } } } }, { $project: { _id: 0, totalAttempts: 1, participatingTrainees: { $size: "$participatingTrainees" }, submittedAttempts: 1, passedAttempts: 1, scoreTotal: 1 } }],
                byAssessment: [{ $group: { _id: "$assessment._id", title: { $first: "$assessment.title" }, totalAttempts: { $sum: 1 }, trainees: { $addToSet: "$trainee" }, submittedAttempts: { $sum: { $cond: [{ $in: ["$status", ["submitted", "evaluated"]] }, 1, 0] } } } }, { $project: { _id: 0, assessmentId: "$_id", title: 1, totalAttempts: 1, participatingTrainees: { $size: "$trainees" }, submittedAttempts: 1 } }, { $sort: { title: 1 } }, { $skip: (pagination.page - 1) * pagination.limit }, { $limit: pagination.limit }],
            } },
        ]);
        const metrics = result?.metrics?.[0] || { totalAttempts: 0, participatingTrainees: 0, submittedAttempts: 0, passedAttempts: 0, scoreTotal: 0 };
        return res.status(200).json({ success: true, message: "Assessment report fetched successfully", data: { totalAttempts: metrics.totalAttempts, participatingTrainees: metrics.participatingTrainees, submittedAttempts: metrics.submittedAttempts, passedAttempts: metrics.passedAttempts, failedAttempts: Math.max(metrics.submittedAttempts - metrics.passedAttempts, 0), averageScore: metrics.submittedAttempts ? metrics.scoreTotal / metrics.submittedAttempts : 0, passRate: metrics.submittedAttempts ? (metrics.passedAttempts / metrics.submittedAttempts) * 100 : 0, byAssessment: result?.byAssessment || [], page: pagination.page, limit: pagination.limit } });
    } catch (error) {
        console.error("Assessment report error:", error);
        return res.status(500).json({ success: false, message: "Failed to fetch assessment report" });
    }
};

const getCompletionReport = async (req, res) => {
    try {
        const pagination = pageData(req.query);
        if (!validPage(pagination)) return res.status(400).json({ success: false, message: "Invalid pagination parameters" });
        const dateFilter = buildDateFilter(req.query, "createdAt");
        if (!dateFilter) return res.status(400).json({ success: false, message: "Invalid date range" });
        const match = { ...dateFilter, status: { $in: ["enrolled", "completed"] } };
        if (req.query.status) match.status = req.query.status;
        addObjectIdFilter(match, req.query, "course");
        addObjectIdFilter(match, req.query, "trainee");

        // Completion rate is completed enrollments / all enrolled or completed enrollments * 100; missing progress contributes 0%.
        const [result] = await Enrollment.aggregate([
            { $match: match },
            { $lookup: { from: "progresses", let: { courseId: "$course", traineeId: "$trainee" }, pipeline: [{ $match: { $expr: { $and: [{ $eq: ["$course", "$$courseId"] }, { $eq: ["$trainee", "$$traineeId"] }] } } }, { $project: { completionPercentage: 1 } }], as: "progress" } },
            { $unwind: { path: "$progress", preserveNullAndEmptyArrays: true } },
            { $group: { _id: null, totalEnrollments: { $sum: 1 }, completedEnrollments: { $sum: { $cond: [{ $eq: ["$status", "completed"] }, 1, 0] } }, completionTotal: { $sum: { $ifNull: ["$progress.completionPercentage", 0] } } } },
            { $project: { _id: 0, totalEnrollments: 1, completedEnrollments: 1, completionTotal: 1 } },
        ]);
        const metrics = result || { totalEnrollments: 0, completedEnrollments: 0, completionTotal: 0 };
        const inProgress = metrics.totalEnrollments - metrics.completedEnrollments;
        return res.status(200).json({ success: true, message: "Completion report fetched successfully", data: { totalEnrollments: metrics.totalEnrollments, completedEnrollments: metrics.completedEnrollments, inProgressEnrollments: Math.max(inProgress, 0), completionRate: metrics.totalEnrollments ? (metrics.completedEnrollments / metrics.totalEnrollments) * 100 : 0, averageCompletionPercentage: metrics.totalEnrollments ? metrics.completionTotal / metrics.totalEnrollments : 0 } });
    } catch (error) {
        console.error("Completion report error:", error);
        return res.status(500).json({ success: false, message: "Failed to fetch completion report" });
    }
};

const getTraineePerformance = async (req, res) => {
    try {
        const traineeId = req.params.traineeId;
        if (!mongoose.Types.ObjectId.isValid(traineeId)) return res.status(400).json({ success: false, message: "Invalid trainee ID" });
        const trainee = await User.findOne({ _id: traineeId, role: "trainee" }).select("_id fullName").lean();
        if (!trainee) return res.status(404).json({ success: false, message: "Trainee not found" });
        const pagination = pageData(req.query);
        if (!validPage(pagination)) return res.status(400).json({ success: false, message: "Invalid pagination parameters" });
        const dateFilter = buildDateFilter(req.query, "createdAt");
        if (!dateFilter) return res.status(400).json({ success: false, message: "Invalid date range" });
        const traineeObjectId = objectId(traineeId);

        // Trainee course performance is one record per enrollment, with at most one matching progress record.
        const enrollments = await Enrollment.aggregate([
            { $match: { ...dateFilter, trainee: traineeObjectId } },
            { $lookup: { from: "courses", localField: "course", foreignField: "_id", as: "course" } },
            { $unwind: { path: "$course", preserveNullAndEmptyArrays: true } },
            { $lookup: { from: "progresses", let: { courseId: "$course._id" }, pipeline: [{ $match: { $expr: { $and: [{ $eq: ["$course", "$$courseId"] }, { $eq: ["$trainee", traineeObjectId] }] } } }, { $project: { completionPercentage: 1, topicCompletionPercentage: 1, completedAt: 1, lastAccessedAt: 1 } }], as: "progress" } },
            { $unwind: { path: "$progress", preserveNullAndEmptyArrays: true } },
            { $project: { _id: 1, status: 1, enrolledAt: 1, completedAt: 1, course: { _id: "$course._id", title: "$course.title", status: "$course.status" }, progress: { $ifNull: ["$progress", null] } } },
            { $sort: { enrolledAt: -1 } },
            { $skip: (pagination.page - 1) * pagination.limit },
            { $limit: pagination.limit },
        ]);
        const enrollmentCount = await Enrollment.countDocuments({ ...dateFilter, trainee: traineeObjectId });

        // Assessment results expose scores and pass status only; answer arrays and assessment correctAnswer fields are excluded.
        const assessmentResults = await AssessmentAttempt.aggregate([
            { $match: { ...dateFilter, trainee: traineeObjectId } },
            { $lookup: { from: "assessments", localField: "assessment", foreignField: "_id", as: "assessment" } },
            { $unwind: { path: "$assessment", preserveNullAndEmptyArrays: false } },
            { $lookup: { from: "courses", localField: "assessment.course", foreignField: "_id", as: "course" } },
            { $unwind: { path: "$course", preserveNullAndEmptyArrays: true } },
            { $project: { _id: 1, status: 1, score: 1, totalMarks: 1, percentage: 1, isPassed: 1, startedAt: 1, submittedAt: 1, assessment: { _id: "$assessment._id", title: "$assessment.title" }, course: { _id: "$course._id", title: "$course.title" } } },
            { $sort: { submittedAt: -1, createdAt: -1 } },
        ]);
        const certificates = await Certificate.find({ trainee: traineeObjectId, status: { $ne: "revoked" } })
            .select("_id course certificateId issuedAt status")
            .populate("course", "_id title")
            .lean();
        return res.status(200).json({ success: true, message: "Trainee performance fetched successfully", data: { trainee, enrollments, enrollmentCount, page: pagination.page, limit: pagination.limit, assessmentResults, certificates } });
    } catch (error) {
        console.error("Trainee performance error:", error);
        return res.status(500).json({ success: false, message: "Failed to fetch trainee performance" });
    }
};

module.exports = { getCourseReport, getEnrollmentReport, getAssessmentReport, getCompletionReport, getTraineePerformance };
