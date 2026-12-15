const mongoose = require("mongoose");

const trainerProfileSchema = new mongoose.Schema(
{
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
    },

    phone: {
      type: String,
      trim: true,
    },

    bio: {
      type: String,
      trim: true,
      maxlength: 500,
    },

    qualifications: [
      {
        degree: {
          type: String,
          required: true,
        },
        institution: String,
        specialization: String,
        passingYear: Number,
      },
    ],

    skills: [
      {
        name: {
          type: String,
          required: true,
        },
        proficiency: {
          type: String,
          enum: ["beginner", "intermediate", "advanced", "expert"],
        },
      },
    ],

    industryExperience: {
      type: Number,
      default: 0,
      min: 0,
    },

    teachingExperience: {
      type: Number,
      default: 0,
      min: 0,
    },
    
    certificates: [
      {
        title: {
          type: String,
          required: true,
        },
        issuingOrganization: String,
        issueDate: Date,
        expiryDate: Date,
        certificateUrl: String,
        isVerified: {
          type: Boolean,
          default: false,
        },
      },
    ],
  },
  {
    timestamps: true,
  }
);

const TrainerProfile = mongoose.model("TrainerProfile", trainerProfileSchema);
module.exports = TrainerProfile;