const Announcement = require("../models/announcement.model.js");
const Achievement = require("../models/achievement.model.js");
const Course = require("../models/course.model.js");
const Certificate = require("../models/certificate.model.js");
const User = require("../models/user.model.js");

const publicHome = async (req, res) => {
    try {
        const now = new Date();
        const [announcements, courses, achievements, publishedCourses, trainees, issuedCertificates] = await Promise.all([
            Announcement.find({ status: "published", targetAudience: "all", $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }] })
                .select("title message publishedAt expiresAt").sort({ publishedAt: -1 }).limit(10).lean(),
            Course.find({ status: "published" }).select("_id title description level trainer")
                .populate("trainer", "fullName").sort({ createdAt: -1 }).limit(10).lean(),
            Achievement.find({ status: "published" }).select("_id title description imageUrl createdAt")
                .sort({ createdAt: -1 }).limit(10).lean(),
            Course.countDocuments({ status: "published" }),
            User.countDocuments({ role: "trainee", accountStatus: "active" }),
            Certificate.countDocuments({ $or: [{ status: { $exists: false } }, { status: { $ne: "revoked" } }] }),
        ]);

        return res.status(200).json({
            success: true,
            message: "Public home data fetched successfully",
            data: {
                announcements: announcements.map(({ title, message, publishedAt, expiresAt }) => ({ title, message, publishedAt, expiresAt })),
                courses: courses.map((course) => ({ _id: course._id, title: course.title, description: course.description, level: course.level, trainerName: course.trainer?.fullName || null })),
                achievements: achievements.map(({ _id, title, description, imageUrl, createdAt }) => ({ _id, title, description, imageUrl, createdAt })),
                counts: { publishedCourses, trainees, issuedCertificates },
            },
        });
    } catch (error) {
        console.error("Public home error:", error);
        return res.status(500).json({ success: false, message: "Failed to fetch public home data" });
    }
};

module.exports = { publicHome };
