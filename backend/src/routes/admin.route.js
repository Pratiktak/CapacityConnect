const express = require("express");

const { protectRoute } = require("../middleware/auth.middleware.js");
const authorizeRoles = require("../middleware/role.middleware");
const validate = require("../middleware/validate.middleware.js");
const { updateEnrollmentStatusValidator } = require("../validators/enrollment.validator.js");
const { trainingRequirementValidator, updateTrainingRequirementValidator } = require("../validators/trainingRequirement.validator.js");
const { param, body } = require("express-validator");
const {
    adminUserListValidator,
    adminTraineeListValidator,
    adminUserParamValidator,
    adminUserStatusValidator,
    trainerApprovalValidator,
} = require("../validators/adminUser.validator.js");
const {
    adminCourseListValidator,
    adminEnrollmentListValidator,
    adminCourseParamValidator,
    adminEnrollmentParamValidator,
} = require("../validators/adminCourseEnrollment.validator.js");
const {
    masterCreateValidator,
    masterUpdateValidator,
    masterListValidator,
    competencyIdValidator,
    skillIdValidator,
} = require("../validators/masterData.validator.js");
const {
    cleanupListValidator,
    cleanupTaskIdValidator,
} = require("../validators/cloudinaryCleanup.validator.js");
const {
    getCleanupTasks,
    retryCleanupTaskController,
} = require("../controllers/cloudinaryCleanup.controller.js");
const {
    getAdminTrainerDocuments,
    getAdminDocumentUrl,
    verifyTrainerDocument,
} = require("../controllers/profile.controller.js");
const {
    documentVerifyValidator,
} = require("../validators/profile.validator.js");
const {
    createCompetency,
    getCompetencies,
    getCompetencyById,
    updateCompetency,
    deleteCompetency,
    createSkill,
    getSkills,
    getSkillById,
    updateSkill,
    deleteSkill,
} = require("../controllers/masterData.controller.js");

const { 
    getPendingTrainers, 
    updateTrainerApproval, 
    getTrainerProfile, 
    getAllTrainers,
    getPendingCourses,
    updateCourseApproval,
    publishCourse,
    getPendingEnrollments,
    updateEnrollmentStatus,
    getUsers,
    getTrainees,
    getUserById,
    updateUserStatus,
    getAdminCourses,
    getAdminCourseById,
    unpublishAdminCourse,
    archiveAdminCourse,
    getAdminEnrollments,
    getAdminEnrollmentById
} = require("../controllers/admin.controller.js");
const { 
    createTrainingRequirement, 
    getAllTrainingRequirements, 
    getTrainingRequirementById, 
    updateTrainingRequirement,
    closeTrainingRequirement,
} = require("../controllers/trainingRequirement.controller.js");
const {
    getTrainerMatchesController,
    getEligibleTrainersForReassignmentController,
} = require("../controllers/trainerMatching.controller.js");
const { getSavedTrainerMatches } = require("../controllers/savedTrainerMatch.controller.js");
const {
    updateTrainerMatchStatus,
    selectTrainer,
    reassignTrainer,
} = require("../controllers/trainerSelection.controller.js");
const {
    getAdminDashboard,
} = require("../controllers/adminDashboard.controller.js");
const {
    getAdminCertificates,
    revokeCertificate,
    getAdminFeedback,
} = require("../controllers/adminCertificateFeedback.controller.js");
const {
    adminCertificateListValidator,
    adminCertificateParamValidator,
    revokeCertificateValidator,
    adminFeedbackListValidator,
} = require("../validators/adminCertificateFeedback.validator.js");
const {
    getCourseReport,
    getEnrollmentReport,
    getAssessmentReport,
    getCompletionReport,
    getTraineePerformance,
} = require("../controllers/adminReports.controller.js");
const {
    courseReportValidator,
    enrollmentReportValidator,
    assessmentReportValidator,
    completionReportValidator,
    traineePerformanceValidator,
} = require("../validators/adminReports.validator.js");
const {
    trainerMatchLimiter,
    adminReportsLimiter,
} = require("../middleware/userRateLimit.middleware.js");

const router = express.Router();

router.get("/reports/courses", protectRoute, authorizeRoles("admin"), adminReportsLimiter, courseReportValidator, validate, getCourseReport);
router.get("/reports/enrollments", protectRoute, authorizeRoles("admin"), adminReportsLimiter, enrollmentReportValidator, validate, getEnrollmentReport);
router.get("/reports/assessments", protectRoute, authorizeRoles("admin"), adminReportsLimiter, assessmentReportValidator, validate, getAssessmentReport);
router.get("/reports/completion", protectRoute, authorizeRoles("admin"), adminReportsLimiter, completionReportValidator, validate, getCompletionReport);
router.get("/trainees/:traineeId/performance", protectRoute, authorizeRoles("admin"), adminReportsLimiter, traineePerformanceValidator, validate, getTraineePerformance);

router.get(
    "/certificates",
    protectRoute,
    authorizeRoles("admin"),
    adminCertificateListValidator,
    validate,
    getAdminCertificates
);
router.patch(
    "/certificates/:id/revoke",
    protectRoute,
    authorizeRoles("admin"),
    revokeCertificateValidator,
    validate,
    revokeCertificate
);
router.get(
    "/feedback",
    protectRoute,
    authorizeRoles("admin"),
    adminFeedbackListValidator,
    validate,
    getAdminFeedback
);

router.get(
    "/cloudinary-cleanup",
    protectRoute,
    authorizeRoles("admin"),
    cleanupListValidator,
    validate,
    getCleanupTasks
);
router.post(
    "/cloudinary-cleanup/:taskId/retry",
    protectRoute,
    authorizeRoles("admin"),
    cleanupTaskIdValidator,
    validate,
    retryCleanupTaskController
);

router.get(
    "/trainers/:trainerId/documents",
    protectRoute,
    authorizeRoles("admin"),
    param("trainerId").isMongoId(),
    validate,
    getAdminTrainerDocuments
);
router.get(
    "/trainers/:trainerId/documents/:docId/url",
    protectRoute,
    authorizeRoles("admin"),
    param("trainerId").isMongoId(),
    param("docId").isMongoId(),
    validate,
    getAdminDocumentUrl
);
router.patch(
    "/trainers/:trainerId/documents/:docId/verify",
    protectRoute,
    authorizeRoles("admin"),
    param("trainerId").isMongoId(),
    param("docId").isMongoId(),
    documentVerifyValidator,
    validate,
    verifyTrainerDocument
);

router.post("/competencies", protectRoute, authorizeRoles("admin"), masterCreateValidator, validate, createCompetency);
router.get("/competencies", protectRoute, authorizeRoles("admin"), masterListValidator, validate, getCompetencies);
router.get("/competencies/:competencyId", protectRoute, authorizeRoles("admin"), competencyIdValidator, validate, getCompetencyById);
router.put("/competencies/:competencyId", protectRoute, authorizeRoles("admin"), competencyIdValidator, masterUpdateValidator, validate, updateCompetency);
router.delete("/competencies/:competencyId", protectRoute, authorizeRoles("admin"), competencyIdValidator, validate, deleteCompetency);

router.post("/skills", protectRoute, authorizeRoles("admin"), masterCreateValidator, validate, createSkill);
router.get("/skills", protectRoute, authorizeRoles("admin"), masterListValidator, validate, getSkills);
router.get("/skills/:skillId", protectRoute, authorizeRoles("admin"), skillIdValidator, validate, getSkillById);
router.put("/skills/:skillId", protectRoute, authorizeRoles("admin"), skillIdValidator, masterUpdateValidator, validate, updateSkill);
router.delete("/skills/:skillId", protectRoute, authorizeRoles("admin"), skillIdValidator, validate, deleteSkill);

// Get all pending trainers
router.get("/pending-trainers", protectRoute, authorizeRoles("admin"), getPendingTrainers);
// Update trainer approval
router.patch("/trainers/:trainerId/approval", protectRoute, authorizeRoles("admin"), trainerApprovalValidator, validate, updateTrainerApproval);
// Get complete trainer profile
router.get("/trainers/:trainerId/profile", protectRoute, authorizeRoles("admin"), param("trainerId").isMongoId().withMessage("Invalid trainer ID"), validate, getTrainerProfile);
// Get all trainers 
router.get("/trainers", protectRoute, authorizeRoles("admin"), getAllTrainers);

// Phase 4A admin user management
router.get("/users", protectRoute, authorizeRoles("admin"), adminUserListValidator, validate, getUsers);
router.get("/trainees", protectRoute, authorizeRoles("admin"), adminTraineeListValidator, validate, getTrainees);
router.get("/users/:userId", protectRoute, authorizeRoles("admin"), adminUserParamValidator, validate, getUserById);
router.patch("/users/:userId/status", protectRoute, authorizeRoles("admin"), adminUserStatusValidator, validate, updateUserStatus);

// Phase 4B admin course management
router.get("/courses", protectRoute, authorizeRoles("admin"), adminCourseListValidator, validate, getAdminCourses);
// Static course routes must be registered before the course detail parameter route
router.get("/courses/pending", protectRoute, authorizeRoles("admin"), getPendingCourses);
router.get("/courses/:courseId", protectRoute, authorizeRoles("admin"), adminCourseParamValidator, validate, getAdminCourseById);
router.patch("/courses/:courseId/unpublish", protectRoute, authorizeRoles("admin"), adminCourseParamValidator, validate, unpublishAdminCourse);
router.patch("/courses/:courseId/archive", protectRoute, authorizeRoles("admin"), adminCourseParamValidator, validate, archiveAdminCourse);

// Approve or reject a submitted course
router.patch("/courses/:courseId/approval", protectRoute, authorizeRoles("admin"), param("courseId").isMongoId(), validate, updateCourseApproval);
// Publish an approved course
router.patch("/courses/:courseId/publish", protectRoute, authorizeRoles("admin"), param("courseId").isMongoId(), validate, publishCourse);

// Get all pending enrollments
router.get("/enrollments/pending", protectRoute, authorizeRoles("admin"), getPendingEnrollments);
// Update enrollment status (approve or reject)
router.patch("/enrollments/:enrollmentId/status", protectRoute, authorizeRoles("admin"), updateEnrollmentStatusValidator, validate, updateEnrollmentStatus);

// Phase 4B admin enrollment management
router.get("/enrollments", protectRoute, authorizeRoles("admin"), adminEnrollmentListValidator, validate, getAdminEnrollments);
router.get("/enrollments/:enrollmentId", protectRoute, authorizeRoles("admin"), adminEnrollmentParamValidator, validate, getAdminEnrollmentById);

// Create a new training requirement
router.post("/training-requirements", protectRoute, authorizeRoles("admin"), trainingRequirementValidator, validate, createTrainingRequirement);
// Get all training requirements
router.get("/training-requirements", protectRoute, authorizeRoles("admin"), getAllTrainingRequirements);
// Get a single training requirement
router.get("/training-requirements/:requirementId", protectRoute, authorizeRoles("admin"), param("requirementId").isMongoId(), validate, getTrainingRequirementById);
// Update training requirement by Id
router.patch("/training-requirements/:requirementId", protectRoute, authorizeRoles("admin"), updateTrainingRequirementValidator, validate, updateTrainingRequirement);
router.patch(
    "/training-requirements/:requirementId/close",
    protectRoute,
    authorizeRoles("admin"),
    param("requirementId").isMongoId().withMessage("Invalid training requirement ID"),
    validate,
    closeTrainingRequirement
);

// Get trainers matching traning-requirements
router.get("/training-requirements/:requirementId/matches", protectRoute, authorizeRoles("admin"), trainerMatchLimiter, param("requirementId").isMongoId(), validate, getTrainerMatchesController);
router.get("/training-requirements/:requirementId/reassignment-trainers", protectRoute, authorizeRoles("admin"), param("requirementId").isMongoId(), validate, getEligibleTrainersForReassignmentController);
// Get saved trainer matches for a training requirement
router.get("/training-requirements/:requirementId/saved-matches", protectRoute, authorizeRoles("admin"), param("requirementId").isMongoId(), validate, getSavedTrainerMatches);

// Shortlist or reject a trainer
router.patch("/training-requirements/:requirementId/matches/:trainerId/status", protectRoute, authorizeRoles("admin"), param("requirementId").isMongoId(), param("trainerId").isMongoId(), validate, updateTrainerMatchStatus);
// Select and assign a trainer
router.patch("/training-requirements/:requirementId/matches/:trainerId/select", protectRoute, authorizeRoles("admin"), param("requirementId").isMongoId(), param("trainerId").isMongoId(), validate, selectTrainer);
router.patch(
    "/training-requirements/:requirementId/reassign",
    protectRoute,
    authorizeRoles("admin"),
    param("requirementId").isMongoId(),
    body("trainerId").isMongoId().withMessage("Invalid trainer ID"),
    body("reason").isString().trim().notEmpty().isLength({ max: 1000 }).withMessage("Reason must be text between 1 and 1000 characters"),
    validate,
    reassignTrainer
);

// Get dashboard summary for the admin
router.get("/dashboard", protectRoute, authorizeRoles("admin"), getAdminDashboard);

module.exports = router;
