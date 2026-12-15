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
      enum: ["in-progress", "submitted", "evaluated"],
      default: "in-progress",
    },
  },
  {
    timestamps: true,
  }
);

// Allow multiple attempts, but give each attempt a separate record
assessmentAttemptSchema.index({
  assessment: 1,
  trainee: 1,
});

const AssessmentAttempt = mongoose.model("AssessmentAttempt", assessmentAttemptSchema);
module.exports = AssessmentAttempt;