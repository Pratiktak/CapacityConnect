const mongoose = require("mongoose");
const TrainingRequirement = require("../models/traningRequirement.model.js")
const Skill = require("../models/skill.model.js");
const Competency = require("../models/competency.model.js");
const Course = require("../models/course.model.js");
const Enrollment = require("../models/enrollment.model.js");
const ApiError = require("../utils/ApiError.js");
const { mergeScoringWeights } = require("../utils/scoringWeights.js");
const { parsePagination } = require("./masterData.controller.js");

const validateRequiredSkillReferences = async (requiredSkills = []) => {
    for (const skillRequirement of requiredSkills) {
        if (skillRequirement.skill) {
            const skill = await Skill.findOne({
                _id: skillRequirement.skill,
                status: "active",
            }).select("_id");
            if (!skill) {
                const error = new Error("Invalid or inactive skill reference");
                error.statusCode = 400;
                throw error;
            }
        }
        if (skillRequirement.competency) {
            const competency = await Competency.findOne({
                _id: skillRequirement.competency,
                status: "active",
            }).select("_id");
            if (!competency) {
                const error = new Error("Invalid or inactive competency reference");
                error.statusCode = 400;
                throw error;
            }
        }
    }
};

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
            minimumIndustryExperienceMandatory,
            minimumTeachingExperience,
            minimumTeachingExperienceMandatory,
            minimumCompetencyLevel,
            requiredCertifications,
            mandatoryCertifications,
            mandatoryQualifications,
            scoringWeights,
        } = req.body;

        await validateRequiredSkillReferences(requiredSkills);

        const trainingRequirement = await TrainingRequirement.create({
            title,
            description,
            department,
            requiredSkills,
            requiredQualifications,
            minimumCompetencyLevel,
            minimumIndustryExperience,
            minimumIndustryExperienceMandatory,
            minimumTeachingExperience,
            minimumTeachingExperienceMandatory,
            requiredCertifications,
            mandatoryCertifications,
            mandatoryQualifications,
            scoringWeights: mergeScoringWeights(undefined, scoringWeights),
            createdBy: req.user._id,
        });

        return res.status(201).json({
            success: true,
            message: "Training requirement created successfully",
            trainingRequirement,
        });

    } catch (error) {
        if (error.statusCode) {
            return res.status(error.statusCode).json({
                success: false,
                message: error.message,
            });
        }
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
        const pagination = parsePagination(req.query);
        if (!pagination) {
            return res.status(400).json({
                success: false,
                message: "Invalid pagination parameters",
            });
        }

        const { page, limit } = pagination;
        const filter = {};
        const [trainingRequirements, count] = await Promise.all([
            TrainingRequirement.find(filter)
                .populate("createdBy", "fullName email")
                .populate("assignedTrainer", "fullName email")
                .sort({ createdAt: -1 })
                .skip((page - 1) * limit)
                .limit(limit),
            TrainingRequirement.countDocuments(filter),
        ]);

        return res.status(200).json({
            success: true,
            count,
            page,
            limit,
            totalPages: Math.ceil(count / limit),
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
            "minimumCompetencyLevel",
            "minimumIndustryExperience",
            "minimumIndustryExperienceMandatory",
            "minimumTeachingExperience",
            "minimumTeachingExperienceMandatory",
            "requiredCertifications",
            "mandatoryCertifications",
            "mandatoryQualifications",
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

        const hasStatusUpdate = Object.prototype.hasOwnProperty.call(req.body, "status");

        if (hasStatusUpdate && ["assigned", "closed"].includes(trainingRequirement.status)) {
            return res.status(409).json({
                success: false,
                message: "Cannot change the status of an assigned or closed training requirement",
            });
        }

        if (req.body.status === "closed") {
            return res.status(400).json({
                success: false,
                message: "Use the close endpoint to close a training requirement",
            });
        }

        if (req.body.status === "assigned") {
            return res.status(400).json({
                success: false,
                message: "Use the trainer selection flow to assign a trainer",
            });
        }

        if (hasStatusUpdate && !["draft", "open"].includes(req.body.status)) {
            return res.status(400).json({
                success: false,
                message: "Training requirement status must be draft or open",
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

        if (Object.prototype.hasOwnProperty.call(req.body, "scoringWeights")) {
            updatedScoringWeights = mergeScoringWeights(
                trainingRequirement.scoringWeights?.toObject
                    ? trainingRequirement.scoringWeights.toObject()
                    : trainingRequirement.scoringWeights,
                req.body.scoringWeights
            );
        }

        if (Array.isArray(req.body.requiredSkills)) {
            await validateRequiredSkillReferences(req.body.requiredSkills);
        }

        // Update only the fields provided by Admin
        fieldsToUpdate.forEach((field) => {
            if (field === "scoringWeights") {
                trainingRequirement.scoringWeights = updatedScoringWeights;
            } else if (field === "minimumCompetencyLevel") {
                const currentLevel = trainingRequirement.minimumCompetencyLevel?.toObject
                    ? trainingRequirement.minimumCompetencyLevel.toObject()
                    : trainingRequirement.minimumCompetencyLevel || {};
                trainingRequirement.minimumCompetencyLevel = {
                    ...currentLevel,
                    ...req.body.minimumCompetencyLevel,
                };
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

        if (error.statusCode) {
            return res.status(error.statusCode).json({
                success: false,
                message: error.message,
            });
        }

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

const closeTrainingRequirement = async (req, res) => {
    const { requirementId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(requirementId)) {
        throw new ApiError(400, "Invalid training requirement ID");
    }

    const requirement = await TrainingRequirement.findById(requirementId);
    if (!requirement) {
        throw new ApiError(404, "Training requirement not found");
    }
    if (requirement.status === "closed") {
        throw new ApiError(409, "Training requirement is already closed");
    }

    const publishedCourses = await Course.find({
        trainingRequirement: requirement._id,
        status: "published",
    }).select("_id").lean();

    if (publishedCourses.length > 0) {
        const activeEnrollment = await Enrollment.exists({
            course: { $in: publishedCourses.map((course) => course._id) },
            status: { $in: ["pending", "enrolled"] },
        });

        if (activeEnrollment) {
            throw new ApiError(
                409,
                "Cannot close a requirement while a published course has pending or enrolled trainees"
            );
        }
    }

    requirement.status = "closed";
    await requirement.save();

    return res.status(200).json({
        success: true,
        message: "Training requirement closed successfully",
        data: requirement,
    });
};

module.exports = {
    createTrainingRequirement,
    getAllTrainingRequirements,
    getTrainingRequirementById,
    updateTrainingRequirement,
    closeTrainingRequirement,
};
