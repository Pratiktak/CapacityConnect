const mongoose = require("mongoose");

const traineeProfileSchema = new mongoose.Schema(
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

        interests: [
            {
                type: String,
                trim: true,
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

        learningGoals: [
            {
                type: String,
                trim: true,
                maxlength: 500,
            },
        ],
        
        workExperience: {
            type: Number,
            default: 0,
            min: 0,
        },
    },
    {
        timestamps: true,
    }
);

const TraineeProfile = mongoose.model("TraineeProfile", traineeProfileSchema);
module.exports = TraineeProfile;
