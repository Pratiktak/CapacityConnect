const mongoose = require("mongoose");
const User = require("../models/user.model.js");
const TrainerProfile = require("../models/trainerProfile.model.js");
const Course = require("../models/course.model.js");
const Enrollment = require("../models/enrollment.model.js");
const { transitionEnrollment } = require("../utils/enrollmentTransitions.js");

// Get all trainers waiting for admin approval
const getPendingTrainers = async (req, res) => {
    try {
        const trainers = await User.find({
            role: "trainer",
            approvalStatus: "pending",
            emailStatus: "verified",
        })
            .select("-password")
            .sort({ createdAt: -1 });

        return res.status(200).json({
            success: true,
            count: trainers.length,
            trainers,
        });

    } catch (error) {
        console.log("Error in getPendingTrainers controller:", error.message);
        return res.status(500).json({
            success: false,
            message: "Internal server error",
        });
    }
};

const updateTrainerApproval = async (req, res) => {
    try {
        const { trainerId } = req.params;
        const { approvalStatus, rejectionReason } = req.body;

        // Validate approval status
        if (!["approved", "rejected"].includes(approvalStatus)) {
            return res.status(400).json({
                success: false,
                message: "Invalid approval status",
            });
        }

        // Validate rejection reason
        if (approvalStatus === "rejected" && (!rejectionReason || !rejectionReason.trim())) {
            return res.status(400).json({
                success: false,
                message: "Rejection reason is required",
            });
        }

        // Find the trainer
        const trainer = await User.findOne({
            _id: trainerId,
            role: "trainer",
        });

        if (!trainer) {
            return res.status(404).json({
                success: false,
                message: "Trainer not found",
            });
        }

        // Update approval status and rejection reason
        trainer.approvalStatus = approvalStatus;

        trainer.rejectionReason = approvalStatus === "rejected" ? rejectionReason.trim() : "";

        await trainer.save();

        return res.status(200).json({
            success: true,
            message: `Trainer ${approvalStatus} successfully`,
            trainer: {
                _id: trainer._id,
                fullName: trainer.fullName,
                email: trainer.email,
                approvalStatus: trainer.approvalStatus,
                rejectionReason: trainer.rejectionReason,
            },
        });

    } catch (error) {
        console.log("Error in updateTrainerApproval controller:", error.message);
        return res.status(500).json({
            success: false,
            message: "Internal server error",
        });
    }
};

// Get complete trainer profile
const getTrainerProfile = async (req, res) => {
    try {
        const { trainerId } = req.params;

        const trainerProfile = await TrainerProfile.findOne({
            userId: trainerId,
        }).populate(
            "userId",
            "fullName email role emailStatus approvalStatus accountStatus"
        );

        if (!trainerProfile) {
            return res.status(404).json({
                success: false,
                message: "Trainer profile not found",
            });
        }

        return res.status(200).json({
            success: true,
            trainerProfile,
        });

    } catch (error) {
        console.log("Error in getTrainerProfile controller:", error.message);
        return res.status(500).json({
            success: false,
            message: "Internal server error",
        });
    }
};

const getAllTrainers = async (req, res) => {
    try {
        const trainers = await User.find({
            role: "trainer",
        })
            .select("-password")
            .sort({ createdAt: -1 });

        return res.status(200).json({
            success: true,
            count: trainers.length,
            trainers,
        });

    } catch (error) {
        console.log("Error in getAllTrainers controller:", error.message);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch trainers",
        });
    }
};

// Get all courses waiting for admin approval
const getPendingCourses = async (req, res) => {
    try {
        const courses = await Course.find({
            status: "submitted",
        })
            .populate("trainer", "fullName email")
            .populate("trainingRequirement", "title status")
            .sort({ createdAt: -1 });

        return res.status(200).json({
            success: true,
            message: "Pending courses fetched successfully",
            count: courses.length,
            courses,
        });

    } catch (error) {
        console.log("Error in getPendingCourses controller:", error.message);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch pending courses",
        });
    }
};

// Approve or reject a course submitted by a trainer
const updateCourseApproval = async (req, res) => {
    try {
        const { courseId } = req.params;
        const { approvalStatus, rejectionReason } = req.body;

        // Validate course ID
        if (!mongoose.Types.ObjectId.isValid(courseId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid course ID",
            });
        }

        // Validate approval status
        if (!["approved", "rejected"].includes(approvalStatus)) {
            return res.status(400).json({
                success: false,
                message: "Invalid approval status",
            });
        }

        // Rejection reason is mandatory
        if (
            approvalStatus === "rejected" &&
            (!rejectionReason || !rejectionReason.trim())
        ) {
            return res.status(400).json({
                success: false,
                message: "Rejection reason is required",
            });
        }

        // Find course
        const course = await Course.findById(courseId);

        if (!course) {
            return res.status(404).json({
                success: false,
                message: "Course not found",
            });
        }

        // Only submitted courses can be approved or rejected
        if (course.status !== "submitted") {
            return res.status(400).json({
                success: false,
                message: `Cannot review a course with status: ${course.status}`,
            });
        }

        // Update course approval
        course.status = approvalStatus;

        course.rejectionReason =
            approvalStatus === "rejected"
                ? rejectionReason.trim()
                : "";

        await course.save();

        return res.status(200).json({
            success: true,
            message: `Course ${approvalStatus} successfully`,
            data: course,
        });

    } catch (error) {
        console.log("Error in updateCourseApproval:", error.message);

        return res.status(500).json({
            success: false,
            message: "Failed to update course approval",
        });
    }
};

// Publish an approved course
const publishCourse = async (req, res) => {
    try {
        const { courseId } = req.params;

        // Validate course ID
        if (!mongoose.Types.ObjectId.isValid(courseId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid course ID",
            });
        }

        // Find course
        const course = await Course.findById(courseId);

        if (!course) {
            return res.status(404).json({
                success: false,
                message: "Course not found",
            });
        }

        // Only approved courses can be published
        if (course.status !== "approved") {
            return res.status(400).json({
                success: false,
                message: `Cannot publish a course with status: ${course.status}`,
            });
        }

        // Publish course
        course.status = "published";

        await course.save();

        return res.status(200).json({
            success: true,
            message: "Course published successfully",
            data: course,
        });

    } catch (error) {
        console.log("Error in publishCourse:", error.message);

        return res.status(500).json({
            success: false,
            message: "Failed to publish course",
        });
    }
};

// Get all trainee pending enrollment requests
const getPendingEnrollments = async (req, res) => {
    try {
        const enrollments = await Enrollment.find({
            status: "pending",
        })
            .populate("course", "title description level duration")
            .populate("trainee", "fullName email")
            .sort({ createdAt: -1 });

        return res.status(200).json({
            success: true,
            message: "Pending enrollment requests fetched successfully",
            count: enrollments.length,
            enrollments,
        });

    } catch (error) {
        console.log("Error in getPendingEnrollments:", error.message);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch pending enrollment requests",
        });
    }
};

// Update the status of a trainee's enrollment request (approve or reject)
const updateEnrollmentStatus = async (req, res) => {
    try {
        const { enrollmentId } = req.params;
        const { status } = req.body;

        // Validate enrollment ID
        if (!mongoose.Types.ObjectId.isValid(enrollmentId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid enrollment ID",
            });
        }

        // Validate status
        if (!["enrolled", "rejected"].includes(status)) {
            return res.status(400).json({
                success: false,
                message: "Status must be enrolled or rejected",
            });
        }

        // Find enrollment
        const enrollment = await Enrollment.findById(enrollmentId);

        if (!enrollment) {
            return res.status(404).json({
                success: false,
                message: "Enrollment not found",
            });
        }

        // Only pending requests can be updated
        if (enrollment.status !== "pending") {
            return res.status(400).json({
                success: false,
                message: "Only pending enrollment requests can be updated",
            });
        }

        await transitionEnrollment({
            enrollment,
            toStatus: status,
            actorId: req.user._id,
            reason: status === "rejected"
                ? "Rejected by admin"
                : "Approved by admin",
        });

        return res.status(200).json({
            success: true,
            message: `Enrollment ${status === "enrolled" ? "approved" : "rejected"} successfully`,
            data: enrollment,
        });

    } catch (error) {
        console.log("Error in updateEnrollmentStatus:", error.message);

        return res.status(500).json({
            success: false,
            message: "Failed to update enrollment status",
        });
    }
};

module.exports = {
    getPendingTrainers,
    updateTrainerApproval,
    getTrainerProfile,
    getAllTrainers,
    getPendingCourses,
    updateCourseApproval,
    publishCourse,
    getPendingEnrollments,
    updateEnrollmentStatus,
};