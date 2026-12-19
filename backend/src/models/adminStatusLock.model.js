const mongoose = require("mongoose");

const adminStatusLockSchema = new mongoose.Schema(
    {
        _id: {
            type: String,
            default: "admin-status-invariant",
        },
        lockedBy: {
            type: String,
            required: true,
        },
        lockedAt: {
            type: Date,
            required: true,
        },
        expiresAt: {
            type: Date,
            required: true,
        },
    // Monotonically increasing fencing token. A transaction must refresh this
    // token-bearing lock row before mutating account state, so an expired owner
    // cannot commit after a new owner has acquired the lock.
    fencingToken: {
        type: Number,
        required: true,
        default: 0,
    },
    },
    {
        timestamps: true,
        versionKey: false,
    }
);

const AdminStatusLock = mongoose.model(
    "AdminStatusLock",
    adminStatusLockSchema
);

module.exports = AdminStatusLock;
