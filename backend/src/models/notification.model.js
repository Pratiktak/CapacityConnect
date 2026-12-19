const mongoose = require("mongoose");

const notificationSchema = new mongoose.Schema(
  {
    recipient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    title: {
      type: String,
      required: true,
      trim: true,
    },

    message: {
      type: String,
      required: true,
    },

    type: {
      type: String,
      enum: [
        "trainer_approval",
        "course_assignment",
        "course_update",
        "assessment",
        "enrollment",
        "announcement",
        "certificate",
        "general",
      ],
      default: "general",
    },

    relatedId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },

    // Present on notifications created by the Phase 5 notification service.
    // Older documents may omit it; the partial unique index below preserves
    // compatibility while fencing concurrent duplicate inserts.
    dedupeKey: {
        type: String,
        default: undefined,
        select: false,
    },

    event: {
        type: String,
        default: undefined,
        select: false,
    },

    isRead: {
      type: Boolean,
      default: false,
    },

    readAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// Quickly find notifications belonging to a user
notificationSchema.index({ recipient: 1, createdAt: -1 });
notificationSchema.index(
    { dedupeKey: 1 },
    {
        unique: true,
        partialFilterExpression: { dedupeKey: { $exists: true } },
        name: "unique_notification_dedupe_key",
    }
);

const Notification = mongoose.model("Notification", notificationSchema);
module.exports = Notification;
