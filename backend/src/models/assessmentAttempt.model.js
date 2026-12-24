const mongoose = require("mongoose");

const assessmentAttemptSchema = new mongoose.Schema(
  {
    assessment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Assessment",
      required: true,
    },

    trainee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    answers: [
      {
        questionIndex: {
          type: Number,
          required: true,
          min: 0,
        },

        selectedOption: {
          type: Number,
          required: true,
          min: 0,
        },
      },
    ],

    score: {
      type: Number,
      default: 0,
      min: 0,
    },

    totalMarks: {
      type: Number,
      required: true,
      min: 1,
    },

    isPassed: {
      type: Boolean,
      default: false,
    },

    percentage: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
    },

    expiresAt: {
      type: Date,
      default: null,
    },

    startedAt: {
      type: Date,
      default: Date.now,
    },

    submittedAt: {
      type: Date,
      default: null,
    },

    status: {
      type: String,
      enum: ["in-progress", "submitted", "evaluated", "expired"],
      default: "in-progress",
    },

    // A short-lived claim prevents concurrent submissions from both grading
    // the same attempt. The claim token also prevents a stale worker from
    // finalizing an attempt after a recovery release.
    submissionClaimId: {
      type: String,
      default: null,
      select: false,
    },

    submissionClaimedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

assessmentAttemptSchema.index(
  { assessment: 1, trainee: 1 },
  {
    name: "unique_active_assessment_attempt",
    unique: true,
    partialFilterExpression: { status: "in-progress" },
  }
);

const AssessmentAttempt = mongoose.model("AssessmentAttempt", assessmentAttemptSchema);
module.exports = AssessmentAttempt;
