const mongoose = require("mongoose");

const Certificate = require("../models/certificate.model.js");
const Course = require("../models/course.model.js");
const Progress = require("../models/progress.model.js");
const Enrollment = require("../models/enrollment.model.js");
const User = require("../models/user.model.js");
const { calculateCourseCompletion } = require("../services/courseCompletion.service.js");
const { notifyBestEffort } = require("../services/notification.service.js");

const {
    generateCertificateId,
    generateCertificatePDF,
} = require("../services/certificate.service.js");

// Generate certificate for a completed course
const generateCertificate = async (req, res) => {
    try {
        const { courseId } = req.params;
        const traineeId = req.user._id;

        // Validate course ID
        if (!mongoose.Types.ObjectId.isValid(courseId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid course ID",
            });
        }

        // Check whether course exists
        const course = await Course.findById(courseId)
            .select("title status");

        if (!course) {
            return res.status(404).json({
                success: false,
                message: "Course not found",
            });
        }

        const completion = await calculateCourseCompletion(courseId, traineeId);

        if (!completion.isComplete) {
            return res.status(403).json({
                success: false,
                message: "Course completion requirements are not satisfied",
            });
        }

        // Check trainee enrollment after authoritative recalculation
        const enrollment = await Enrollment.findOne({
            course: courseId,
            trainee: traineeId,
            status: "completed",
        });

        if (!enrollment) {
            return res.status(403).json({
                success: false,
                message: "You must complete the course before receiving a certificate",
            });
        }

        // Check course progress
        const progress = await Progress.findOne({
            course: courseId,
            trainee: traineeId,
        });

        if (
            !progress ||
            progress.completionPercentage !== 100 ||
            !progress.completedAt
        ) {
            return res.status(403).json({
                success: false,
                message: "Course completion requirements are not satisfied",
            });
        }

        // Prevent duplicate certificates
        const existingCertificate = await Certificate.findOne({
            course: courseId,
            trainee: traineeId,
        });

        if (existingCertificate) {
            return res.status(409).json({
                success: false,
                message: "Certificate has already been generated",
                data: existingCertificate,
            });
        }

        // Fetch trainee details
        const trainee = await User.findById(traineeId)
            .select("fullName");

        if (!trainee) {
            return res.status(404).json({
                success: false,
                message: "Trainee not found",
            });
        }

        // Generate certificate ID
        const certificateId = generateCertificateId();
        const issuedAt = new Date();

        // Generate PDF and upload to Cloudinary
        const { certificateUrl, publicId } = await generateCertificatePDF({
            traineeName: trainee.fullName,
            courseName: course.title,
            certificateId,
            issuedAt,
        });

        // Save certificate details
        const certificate = await Certificate.create({
            course: courseId,
            trainee: traineeId,
            certificateId,
            certificateUrl,
            publicId,
            issuedAt,
        });

        await notifyBestEffort([traineeId], {
            title: "Certificate issued",
            message: `Your certificate for \"${course.title}\" has been issued.`,
            type: "certificate",
            relatedId: certificate._id,
            event: "certificate-issued",
        });

        return res.status(201).json({
            success: true,
            message: "Certificate generated successfully",
            data: certificate,
        });

    } catch (error) {
        console.error("Generate certificate error:", error);

        if (error.code === 11000) {
            return res.status(409).json({
                success: false,
                message: "Certificate already exists for this course",
            });
        }

        return res.status(500).json({
            success: false,
            message: "Failed to generate certificate",
        });
    }
};

// Get all certificates of the logged-in trainee
const getMyCertificates = async (req, res) => {
    try {
        const certificates = await Certificate.find({
            trainee: req.user._id,
        })
            .populate("course", "title description")
            .sort({ issuedAt: -1 });

        return res.status(200).json({
            success: true,
            message: "Certificates fetched successfully",
            count: certificates.length,
            data: certificates,
        });

    } catch (error) {
        console.error("Get certificates error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch certificates",
        });
    }
};

// Public certificate verification
const verifyCertificate = async (req, res) => {
    try {
        const { certificateId } = req.params;

        if (!certificateId || !certificateId.trim()) {
            return res.status(400).json({
                success: false,
                message: "Certificate ID is required",
            });
        }

        const certificate = await Certificate.findOne({
            certificateId: certificateId.trim(),
        })
            .populate("course", "title")
            .populate("trainee", "fullName");

        if (!certificate) {
            return res.status(404).json({
                success: false,
                message: "Certificate not found. Invalid certificate ID",
                data: {
                    isValid: false,
                },
            });
        }

        const isValid = certificate.status === "issued";

        return res.status(200).json({
            success: true,
            message: isValid
                ? "Certificate is valid"
                : "This certificate has been revoked",
            data: {
                isValid,
                certificateId: certificate.certificateId,
                traineeName: certificate.trainee?.fullName,
                courseName: certificate.course?.title,
                issuedAt: certificate.issuedAt,
                status: certificate.status,
            },
        });

    } catch (error) {
        console.error("Verify certificate error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to verify certificate",
        });
    }
};

module.exports = {
    generateCertificate,
    getMyCertificates,
    verifyCertificate,
};
