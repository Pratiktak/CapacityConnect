const TrainingRequirement = require("../models/traningRequirement.model.js")

// Create training requirement
const createTrainingRequirement = async (req, res) => {
    try {
        const {
            title,
            description,
            department,
            requiredSkills,
            requiredQualifications,
            minimumIndustryExperience,
            minimumTeachingExperience,
            requiredCertifications,
            scoringWeights,
        } = req.body;

        const trainingRequirement = await TrainingRequirement.create({
            title,
            description,
            department,
            requiredSkills,
            requiredQualifications,
            minimumIndustryExperience,
            minimumTeachingExperience,
            requiredCertifications,
            scoringWeights,
            createdBy: req.user._id,
        });

        return res.status(201).json({
            success: true,
            message: "Training requirement created successfully",
            trainingRequirement,
        });

    } catch (error) {
        return res.status(500).json({
            success: false,
            message: "Failed to create training requirement",
            error: error.message,
        });
    }
};

// Get all training requirements
const getAllTrainingRequirements = async (req, res) => {
    try {
        const trainingRequirements = await TrainingRequirement.find()
            .populate("createdBy", "fullName email")
            .populate("assignedTrainer", "fullName email")
            .sort({ createdAt: -1 });

        return res.status(200).json({
            success: true,
            count: trainingRequirements.length,
            trainingRequirements,
        });

    } catch (error) {
        console.error("Get Training Requirements Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch training requirements",
        });
    }
};

// Get a single training requirement by ID
const getTrainingRequirementById = async (req, res) => {
    try {
        const { requirementId } = req.params;

        // Find requirement by MongoDB ID
        const trainingRequirement = await TrainingRequirement.findById(requirementId)
            .populate("createdBy", "fullName email")
            .populate("assignedTrainer", "fullName email");

        // Check whether requirement exists
        if (!trainingRequirement) {
            return res.status(404).json({
                success: false,
                message: "Training requirement not found",
            });
        }

        return res.status(200).json({
            success: true,
            trainingRequirement,
        });

    } catch (error) {
        console.error("Get Training Requirement Error:", error);

        // Handle invalid MongoDB ID
        if (error.name === "CastError") {
            return res.status(400).json({
                success: false,
                message: "Invalid training requirement ID",
            });
        }

        return res.status(500).json({
            success: false,
            message: "Failed to fetch training requirement",
        });
    }
};

// Update Training Requirement by ID
const updateTrainingRequirement = async (req, res) => {
    try {
        const { requirementId } = req.params;

        // Find existing training requirement
        const trainingRequirement = await TrainingRequirement.findById(requirementId);

        if (!trainingRequirement) {
            return res.status(404).json({
                success: false,
                message: "Training requirement not found",
            });
        }

        // Only allow these fields to be updated
        const allowedFields = [
            "title",
            "description",
            "department",
            "requiredSkills",
            "requiredQualifications",
            "minimumIndustryExperience",
            "minimumTeachingExperience",
            "requiredCertifications",
            "scoringWeights",
            "status",
        ];

        // Prevent empty update requests
        const fieldsToUpdate = Object.keys(req.body);

        if (fieldsToUpdate.length === 0) {
            return res.status(400).json({
                success: false,
                message: "Please provide at least one field to update",
            });
        }

        // Reject fields that are not allowed
        const invalidFields = fieldsToUpdate.filter(
            (field) => !allowedFields.includes(field)
        );

        if (invalidFields.length > 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid fields provided",
                invalidFields,
            });
        }

        // Validate final scoring weights if Admin is updating them
        let updatedScoringWeights = null;

        if (req.body.scoringWeights) {
            updatedScoringWeights = {
                ...trainingRequirement.scoringWeights,
                ...req.body.scoringWeights,
            };

            const totalWeight = Object.values(updatedScoringWeights).reduce(
                (sum, weight) => sum + weight,
                0
            );

            if (totalWeight !== 100) {
                return res.status(400).json({
                    success: false,
                    message: "Scoring weights must total exactly 100",
                    totalWeight,
                });
            }
        }

        // Update only the fields provided by Admin
        fieldsToUpdate.forEach((field) => {
            if (field === "scoringWeights") {
                trainingRequirement.scoringWeights = updatedScoringWeights;
            } else {
                trainingRequirement[field] = req.body[field];
            }
        });

        // Validate and save updated document
        await trainingRequirement.save();

        return res.status(200).json({
            success: true,
            message: "Training requirement updated successfully",
            trainingRequirement,
        });

    } catch (error) {
        console.error("Update Training Requirement Error:", error);

        if (error.name === "CastError") {
            return res.status(400).json({
                success: false,
                message: "Invalid training requirement ID",
            });
        }

        if (error.name === "ValidationError") {
            return res.status(400).json({
                success: false,
                message: error.message,
            });
        }

        return res.status(500).json({
            success: false,
            message: "Failed to update training requirement",
        });
    }
};

module.exports = {
    createTrainingRequirement,
    getAllTrainingRequirements,
    getTrainingRequirementById,
    updateTrainingRequirement
};