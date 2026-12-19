const mongoose = require("mongoose");

const certificateSchema = new mongoose.Schema(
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

    certificateId: {
      type: String,
      required: true,
      unique: true,
    },

    certificateUrl: {
      type: String,
      required: true,
    },

    publicId: {
      type: String,
      default: "",
    },

    storageType: {
      type: String,
      enum: ["public", "authenticated"],
      default: "public",
    },

    issuedAt: {
      type: Date,
      default: Date.now,
    },

    status: {
      type: String,
      enum: ["issued", "revoked"],
      default: "issued",
    },

    revokedAt: {
      type: Date,
      default: null,
    },

    revokedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    revokeReason: {
      type: String,
      default: null,
      trim: true,
      maxlength: 1000,
    },
  },
  {
    timestamps: true,
  }
);

certificateSchema.index(
  { course: 1, trainee: 1 },
  { unique: true }
);

const Certificate = mongoose.model("Certificate", certificateSchema);
module.exports = Certificate;
