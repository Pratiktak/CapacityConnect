const mongoose = require("mongoose");

const Announcement = require("../models/announcement.model.js");
const User = require("../models/user.model.js");
const Notification = require("../models/notification.model.js");

const parsePagination = (query) => ({
    page: Number(query.page || 1),
    limit: Number(query.limit || 20),
});

const validPagination = ({ page, limit }) =>
    Number.isSafeInteger(page) && page > 0 &&
    Number.isSafeInteger(limit) && limit > 0 && limit <= 100;

const parseFutureExpiry = (value) => {
    if (value === undefined || value === null) return null;
    const date = new Date(value);
    if (Number.isNaN(date.getTime()) || date <= new Date()) return null;
    return date;
};

// Create announcement (Admin only)
const createAnnouncement = async (req, res) => {
    try {
        const {
            title,
            message,
            targetAudience = "all",
            expiresAt,
        } = req.body;

        if (
            !title ||
            typeof title !== "string" ||
            !title.trim() ||
            !message ||
            typeof message !== "string" ||
            !message.trim()
        ) {
            return res.status(400).json({
                success: false,
                message: "Title and message are required",
            });
        }

        if (!["all", "trainer", "trainee"].includes(targetAudience)) {
            return res.status(400).json({
                success: false,
                message: "Invalid target audience",
            });
        }

        if (expiresAt !== undefined && expiresAt !== null) {
            if (!parseFutureExpiry(expiresAt)) {
                return res.status(400).json({
                    success: false,
                    message: "Expiry date must be a valid future date",
                });
            }
        }

        const announcement = await Announcement.create({
            title: title.trim(),
            message: message.trim(),
            createdBy: req.user._id,
            targetAudience,
            expiresAt: parseFutureExpiry(expiresAt),
            status: "draft",
        });

        return res.status(201).json({
            success: true,
            message: "Announcement created successfully",
            data: announcement,
        });

    } catch (error) {
        console.error("Create announcement error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to create announcement",
        });
    }
};

// Admin list of announcements, including all lifecycle states.
const getAdminAnnouncements = async (req, res) => {
    try {
        const pageData = parsePagination(req.query);
        if (!validPagination(pageData)) {
            return res.status(400).json({ success: false, message: "Invalid pagination parameters" });
        }
        const filter = {};
        if (req.query.status) filter.status = req.query.status;
        if (req.query.targetAudience) filter.targetAudience = req.query.targetAudience;
        if (req.query.search) {
            const escaped = req.query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
            filter.$or = [
                { title: new RegExp(escaped, "i") },
                { message: new RegExp(escaped, "i") },
            ];
        }
        const [data, count] = await Promise.all([
            Announcement.find(filter)
                .populate("createdBy", "fullName role")
                .sort({ createdAt: -1 })
                .skip((pageData.page - 1) * pageData.limit)
                .limit(pageData.limit),
            Announcement.countDocuments(filter),
        ]);
        return res.status(200).json({
            success: true,
            message: "Announcements fetched successfully",
            count,
            page: pageData.page,
            limit: pageData.limit,
            totalPages: Math.ceil(count / pageData.limit),
            data,
        });
    } catch (error) {
        console.error("Get admin announcements error:", error);
        return res.status(500).json({ success: false, message: "Failed to fetch announcements" });
    }
};

const getAnnouncementById = async (req, res) => {
    try {
        const { announcementId } = req.params;
        if (!mongoose.Types.ObjectId.isValid(announcementId)) {
            return res.status(400).json({ success: false, message: "Invalid announcement ID" });
        }
        const filter = { _id: announcementId };
        if (req.user.role !== "admin") {
            filter.status = "published";
            filter.targetAudience = { $in: ["all", req.user.role] };
            filter.$or = [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }];
        }
        const announcement = await Announcement.findOne(filter).populate("createdBy", "fullName");
        if (!announcement) {
            return res.status(404).json({ success: false, message: "Announcement not found" });
        }
        return res.status(200).json({
            success: true,
            message: "Announcement fetched successfully",
            data: announcement,
        });
    } catch (error) {
        console.error("Get announcement by ID error:", error);
        return res.status(500).json({ success: false, message: "Failed to fetch announcement" });
    }
};

const updateAnnouncement = async (req, res) => {
    try {
        const { announcementId } = req.params;
        if (!mongoose.Types.ObjectId.isValid(announcementId)) {
            return res.status(400).json({ success: false, message: "Invalid announcement ID" });
        }
        const announcement = await Announcement.findById(announcementId);
        if (!announcement) return res.status(404).json({ success: false, message: "Announcement not found" });
        if (announcement.status !== "draft") {
            return res.status(409).json({ success: false, message: "Only draft announcements can be edited" });
        }

        const editable = ["title", "message", "targetAudience", "expiresAt"];
        const update = {};
        for (const field of editable) {
            if (Object.prototype.hasOwnProperty.call(req.body, field)) update[field] = req.body[field];
        }
        if (Object.prototype.hasOwnProperty.call(update, "title")) {
            if (typeof update.title !== "string" || !update.title.trim()) {
                return res.status(400).json({ success: false, message: "Title is required" });
            }
            update.title = update.title.trim();
        }
        if (Object.prototype.hasOwnProperty.call(update, "message")) {
            if (typeof update.message !== "string" || !update.message.trim()) {
                return res.status(400).json({ success: false, message: "Message is required" });
            }
            update.message = update.message.trim();
        }
        if (update.targetAudience !== undefined && !["all", "trainer", "trainee"].includes(update.targetAudience)) {
            return res.status(400).json({ success: false, message: "Invalid target audience" });
        }
        if (Object.prototype.hasOwnProperty.call(update, "expiresAt")) {
            if (update.expiresAt !== null && !parseFutureExpiry(update.expiresAt)) {
                return res.status(400).json({ success: false, message: "Expiry date must be a valid future date or null" });
            }
            update.expiresAt = parseFutureExpiry(update.expiresAt);
        }
        Object.assign(announcement, update);
        await announcement.save();
        return res.status(200).json({ success: true, message: "Announcement updated successfully", data: announcement });
    } catch (error) {
        console.error("Update announcement error:", error);
        return res.status(500).json({ success: false, message: "Failed to update announcement" });
    }
};

// Publish announcement and notify target users
const publishAnnouncement = async (req, res) => {
    const { announcementId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(announcementId)) {
        return res.status(400).json({
            success: false,
            message: "Invalid announcement ID",
        });
    }

    const session = await mongoose.startSession();

    try {
        let publishedAnnouncement;
        let notifiedUsers = 0;

        await session.withTransaction(async () => {
            const announcement = await Announcement.findById(
                announcementId
            ).session(session);

            if (!announcement) {
                const error = new Error("Announcement not found");
                error.statusCode = 404;
                throw error;
            }

            if (announcement.status !== "draft") {
                const error = new Error(
                    "Only draft announcements can be published"
                );
                error.statusCode = 400;
                throw error;
            }

            if (
                announcement.expiresAt &&
                announcement.expiresAt <= new Date()
            ) {
                const error = new Error(
                    "Cannot publish an expired announcement"
                );
                error.statusCode = 400;
                throw error;
            }

            const userFilter = {
                accountStatus: "active",
            };

            if (announcement.targetAudience !== "all") {
                userFilter.role = announcement.targetAudience;
            }

            const users = await User.find(userFilter)
                .select("_id")
                .session(session);

            // Update only if the announcement is still a draft
            const updatedAnnouncement =
                await Announcement.findOneAndUpdate(
                    {
                        _id: announcementId,
                        status: "draft",
                    },
                    {
                        $set: {
                            status: "published",
                            publishedAt: new Date(),
                        },
                    },
                    {
                        returnDocument: "after",
                        session,
                    }
                );

            if (!updatedAnnouncement) {
                const error = new Error(
                    "Announcement has already been published"
                );
                error.statusCode = 409;
                throw error;
            }

            if (users.length > 0) {
                const notifications = users.map((user) => ({
                    recipient: user._id,
                    title: announcement.title,
                    message: announcement.message,
                    type: "announcement",
                    relatedId: announcement._id,
                }));

                await Notification.insertMany(notifications, {
                    session,
                });
            }

            publishedAnnouncement = updatedAnnouncement;
            notifiedUsers = users.length;
        });

        return res.status(200).json({
            success: true,
            message: "Announcement published successfully",
            notifiedUsers,
            data: publishedAnnouncement,
        });

    } catch (error) {
        console.error("Publish announcement error:", error);

        return res.status(error.statusCode || 500).json({
            success: false,
            message: error.statusCode
                ? error.message
                : "Failed to publish announcement",
        });

    } finally {
        await session.endSession();
    }
};

// Archive an announcement (Admin only)
const archiveAnnouncement = async (req, res) => {
    try {
        const { announcementId } = req.params;

        if (!mongoose.Types.ObjectId.isValid(announcementId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid announcement ID",
            });
        }

        const announcement = await Announcement.findById(announcementId);

        if (!announcement) {
            return res.status(404).json({
                success: false,
                message: "Announcement not found",
            });
        }

        if (announcement.status !== "published") {
            return res.status(400).json({
                success: false,
                message: "Only published announcements can be archived",
            });
        }

        announcement.status = "archived";
        await announcement.save();

        return res.status(200).json({
            success: true,
            message: "Announcement archived successfully",
            data: announcement,
        });

    } catch (error) {
        console.error("Archive announcement error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to archive announcement",
        });
    }
};

// Get announcements for the logged-in user
const getAnnouncements = async (req, res) => {
    try {
        const announcements = await Announcement.find({
            status: "published",
            targetAudience: {
                $in: ["all", req.user.role],
            },
            $or: [
                { expiresAt: null },
                { expiresAt: { $gt: new Date() } },
            ],
        })
            .populate("createdBy", "fullName")
            .sort({ publishedAt: -1 });

        return res.status(200).json({
            success: true,
            message: "Announcements fetched successfully",
            count: announcements.length,
            data: announcements,
        });

    } catch (error) {
        console.error("Get announcements error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch announcements",
        });
    }
};

module.exports = {
    createAnnouncement,
    publishAnnouncement,
    archiveAnnouncement,
    getAnnouncements,
    getAdminAnnouncements,
    getAnnouncementById,
    updateAnnouncement,
};
