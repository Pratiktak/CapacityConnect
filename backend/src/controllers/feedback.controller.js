const mongoose = require("mongoose");

const Feedback = require("../models/feedback.model.js");
const Course = require("../models/course.model.js");
const Enrollment = require("../models/enrollment.model.js");

// Submit feedback for a completed course
const submitFeedback = async (req, res) => {
    try {
        const { courseId } = req.params;
        const traineeId = req.user._id;

        const {
            courseRating,
            trainerRating,
            comment,
        } = req.body;

        if (!mongoose.Types.ObjectId.isValid(courseId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid course ID",
            });
        }

        if (
            !Number.isInteger(courseRating) ||
            courseRating < 1 ||
            courseRating > 5 ||
            !Number.isInteger(trainerRating) ||
            trainerRating < 1 ||
            trainerRating > 5
        ) {
            return res.status(400).json({
                success: false,
                message: "Course and trainer ratings must be integers between 1 and 5",
            });
        }

        if (
            comment !== undefined &&
            (typeof comment !== "string" || comment.trim().length > 1000)
        ) {
            return res.status(400).json({
                success: false,
                message: "Comment must be a string with a maximum of 1000 characters",
            });
        }

        const course = await Course.findById(courseId)
            .select("trainer");

        if (!course) {
            return res.status(404).json({
                success: false,
                message: "Course not found",
            });
        }

        const enrollment = await Enrollment.findOne({
            course: courseId,
            trainee: traineeId,
            status: "completed",
        });

        if (!enrollment) {
            return res.status(403).json({
                success: false,
                message: "You can submit feedback only after completing the course",
            });
        }

        const existingFeedback = await Feedback.findOne({
            course: courseId,
            trainee: traineeId,
        });

        if (existingFeedback) {
            return res.status(409).json({
                success: false,
                message: "Feedback has already been submitted for this course",
            });
        }

        if (!course.trainer) {
            return res.status(400).json({
                success: false,
                message: "Course does not have an assigned trainer",
            });
        }

        const feedback = await Feedback.create({
            course: courseId,
            trainee: traineeId,
            trainer: course.trainer,
            courseRating,
            trainerRating,
            comment: comment?.trim(),
        });

        return res.status(201).json({
            success: true,
            message: "Feedback submitted successfully",
            data: feedback,
        });

    } catch (error) {
        console.error("Submit feedback error:", error);

        if (error.code === 11000) {
            return res.status(409).json({
                success: false,
                message: "Feedback has already been submitted for this course",
            });
        }

        return res.status(500).json({
            success: false,
            message: "Failed to submit feedback",
        });
    }
};

// Get all feedback submitted by the logged-in trainee
const getMyFeedback = async (req, res) => {
    try {
        const feedback = await Feedback.find({
            trainee: req.user._id,
        })
            .populate("course", "title description")
            .populate("trainer", "fullName")
            .sort({ createdAt: -1 });

        return res.status(200).json({
            success: true,
            message: "Your feedback fetched successfully",
            count: feedback.length,
            data: feedback,
        });

    } catch (error) {
        console.error("Get my feedback error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch your feedback",
        });
    }
};

// Get visible feedback for a course
const getCourseFeedback = async (req, res) => {
    try {
        const { courseId } = req.params;

        if (!mongoose.Types.ObjectId.isValid(courseId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid course ID",
            });
        }

        const course = await Course.findById(courseId)
            .select("trainer");

        if (!course) {
            return res.status(404).json({
                success: false,
                message: "Course not found",
            });
        }

        // Trainers can view feedback only for their own courses.
        if (
            req.user.role === "trainer" &&
            course.trainer?.toString() !== req.user._id.toString()
        ) {
            return res.status(403).json({
                success: false,
                message: "You are not authorized to view this course feedback",
            });
        }

        const feedback = await Feedback.find({
            course: courseId,
            status: "visible",
        })
            .populate("trainee", "fullName")
            .populate("trainer", "fullName")
            .sort({ createdAt: -1 });

        const totalFeedback = feedback.length;

        const averageCourseRating = totalFeedback
            ? Number(
                (
                    feedback.reduce((sum, item) => sum + item.courseRating, 0) /
                    totalFeedback
                ).toFixed(2)
            )
            : 0;

        const averageTrainerRating = totalFeedback
            ? Number(
                (
                    feedback.reduce((sum, item) => sum + item.trainerRating, 0) /
                    totalFeedback
                ).toFixed(2)
            )
            : 0;

        return res.status(200).json({
            success: true,
            message: "Course feedback fetched successfully",
            summary: {
                totalFeedback,
                averageCourseRating,
                averageTrainerRating,
            },
            data: feedback,
        });

    } catch (error) {
        console.error("Get course feedback error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch course feedback",
        });
    }
};

// Admin can hide or restore feedback
const updateFeedbackStatus = async (req, res) => {
    try {
        const { feedbackId } = req.params;
        const { status } = req.body;

        if (!mongoose.Types.ObjectId.isValid(feedbackId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid feedback ID",
            });
        }

        if (!["visible", "hidden"].includes(status)) {
            return res.status(400).json({
                success: false,
                message: "Status must be either visible or hidden",
            });
        }

        const feedback = await Feedback.findById(feedbackId);

        if (!feedback) {
            return res.status(404).json({
                success: false,
                message: "Feedback not found",
            });
        }

        feedback.status = status;
        await feedback.save();

        return res.status(200).json({
            success: true,
            message: `Feedback ${status === "hidden" ? "hidden" : "restored"} successfully`,
            data: feedback,
        });

    } catch (error) {
        console.error("Update feedback status error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to update feedback status",
        });
    }
};

module.exports = {
    submitFeedback,
    getMyFeedback,
    getCourseFeedback,
    updateFeedbackStatus,
};