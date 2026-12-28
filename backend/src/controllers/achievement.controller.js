const mongoose = require("mongoose");
const Achievement = require("../models/achievement.model.js");
const { isSafePublicImageUrl } = require("../utils/publicImageUrl.js");
const { generateAuthenticatedPublicId, uploadPublicImage, isCloudinaryUploadError } = require("../utils/uploadToCloudinary.js");
const {
    createCleanupTask,
    completeCleanupTask,
    armCleanupTask,
    processOneCleanupTask,
    markCloudinaryUploaded,
    markProfileSaveInProgress,
} = require("../services/cloudinaryCleanup.service.js");

const achievementImageFolder = "capacity-connect/achievements";
const achievementUploadCompensationReason = "achievement_image_upload_compensation";
const achievementImageReplacementReason = "achievement_image_replacement";
const achievementImageRemovalReason = "achievement_image_removal";
const achievementDeletionReason = "achievement_deletion";
const achievementImageUrlReplacementReason = "achievement_image_url_replacement";

const parsePagination = (query) => ({
    page: Number(query.page || 1),
    limit: Number(query.limit || 20),
});

const validPagination = ({ page, limit }) => Number.isSafeInteger(page) && page > 0 &&
    Number.isSafeInteger(limit) && limit > 0 && limit <= 100;

const publicAchievement = (achievement) => ({
    _id: achievement._id,
    title: achievement.title,
    description: achievement.description,
    imageUrl: achievement.imageUrl,
    createdAt: achievement.createdAt,
});

const adminAchievement = (achievement) => ({
    _id: achievement._id,
    title: achievement.title,
    description: achievement.description,
    imageUrl: achievement.imageUrl,
    status: achievement.status,
    createdBy: achievement.createdBy,
    createdAt: achievement.createdAt,
    updatedAt: achievement.updatedAt,
});

const queueAchievementCleanup = async ({ achievement, reason, armed = true }) => {
    if (!achievement?.publicId) return null;
    try {
        const task = await createCleanupTask({
            publicId: achievement.publicId,
            resourceType: "image",
            reason,
            armed: false,
        });
        if (armed) await armCleanupTask(task._id);
        return task;
    } catch (error) {
        console.error("Achievement image cleanup task creation failed:", error.message);
        return null;
    }
};

const getAchievements = async (req, res) => {
    try {
        const { page, limit } = parsePagination(req.query);
        if (!validPagination({ page, limit })) return res.status(400).json({ success: false, message: "Invalid pagination parameters" });
        const filter = { status: "published" };
        const data = await Achievement.find(filter)
            .select("_id title description imageUrl createdAt")
            .sort({ createdAt: -1 })
            .skip((page - 1) * limit)
            .limit(limit);
        const count = await Achievement.countDocuments(filter);
        return res.status(200).json({ success: true, message: "Achievements fetched successfully", count, page, limit, totalPages: Math.ceil(count / limit), data });
    } catch (error) {
        console.error("Get public achievements error:", error);
        return res.status(500).json({ success: false, message: "Failed to fetch achievements" });
    }
};

const getAchievementById = async (req, res) => {
    try {
        const { achievementId } = req.params;
        if (!mongoose.Types.ObjectId.isValid(achievementId)) return res.status(400).json({ success: false, message: "Invalid achievement ID" });
        const achievement = await Achievement.findOne({ _id: achievementId, status: "published" }).select("_id title description imageUrl createdAt");
        if (!achievement) return res.status(404).json({ success: false, message: "Achievement not found" });
        return res.status(200).json({ success: true, message: "Achievement fetched successfully", data: publicAchievement(achievement) });
    } catch (error) {
        console.error("Get achievement error:", error);
        return res.status(500).json({ success: false, message: "Failed to fetch achievement" });
    }
};

const createAchievement = async (req, res) => {
    try {
        if (req.body.imageUrl !== undefined && req.body.imageUrl !== null && !isSafePublicImageUrl(req.body.imageUrl)) {
            return res.status(400).json({ success: false, message: "imageUrl must be a safe http or https URL without credentials" });
        }
        const achievement = await Achievement.create({
            title: req.body.title.trim(),
            description: req.body.description.trim(),
            imageUrl: req.body.imageUrl || null,
            status: req.body.status || "draft",
            createdBy: req.user._id,
        });
        return res.status(201).json({ success: true, message: "Achievement created successfully", data: adminAchievement(achievement) });
    } catch (error) {
        console.error("Create achievement error:", error);
        return res.status(500).json({ success: false, message: "Failed to create achievement" });
    }
};

const getAdminAchievements = async (req, res) => {
    try {
        const { page, limit } = parsePagination(req.query);
        if (!validPagination({ page, limit })) return res.status(400).json({ success: false, message: "Invalid pagination parameters" });
        const filter = {};
        if (req.query.status) filter.status = req.query.status;
        if (req.query.search) {
            const escaped = req.query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
            filter.$or = [{ title: new RegExp(escaped, "i") }, { description: new RegExp(escaped, "i") }];
        }
        const [data, count] = await Promise.all([
            Achievement.find(filter).select("-publicId").sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
            Achievement.countDocuments(filter),
        ]);
        return res.status(200).json({ success: true, message: "Achievements fetched successfully", count, page, limit, totalPages: Math.ceil(count / limit), data });
    } catch (error) {
        console.error("Get admin achievements error:", error);
        return res.status(500).json({ success: false, message: "Failed to fetch achievements" });
    }
};

const updateAchievement = async (req, res) => {
    try {
        const { achievementId } = req.params;
        if (!mongoose.Types.ObjectId.isValid(achievementId)) return res.status(400).json({ success: false, message: "Invalid achievement ID" });
        const update = {};
        for (const field of ["title", "description", "imageUrl", "status"]) {
            if (Object.prototype.hasOwnProperty.call(req.body, field)) update[field] = req.body[field];
        }
        if (update.imageUrl !== undefined && update.imageUrl !== null && !isSafePublicImageUrl(update.imageUrl)) {
            return res.status(400).json({ success: false, message: "imageUrl must be a safe http or https URL without credentials" });
        }
        if (update.title !== undefined) update.title = update.title.trim();
        if (update.description !== undefined) update.description = update.description.trim();
        const previousAchievement = await Achievement.findById(achievementId).select("+publicId imageUrl");
        if (!previousAchievement) return res.status(404).json({ success: false, message: "Achievement not found" });

        const imageUrlChanged = Object.prototype.hasOwnProperty.call(update, "imageUrl") &&
            update.imageUrl !== previousAchievement.imageUrl;
        const updateOperation = { $set: update };
        if (imageUrlChanged) updateOperation.$unset = { publicId: 1 };

        const achievement = await Achievement.findByIdAndUpdate(achievementId, updateOperation, { returnDocument: 'after', runValidators: true });
        if (!achievement) return res.status(404).json({ success: false, message: "Achievement not found" });
        if (imageUrlChanged && previousAchievement.publicId) {
            await queueAchievementCleanup({ achievement: previousAchievement, reason: achievementImageUrlReplacementReason });
        }
        return res.status(200).json({ success: true, message: "Achievement updated successfully", data: adminAchievement(achievement) });
    } catch (error) {
        console.error("Update achievement error:", error);
        return res.status(500).json({ success: false, message: "Failed to update achievement" });
    }
};

const archiveAchievement = async (req, res) => {
    try {
        const { achievementId } = req.params;
        if (!mongoose.Types.ObjectId.isValid(achievementId)) return res.status(400).json({ success: false, message: "Invalid achievement ID" });
        const achievement = await Achievement.findOneAndUpdate({ _id: achievementId, status: { $ne: "archived" } }, { $set: { status: "archived" } }, { returnDocument: "after" });
        if (!achievement) return res.status(404).json({ success: false, message: "Achievement not found or already archived" });
        return res.status(200).json({ success: true, message: "Achievement archived successfully", data: adminAchievement(achievement) });
    } catch (error) {
        console.error("Archive achievement error:", error);
        return res.status(500).json({ success: false, message: "Failed to archive achievement" });
    }
};

const uploadAchievementImage = async (req, res) => {
    if (!req.file) {
        return res.status(400).json({ success: false, message: "An achievement image is required" });
    }

    const newPublicId = generateAuthenticatedPublicId(req.file.originalname);
    let compensationTask = null;
    let cloudinaryUploaded = false;

    try {
        const existingAchievement = await Achievement.findById(req.params.achievementId).select("+publicId imageUrl");
        if (!existingAchievement) return res.status(404).json({ success: false, message: "Achievement not found" });

        compensationTask = await createCleanupTask({
            publicId: newPublicId,
            resourceType: "image",
            reason: achievementUploadCompensationReason,
            armed: false,
        });

        const uploadResult = await uploadPublicImage(
            req.file.buffer,
            req.file.originalname,
            newPublicId,
            achievementImageFolder
        );
        cloudinaryUploaded = true;
        await markCloudinaryUploaded(compensationTask._id);
        await markProfileSaveInProgress(compensationTask._id);

        const updatedAchievement = await Achievement.findByIdAndUpdate(
            req.params.achievementId,
            {
                $set: {
                    imageUrl: uploadResult.secure_url || uploadResult.url,
                    publicId: uploadResult.public_id || newPublicId,
                },
            },
            { returnDocument: 'after', runValidators: true }
        );
        if (!updatedAchievement) throw new Error("Achievement not found");

        await completeCleanupTask(compensationTask._id);
        if (existingAchievement.publicId && existingAchievement.publicId !== updatedAchievement.publicId) {
            await queueAchievementCleanup({ achievement: existingAchievement, reason: achievementImageReplacementReason });
        }

        return res.status(200).json({
            success: true,
            message: "Achievement image uploaded successfully",
            data: { imageUrl: updatedAchievement.imageUrl },
        });
    } catch (error) {
        if (compensationTask && cloudinaryUploaded) {
            await armCleanupTask(compensationTask._id);
            await processOneCleanupTask().catch(() => undefined);
        }
        if (isCloudinaryUploadError(error)) {
            return res.status(error.statusCode || 502).json({ success: false, message: "Achievement image upload failed" });
        }
        console.error("Achievement image upload failed:", error.message);
        return res.status(500).json({ success: false, message: "Failed to upload achievement image" });
    }
};

const removeAchievementImage = async (req, res) => {
    try {
        const previousAchievement = await Achievement.findByIdAndUpdate(
            req.params.achievementId,
            { $set: { imageUrl: null }, $unset: { publicId: 1 } },
            { returnDocument: "before", runValidators: true }
        ).select("+publicId imageUrl");
        if (!previousAchievement) return res.status(404).json({ success: false, message: "Achievement not found" });

        if (previousAchievement.publicId) {
            await queueAchievementCleanup({ achievement: previousAchievement, reason: achievementImageRemovalReason });
        }

        return res.status(200).json({
            success: true,
            message: "Achievement image removed",
            data: { imageUrl: null },
        });
    } catch (error) {
        console.error("Achievement image removal failed:", error.message);
        return res.status(500).json({ success: false, message: "Failed to remove achievement image" });
    }
};

const deleteAchievement = async (req, res) => {
    try {
        const achievement = await Achievement.findByIdAndDelete(req.params.achievementId).select("+publicId imageUrl");
        if (!achievement) return res.status(404).json({ success: false, message: "Achievement not found" });
        if (achievement.publicId) {
            await queueAchievementCleanup({ achievement, reason: achievementDeletionReason });
        }
        return res.status(200).json({ success: true, message: "Achievement deleted successfully" });
    } catch (error) {
        console.error("Achievement deletion failed:", error.message);
        return res.status(500).json({ success: false, message: "Failed to delete achievement" });
    }
};

module.exports = {
    getAchievements,
    getAchievementById,
    createAchievement,
    getAdminAchievements,
    updateAchievement,
    archiveAchievement,
    uploadAchievementImage,
    removeAchievementImage,
    deleteAchievement,
};
