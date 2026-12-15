const mongoose = require("mongoose");

const courseModuleSchema = new mongoose.Schema(
  {
    course: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Course",
      required: true,
    },

    title: {
      type: String,
      required: true,
      trim: true,
    },

    description: {
      type: String,
      trim: true,
    },

    order: {
      type: Number,
      required: true,
      min: 1,
    },

    learningObjectives: [String],

    status: {
      type: String,
      enum: ["draft", "published"],
      default: "draft",
    },
  },
  {
    timestamps: true,
  }
);

// Prevent duplicate module order within the same course
courseModuleSchema.index(
  { course: 1, order: 1 },
  { unique: true }
);

const CourseModule = mongoose.model("CourseModule", courseModuleSchema);
module.exports = CourseModule;
