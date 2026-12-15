const express = require("express");

const { protectRoute } = require("../middleware/auth.middleware.js");
const authorizeRoles = require("../middleware/role.middleware");
const validate = require("../middleware/validate.middleware.js");
const { updateEnrollmentStatusValidator } = require("../validators/enrollment.validator.js");
const { trainingRequirementValidator, updateTrainingRequirementValidator } = require("../validators/trainingRequirement.validator.js");

const { 
    getPendingTrainers, 
    updateTrainerApproval, 
    getTrainerProfile, 
    getAllTrainers,
    getPendingCourses,
    updateCourseApproval,
    publishCourse,
    getPendingEnrollments,
    updateEnrollmentStatus
} = require("../controllers/admin.controller.js");
const { 
    createTrainingRequirement, 
    getAllTrainingRequirements, 
    getTrainingRequirementById, 
    updateTrainingRequirement
} = require("../controllers/trainingRequirement.controller.js");
const { getTrainerMatchesController } = require("../controllers/trainerMatching.controller.js");
const { getSavedTrainerMatches } = require("../controllers/savedTrainerMatch.controller.js");
const {
    updateTrainerMatchStatus,
    selectTrainer,
} = require("../controllers/trainerSelection.controller.js");
const {
    getAdminDashboard,
} = require("../controllers/adminDashboard.controller.js");

const router = express.Router();

// Temporary route for testing admin authorization
router.get("/test", protectRoute, authorizeRoles("admin"),
    (req, res) => {
        res.status(200).json({
            success: true,
            message: "Welcome Admin! Access granted.",
        });
    }
);

// Get all pending trainers
router.get("/pending-trainers", protectRoute, authorizeRoles("admin"), getPendingTrainers);
// Update trainer approval
router.patch("/trainers/:trainerId/approval", protectRoute, authorizeRoles("admin"), updateTrainerApproval);
// Get complete trainer profile
router.get("/trainers/:trainerId/profile", protectRoute, authorizeRoles("admin"), getTrainerProfile );
// Get all trainers 
router.get("/trainers", protectRoute, authorizeRoles("admin"), getAllTrainers);

// Get all courses pending admin approval
router.get("/courses/pending", protectRoute, authorizeRoles("admin"), getPendingCourses);
// Approve or reject a submitted course
router.patch("/courses/:courseId/approval", protectRoute, authorizeRoles("admin"), updateCourseApproval);
// Publish an approved course
router.patch("/courses/:courseId/publish", protectRoute, authorizeRoles("admin"), publishCourse);

// Get all pending enrollments
router.get("/enrollments/pending", protectRoute, authorizeRoles("admin"), getPendingEnrollments);
// Update enrollment status (approve or reject)
router.patch("/enrollments/:enrollmentId/status", protectRoute, authorizeRoles("admin"), updateEnrollmentStatusValidator, validate, updateEnrollmentStatus);

// Create a new training requirement
router.post("/training-requirements", protectRoute, authorizeRoles("admin"), trainingRequirementValidator, validate, createTrainingRequirement);
// Get all training requirements
router.get("/training-requirements", protectRoute, authorizeRoles("admin"), getAllTrainingRequirements);
// Get a single training requirement
router.get("/training-requirements/:requirementId", protectRoute, authorizeRoles("admin"), getTrainingRequirementById);
// Update training requirement by Id
router.patch("/training-requirements/:requirementId", protectRoute, authorizeRoles("admin"), updateTrainingRequirementValidator, validate, updateTrainingRequirement);

// Get trainers matching traning-requirements
router.get("/training-requirements/:requirementId/matches", protectRoute, authorizeRoles("admin"), getTrainerMatchesController);
// Get saved trainer matches for a training requirement
router.get("/training-requirements/:requirementId/saved-matches", protectRoute, authorizeRoles("admin"), getSavedTrainerMatches);

// Shortlist or reject a trainer
router.patch("/training-requirements/:requirementId/matches/:trainerId/status", protectRoute, authorizeRoles("admin"), updateTrainerMatchStatus);
// Select and assign a trainer
router.patch("/training-requirements/:requirementId/matches/:trainerId/select", protectRoute, authorizeRoles("admin"), selectTrainer);

// Get dashboard summary for the admin
router.get("/dashboard", protectRoute, authorizeRoles("admin"), getAdminDashboard);

module.exports = router;