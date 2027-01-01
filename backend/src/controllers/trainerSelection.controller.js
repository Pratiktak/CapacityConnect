const mongoose = require("mongoose");

const TrainerMatch = require("../models/trainerMatch.model.js");
const TrainingRequirement = require("../models/traningRequirement.model.js");
const Course = require("../models/course.model.js");
const notificationService = require("../services/notification.service.js");
const {
    calculateCurrentTrainerMatch,
} = require("../services/trainerMatching.service.js");

// shortlist/reject controller
const updateTrainerMatchStatus = async (req, res) => {
    try {
        const { requirementId, trainerId } = req.params;
        const { status } = req.body;

        // Validate MongoDB IDs
        if (
            !mongoose.Types.ObjectId.isValid(requirementId) ||
            !mongoose.Types.ObjectId.isValid(trainerId)
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid requirement ID or trainer ID",
            });
        }

        // Only allow shortlist and reject actions
        if (!["shortlisted", "rejected"].includes(status)) {
            return res.status(400).json({
                success: false,
                message: "Status must be shortlisted or rejected",
            });
        }

        // Find training requirement
        const requirement = await TrainingRequirement.findById(requirementId);

        if (!requirement) {
            return res.status(404).json({
                success: false,
                message: "Training requirement not found",
            });
        }

        // Prevent changes after assignment or closure
        if (["assigned", "closed"].includes(requirement.status)) {
            return res.status(400).json({
                success: false,
                message: "Cannot update matches for an assigned or closed requirement",
            });
        }

        // Find the trainer's matching record
        const trainerMatch = await TrainerMatch.findOne({
            trainingRequirement: requirementId,
            trainer: trainerId,
        });

        if (!trainerMatch) {
            return res.status(404).json({
                success: false,
                message: "Trainer matching record not found",
            });
        }

        // Prevent changing an already selected trainer
        if (trainerMatch.status === "selected") {
            return res.status(400).json({
                success: false,
                message: "Selected trainer cannot be modified through this action",
            });
        }

        const currentMatch = await calculateCurrentTrainerMatch({
            requirement,
            requirementId,
            trainerId,
        });
        if (!currentMatch) {
            return res.status(404).json({
                success: false,
                message: "Training requirement not found",
            });
        }

        if (status === "shortlisted" && !currentMatch.matchResults.isEligible) {
            Object.assign(trainerMatch, currentMatch.matchData);
            await trainerMatch.save();
            return res.status(400).json({
                success: false,
                message: "Cannot shortlist an ineligible trainer",
                failedConditions: currentMatch.matchResults.mandatoryFailures,
            });
        }

        Object.assign(trainerMatch, currentMatch.matchData, { status });
        await trainerMatch.save();

        return res.status(200).json({
            success: true,
            message: `Trainer ${status} successfully`,
            data: trainerMatch,
        });

    } catch (error) {
        console.error("Update trainer match status error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to update trainer match status",
        });
    }
};

// trainer selection controller
const selectTrainer = async (req, res) => {
    const session = await mongoose.startSession();

    try {
        const { requirementId, trainerId } = req.params;

        if (
            !mongoose.Types.ObjectId.isValid(requirementId) ||
            !mongoose.Types.ObjectId.isValid(trainerId)
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid requirement ID or trainer ID",
            });
        }

        let selectedMatch;
        let eligibilityConflict;

        await session.withTransaction(async () => {

            // Find an open training requirement
            const requirement = await TrainingRequirement.findOne({
                _id: requirementId,
                status: "open",
                assignedTrainer: null,
            }).session(session);

            if (!requirement) {
                throw new Error(
                    "Requirement not found, not open, or already assigned"
                );
            }

            // Load the saved match first. Its status is preserved while the
            // scoring/evidence fields are refreshed below.
            const trainerMatch = await TrainerMatch.findOne({
                trainingRequirement: requirementId,
                trainer: trainerId,
            }).session(session);

            if (!trainerMatch) {
                throw new Error(
                    "Trainer must be eligible and shortlisted before selection"
                );
            }

            const currentMatch = await calculateCurrentTrainerMatch({
                requirement,
                requirementId,
                trainerId,
                session,
            });

            // Persist the fresh result before deciding whether selection is
            // allowed. Returning from the transaction callback commits this
            // refresh, while throwing here would roll it back.
            Object.assign(trainerMatch, currentMatch.matchData);
            await trainerMatch.save({ session });

            if (!currentMatch.matchResults.isEligible) {
                eligibilityConflict = {
                    failedConditions: currentMatch.matchResults.mandatoryFailures,
                };
                return;
            }

            if (trainerMatch.status !== "shortlisted") {
                throw new Error(
                    "Trainer must be eligible and shortlisted before selection"
                );
            }

            // Assign trainer to requirement
            requirement.assignedTrainer = trainerId;
            requirement.status = "assigned";

            await requirement.save({ session });

            // Update matching record
            trainerMatch.status = "selected";

            await trainerMatch.save({ session });

            selectedMatch = trainerMatch;
        });

        if (eligibilityConflict) {
            return res.status(409).json({
                success: false,
                message: "Trainer is no longer eligible for this requirement",
                failedConditions: eligibilityConflict.failedConditions,
            });
        }

        // Notify only after the assignment transaction has committed.
        await notificationService.notifyBestEffort([trainerId], {
            title: "Trainer selected",
            message: "You have been selected for a training requirement.",
            type: "course_assignment",
            relatedId: requirementId,
            event: "trainer-selected",
        });

        return res.status(200).json({
            success: true,
            message: "Trainer selected and assigned successfully",
            data: selectedMatch,
        });

    } catch (error) {
        console.error("Select trainer error:", error);

        const knownErrors = [
            "Requirement not found, not open, or already assigned",
            "Trainer must be eligible and shortlisted before selection",
        ];

        if (knownErrors.includes(error.message)) {
            return res.status(400).json({
                success: false,
                message: error.message,
            });
        }

        return res.status(500).json({
            success: false,
            message: "Failed to select trainer",
        });

    } finally {
        await session.endSession();
    }
};

const reassignTrainer = async (req, res) => {
    const session = await mongoose.startSession();
    try {
        const { requirementId } = req.params;
        const { trainerId, reason } = req.body;
        if (
            !mongoose.Types.ObjectId.isValid(requirementId) ||
            !mongoose.Types.ObjectId.isValid(trainerId)
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid requirement ID or trainer ID",
            });
        }
        if (typeof reason !== "string" || !reason.trim() || reason.trim().length > 1000) {
            return res.status(400).json({
                success: false,
                message: "Reassignment reason must be text between 1 and 1000 characters",
            });
        }

        let reassignedRequirement;
        let oldTrainerId;
        let eligibilityConflict;
        await session.withTransaction(async () => {
            const requirement = await TrainingRequirement.findOne({
                _id: requirementId,
                status: "assigned",
            }).session(session);
            if (!requirement || !requirement.assignedTrainer) {
                throw new Error("Requirement not found, closed, or not assigned");
            }
            oldTrainerId = String(requirement.assignedTrainer);
            if (oldTrainerId === String(trainerId)) {
                throw new Error("A different trainer is required");
            }
            const currentMatch = await calculateCurrentTrainerMatch({
                requirement,
                requirementId,
                trainerId,
                session,
            });
            if (!currentMatch.matchResults.isEligible) {
                eligibilityConflict = {
                    failedConditions: currentMatch.matchResults.mandatoryFailures,
                };
                return;
            }
            const trainerMatch = await TrainerMatch.findOne({
                trainingRequirement: requirementId,
                trainer: trainerId,
            }).session(session);
            if (trainerMatch) {
                Object.assign(trainerMatch, currentMatch.matchData);
                await trainerMatch.save({ session });
            }
            const course = await Course.findOne({
                trainingRequirement: requirementId,
                trainer: requirement.assignedTrainer,
            }).session(session);
            if (!course) {
                throw new Error("Linked course not found");
            }
            requirement.assignedTrainer = trainerId;
            requirement.reassignmentReason = reason.trim();
            requirement.reassignmentHistory.push({
                fromTrainer: oldTrainerId,
                toTrainer: trainerId,
                reason: reason.trim(),
                reassignedBy: req.user._id,
                reassignedAt: new Date(),
            });
            await requirement.save({ session });
            course.trainer = trainerId;
            await course.save({ session });
            const oldTrainerMatch = await TrainerMatch.findOne({
                trainingRequirement: requirementId,
                trainer: oldTrainerId,
            }).session(session);
            if (oldTrainerMatch?.status === "selected") {
                oldTrainerMatch.status = "matched";
                await oldTrainerMatch.save({ session });
            }
            if (trainerMatch) {
                trainerMatch.status = "selected";
                await trainerMatch.save({ session });
            } else {
                const newMatch = new TrainerMatch({
                    ...currentMatch.matchData,
                    status: "selected",
                });
                await newMatch.save({ session });
            }
            reassignedRequirement = requirement;
        });

        if (eligibilityConflict) {
            return res.status(409).json({
                success: false,
                message: "Trainer is no longer eligible for this requirement",
                failedConditions: eligibilityConflict.failedConditions,
            });
        }
        const reassignmentTimestamp = new Date().toISOString();
        const reassignmentEvent = `trainer-reassigned:${reassignmentTimestamp}`;
        await notificationService.notifyBestEffort([trainerId], {
            title: "Trainer reassigned",
            message: `You have been reassigned to a training requirement. Reason: ${reason.trim()}`,
            type: "course_assignment",
            relatedId: requirementId,
            event: reassignmentEvent,
        });
        await notificationService.notifyBestEffort([oldTrainerId], {
            title: "Training requirement reassigned",
            message: `A training requirement assigned to you was reassigned to another trainer. Reason: ${reason.trim()}`,
            type: "course_assignment",
            relatedId: requirementId,
            event: `trainer-reassignment-removed:${reassignmentTimestamp}`,
        });
        return res.status(200).json({
            success: true,
            message: "Trainer reassigned successfully",
            data: reassignedRequirement,
        });
    } catch (error) {
        const knownErrors = [
            "Requirement not found, closed, or not assigned",
            "A different trainer is required",
            "Linked course not found",
        ];
        if (knownErrors.includes(error.message)) {
            return res.status(400).json({ success: false, message: error.message });
        }
        console.error("Reassign trainer error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to reassign trainer",
        });
    } finally {
        await session.endSession();
    }
};

module.exports = {
    updateTrainerMatchStatus,
    selectTrainer,
    reassignTrainer,
};
