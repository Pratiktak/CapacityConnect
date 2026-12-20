const mongoose = require("mongoose");
const Achievement = require("../models/achievement.model.js");
const { isSafePublicImageUrl } = require("../utils/publicImageUrl.js");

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
        return res.status(201).json({ success: true, message: "Achievement created successfully", data: achievement });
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
            Achievement.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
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
        const achievement = await Achievement.findByIdAndUpdate(achievementId, { $set: update }, { new: true, runValidators: true });
        if (!achievement) return res.status(404).json({ success: false, message: "Achievement not found" });
        return res.status(200).json({ success: true, message: "Achievement updated successfully", data: achievement });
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
        return res.status(200).json({ success: true, message: "Achievement archived successfully", data: achievement });
    } catch (error) {
        console.error("Archive achievement error:", error);
        return res.status(500).json({ success: false, message: "Failed to archive achievement" });
    }
};

module.exports = { getAchievements, getAchievementById, createAchievement, getAdminAchievements, updateAchievement, archiveAchievement };
