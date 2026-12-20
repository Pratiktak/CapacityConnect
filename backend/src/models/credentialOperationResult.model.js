const mongoose = require("mongoose");

const credentialOperationResultSchema = new mongoose.Schema(
    {
        operationId: {
            type: String,
            required: true,
            trim: true,
        },
        trainerId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },
        documentId: {
            type: mongoose.Schema.Types.ObjectId,
            default: null,
        },
        publicId: {
            type: String,
            required: true,
            trim: true,
        },
        oldPublicId: {
            type: String,
            default: "",
            trim: true,
        },
        operationType: {
            type: String,
            enum: ["upload", "replacement"],
            required: true,
        },
        requestFingerprint: {
            type: String,
            required: true,
            trim: true,
        },
        filename: {
            type: String,
            required: true,
            trim: true,
        },
        fileSize: {
            type: Number,
            required: true,
            min: 0,
        },
        fileHash: {
            type: String,
            required: true,
            trim: true,
        },
        metadata: {
            type: mongoose.Schema.Types.Mixed,
            default: {},
        },
        status: {
            type: String,
            enum: [
                "processing",
                "committed",
                "failed",
                "cleanup_pending",
                "cleanup_completed",
            ],
            default: "processing",
        },

        // Records whether cleanup_pending was reached by the recovery worker
        // or by the original cleanup claimant. This distinguishes a stale
        // recovered lease from a legitimate retry after direct cleanup.
        cleanupOrigin: {
            type: String,
            enum: ["recovered", "claimed"],
            default: null,
        },
        lastError: {
            type: String,
            default: "",
            maxlength: 1000,
        },
    },
    {
        timestamps: true,
    }
);

credentialOperationResultSchema.index(
    { trainerId: 1, createdAt: -1 }
);
credentialOperationResultSchema.index(
    { trainerId: 1, operationId: 1 },
    { unique: true }
);
credentialOperationResultSchema.index(
    { publicId: 1, status: 1 }
);

const CredentialOperationResult = mongoose.model(
    "CredentialOperationResult",
    credentialOperationResultSchema
);

module.exports = CredentialOperationResult;
