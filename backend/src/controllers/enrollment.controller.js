const mongoose = require("mongoose");
const Course = require("../models/course.model.js");
const Enrollment = require("../models/enrollment.model.js");

// Request enrollment for a course by a trainee
const requestEnrollment = async (req, res) => {
    try {
        const { courseId } = req.params;

        if (!mongoose.Types.ObjectId.isValid(courseId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid course ID",
            });
        }

        const course = await Course.findOne({
            _id: courseId,
            status: "published",
        });

        if (!course) {
            return res.status(404).json({
                success: false,
                message: "Published course not found",
            });
        }

        const existingEnrollment = await Enrollment.findOne({
            course: courseId,
            trainee: req.user._id,
        });

        if (existingEnrollment) {
            return res.status(409).json({
                success: false,
                message: "You have already requested or enrolled in this course",
            });
        }

        const enrollment = await Enrollment.create({
            course: courseId,
            trainee: req.user._id,
            status: "pending",
        });

        return res.status(201).json({
            success: true,
            message: "Enrollment request submitted successfully",
            data: enrollment,
        });
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({
                success: false,
                message: "You have already requested or enrolled in this course",
            });
        }

        console.error("Request enrollment error:", error);

        return res.status(500).json({
            success: false,
            message: "Something went wrong",
        });
    }
};

// Get all enrollments of the logged-in trainee
const getMyEnrollments = async (req, res) => {
    try {
        const enrollments = await Enrollment.find({
            trainee: req.user._id,
        })
            .populate("course", "title description level duration status")
            .sort({ createdAt: -1 });

        return res.status(200).json({
            success: true,
            message: "Your enrollments fetched successfully",
            count: enrollments.length,
            enrollments,
        });

    } catch (error) {
        console.error("Get my enrollments error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch your enrollments",
        });
    }
};

module.exports = {
    requestEnrollment,
    getMyEnrollments,
};