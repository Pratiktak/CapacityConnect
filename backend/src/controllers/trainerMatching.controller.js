const mongoose = require("mongoose");

const { getTrainerMatches, } = require("../services/trainerMatching.service.js");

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

module.exports = {
    getTrainerMatchesController,
};
