const mongoose = require("mongoose");

const Certificate = require("../models/certificate.model.js");
const Feedback = require("../models/feedback.model.js");

const parseDate = (value) => {
    if (value === undefined) return null;
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
};

const pagination = (query) => ({
    page: Number(query.page || 1),
    limit: Number(query.limit || 20),
});

const getAdminCertificates = async (req, res) => {
    try {
        const { page, limit } = pagination(req.query);
        const filter = {};
        for (const field of ["course", "trainee", "status"]) {
            if (req.query[field]) filter[field] = req.query[field];
        }
        const from = parseDate(req.query.from);
        const to = parseDate(req.query.to);
        if (req.query.from && !from || req.query.to && !to) {
            return res.status(400).json({ success: false, message: "Invalid certificate date range" });
        }
        if (from || to) filter.issuedAt = {};
        if (from) filter.issuedAt.$gte = from;
        if (to) filter.issuedAt.$lte = to;

        const [certificates, count] = await Promise.all([
            Certificate.find(filter)
                .select("-certificateUrl -publicId")
                .populate("course", "title")
                .populate("trainee", "fullName role")
                .populate("revokedBy", "fullName role")
                .sort({ issuedAt: -1 })
                .skip((page - 1) * limit)
                .limit(limit),
            Certificate.countDocuments(filter),
        ]);

        return res.status(200).json({
            success: true,
            message: "Certificates fetched successfully",
            count,
            page,
            limit,
            totalPages: Math.ceil(count / limit),
            data: certificates,
        });
    } catch (error) {
        console.error("Get admin certificates error:", error);
        return res.status(500).json({ success: false, message: "Failed to fetch certificates" });
    }
};

const revokeCertificate = async (req, res) => {
    try {
        const { id } = req.params;
        const reason = typeof req.body.reason === "string" ? req.body.reason.trim() : "";
        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({ success: false, message: "Invalid certificate ID" });
        }
        if (!reason || reason.length > 1000) {
            return res.status(400).json({ success: false, message: "A revocation reason of 1 to 1000 characters is required" });
        }

        const certificate = await Certificate.findOneAndUpdate(
            { _id: id, status: "issued" },
            {
                $set: {
                    status: "revoked",
                    revokedBy: req.user._id,
                    revokeReason: reason,
                },
                $currentDate: { revokedAt: true },
            },
            { returnDocument: "after" }
        ).select("-certificateUrl -publicId");

        if (!certificate) {
            return res.status(409).json({ success: false, message: "Certificate is already revoked or unavailable" });
        }

        return res.status(200).json({
            success: true,
            message: "Certificate revoked successfully",
            data: certificate,
        });
    } catch (error) {
        console.error("Revoke certificate error:", error);
        return res.status(500).json({ success: false, message: "Failed to revoke certificate" });
    }
};

const getAdminFeedback = async (req, res) => {
    try {
        const { page, limit } = pagination(req.query);
        const filter = {};
        for (const field of ["course", "trainer", "status"]) {
            if (req.query[field]) filter[field] = req.query[field];
        }
        if (req.query.rating) {
            const rating = Number(req.query.rating);
            filter.courseRating = rating;
        }
        const from = parseDate(req.query.from);
        const to = parseDate(req.query.to);
        if (req.query.from && !from || req.query.to && !to) {
            return res.status(400).json({ success: false, message: "Invalid feedback date range" });
        }
        if (from || to) filter.createdAt = {};
        if (from) filter.createdAt.$gte = from;
        if (to) filter.createdAt.$lte = to;

        const [feedback, count] = await Promise.all([
            Feedback.find(filter)
                .select("course trainee trainer courseRating trainerRating comment status createdAt updatedAt")
                .populate("course", "title")
                .populate("trainer", "fullName role")
                .populate("trainee", "fullName role")
                .sort({ createdAt: -1 })
                .skip((page - 1) * limit)
                .limit(limit),
            Feedback.countDocuments(filter),
        ]);

        return res.status(200).json({
            success: true,
            message: "Feedback fetched successfully",
            count,
            page,
            limit,
            totalPages: Math.ceil(count / limit),
            data: feedback,
        });
    } catch (error) {
        console.error("Get admin feedback error:", error);
        return res.status(500).json({ success: false, message: "Failed to fetch feedback" });
    }
};

module.exports = {
    getAdminCertificates,
    revokeCertificate,
    getAdminFeedback,
};
