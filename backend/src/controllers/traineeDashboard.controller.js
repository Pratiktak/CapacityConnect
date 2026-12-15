const Enrollment = require("../models/enrollment.model.js");
const Progress = require("../models/progress.model.js");
const AssessmentAttempt = require("../models/assessmentAttempt.model.js");

// Get dashboard summary for the logged-in trainee
const getTraineeDashboard = async (req, res) => {
    try {
        // Fetch all enrolled and completed courses
        const enrollments = await Enrollment.find({
            trainee: req.user._id,
            status: { $in: ["enrolled", "completed"] },
        }).populate("course", "title description");

        const totalCourses = enrollments.length;

        const completedCourses = enrollments.filter(
            (item) => item.status === "completed"
        ).length;

        const coursesInProgress = enrollments.filter(
            (item) => item.status === "enrolled"
        ).length;

        // Fetch progress records for the trainee
        const progressRecords = await Progress.find({
            trainee: req.user._id,
            course: { $in: enrollments.map((item) => item.course._id) },
        });

        // Calculate average progress across enrolled courses
        const totalProgress = progressRecords.reduce(
            (sum, item) => sum + item.completionPercentage,
            0
        );

        const averageProgress = totalCourses > 0
            ? Math.round(totalProgress / totalCourses)
            : 0;

        // Fetch the latest 5 assessment attempts
        const recentAssessments = await AssessmentAttempt.find({
            trainee: req.user._id,
        })
            .populate("assessment", "title totalMarks passingMarks")
            .select("assessment score totalMarks isPassed submittedAt status")
            .sort({ createdAt: -1 })
            .limit(5);

        // Fetch the 5 recently accessed courses
        const recentCourses = await Progress.find({
            trainee: req.user._id,
        })
            .populate("course", "title description")
            .select("course completionPercentage lastAccessedAt completedAt")
            .sort({ lastAccessedAt: -1 })
            .limit(5);

        return res.status(200).json({
            success: true,
            message: "Trainee dashboard fetched successfully",
            data: {
                totalCourses,
                completedCourses,
                coursesInProgress,
                averageProgress,
                recentAssessments,
                recentCourses,
            },
        });

    } catch (error) {
        console.error("Get trainee dashboard error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch trainee dashboard",
        });
    }
};

module.exports = {
    getTraineeDashboard,
};