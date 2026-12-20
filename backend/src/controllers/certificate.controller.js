const mongoose = require("mongoose");

const Certificate = require("../models/certificate.model.js");
const Course = require("../models/course.model.js");
const Progress = require("../models/progress.model.js");
const Enrollment = require("../models/enrollment.model.js");
const User = require("../models/user.model.js");
const { getAuthenticatedDocumentUrl } = require("../utils/uploadToCloudinary.js");
const { calculateCourseCompletion } = require("../services/courseCompletion.service.js");
const { notifyBestEffort } = require("../services/notification.service.js");
const { isCloudinaryUploadError } = require("../utils/uploadToCloudinary.js");
const { summarizeCloudinaryError } = require("../utils/cloudinaryErrorSummary.js");

const {
    generateCertificateId,
    generateCertificatePDF,
} = require("../services/certificate.service.js");

const publicCertificate = (certificate) => {
    const data = certificate.toObject ? certificate.toObject() : { ...certificate };
    delete data.certificateUrl;
    delete data.publicId;
    return data;
};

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

        // A certificate record is permanent. This check includes revoked
        // records and prevents re-issuance before any completion recalculation
        // or Cloudinary upload can occur.
        const existingCertificate = await Certificate.findOne({
            course: courseId,
            trainee: traineeId,
        });
        if (existingCertificate) {
            return res.status(409).json({
                success: false,
                message: "Certificate has already been generated",
                data: publicCertificate(existingCertificate),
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
            storageType: "authenticated",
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
            data: publicCertificate(certificate),
        });

    } catch (error) {
        if (isCloudinaryUploadError(error)) {
            console.error(summarizeCloudinaryError(error, "certificate-upload"));
            return res.status(error.statusCode || 502).json({
                success: false,
                message: "Certificate file upload failed",
            });
        }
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
            .select("-certificateUrl -publicId")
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

// Download a certificate only after ownership/role and revocation checks.
const downloadCertificate = async (req, res) => {
    try {
        const { id } = req.params;
        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({ success: false, message: "Invalid certificate ID" });
        }

        const certificate = await Certificate.findById(id).select("-__v");
        if (!certificate) {
            return res.status(404).json({ success: false, message: "Certificate not found" });
        }

        const isAdmin = req.user.role === "admin";
        const isOwner = certificate.trainee.toString() === req.user._id.toString();
        if (!isAdmin && !isOwner) {
            return res.status(403).json({ success: false, message: "You are not authorized to download this certificate" });
        }
        if (certificate.status === "revoked" && !isAdmin) {
            return res.status(403).json({ success: false, message: "Revoked certificates cannot be downloaded by their owner" });
        }

        const url = certificate.storageType === "authenticated" && certificate.publicId
            ? getAuthenticatedDocumentUrl({
                publicId: certificate.publicId,
                originalName: `${certificate.certificateId}.pdf`,
                resourceType: "raw",
            })
            : certificate.certificateUrl;

        if (!url) {
            return res.status(404).json({ success: false, message: "Certificate file is unavailable" });
        }

        return res.status(200).json({
            success: true,
            message: "Certificate download URL generated successfully",
            data: { url, expiresInSeconds: certificate.storageType === "authenticated" ? 300 : null },
        });
    } catch (error) {
        console.error("Download certificate error:", error);
        return res.status(500).json({ success: false, message: "Failed to generate certificate download URL" });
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

        const data = {
            isValid,
            certificateId: certificate.certificateId,
            traineeName: certificate.trainee?.fullName,
            courseName: certificate.course?.title,
            issuedAt: certificate.issuedAt,
            status: certificate.status,
        };
        if (!isValid) {
            data.revokeReason = certificate.revokeReason;
            data.revokedAt = certificate.revokedAt;
        }

        return res.status(200).json({
            success: true,
            message: isValid
                ? "Certificate is valid"
                : "This certificate has been revoked",
            data,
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
    downloadCertificate,
    verifyCertificate,
};
