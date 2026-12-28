const mongoose = require("mongoose");

const cloudinaryCleanupTaskSchema = new mongoose.Schema(
    {
        publicId: {
            type: String,
            required: true,
            trim: true,
        },
        operationId: {
            type: String,
            trim: true,
            default: "",
        },
        documentVersion: {
            type: Number,
            default: 0,
            min: 0,
        },
        resourceType: {
            type: String,
            enum: ["raw", "image", "video"],
            required: true,
        },
        reason: {
            type: String,
            enum: [
                "upload_compensation",
                "profile_image_upload_compensation",
                "document_deletion",
                "document_replacement",
                "resource_deletion",
                "profile_image_replacement",
                "profile_image_removal",
                "achievement_image_upload_compensation",
                "achievement_image_replacement",
                "achievement_image_removal",
                "achievement_deletion",
                "achievement_image_url_replacement",
            ],
            required: true,
        },
        status: {
            type: String,
            enum: ["pending", "processing", "completed", "failed"],
            default: "pending",
        },
        active: {
            type: Boolean,
            default: true,
        },
        armed: {
            type: Boolean,
            default: false,
        },
        lifecycle: {
            type: String,
            enum: [
                "intent_created",
                "uploaded",
                "saving",
                "document_saved",
                "cleanup_pending",
                "processing",
                "completed",
                "failed",
            ],
            default: "intent_created",
        },
        uploadedAtCloudinary: {
            type: Date,
            default: null,
        },
        cleanupEligibleAt: {
            type: Date,
            default: Date.now,
        },
        attemptCount: {
            type: Number,
            default: 0,
            min: 0,
        },
        lastError: {
            type: String,
            default: "",
            maxlength: 1000,
        },
        nextRetryAt: {
            type: Date,
            default: Date.now,
        },
        processingLockedUntil: {
            type: Date,
            default: null,
        },
        leaseToken: {
            type: String,
            default: null,
        },
        leaseExpiresAt: {
            type: Date,
            default: null,
        },
        trainerId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null,
        },
        documentId: {
            type: mongoose.Schema.Types.ObjectId,
            default: null,
        },
    },
    { timestamps: true }
);

cloudinaryCleanupTaskSchema.index(
    { publicId: 1 },
    {
        unique: true,
        partialFilterExpression: { active: true },
    }
);
cloudinaryCleanupTaskSchema.index({
    active: 1,
    status: 1,
    armed: 1,
    nextRetryAt: 1,
});
cloudinaryCleanupTaskSchema.index({
    operationId: 1,
});
cloudinaryCleanupTaskSchema.index({
    leaseToken: 1,
    leaseExpiresAt: 1,
});
cloudinaryCleanupTaskSchema.index({
    armed: 1,
    lifecycle: 1,
    cleanupEligibleAt: 1,
});
cloudinaryCleanupTaskSchema.index({ createdAt: -1 });

const CloudinaryCleanupTask = mongoose.model(
    "CloudinaryCleanupTask",
    cloudinaryCleanupTaskSchema
);

module.exports = CloudinaryCleanupTask;
