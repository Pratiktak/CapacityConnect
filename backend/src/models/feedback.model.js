const mongoose = require("mongoose");

const feedbackSchema = new mongoose.Schema(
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

    trainer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    courseRating: {
      type: Number,
      required: true,
      min: 1,
      max: 5,
    },

    trainerRating: {
      type: Number,
      required: true,
      min: 1,
      max: 5,
    },

    comment: {
      type: String,
      trim: true,
      maxlength: 1000,
    },

    status: {
      type: String,
      enum: ["visible", "hidden"],
      default: "visible",
    },
  },
  {
    timestamps: true,
  }
);

// One feedback record per trainee for each course
feedbackSchema.index(
  { course: 1, trainee: 1 },
  { unique: true }
);

const Feedback = mongoose.model("Feedback", feedbackSchema);
module.exports = Feedback;