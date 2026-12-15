const mongoose = require("mongoose");

const learningResourceSchema = new mongoose.Schema(
  {
    topic: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "CourseTopic",
      required: true,
    },

    uploadedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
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

    resourceType: {
      type: String,
      enum: [
        "pdf",
        "presentation",
        "video",
        "document",
        "link",
      ],
      required: true,
    },

    fileUrl: {
      type: String,
      default: "",
    },

    externalUrl: {
      type: String,
      default: "",
    },

    fileName: {
      type: String,
      default: "",
    },

    publicId: {
      type: String,
      default: "",
    },

    fileSize: {
      type: Number,
      default: 0,
    },

    status: {
      type: String,
      enum: ["active", "archived"],
      default: "active",
    },
  },
  {
    timestamps: true,
  }
);

const LearningResource = mongoose.model("LearningResource", learningResourceSchema);
module.exports = LearningResource;