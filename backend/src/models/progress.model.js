const mongoose = require("mongoose");

const progressSchema = new mongoose.Schema(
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

    completedModules: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "CourseModule",
      },
    ],

    completedTopics: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "CourseTopic",
      },
    ],

    completionPercentage: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
    },

    topicCompletionPercentage: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
    },

    lastAccessedAt: {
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

// One progress record per trainee for each course
progressSchema.index(
  { course: 1, trainee: 1 },
  { unique: true }
);

const Progress = mongoose.model("Progress", progressSchema);
module.exports = Progress;