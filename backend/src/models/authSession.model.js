const mongoose = require("mongoose");

const authSessionSchema = new mongoose.Schema(
    {
        sessionId: { type: String, required: true, unique: true, index: true },
        user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
        expiresAt: { type: Date, required: true },
        revokedAt: { type: Date, default: null },
        isRevoked: { type: Boolean, default: false, index: true },
    },
    { timestamps: true }
);

authSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
authSessionSchema.index({ user: 1, isRevoked: 1, expiresAt: 1 });

module.exports = mongoose.model("AuthSession", authSessionSchema);
