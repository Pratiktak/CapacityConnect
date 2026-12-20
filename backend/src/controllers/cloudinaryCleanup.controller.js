const CloudinaryCleanupTask = require("../models/cloudinaryCleanupTask.model.js");
const { retryCleanupTask } = require("../services/cloudinaryCleanup.service.js");
const { parsePagination } = require("./masterData.controller.js");

const getCleanupTasks = async (req, res) => {
    const status = req.query.status;
    const pagination = parsePagination(req.query);
    const page = pagination.page;
    const limit = pagination.limit;
    const filter = {};

    if (status) {
        filter.status = status;
    }

    const [tasks, count] = await Promise.all([
        CloudinaryCleanupTask.find(filter)
            .select("publicId resourceType reason status attemptCount nextRetryAt createdAt updatedAt")
            .sort({ createdAt: -1 })
            .skip((page - 1) * limit)
            .limit(limit),
        CloudinaryCleanupTask.countDocuments(filter),
    ]);

    return res.status(200).json({
        success: true,
        message: "Cloudinary cleanup tasks fetched successfully",
        count,
        page,
        limit,
        totalPages: Math.ceil(count / limit),
        data: tasks,
    });
};

const retryCleanupTaskController = async (req, res) => {
    try {
        const task = await retryCleanupTask(req.params.taskId);
        return res.status(200).json({
            success: true,
            message: "Cloudinary cleanup task queued for retry",
            data: {
                _id: task._id,
                publicId: task.publicId,
                resourceType: task.resourceType,
                reason: task.reason,
                status: task.status,
                attemptCount: task.attemptCount,
                nextRetryAt: task.nextRetryAt,
            },
        });
    } catch (error) {
        if (error.statusCode) {
            return res.status(error.statusCode).json({
                success: false,
                message: error.message,
            });
        }
        console.error("Cloudinary cleanup retry failed");
        return res.status(500).json({
            success: false,
            message: "Failed to queue cleanup retry",
        });
    }
};

module.exports = {
    getCleanupTasks,
    retryCleanupTaskController,
};
