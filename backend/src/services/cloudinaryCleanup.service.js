const crypto = require("node:crypto");
const CloudinaryCleanupTask = require("../models/cloudinaryCleanupTask.model.js");
const TrainerProfile = require("../models/trainerProfile.model.js");
const Achievement = require("../models/achievement.model.js");
const User = require("../models/user.model.js");
const {
    deleteAuthenticatedFile,
    deleteLearningResourceFile,
} = require("../utils/uploadToCloudinary.js");
const { summarizeCloudinaryError } = require("../utils/cloudinaryErrorSummary.js");

const SAFE_ERROR_MAX_LENGTH = 1000;
const GRACE_PERIOD_MS = 5 * 60 * 1000;
let workerTimer = null;
let workerRunning = false;
let workerShuttingDown = false;
let workerRunInProgress = false;

const createCleanupTask = async ({
    publicId,
    resourceType,
    reason,
    trainerId = null,
    documentId = null,
    armed = false,
}) => {
    if (!publicId || !resourceType || !reason) {
        throw new Error("Invalid Cloudinary cleanup task");
    }

    const existing = await CloudinaryCleanupTask.findOne({
        publicId,
        active: true,
    });

    if (existing) {
        if (armed) {
            if (reason === "upload_compensation") {
                const referenced = await TrainerProfile.exists({
                    "documents.publicId": publicId,
                });
                if (referenced) {
                    existing.status = "completed";
                    existing.active = false;
                    existing.armed = false;
                    existing.lifecycle = "completed";
                    existing.processingLockedUntil = null;
                    existing.leaseToken = null;
                    await existing.save();
                    return existing;
                }
            }

            existing.status = "pending";
            existing.active = true;
            existing.armed = true;
            existing.lifecycle = reason === "upload_compensation"
                ? "cleanup_pending"
                : "cleanup_pending";
            existing.nextRetryAt = new Date();
            existing.processingLockedUntil = null;
            existing.leaseToken = null;
            await existing.save();
        }
        return existing;
    }

    try {
        return await CloudinaryCleanupTask.create({
            publicId,
            resourceType,
            reason,
            trainerId,
            documentId,
            status: "pending",
            active: true,
            armed,
            lifecycle: armed ? "cleanup_pending" : "intent_created",
            cleanupEligibleAt: armed
                ? new Date()
                : new Date(Date.now() + GRACE_PERIOD_MS),
            nextRetryAt: armed ? new Date() : new Date(Date.now() + GRACE_PERIOD_MS),
        });
    } catch (error) {
        if (error.code !== 11000) {
            throw error;
        }

        const duplicate = await CloudinaryCleanupTask.findOne({
            publicId,
            active: true,
        });
        if (!duplicate) {
            throw error;
        }

        if (armed) {
            if (reason === "upload_compensation") {
                const referenced = await TrainerProfile.exists({
                    "documents.publicId": publicId,
                });
                if (referenced) {
                    duplicate.status = "completed";
                    duplicate.active = false;
                    duplicate.armed = false;
                    duplicate.lifecycle = "completed";
                    await duplicate.save();
                    return duplicate;
                }
            }
            duplicate.status = "pending";
            duplicate.active = true;
            duplicate.armed = true;
            duplicate.lifecycle = "cleanup_pending";
            duplicate.nextRetryAt = new Date();
            await duplicate.save();
        }
        return duplicate;
    }
};

const updateCleanupIntent = async (taskId, update) => {
    if (!taskId) {
        return null;
    }
    return CloudinaryCleanupTask.findByIdAndUpdate(
        taskId,
        { $set: update },
        { returnDocument: "after" }
    );
};

const markCloudinaryUploaded = async (taskId) => {
    return updateCleanupIntent(taskId, {
        lifecycle: "uploaded",
        uploadedAtCloudinary: new Date(),
        armed: false,
        active: true,
        status: "pending",
        cleanupEligibleAt: new Date(Date.now() + GRACE_PERIOD_MS),
        nextRetryAt: new Date(Date.now() + GRACE_PERIOD_MS),
    });
};

const markProfileSaveInProgress = async (taskId) => {
    return updateCleanupIntent(taskId, {
        lifecycle: "saving",
        armed: false,
        active: true,
        status: "pending",
        cleanupEligibleAt: new Date(Date.now() + GRACE_PERIOD_MS),
        nextRetryAt: new Date(Date.now() + GRACE_PERIOD_MS),
    });
};

const completeCleanupTask = async (taskId, leaseToken = null) => {
    const filter = { _id: taskId };
    if (leaseToken) {
        filter.leaseToken = leaseToken;
        filter.status = "processing";
    }

    return CloudinaryCleanupTask.findOneAndUpdate(
        filter,
        {
            $set: {
                lifecycle: "completed",
                status: "completed",
                active: false,
                armed: false,
                processingLockedUntil: null,
                leaseToken: null,
                lastError: "",
            },
        },
        { returnDocument: "after" }
    );
};

const armCleanupTask = async (taskId) => {
    return updateCleanupIntent(taskId, {
        lifecycle: "cleanup_pending",
        status: "pending",
        active: true,
        armed: true,
        cleanupEligibleAt: new Date(),
        nextRetryAt: new Date(),
        processingLockedUntil: null,
        leaseToken: null,
    });
};

const safeErrorDescription = (error) => {
    const message = error?.message || "Cloudinary cleanup failed";
    return message
        .replace(/(?:api_?key|api_?secret|signature|token)=?[^\s,;]*/gi, "[redacted]")
        .replace(/signed_?url=[^\s,;]*/gi, "[redacted]")
        .replace(/https?:\/\/[^\s,;]*/gi, "[redacted-url]")
        .slice(0, SAFE_ERROR_MAX_LENGTH);
};

const calculateRetryDelaySeconds = (attemptCount) => {
    const completedAttemptCount = Math.max(1, Number(attemptCount) || 1);
    return Math.min(
        3600,
        60 * (2 ** (completedAttemptCount - 1))
    );
};

const staleUnarmedQuery = (now) => ({
    active: true,
    armed: false,
    reason: { $in: ["upload_compensation", "achievement_image_upload_compensation"] },
    lifecycle: {
        $in: ["intent_created", "uploaded", "saving"],
    },
    cleanupEligibleAt: { $lte: now },
});

const isStaleUnarmedEligible = (task, now = new Date()) => {
    if (!task || task.armed || task.active === false) {
        return false;
    }
    if (![
        "upload_compensation",
        "achievement_image_upload_compensation",
    ].includes(task.reason)) {
        return false;
    }
    if (!["intent_created", "uploaded", "saving"].includes(task.lifecycle)) {
        return false;
    }
    return new Date(task.cleanupEligibleAt || 0).getTime() <= now.getTime();
};

const processOneCleanupTask = async ({
    destroyAsset = deleteAuthenticatedFile,
} = {}) => {
    const now = new Date();
    const leaseToken = crypto.randomUUID();

    const armedTaskQuery = {
        active: true,
        armed: true,
        $or: [
            { status: "pending", nextRetryAt: { $lte: now } },
            { status: "failed", nextRetryAt: { $lte: now } },
            {
                status: "processing",
                processingLockedUntil: { $lte: now },
            },
        ],
    };

    const task = await CloudinaryCleanupTask.findOneAndUpdate(
        {
            $or: [
                armedTaskQuery,
                staleUnarmedQuery(now),
            ],
        },
        {
            $set: {
                lifecycle: "processing",
                status: "processing",
                armed: true,
                processingLockedUntil: new Date(Date.now() + 10 * 60 * 1000),
                leaseToken,
            },
            $inc: { attemptCount: 1 },
        },
        {
            returnDocument: "after",
            sort: { nextRetryAt: 1, createdAt: 1 },
        }
    );

    if (!task) {
        return { processed: false };
    }

    try {
        const stillReferenced = await TrainerProfile.exists({
            "documents.publicId": task.publicId,
        });

        const profileImageStillReferenced = [
            "profile_image_upload_compensation",
            "profile_image_replacement",
            "profile_image_removal",
        ].includes(task.reason)
            ? await User.exists({
                profileImagePublicId: task.publicId,
            })
            : false;
        const achievementImageReasons = [
            "achievement_image_upload_compensation",
            "achievement_image_replacement",
            "achievement_image_removal",
            "achievement_deletion",
            "achievement_image_url_replacement",
        ];
        const achievementStillReferenced = achievementImageReasons.includes(task.reason)
            ? await Achievement.exists({ publicId: task.publicId })
            : false;

        if (stillReferenced || profileImageStillReferenced || achievementStillReferenced) {
            if ([
                "upload_compensation",
                "achievement_image_upload_compensation",
            ].includes(task.reason)) {
                await completeCleanupTask(task._id, leaseToken);
                return {
                    processed: true,
                    result: "still-referenced",
                    taskId: task._id,
                };
            }

            await CloudinaryCleanupTask.findOneAndUpdate(
                {
                    _id: task._id,
                    leaseToken,
                    status: "processing",
                },
                {
                    $set: {
                        lifecycle: "cleanup_pending",
                        status: "pending",
                        armed: true,
                        processingLockedUntil: null,
                        leaseToken: null,
                        nextRetryAt: new Date(Date.now() + 60 * 1000),
                    },
                }
            );
            return {
                processed: true,
                result: "still-referenced",
                taskId: task._id,
            };
        }

        const result = [
            "resource_deletion",
            "profile_image_upload_compensation",
            "profile_image_replacement",
            "profile_image_removal",
            "achievement_image_upload_compensation",
            "achievement_image_replacement",
            "achievement_image_removal",
            "achievement_deletion",
            "achievement_image_url_replacement",
        ].includes(task.reason)
            ? await deleteLearningResourceFile({
                publicId: task.publicId,
                resourceType: task.resourceType,
            })
            : await destroyAsset({
            publicId: task.publicId,
            resourceType: task.resourceType,
        });

        if (result?.result === "ok" ||
            result?.result === "not found" ||
            result?.result === "deleted") {
            await completeCleanupTask(task._id, leaseToken);
            return {
                processed: true,
                result: "completed",
                taskId: task._id,
            };
        }

        throw new Error(
            typeof result?.result === "string"
                ? `Cloudinary returned ${result.result}`
                : "Cloudinary deletion was not confirmed"
        );
    } catch (error) {
        const delaySeconds = calculateRetryDelaySeconds(task.attemptCount);
        await CloudinaryCleanupTask.findOneAndUpdate(
            {
                _id: task._id,
                leaseToken,
                status: "processing",
            },
            {
                $set: {
                    lifecycle: "failed",
                    status: "failed",
                    active: true,
                    armed: true,
                    processingLockedUntil: null,
                    leaseToken: null,
                    lastError: summarizeCloudinaryError(error, "cleanup"),
                    nextRetryAt: new Date(Date.now() + delaySeconds * 1000),
                },
            }
        );

        return {
            processed: true,
            result: "failed",
            taskId: task._id,
        };
    }
};

const processCleanupTasks = async ({
    limit = 20,
    destroyAsset = deleteAuthenticatedFile,
} = {}) => {
    const results = [];
    for (let index = 0; index < limit; index += 1) {
        if (workerShuttingDown) {
            break;
        }
        const result = await processOneCleanupTask({ destroyAsset });
        if (!result.processed) {
            break;
        }
        results.push(result);
    }
    return { processed: results.length, results };
};

const startCloudinaryCleanupWorker = ({
    intervalMs = 60 * 1000,
    limit = 20,
} = {}) => {
    if (workerTimer || workerRunning) {
        return workerTimer;
    }

    workerRunning = true;
    workerShuttingDown = false;

    const run = async () => {
        if (workerShuttingDown || workerRunInProgress) {
            return;
        }
        workerRunInProgress = true;
        try {
            await processCleanupTasks({ limit });
        } catch (error) {
            console.error(summarizeCloudinaryError(error, "cleanup"));
        } finally {
            workerRunInProgress = false;
        }
    };

    run();
    workerTimer = setInterval(run, intervalMs);
    if (typeof workerTimer.unref === "function") {
        workerTimer.unref();
    }
    return workerTimer;
};

const stopCloudinaryCleanupWorker = () => {
    workerShuttingDown = true;
    if (workerTimer) {
        clearInterval(workerTimer);
        workerTimer = null;
    }
    return new Promise((resolve) => {
        if (!workerRunInProgress) {
            workerRunning = false;
            resolve();
            return;
        }
        const check = () => {
            if (!workerRunInProgress) {
                workerRunning = false;
                resolve();
                return;
            }
            setTimeout(check, 100);
        };
        check();
    });
};

const retryCleanupTask = async (taskId) => {
    const now = new Date();
    const task = await CloudinaryCleanupTask.findOneAndUpdate(
        {
            _id: taskId,
            active: true,
            status: { $in: ["pending", "failed"] },
            $or: [
                { processingLockedUntil: null },
                { processingLockedUntil: { $lte: now } },
            ],
        },
        {
            $set: {
                lifecycle: "cleanup_pending",
                status: "pending",
                armed: true,
                nextRetryAt: now,
                processingLockedUntil: null,
                leaseToken: null,
            },
        },
        { returnDocument: "after" }
    );

    if (!task) {
        const existing = await CloudinaryCleanupTask.findById(taskId);
        if (!existing) {
            const error = new Error("Cleanup task not found");
            error.statusCode = 404;
            throw error;
        }
        if (existing.status === "processing") {
            const error = new Error("Cleanup task is currently processing");
            error.statusCode = 409;
            throw error;
        }
        if (existing.status === "completed" || existing.active === false) {
            const error = new Error("Completed cleanup tasks cannot be retried");
            error.statusCode = 409;
            throw error;
        }
        const error = new Error("Cleanup task is not retryable");
        error.statusCode = 409;
        throw error;
    }

    return task;
};

module.exports = {
    createCleanupTask,
    updateCleanupIntent,
    markCloudinaryUploaded,
    markProfileSaveInProgress,
    completeCleanupTask,
    armCleanupTask,
    processCleanupTasks,
    processOneCleanupTask,
    startCloudinaryCleanupWorker,
    stopCloudinaryCleanupWorker,
    retryCleanupTask,
    safeErrorDescription,
    calculateRetryDelaySeconds,
    isStaleUnarmedEligible,
};
