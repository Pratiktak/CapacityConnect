const mongoose = require("mongoose");

const { getTrainerMatches, } = require("../services/trainerMatching.service.js");
const TrainingRequirement = require("../models/traningRequirement.model.js");

// Get ranked trainer matches for a training requirement
const getTrainerMatchesController = async (req, res) => {
    try {
        const { requirementId } = req.params;

        // Check whether the ID is valid
        if (!mongoose.Types.ObjectId.isValid(requirementId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid training requirement ID",
            });
        }

        // Calculate trainer matches
        const result = await getTrainerMatches(requirementId);

        return res.status(200).json({
            success: true,
            message: "Trainer matches fetched successfully",
            data: result,
        });

    } catch (error) {
        console.error("Get trainer matches error:", error);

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

        return res.status(500).json({
            success: false,
            message: "Failed to fetch trainer matches",
        });
    }
};

const getEligibleTrainersForReassignmentController = async (req, res) => {
    try {
        const { requirementId } = req.params;
        if (!mongoose.Types.ObjectId.isValid(requirementId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid training requirement ID",
            });
        }
        const requirement = await TrainingRequirement.findById(requirementId)
            .select("status assignedTrainer");
        if (!requirement || requirement.status !== "assigned" || !requirement.assignedTrainer) {
            return res.status(400).json({
                success: false,
                message: "Requirement not found, closed, or not assigned",
            });
        }
        const result = await getTrainerMatches(requirementId, { allowAssigned: true });
        const currentTrainerId = String(requirement.assignedTrainer);
        const trainers = (result.trainers || [])
            .filter((trainer) => trainer.isEligible && String(trainer.trainerId) !== currentTrainerId);
        return res.status(200).json({
            success: true,
            message: "Eligible reassignment trainers fetched successfully",
            data: trainers,
        });
    } catch (error) {
        console.error("Get eligible reassignment trainers error:", error);
        if (error.statusCode) {
            return res.status(error.statusCode).json({
                success: false,
                message: error.message,
            });
        }
        return res.status(500).json({
            success: false,
            message: "Failed to fetch eligible reassignment trainers",
        });
    }
};

module.exports = {
    getTrainerMatchesController,
    getEligibleTrainersForReassignmentController,
};
