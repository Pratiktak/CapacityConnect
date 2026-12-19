const mongoose = require("mongoose");

const trainerMatchSchema = new mongoose.Schema(
  {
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

    matchScore: {
      type: Number,
      required: true,
      min: 0,
      max: 100,
    },

    isEligible: {
      type: Boolean,
      default: false,
    },

    category: {
      type: String,
      enum: ["Strong Match", "Partial Match", "No Match"],
      default: "No Match",
    },

    mandatoryFailures: [String],

    mandatoryConditions: {
      passed: [String],
      failed: [String],
    },

    scoreBreakdown: {
      competencyMatch: {
        matchPercentage: Number,
        weight: Number,
        earnedScore: Number,
      },
      requiredSkills: {
        matchPercentage: Number,
        weight: Number,
        earnedScore: Number,
      },
      qualification: {
        matchPercentage: Number,
        weight: Number,
        earnedScore: Number,
      },
      industryExperience: {
        matchPercentage: Number,
        weight: Number,
        earnedScore: Number,
      },
      teachingExperience: {
        matchPercentage: Number,
        weight: Number,
        earnedScore: Number,
      },
      certification: {
        matchPercentage: Number,
        weight: Number,
        earnedScore: Number,
      },
    },

    matchedSkills: [String],

    missingSkills: [
      {
        name: String,
        reason: String,
        isMandatory: Boolean,
      },
    ],

    proficiencyGaps: [
      {
        name: String,
        trainerProficiency: String,
        requiredProficiency: String,
        isMandatory: Boolean,
      },
    ],

    missingQualifications: [String],

    missingCertifications: [
      {
        title: String,
        reason: String,
      },
    ],

    experienceDetails: {
      industry: {
        required: Number,
        actual: Number,
        matchPercentage: Number,
        isEligible: Boolean,
      },
      teaching: {
        required: Number,
        actual: Number,
        matchPercentage: Number,
        isEligible: Boolean,
      },
    },

    matchReasons: [String],

    status: {
      type: String,
      enum: ["matched", "shortlisted", "selected", "rejected"],
      default: "matched",
    },

    evaluatedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

trainerMatchSchema.index(
  { trainingRequirement: 1, trainer: 1 },
  { unique: true }
);

const TrainerMatch = mongoose.model(
  "TrainerMatch",
  trainerMatchSchema
);

module.exports = TrainerMatch;