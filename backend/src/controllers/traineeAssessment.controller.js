const mongoose = require("mongoose");
const Enrollment = require("../models/enrollment.model.js");
const Assessment = require("../models/assessment.model.js");
const CourseModule = require("../models/courseModule.model.js");

// Get all assessments for a specific course for the logged-in trainee
const getCourseAssessments = async (req, res) => {
    try {
        const { courseId } = req.params;

        if (!mongoose.Types.ObjectId.isValid(courseId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid course ID",
            });
        }

        // Check whether the logged-in trainee is enrolled in this course
        const enrollment = await Enrollment.findOne({
            course: courseId,
            trainee: req.user._id,
            status: { $in: ["enrolled", "completed"] },
        });

        if (!enrollment) {
            return res.status(403).json({
                success: false,
                message: "You are not enrolled in this course",
            });
        }

        // Get published modules of this course
        const publishedModules = await CourseModule.find({
            course: courseId,
            status: "published",
        }).select("_id");

        // Get published course-level and published module-level assessments
        const assessments = await Assessment.find({
            course: courseId,
            status: "published",
            $or: [
                { module: null },
                { module: { $in: publishedModules.map((item) => item._id) } },
            ],
        })
            .select({
                "questions.correctAnswer": 0,
            })
            .sort({ createdAt: -1 });

        return res.status(200).json({
            success: true,
            message: "Course assessments fetched successfully",
            data: assessments,
        });
    } catch (error) {
        console.error("Get trainee course assessments error:", error);

        return res.status(500).json({
            success: false,
            message: "Something went wrong",
        });
    }
};

module.exports = {
    getCourseAssessments,
};