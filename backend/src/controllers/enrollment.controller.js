const mongoose = require("mongoose");
const Course = require("../models/course.model.js");
const Enrollment = require("../models/enrollment.model.js");
const { transitionEnrollment } = require("../utils/enrollmentTransitions.js");
const { notifyBestEffort, notifyAdmins } = require("../services/notification.service.js");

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
            if (["rejected", "cancelled"].includes(existingEnrollment.status)) {
                await transitionEnrollment({
                    enrollment: existingEnrollment,
                    toStatus: "pending",
                    actorId: req.user._id,
                    reason: "Trainee submitted a new enrollment request",
                });
                existingEnrollment.completedAt = null;
                await existingEnrollment.save();

                await notifyBestEffort([req.user._id], {
                    title: "Enrollment request resubmitted",
                    message: "Your enrollment request has been submitted again.",
                    type: "enrollment",
                    relatedId: existingEnrollment._id,
                    event: "enrollment-rerequested",
                });

                await notifyAdmins({
                    title: "Enrollment request resubmitted",
                    message: `A trainee resubmitted an enrollment request for ${course.title}.`,
                    type: "enrollment",
                    relatedId: existingEnrollment._id,
                    event: "enrollment-rerequested",
                });

                return res.status(200).json({
                    success: true,
                    message: "Enrollment request submitted successfully",
                    data: existingEnrollment,
                });
            }

            return res.status(409).json({
                success: false,
                message: "You have already requested or enrolled in this course",
            });
        }

        const enrollment = await Enrollment.create({
            course: courseId,
            trainee: req.user._id,
            status: "pending",
            history: [{
                from: null,
                to: "pending",
                changedAt: new Date(),
                changedBy: req.user._id,
                reason: "Enrollment request created",
            }],
        });

        await notifyAdmins({
            title: "New enrollment request",
            message: `A trainee requested enrollment in ${course.title}.`,
            type: "enrollment",
            relatedId: enrollment._id,
            event: "enrollment-requested",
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

const cancelEnrollment = async (req, res) => {
    try {
        const { enrollmentId } = req.params;

        if (!mongoose.Types.ObjectId.isValid(enrollmentId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid enrollment ID",
            });
        }

        const enrollment = await Enrollment.findOne({
            _id: enrollmentId,
            trainee: req.user._id,
        });

        if (!enrollment) {
            return res.status(404).json({
                success: false,
                message: "Enrollment not found",
            });
        }

        if (enrollment.status !== "pending") {
            return res.status(400).json({
                success: false,
                message: "Only pending enrollments can be cancelled",
            });
        }

        await transitionEnrollment({
            enrollment,
            toStatus: "cancelled",
            actorId: req.user._id,
            reason: "Cancelled by trainee",
        });

        return res.status(200).json({
            success: true,
            message: "Enrollment cancelled successfully",
            data: enrollment,
        });
    } catch (error) {
        if (error.statusCode) {
            return res.status(error.statusCode).json({
                success: false,
                message: error.message,
            });
        }
        console.error("Cancel enrollment error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to cancel enrollment",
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
    cancelEnrollment,
};
