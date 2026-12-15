const mongoose = require("mongoose");

const courseSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
    },

    description: {
      type: String,
      required: true,
    },

    trainingRequirement: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "TrainingRequirement",
      required: true,
    },

    trainer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    learningObjectives: [String],

    prerequisites: [String],

    duration: {
      type: Number,
      min: 1,
    },

    level: {
      type: String,
      enum: ["beginner", "intermediate", "advanced"],
      default: "beginner",
    },

    status: {
      type: String,
      enum: [
        "draft",
        "submitted",
        "approved",
        "published",
        "rejected",
        "archived",
      ],
      default: "draft",
    },

    rejectionReason: {
      type: String,
      default: "",
    },

    startDate: Date,

    endDate: Date,
  },
  {
    timestamps: true,
  }
);

const Course = mongoose.model("Course", courseSchema);
module.exports = Course;
