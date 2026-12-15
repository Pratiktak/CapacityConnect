const mongoose = require("mongoose");

const enrollmentSchema = new mongoose.Schema(
  {
    course: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Course",
      required: true,
    },

    trainee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    status: {
      type: String,
      enum: [
        "pending",
        "enrolled",
        "completed",
        "rejected",
        "cancelled",
      ],
      default: "pending",
    },

    history: [
      {
        from: {
          type: String,
          enum: ["pending", "enrolled", "completed", "rejected", "cancelled", "approved", null],
          default: null,
        },
        to: {
          type: String,
          enum: ["pending", "enrolled", "completed", "rejected", "cancelled"],
          required: true,
        },
        changedAt: {
          type: Date,
          default: Date.now,
        },
        changedBy: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "User",
          default: null,
        },
        reason: {
          type: String,
          default: "",
        },
      },
    ],

    enrolledAt: {
      type: Date,
      default: Date.now,
    },

    completedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// Prevent a trainee from enrolling in the same course twice
enrollmentSchema.index(
  { course: 1, trainee: 1 },
  { unique: true }
);

const Enrollment = mongoose.model("Enrollment", enrollmentSchema);
module.exports = Enrollment;