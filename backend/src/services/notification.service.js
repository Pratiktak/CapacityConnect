const mongoose = require("mongoose");

const Notification = require("../models/notification.model.js");
const User = require("../models/user.model.js");
const ApiError = require("../utils/ApiError.js");

const buildDedupeKey = (recipientId, type, relatedId, event = "default") =>
    `${recipientId}|${type}|${relatedId == null ? null : String(relatedId)}|${event}`;

const notify = async (
    recipientIds,
    {
        title,
        message,
        type = "general",
        relatedId = null,
        event = "default",
    }
) => {
    const normalizedRelatedId = relatedId == null
        ? null
        : (() => {
            if (!mongoose.Types.ObjectId.isValid(relatedId)) {
                throw new ApiError(400, "Invalid relatedId");
            }
            return new mongoose.Types.ObjectId(relatedId);
        })();

    if (!Array.isArray(recipientIds) || recipientIds.length === 0) {
        return { createdCount: 0, skippedCount: 0 };
    }

    const validRecipientIds = [...new Set(recipientIds.map((id) => String(id)))]
        .filter((id) => mongoose.Types.ObjectId.isValid(id));
    if (validRecipientIds.length === 0) {
        return { createdCount: 0, skippedCount: recipientIds.length };
    }

    const activeUsers = await User.find({
        _id: { $in: validRecipientIds },
        accountStatus: "active",
    }).select("_id").lean();

    const existing = await Notification.find({
        recipient: { $in: activeUsers.map((user) => user._id) },
        type,
        relatedId: normalizedRelatedId,
        event,
    }).select("recipient").lean();
    const alreadyNotified = new Set(existing.map((item) => item.recipient.toString()));

    const notifications = activeUsers.filter((user) =>
        !alreadyNotified.has(user._id.toString())
    ).map((user) => ({
        recipient: user._id,
        title,
        message,
        type,
        relatedId: normalizedRelatedId,
        event,
        dedupeKey: buildDedupeKey(user._id, type, normalizedRelatedId, event),
    }));

    if (notifications.length === 0) {
        return {
            createdCount: 0,
            skippedCount: recipientIds.length,
        };
    }

    try {
        const inserted = await Notification.insertMany(notifications, {
            ordered: false,
        });
        return {
            createdCount: inserted.length,
            skippedCount: recipientIds.length - inserted.length,
        };
    } catch (error) {
        if (error?.code === 11000) {
            // The unique dedupe index makes concurrent calls safe. Any
            // duplicate-key failures mean that those recipients were already
            // notified; valid non-duplicate inserts may still have succeeded.
            const insertedCount = Array.isArray(error.insertedDocs)
                ? error.insertedDocs.length
                : 0;
            return {
                createdCount: insertedCount,
                skippedCount: recipientIds.length - insertedCount,
            };
        }
        throw error;
    }
};

const notifyBestEffort = async (recipientIds, payload) => {
    try {
        return await notify(recipientIds, payload);
    } catch (error) {
        console.error("Notification delivery failed:", error);
        return { createdCount: 0, skippedCount: recipientIds?.length || 0 };
    }
};

const notifyAdmins = async (payload) => {
    try {
        const admins = await User.find({
            role: "admin",
            accountStatus: "active",
        }).select("_id").lean();
        return await notifyBestEffort(admins.map((admin) => admin._id), payload);
    } catch (error) {
        console.error("Admin notification delivery failed:", error);
        return { createdCount: 0, skippedCount: 0 };
    }
};

module.exports = {
    buildDedupeKey,
    notify,
    notifyBestEffort,
    notifyAdmins,
};
