const mongoose = require("mongoose");
const TrainerMatch = require("../models/trainerMatch.model.js");

const getSavedTrainerMatches = async (req, res) => {
    try {
        const { requirementId } = req.params;

        // Validate requirement ID
        if (!mongoose.Types.ObjectId.isValid(requirementId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid training requirement ID",
            });
        }

        // Fetch saved trainer matches
        const matches = await TrainerMatch.find({
            trainingRequirement: requirementId,
        })
            .populate("trainer", "fullName email role")
            .populate(
                "trainingRequirement",
                "title department status"
            )
            .sort({
                isEligible: -1,
                matchScore: -1,
            });

        return res.status(200).json({
            success: true,
            message: "Saved trainer matches fetched successfully",
            totalMatches: matches.length,
            data: matches,
        });

    } catch (error) {
        console.error("Get saved trainer matches error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch saved trainer matches",
        });
    }
};

module.exports = {
    getSavedTrainerMatches,
};
