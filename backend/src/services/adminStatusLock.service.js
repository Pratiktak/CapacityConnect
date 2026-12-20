const { randomUUID } = require("node:crypto");
const AdminStatusLock = require("../models/adminStatusLock.model.js");

const LOCK_ID = "admin-status-invariant";
const LOCK_LEASE_MS = 30 * 1000;

const isInfrastructureError = (error) => {
    if (!error) {
        return false;
    }

    // This is the only message-based classification: Mongoose exposes its
    // buffering timeout through a generic MongooseError name.
    if (error.name === "MongooseError" &&
        /buffering timed out after \d+ms/i.test(error.message || "")) {
        return true;
    }

    if ([
        "MongoServerSelectionError",
        "MongoNetworkError",
        "MongoNetworkTimeoutError",
    ].includes(error.name)) {
        return true;
    }

    if (["ECONNREFUSED", "ECONNRESET", "ETIMEDOUT", "ENOTFOUND"].includes(error.code)) {
        return true;
    }

    if (typeof error.hasErrorLabel === "function" &&
        error.hasErrorLabel("TransientTransactionError")) {
        return true;
    }

    return Array.isArray(error.errorLabels) &&
        error.errorLabels.includes("TransientTransactionError");
};

const acquireAdminStatusLock = async ({ attempts = 8, retryDelayMs = 50 } = {}) => {
    const lockedBy = randomUUID();
    const now = new Date();

    for (let attempt = 0; attempt < attempts; attempt += 1) {
        let lock;
        try {
            lock = await AdminStatusLock.findOneAndUpdate(
                {
                    _id: LOCK_ID,
                    $or: [
                        { lockedBy: null },
                        { expiresAt: null },
                        { expiresAt: { $lte: new Date() } },
                    ],
                },
                {
                    $set: {
                        lockedBy,
                        lockedAt: now,
                        expiresAt: new Date(Date.now() + LOCK_LEASE_MS),
                    },
                    $inc: { fencingToken: 1 },
                },
                {
                    upsert: true,
                    returnDocument: "after",
                    setDefaultsOnInsert: true,
                }
            );
        } catch (error) {
            if (error.code !== 11000) {
                throw error;
            }
        }

        if (lock && lock.lockedBy === lockedBy) {
            return {
                lockedBy,
                expiresAt: lock.expiresAt,
                fencingToken: lock.fencingToken,
            };
        }

        if (attempt + 1 < attempts) {
            await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
        }
    }

    return null;
};

// This update must occur in the same transaction as the protected mutation.
// If another process acquired the lock after lease expiry, MongoDB's write
// conflict aborts the stale transaction instead of allowing it to proceed.
const fenceAdminStatusLock = async (lock, session) => {
    if (!lock?.lockedBy || lock.fencingToken === undefined) {
        return true;
    }
    const query = AdminStatusLock.findOneAndUpdate(
        {
            _id: LOCK_ID,
            lockedBy: lock.lockedBy,
            fencingToken: lock.fencingToken,
            expiresAt: { $gt: new Date() },
        },
        { $set: { expiresAt: new Date(Date.now() + LOCK_LEASE_MS) } },
        { returnDocument: "after" }
    );
    if (session && typeof query.session === "function") {
        query.session(session);
    }
    const fenced = await query;
    return Boolean(fenced);
};

const releaseAdminStatusLock = async (lockedBy) => {
    if (!lockedBy) {
        return;
    }

    await AdminStatusLock.findOneAndUpdate(
        {
            _id: LOCK_ID,
            lockedBy,
        },
        {
            $set: {
                lockedBy: null,
                lockedAt: null,
                expiresAt: null,
            },
        }
    );
};

module.exports = {
    LOCK_ID,
    LOCK_LEASE_MS,
    isInfrastructureError,
    acquireAdminStatusLock,
    fenceAdminStatusLock,
    releaseAdminStatusLock,
};
