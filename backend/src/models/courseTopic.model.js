const mongoose = require("mongoose");

const courseTopicSchema = new mongoose.Schema(
  {
    module: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "CourseModule",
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

    estimatedDuration: {
      type: Number,
      min: 0,
    },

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

// Prevent duplicate topic order within the same module
courseTopicSchema.index(
  { module: 1, order: 1 },
  { unique: true }
);

const CourseTopic = mongoose.model("CourseTopic", courseTopicSchema);
module.exports = CourseTopic;
