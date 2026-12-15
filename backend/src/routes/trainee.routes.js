const express = require("express");

const { protectRoute } = require("../middleware/auth.middleware.js");
const authorizeRoles = require("../middleware/role.middleware.js");
const validate = require("../middleware/validate.middleware.js");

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
} = require("../controllers/assessmentAttempt.controller.js");
const {
    getCourseProgress,
    markTopicCompleted,
    getMyAllCourseProgress,
} = require("../controllers/traineeProgress.controller.js");
const {
    getTraineeDashboard,
} = require("../controllers/traineeDashboard.controller.js");

const router = express.Router();

// Get all published courses
router.get("/courses", protectRoute, authorizeRoles("trainee"), getPublishedCourses);
// Get details of a single published course
router.get("/courses/:courseId", protectRoute, authorizeRoles("trainee"), getPublishedCourseById);

// Request enrollment for a course by a trainee
router.post("/courses/:courseId/enroll", protectRoute, authorizeRoles("trainee"), requestEnrollmentValidator, validate, requestEnrollment);
// Get all enrollments of the logged-in trainee
router.get("/my-enrollments", protectRoute, authorizeRoles("trainee"), getMyEnrollments);

// Get published modules of an enrolled course
router.get("/courses/:courseId/modules", protectRoute, authorizeRoles("trainee"), getCourseModules);
// Get published topics of a module
router.get("/courses/:courseId/modules/:moduleId/topics", protectRoute, authorizeRoles("trainee"), getModuleTopics);
// Get active learning resources of a topic
router.get("/courses/:courseId/modules/:moduleId/topics/:topicId/resources", protectRoute, authorizeRoles("trainee"), getTopicResources);

// Get all assessments for a specific course for the logged-in trainee
router.get("/courses/:courseId/assessments", protectRoute, authorizeRoles("trainee"), getCourseAssessments);
// Start an assessment
router.post("/assessments/:assessmentId/start", protectRoute, authorizeRoles("trainee"), startAssessment);
// Submit an assessment attempt
router.post("/assessment-attempts/:attemptId/submit", protectRoute, authorizeRoles("trainee"), submitAssessment);
// Get my attempts for a specific assessment
router.get("/assessments/:assessmentId/my-attempts", protectRoute, authorizeRoles("trainee"), getMyAssessmentAttempts);

// Get progress of all enrolled courses
router.get("/my-course-progress", protectRoute, authorizeRoles("trainee"), getMyAllCourseProgress);
// Get progress of a specific course
router.get("/courses/:courseId/progress", protectRoute, authorizeRoles("trainee"), getCourseProgress);
// Mark a topic as completed
router.patch("/topics/:topicId/complete", protectRoute, authorizeRoles("trainee"), markTopicCompleted);

// Get dashboard summary for the logged-in trainee
router.get("/dashboard", protectRoute, authorizeRoles("trainee"), getTraineeDashboard);

module.exports = router;