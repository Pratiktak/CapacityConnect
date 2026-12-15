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

    issuedAt: {
      type: Date,
      default: Date.now,
    },

    status: {
      type: String,
      enum: ["issued", "revoked"],
      default: "issued",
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