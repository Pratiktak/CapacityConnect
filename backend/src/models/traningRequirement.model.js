const mongoose = require("mongoose");
const { DEFAULT_SCORING_WEIGHTS } = require("../utils/scoringWeights.js");

const competencyLevelSchema = new mongoose.Schema(
    {
        level: {
            type: String,
            enum: ["beginner", "intermediate", "advanced", "expert"],
            default: "beginner",
        },
        isMandatory: {
            type: Boolean,
            default: false,
        },
    },
    { _id: false }
);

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
                skill: {
                    type: mongoose.Schema.Types.ObjectId,
                    ref: "Skill",
                    default: null,
                },
                competency: {
                    type: mongoose.Schema.Types.ObjectId,
                    ref: "Competency",
                    default: null,
                },
            },
        ],

        requiredQualifications: [String],

        minimumCompetencyLevel: {
            type: competencyLevelSchema,
            default: () => ({}),
        },

        minimumIndustryExperience: {
            type: Number,
            default: 0,
            min: 0,
        },
        minimumIndustryExperienceMandatory: {
            type: Boolean,
            default: false,
        },

        minimumTeachingExperience: {
            type: Number,
            default: 0,
            min: 0,
        },
        minimumTeachingExperienceMandatory: {
            type: Boolean,
            default: false,
        },

        requiredCertifications: [String],
        mandatoryCertifications: {
            type: [String],
            default: [],
        },
        mandatoryQualifications: {
            type: [String],
            default: [],
        },

        scoringWeights: {
            competencyMatch: { type: Number, default: DEFAULT_SCORING_WEIGHTS.competencyMatch },
            requiredSkills: { type: Number, default: DEFAULT_SCORING_WEIGHTS.requiredSkills },
            qualification: { type: Number, default: DEFAULT_SCORING_WEIGHTS.qualification },
            industryExperience: { type: Number, default: DEFAULT_SCORING_WEIGHTS.industryExperience },
            teachingExperience: { type: Number, default: DEFAULT_SCORING_WEIGHTS.teachingExperience },
            certification: { type: Number, default: DEFAULT_SCORING_WEIGHTS.certification },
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

        reassignmentReason: {
            type: String,
            default: "",
        },

        reassignmentHistory: [{
            fromTrainer: {
                type: mongoose.Schema.Types.ObjectId,
                ref: "User",
                required: true,
            },
            toTrainer: {
                type: mongoose.Schema.Types.ObjectId,
                ref: "User",
                required: true,
            },
            reason: {
                type: String,
                required: true,
                trim: true,
            },
            reassignedBy: {
                type: mongoose.Schema.Types.ObjectId,
                ref: "User",
                required: true,
            },
            reassignedAt: {
                type: Date,
                default: Date.now,
            },
        }],
    },
    {
        timestamps: true,
    }
);

const TrainingRequirement = mongoose.model("TrainingRequirement", trainingRequirementSchema);
module.exports = TrainingRequirement;