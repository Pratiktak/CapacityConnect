const Course = require("../models/course.model.js");
const Enrollment = require("../models/enrollment.model.js");

// Get dashboard summary for the logged-in trainer
const getTrainerDashboard = async (req, res) => {
    try {
        // Fetch all courses created by the logged-in trainer
        const courses = await Course.find({
            trainer: req.user._id,
        });

        const totalCourses = courses.length;

        const publishedCourses = courses.filter(
            (course) => course.status === "published"
        ).length;

        const draftCourses = courses.filter(
            (course) => course.status === "draft"
        ).length;

        const submittedCourses = courses.filter(
            (course) => course.status === "submitted"
        ).length;

        const approvedCourses = courses.filter(
            (course) => course.status === "approved"
        ).length;

        const rejectedCourses = courses.filter(
            (course) => course.status === "rejected"
        ).length;

        const archivedCourses = courses.filter(
            (course) => course.status === "archived"
        ).length;

        // Fetch unique trainees enrolled in the trainer's courses
        const enrolledTrainees = await Enrollment.distinct("trainee", {
            course: { $in: courses.map((course) => course._id) },
            status: { $in: ["enrolled", "completed"] },
        });

        const totalEnrolledTrainees = enrolledTrainees.length;

        // Fetch the 5 most recently created courses
        const recentCourses = await Course.find({
            trainer: req.user._id,
        })
            .select("title description status createdAt")
            .sort({ createdAt: -1 })
            .limit(5);

        // Fetch enrollment count for each course
        const courseEnrollmentStats = await Promise.all(
            courses.map(async (course) => {
                const totalEnrolled = await Enrollment.countDocuments({
                    course: course._id,
                    status: { $in: ["enrolled", "completed"] },
                });

                return {
                    courseId: course._id,
                    courseTitle: course.title,
                    totalEnrolled,
                };
            })
        );

        // Fetch the 5 most recent trainee enrollments
        const recentEnrollments = await Enrollment.find({
            course: { $in: courses.map((course) => course._id) },
            status: { $in: ["enrolled", "completed"] },
        })
            .select("course trainee status enrolledAt completedAt")
            .populate("trainee", "fullName email")
            .populate("course", "title")
            .sort({ enrolledAt: -1 })
            .limit(5);

        return res.status(200).json({
            success: true,
            message: "Trainer dashboard fetched successfully",
            data: {
                totalCourses,
                publishedCourses,
                draftCourses,
                submittedCourses,
                approvedCourses,
                rejectedCourses,
                archivedCourses,
                totalEnrolledTrainees,
                recentCourses,
                courseEnrollmentStats,
                recentEnrollments,
            },
        });

    } catch (error) {
        console.error("Get trainer dashboard error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch trainer dashboard",
        });
    }
};

module.exports = {
    getTrainerDashboard,
};