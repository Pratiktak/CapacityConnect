
const User = require("../models/user.model.js");
const Course = require("../models/course.model.js");
const Enrollment = require("../models/enrollment.model.js");

// Get dashboard summary for the admin
const getAdminDashboard = async (req, res) => {
    try {
        // 1. Fetch total user statistics
        const [
            totalUsers,
            totalTrainees,
            totalTrainers,
            totalAdmins,
        ] = await Promise.all([
            User.countDocuments(),
            User.countDocuments({ role: "trainee" }),
            User.countDocuments({ role: "trainer" }),
            User.countDocuments({ role: "admin" }),
        ]);

        // 2. Trainer approval statistics
        const [
            pendingTrainerApprovals,
            approvedTrainers,
            rejectedTrainers,
        ] = await Promise.all([
            User.countDocuments({
                role: "trainer",
                approvalStatus: "pending",
            }),
            User.countDocuments({
                role: "trainer",
                approvalStatus: "approved",
            }),
            User.countDocuments({
                role: "trainer",
                approvalStatus: "rejected",
            }),
        ]);

        // 3. Course statistics
        const [
            totalCourses,
            draftCourses,
            submittedCourses,
            approvedCourses,
            publishedCourses,
            rejectedCourses,
            archivedCourses,
        ] = await Promise.all([
            Course.countDocuments(),
            Course.countDocuments({ status: "draft" }),
            Course.countDocuments({ status: "submitted" }),
            Course.countDocuments({ status: "approved" }),
            Course.countDocuments({ status: "published" }),
            Course.countDocuments({ status: "rejected" }),
            Course.countDocuments({ status: "archived" }),
        ]);

        // 4. Enrollment statistics
        const [
            totalEnrollments,
            pendingEnrollments,
            rejectedEnrollments,
            activeEnrollments,
            completedEnrollments,
            cancelledEnrollments,
        ] = await Promise.all([
            Enrollment.countDocuments(),
            Enrollment.countDocuments({ status: "pending" }),
            Enrollment.countDocuments({ status: "rejected" }),
            Enrollment.countDocuments({ status: "enrolled" }),
            Enrollment.countDocuments({ status: "completed" }),
            Enrollment.countDocuments({ status: "cancelled" }),
        ]);

        // 5. Fetch the 5 most recently registered users
        const recentUsers = await User.find()
            .select("fullName email role approvalStatus createdAt")
            .sort({ createdAt: -1 })
            .limit(5);

        // 6. Fetch the 5 most recently created courses
        const recentCourses = await Course.find()
            .select("title description status trainer createdAt")
            .populate("trainer", "fullName email")
            .sort({ createdAt: -1 })
            .limit(5);

        // 7. Fetch the 5 most recent enrollments
        const recentEnrollments = await Enrollment.find()
            .select("course trainee status enrolledAt completedAt")
            .populate("course", "title")
            .populate("trainee", "fullName email")
            .sort({ createdAt: -1 })
            .limit(5);

        // 8. Send dashboard response
        return res.status(200).json({
            success: true,
            message: "Admin dashboard fetched successfully",

            data: {
                userStatistics: {
                    totalUsers,
                    totalTrainees,
                    totalTrainers,
                    totalAdmins,
                },

                trainerApprovalStatistics: {
                    pendingTrainerApprovals,
                    approvedTrainers,
                    rejectedTrainers,
                },

                courseStatistics: {
                    totalCourses,
                    draftCourses,
                    submittedCourses,
                    approvedCourses,
                    publishedCourses,
                    rejectedCourses,
                    archivedCourses,
                },

                enrollmentStatistics: {
                    totalEnrollments,
                    pendingEnrollments,
                    rejectedEnrollments,
                    activeEnrollments,
                    completedEnrollments,
                    cancelledEnrollments,
                },

                recentUsers,
                recentCourses,
                recentEnrollments,
            },
        });

    } catch (error) {
        console.error("Get admin dashboard error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch admin dashboard",
        });
    }
};

module.exports = {
    getAdminDashboard,
};