const mongoose = require("mongoose");

const trainingRequirementSchema = new mongoose.Schema(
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

        department: {
            type: String,
            trim: true,
        },

        requiredSkills: [
            {
                name: {
                    type: String,
                    required: true,
                },
                minimumProficiency: {
                    type: String,
                    enum: ["beginner", "intermediate", "advanced", "expert"],
                    default: "intermediate",
                },
                isMandatory: {
                    type: Boolean,
                    default: false,
                },
            },
        ],

        requiredQualifications: [String],

        minimumIndustryExperience: {
            type: Number,
            default: 0,
            min: 0,
        },

        minimumTeachingExperience: {
            type: Number,
            default: 0,
            min: 0,
        },

        requiredCertifications: [String],

        scoringWeights: {
            competencyMatch: { type: Number, default: 30 },
            requiredSkills: { type: Number, default: 25 },
            qualification: { type: Number, default: 15 },
            industryExperience: { type: Number, default: 15 },
            teachingExperience: { type: Number, default: 10 },
            certification: { type: Number, default: 5 },
        },

        status: {
            type: String,
            enum: ["draft", "open", "assigned", "closed"],
            default: "draft",
        },

        createdBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },

        assignedTrainer: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null,
        },
    },
    {
        timestamps: true,
    }
);

const TrainingRequirement = mongoose.model("TrainingRequirement", trainingRequirementSchema);
module.exports = TrainingRequirement;