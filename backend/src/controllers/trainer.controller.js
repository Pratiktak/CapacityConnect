const TrainingRequirement = require("../models/traningRequirement.model.js");

// Get training requirements assigned to the logged-in trainer
const getAssignedRequirements = async (req, res) => {
    try {
        const trainerId = req.user._id;

        const requirements = await TrainingRequirement.find({
            assignedTrainer: trainerId,
            status: "assigned",
        })
            .select(
                "title description department requiredSkills requiredQualifications minimumIndustryExperience minimumTeachingExperience status assignedTrainer createdAt"
            )
            .sort({ updatedAt: -1 });

        return res.status(200).json({
            success: true,
            message: "Assigned training requirements fetched successfully",
            totalRequirements: requirements.length,
            data: requirements,
        });

    } catch (error) {
        console.error("Get assigned requirements error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch assigned training requirements",
        });
    }
};

module.exports = {
    getAssignedRequirements,
};
