const express = require("express");

const { protectRoute } = require("../middleware/auth.middleware.js");
const authorizeRoles = require("../middleware/role.middleware.js");
const profileImageUpload = require("../middleware/upload.middleware.js").profileImageUpload;
const { validateUploadedFile, imageMimeTypes } = require("../middleware/upload.middleware.js");
const { profileImageUploadLimiter } = require("../middleware/userRateLimit.middleware.js");
const validate = require("../middleware/validate.middleware.js");
const { query, param } = require("express-validator");

const { requestEnrollmentValidator } = require("../validators/enrollment.validator.js");

const {
    getPublishedCourses,
    getPublishedCourseById
} = require("../controllers/course.controller.js");
const {
    getCourseAssessments,
} = require("../controllers/traineeAssessment.controller.js");
const {
    requestEnrollment,
    getMyEnrollments,
    cancelEnrollment,
} = require("../controllers/enrollment.controller.js");
const {
    getCourseModules,
    getModuleTopics,
    getTopicResources,
} = require("../controllers/traineeCourse.controller.js");
const {
    startAssessment,
    submitAssessment,
    getMyAssessmentAttempts,
    getAssessmentAttemptResult,
} = require("../controllers/assessmentAttempt.controller.js");
const { submitAssessmentValidator } = require("../validators/assessmentAttempt.validator.js");
const {
    getCourseProgress,
    markTopicCompleted,
    getMyAllCourseProgress,
} = require("../controllers/traineeProgress.controller.js");
const {
    getTraineeDashboard,
} = require("../controllers/traineeDashboard.controller.js");
const {
    getTraineeProfile,
    updateTraineeProfile,
    uploadProfileImage,
    removeProfileImage,
} = require("../controllers/profile.controller.js");
const {
    traineeProfileValidator,
} = require("../validators/profile.validator.js");

const router = express.Router();
const publishedCourseListValidator = [
    query("search")
        .optional()
        .trim()
        .isLength({ max: 200 })
        .withMessage("Search cannot exceed 200 characters"),
    query("level")
        .optional()
        .isIn(["beginner", "intermediate", "advanced"])
        .withMessage("Level must be beginner, intermediate, or advanced"),
    query("page")
        .optional()
        .isInt({ min: 1 })
        .withMessage("Page must be a positive integer")
        .toInt(),
    query("limit")
        .optional()
        .isInt({ min: 1, max: 100 })
        .withMessage("Limit must be between 1 and 100")
        .toInt(),
];

const mongoParam = (name) => param(name)
    .isMongoId()
    .withMessage(`Invalid ${name}`);

router.get("/profile", protectRoute, authorizeRoles("trainee"), getTraineeProfile);
router.put("/profile", protectRoute, authorizeRoles("trainee"), traineeProfileValidator, validate, updateTraineeProfile);
router.post("/profile/image", protectRoute, authorizeRoles("trainee"), profileImageUploadLimiter, profileImageUpload.single("file"), validateUploadedFile(imageMimeTypes, "PROFILE_IMAGE_MAX_FILE_SIZE_MB"), uploadProfileImage);
router.delete("/profile/image", protectRoute, authorizeRoles("trainee"), removeProfileImage);

// Get all published courses
router.get("/courses", protectRoute, authorizeRoles("trainee"), publishedCourseListValidator, validate, getPublishedCourses);
// Get details of a single published course
router.get("/courses/:courseId", protectRoute, authorizeRoles("trainee"), mongoParam("courseId"), validate, getPublishedCourseById);

// Request enrollment for a course by a trainee
router.post("/courses/:courseId/enroll", protectRoute, authorizeRoles("trainee"), requestEnrollmentValidator, validate, requestEnrollment);
// Get all enrollments of the logged-in trainee
router.get("/my-enrollments", protectRoute, authorizeRoles("trainee"), getMyEnrollments);
router.patch("/enrollments/:enrollmentId/cancel", protectRoute, authorizeRoles("trainee"), mongoParam("enrollmentId"), validate, cancelEnrollment);

// Get published modules of an enrolled course
router.get("/courses/:courseId/modules", protectRoute, authorizeRoles("trainee"), mongoParam("courseId"), validate, getCourseModules);
// Get published topics of a module
router.get("/courses/:courseId/modules/:moduleId/topics", protectRoute, authorizeRoles("trainee"), mongoParam("courseId"), mongoParam("moduleId"), validate, getModuleTopics);
// Get active learning resources of a topic
router.get("/courses/:courseId/modules/:moduleId/topics/:topicId/resources", protectRoute, authorizeRoles("trainee"), mongoParam("courseId"), mongoParam("moduleId"), mongoParam("topicId"), validate, getTopicResources);

// Get all assessments for a specific course for the logged-in trainee
router.get("/courses/:courseId/assessments", protectRoute, authorizeRoles("trainee"), mongoParam("courseId"), validate, getCourseAssessments);
// Start an assessment
router.post("/assessments/:assessmentId/start", protectRoute, authorizeRoles("trainee"), mongoParam("assessmentId"), validate, startAssessment);
// Submit an assessment attempt
router.post("/assessment-attempts/:attemptId/submit", protectRoute, authorizeRoles("trainee"), submitAssessmentValidator, validate, submitAssessment);
router.get("/assessment-attempts/:attemptId", protectRoute, authorizeRoles("trainee"), mongoParam("attemptId"), validate, getAssessmentAttemptResult);
// Get my attempts for a specific assessment
router.get("/assessments/:assessmentId/my-attempts", protectRoute, authorizeRoles("trainee"), mongoParam("assessmentId"), validate, getMyAssessmentAttempts);

// Get progress of all enrolled courses
router.get("/my-course-progress", protectRoute, authorizeRoles("trainee"), getMyAllCourseProgress);
// Get progress of a specific course
router.get("/courses/:courseId/progress", protectRoute, authorizeRoles("trainee"), mongoParam("courseId"), validate, getCourseProgress);
// Mark a topic as completed
router.patch("/topics/:topicId/complete", protectRoute, authorizeRoles("trainee"), mongoParam("topicId"), validate, markTopicCompleted);

// Get dashboard summary for the logged-in trainee
router.get("/dashboard", protectRoute, authorizeRoles("trainee"), getTraineeDashboard);

module.exports = router;
