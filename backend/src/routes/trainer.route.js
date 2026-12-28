const express = require("express");

const router = express.Router();

const { protectRoute, requireApprovedTrainer } = require("../middleware/auth.middleware.js");
const authorizeRoles = require("../middleware/role.middleware.js");
const upload = require("../middleware/upload.middleware.js");
const validate = require("../middleware/validate.middleware.js");
const uploadDocument = require("../middleware/upload.middleware.js").documentUpload;
const profileImageUpload = require("../middleware/upload.middleware.js").profileImageUpload;
const { validateUploadedFile, allowedUploadMimeTypes, documentMimeTypes, imageMimeTypes } = require("../middleware/upload.middleware.js");
const {
    trainerDocumentUploadLimiter,
    learningResourceUploadLimiter,
    profileImageUploadLimiter,
} = require("../middleware/userRateLimit.middleware.js");
const { param } = require("express-validator");

const {
    createCourseValidator,
} = require("../validators/course.validator.js");
const {
    createCourseModuleValidator,
} = require("../validators/courseModule.validator.js");
const {
    createCourseTopicValidator,
} = require("../validators/courseTopic.validator.js");
const {
    createLearningResourceValidator,
} = require("../validators/learningResource.validator.js");
const {
    createAssessmentValidator,
} = require("../validators/assessment.validator.js");
const {
    updateCourseValidator: trainerUpdateCourseValidator,
    updateModuleValidator,
    reorderValidator,
    reorderTopicValidator,
    updateTopicValidator,
    updateResourceValidator,
    updateAssessmentValidator,
    mongoParam,
} = require("../validators/trainerContent.validator.js");

const {
    getAssignedRequirements,
} = require("../controllers/trainer.controller.js");
const {
    createCourse,
    getMyCourses,
    submitCourse,
    updateTrainerCourse,
    deleteTrainerCourse,
} = require("../controllers/course.controller.js");
const {
    createCourseModule,
    getCourseModules,
    publishCourseModule,
    updateTrainerModule,
    deleteTrainerModule,
    reorderTrainerModule,
    unpublishTrainerModule,
} = require("../controllers/courseModule.controller.js");
const {
    createCourseTopic,
    getModuleTopics,
    publishCourseTopic,
    updateTrainerTopic,
    deleteTrainerTopic,
    reorderTrainerTopic,
    unpublishTrainerTopic,
} = require("../controllers/courseTopic.controller.js");
const {
    createLearningResource,
    getTopicResources,
    archiveLearningResource,
    updateTrainerResource,
    deleteTrainerResource,
} = require("../controllers/learningResource.controller.js");
const {
    createAssessment,
    getCourseAssessments,
    publishAssessment,
    updateTrainerAssessment,
    deleteTrainerAssessment,
    unpublishTrainerAssessment,
    archiveTrainerAssessment,
} = require("../controllers/assessment.controller.js");
const {
    getTrainerDashboard,
} = require("../controllers/trainerDashboard.controller.js");
const {
    getTrainerCourseEnrollments,
    getTrainerCourseProgress,
    getTrainerAssessmentAttempts,
    getTrainerCourseAnalytics,
} = require("../controllers/trainerMonitoring.controller.js");
const {
    courseMonitoringParam,
    assessmentAttemptsParam,
} = require("../validators/trainerMonitoring.validator.js");
const {
    getTrainerProfile,
    updateTrainerProfile,
    addSubresource,
    updateSubresource,
    deleteSubresource,
    uploadTrainerDocument,
    getTrainerDocumentUrl,
    deleteTrainerDocument,
    updateTrainerDocument,
    replaceTrainerDocument,
    uploadProfileImage,
    removeProfileImage,
} = require("../controllers/profile.controller.js");
const {
    trainerProfileValidator,
    qualificationValidator,
    skillValidator,
    certificateValidator,
    experienceValidator,
    skillUpdateValidator,
    documentValidator,
    documentUpdateValidator,
    documentReplacementValidator,
    qualificationUpdateValidator,
    certificateUpdateValidator,
    experienceUpdateValidator,
} = require("../validators/profile.validator.js");

const profileRouterParam = (name) => param(name).isMongoId().withMessage(`Invalid ${name}`);

router.get("/profile", protectRoute, authorizeRoles("trainer"), getTrainerProfile);
router.put("/profile", protectRoute, authorizeRoles("trainer"), trainerProfileValidator, validate, updateTrainerProfile);
router.post("/profile/image", protectRoute, authorizeRoles("trainer"), profileImageUploadLimiter, profileImageUpload.single("file"), validateUploadedFile(imageMimeTypes, "PROFILE_IMAGE_MAX_FILE_SIZE_MB"), uploadProfileImage);
router.delete("/profile/image", protectRoute, authorizeRoles("trainer"), removeProfileImage);

router.post("/profile/qualifications", protectRoute, authorizeRoles("trainer"), qualificationValidator, validate, addSubresource("qualifications"));
router.patch("/profile/qualifications/:id", protectRoute, authorizeRoles("trainer"), profileRouterParam("id"), qualificationUpdateValidator, validate, updateSubresource("qualifications"));
router.delete("/profile/qualifications/:id", protectRoute, authorizeRoles("trainer"), profileRouterParam("id"), validate, deleteSubresource("qualifications"));

router.post("/profile/skills", protectRoute, authorizeRoles("trainer"), skillValidator, validate, addSubresource("skills"));
router.patch("/profile/skills/:id", protectRoute, authorizeRoles("trainer"), profileRouterParam("id"), skillUpdateValidator, validate, updateSubresource("skills"));
router.delete("/profile/skills/:id", protectRoute, authorizeRoles("trainer"), profileRouterParam("id"), validate, deleteSubresource("skills"));

router.post("/profile/certificates", protectRoute, authorizeRoles("trainer"), certificateValidator, validate, addSubresource("certificates"));
router.patch("/profile/certificates/:id", protectRoute, authorizeRoles("trainer"), profileRouterParam("id"), certificateUpdateValidator, validate, updateSubresource("certificates"));
router.delete("/profile/certificates/:id", protectRoute, authorizeRoles("trainer"), profileRouterParam("id"), validate, deleteSubresource("certificates"));

router.post("/profile/experience", protectRoute, authorizeRoles("trainer"), experienceValidator, validate, addSubresource("experience"));
router.patch("/profile/experience/:id", protectRoute, authorizeRoles("trainer"), profileRouterParam("id"), experienceUpdateValidator, validate, updateSubresource("experience"));
router.delete("/profile/experience/:id", protectRoute, authorizeRoles("trainer"), profileRouterParam("id"), validate, deleteSubresource("experience"));

router.post("/profile/documents", protectRoute, authorizeRoles("trainer"), trainerDocumentUploadLimiter, uploadDocument.single("file"), validateUploadedFile(documentMimeTypes, "DOCUMENT_UPLOAD_MAX_FILE_SIZE_MB"), documentValidator, validate, uploadTrainerDocument);
router.get("/profile/documents/:docId/url", protectRoute, authorizeRoles("trainer"), mongoParam("docId"), validate, getTrainerDocumentUrl);
router.patch("/profile/documents/:docId", protectRoute, authorizeRoles("trainer"), mongoParam("docId"), documentUpdateValidator, validate, updateTrainerDocument);
router.put("/profile/documents/:docId", protectRoute, authorizeRoles("trainer"), trainerDocumentUploadLimiter, uploadDocument.single("file"), validateUploadedFile(documentMimeTypes, "DOCUMENT_UPLOAD_MAX_FILE_SIZE_MB"), mongoParam("docId"), documentReplacementValidator, validate, replaceTrainerDocument);
router.delete("/profile/documents/:docId", protectRoute, authorizeRoles("trainer"), mongoParam("docId"), validate, deleteTrainerDocument);

// Get assigned training requirements
router.get("/assigned-requirements", protectRoute, authorizeRoles("trainer"), requireApprovedTrainer, getAssignedRequirements);

// Create a course for an assigned requirement
router.post("/assigned-requirements/:requirementId/courses", protectRoute, authorizeRoles("trainer"), requireApprovedTrainer, createCourseValidator, validate, createCourse);
// Get courses created by the logged-in trainer
router.get("/my-courses", protectRoute, authorizeRoles("trainer"), requireApprovedTrainer, getMyCourses);
// Submit a course for admin approval
router.patch("/my-courses/:courseId/submit", protectRoute, authorizeRoles("trainer"), requireApprovedTrainer, mongoParam("courseId"), validate, submitCourse);
router.get("/my-courses/:courseId/enrollments", protectRoute, authorizeRoles("trainer"), requireApprovedTrainer, courseMonitoringParam, validate, getTrainerCourseEnrollments);
router.get("/my-courses/:courseId/progress", protectRoute, authorizeRoles("trainer"), requireApprovedTrainer, courseMonitoringParam, validate, getTrainerCourseProgress);
router.get("/my-courses/:courseId/assessments/:assessmentId/attempts", protectRoute, authorizeRoles("trainer"), requireApprovedTrainer, assessmentAttemptsParam, validate, getTrainerAssessmentAttempts);
router.get("/my-courses/:courseId/analytics", protectRoute, authorizeRoles("trainer"), requireApprovedTrainer, courseMonitoringParam, validate, getTrainerCourseAnalytics);

// Create a module for a course owned by the logged-in trainer
router.post("/my-courses/:courseId/modules", protectRoute, authorizeRoles("trainer"), requireApprovedTrainer, createCourseModuleValidator, validate, createCourseModule);
// Get modules for a course owned by the logged-in trainer
router.get("/my-courses/:courseId/modules", protectRoute, authorizeRoles("trainer"), requireApprovedTrainer, mongoParam("courseId"), validate, getCourseModules);
// Publish a course module
router.patch("/my-courses/modules/:moduleId/publish", protectRoute, authorizeRoles("trainer"), requireApprovedTrainer, mongoParam("moduleId"), validate, publishCourseModule);

// Create a topic within a module owned by the logged-in trainer
router.post("/my-courses/modules/:moduleId/topics", protectRoute, authorizeRoles("trainer"), requireApprovedTrainer, createCourseTopicValidator, validate, createCourseTopic);
// Get topics for a module belonging to the logged-in trainer
router.get("/my-courses/modules/:moduleId/topics", protectRoute, authorizeRoles("trainer"), requireApprovedTrainer, mongoParam("moduleId"), validate, getModuleTopics);
// Publish a course topic
router.patch("/my-courses/topics/:topicId/publish", protectRoute, authorizeRoles("trainer"), requireApprovedTrainer, mongoParam("topicId"), validate, publishCourseTopic);

// Create a learning resource for a topic owned by the logged-in trainer
router.post("/my-courses/topics/:topicId/resources", protectRoute, authorizeRoles("trainer"), requireApprovedTrainer, learningResourceUploadLimiter, upload.single("file"), validateUploadedFile(allowedUploadMimeTypes, "UPLOAD_MAX_FILE_SIZE_MB"), createLearningResourceValidator, validate, createLearningResource);
// Get learning resources for a topic belonging to the logged-in trainer
router.get("/my-courses/topics/:topicId/resources", protectRoute, authorizeRoles("trainer"), requireApprovedTrainer, mongoParam("topicId"), validate, getTopicResources);
// Archive a learning resource for a topic owned by the logged-in trainer
router.patch("/my-courses/resources/:resourceId/archive", protectRoute, authorizeRoles("trainer"), requireApprovedTrainer, mongoParam("resourceId"), validate, archiveLearningResource);

// create course-level or module-level MCQ assessments
router.post("/my-courses/:courseId/assessments", protectRoute, authorizeRoles("trainer"), requireApprovedTrainer, createAssessmentValidator, validate, createAssessment);
// Get assessments for a specific course created by the logged-in trainer  
router.get("/my-courses/:courseId/assessments", protectRoute, authorizeRoles("trainer"), requireApprovedTrainer, mongoParam("courseId"), validate, getCourseAssessments);
// Publish an assessment for a specific course created by the logged-in trainer
router.patch("/my-courses/assessments/:assessmentId/publish", protectRoute, authorizeRoles("trainer"), requireApprovedTrainer, mongoParam("assessmentId"), validate, publishAssessment);

// Phase 4C content CRUD aliases
router.patch("/courses/:courseId", protectRoute, authorizeRoles("trainer"), requireApprovedTrainer, trainerUpdateCourseValidator, validate, updateTrainerCourse);
router.delete("/courses/:courseId", protectRoute, authorizeRoles("trainer"), requireApprovedTrainer, mongoParam("courseId"), validate, deleteTrainerCourse);
router.patch("/my-courses/:courseId", protectRoute, authorizeRoles("trainer"), requireApprovedTrainer, trainerUpdateCourseValidator, validate, updateTrainerCourse);
router.delete("/my-courses/:courseId", protectRoute, authorizeRoles("trainer"), requireApprovedTrainer, mongoParam("courseId"), validate, deleteTrainerCourse);

router.patch("/modules/:moduleId", protectRoute, authorizeRoles("trainer"), requireApprovedTrainer, updateModuleValidator, validate, updateTrainerModule);
router.delete("/modules/:moduleId", protectRoute, authorizeRoles("trainer"), requireApprovedTrainer, mongoParam("moduleId"), validate, deleteTrainerModule);
router.patch("/modules/:moduleId/reorder", protectRoute, authorizeRoles("trainer"), requireApprovedTrainer, reorderValidator, validate, reorderTrainerModule);
router.patch("/modules/:moduleId/unpublish", protectRoute, authorizeRoles("trainer"), requireApprovedTrainer, mongoParam("moduleId"), validate, unpublishTrainerModule);
router.patch("/my-courses/modules/:moduleId", protectRoute, authorizeRoles("trainer"), requireApprovedTrainer, updateModuleValidator, validate, updateTrainerModule);
router.delete("/my-courses/modules/:moduleId", protectRoute, authorizeRoles("trainer"), requireApprovedTrainer, mongoParam("moduleId"), validate, deleteTrainerModule);
router.patch("/my-courses/modules/:moduleId/reorder", protectRoute, authorizeRoles("trainer"), requireApprovedTrainer, reorderValidator, validate, reorderTrainerModule);
router.patch("/my-courses/modules/:moduleId/unpublish", protectRoute, authorizeRoles("trainer"), requireApprovedTrainer, mongoParam("moduleId"), validate, unpublishTrainerModule);

router.patch("/topics/:topicId", protectRoute, authorizeRoles("trainer"), requireApprovedTrainer, updateTopicValidator, validate, updateTrainerTopic);
router.delete("/topics/:topicId", protectRoute, authorizeRoles("trainer"), requireApprovedTrainer, mongoParam("topicId"), validate, deleteTrainerTopic);
router.patch("/topics/:topicId/reorder", protectRoute, authorizeRoles("trainer"), requireApprovedTrainer, reorderTopicValidator, validate, reorderTrainerTopic);
router.patch("/topics/:topicId/unpublish", protectRoute, authorizeRoles("trainer"), requireApprovedTrainer, mongoParam("topicId"), validate, unpublishTrainerTopic);
router.patch("/my-courses/topics/:topicId", protectRoute, authorizeRoles("trainer"), requireApprovedTrainer, updateTopicValidator, validate, updateTrainerTopic);
router.delete("/my-courses/topics/:topicId", protectRoute, authorizeRoles("trainer"), requireApprovedTrainer, mongoParam("topicId"), validate, deleteTrainerTopic);
router.patch("/my-courses/topics/:topicId/reorder", protectRoute, authorizeRoles("trainer"), requireApprovedTrainer, reorderTopicValidator, validate, reorderTrainerTopic);
router.patch("/my-courses/topics/:topicId/unpublish", protectRoute, authorizeRoles("trainer"), requireApprovedTrainer, mongoParam("topicId"), validate, unpublishTrainerTopic);

router.patch("/resources/:resourceId", protectRoute, authorizeRoles("trainer"), requireApprovedTrainer, updateResourceValidator, validate, updateTrainerResource);
router.delete("/resources/:resourceId", protectRoute, authorizeRoles("trainer"), requireApprovedTrainer, mongoParam("resourceId"), validate, deleteTrainerResource);
router.patch("/my-courses/resources/:resourceId", protectRoute, authorizeRoles("trainer"), requireApprovedTrainer, updateResourceValidator, validate, updateTrainerResource);
router.delete("/my-courses/resources/:resourceId", protectRoute, authorizeRoles("trainer"), requireApprovedTrainer, mongoParam("resourceId"), validate, deleteTrainerResource);

router.patch("/assessments/:assessmentId", protectRoute, authorizeRoles("trainer"), requireApprovedTrainer, updateAssessmentValidator, validate, updateTrainerAssessment);
router.delete("/assessments/:assessmentId", protectRoute, authorizeRoles("trainer"), requireApprovedTrainer, mongoParam("assessmentId"), validate, deleteTrainerAssessment);
router.patch("/assessments/:assessmentId/unpublish", protectRoute, authorizeRoles("trainer"), requireApprovedTrainer, mongoParam("assessmentId"), validate, unpublishTrainerAssessment);
router.patch("/assessments/:assessmentId/archive", protectRoute, authorizeRoles("trainer"), requireApprovedTrainer, mongoParam("assessmentId"), validate, archiveTrainerAssessment);
router.patch("/my-courses/assessments/:assessmentId", protectRoute, authorizeRoles("trainer"), requireApprovedTrainer, updateAssessmentValidator, validate, updateTrainerAssessment);
router.delete("/my-courses/assessments/:assessmentId", protectRoute, authorizeRoles("trainer"), requireApprovedTrainer, mongoParam("assessmentId"), validate, deleteTrainerAssessment);
router.patch("/my-courses/assessments/:assessmentId/unpublish", protectRoute, authorizeRoles("trainer"), requireApprovedTrainer, mongoParam("assessmentId"), validate, unpublishTrainerAssessment);
router.patch("/my-courses/assessments/:assessmentId/archive", protectRoute, authorizeRoles("trainer"), requireApprovedTrainer, mongoParam("assessmentId"), validate, archiveTrainerAssessment);

// Get dashboard summary for the logged-in trainer
router.get("/dashboard", protectRoute, authorizeRoles("trainer"), requireApprovedTrainer, getTrainerDashboard);

module.exports = router;
