const express = require("express");

const router = express.Router();

const { protectRoute } = require("../middleware/auth.middleware.js");
const authorizeRoles = require("../middleware/role.middleware.js");
const upload = require("../middleware/upload.middleware.js");
const validate = require("../middleware/validate.middleware.js");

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
    getAssignedRequirements,
} = require("../controllers/trainer.controller.js");
const {
    createCourse,
    getMyCourses,
    submitCourse
} = require("../controllers/course.controller.js");
const {
    createCourseModule,
    getCourseModules,
    publishCourseModule,
} = require("../controllers/courseModule.controller.js");
const {
    createCourseTopic,
    getModuleTopics,
    publishCourseTopic,
} = require("../controllers/courseTopic.controller.js");
const {
    createLearningResource,
    getTopicResources,
    archiveLearningResource
} = require("../controllers/learningResource.controller.js");
const {
    createAssessment,
    getCourseAssessments,
    publishAssessment
} = require("../controllers/assessment.controller.js");
const {
    getTrainerDashboard,
} = require("../controllers/trainerDashboard.controller.js");

// Get assigned training requirements
router.get("/assigned-requirements", protectRoute, authorizeRoles("trainer"), getAssignedRequirements);

// Create a course for an assigned requirement
router.post("/assigned-requirements/:requirementId/courses", protectRoute, authorizeRoles("trainer"), createCourseValidator, validate, createCourse);
// Get courses created by the logged-in trainer
router.get("/my-courses", protectRoute, authorizeRoles("trainer"), getMyCourses);
// Submit a course for admin approval
router.patch("/my-courses/:courseId/submit", protectRoute, authorizeRoles("trainer"), submitCourse);

// Create a module for a course owned by the logged-in trainer
router.post("/my-courses/:courseId/modules", protectRoute, authorizeRoles("trainer"), createCourseModuleValidator, validate, createCourseModule);
// Get modules for a course owned by the logged-in trainer
router.get("/my-courses/:courseId/modules", protectRoute, authorizeRoles("trainer"), getCourseModules);
// Publish a course module
router.patch("/my-courses/modules/:moduleId/publish", protectRoute, authorizeRoles("trainer"), publishCourseModule);

// Create a topic within a module owned by the logged-in trainer
router.post("/my-courses/modules/:moduleId/topics", protectRoute, authorizeRoles("trainer"), createCourseTopicValidator, validate, createCourseTopic);
// Get topics for a module belonging to the logged-in trainer
router.get("/my-courses/modules/:moduleId/topics", protectRoute, authorizeRoles("trainer"), getModuleTopics);
// Publish a course topic
router.patch("/my-courses/topics/:topicId/publish", protectRoute, authorizeRoles("trainer"), publishCourseTopic);

// Create a learning resource for a topic owned by the logged-in trainer
router.post("/my-courses/topics/:topicId/resources", protectRoute, authorizeRoles("trainer"), upload.single("file"), createLearningResourceValidator, validate, createLearningResource);
// Get learning resources for a topic belonging to the logged-in trainer
router.get("/my-courses/topics/:topicId/resources", protectRoute, authorizeRoles("trainer"), getTopicResources);
// Archive a learning resource for a topic owned by the logged-in trainer
router.patch("/my-courses/resources/:resourceId/archive", protectRoute, authorizeRoles("trainer"), archiveLearningResource);

// create course-level or module-level MCQ assessments
router.post("/my-courses/:courseId/assessments", protectRoute, authorizeRoles("trainer"), createAssessmentValidator, validate, createAssessment);
// Get assessments for a specific course created by the logged-in trainer  
router.get("/my-courses/:courseId/assessments", protectRoute, authorizeRoles("trainer"), getCourseAssessments);
// Publish an assessment for a specific course created by the logged-in trainer
router.patch("/my-courses/assessments/:assessmentId/publish", protectRoute, authorizeRoles("trainer"), publishAssessment);

// Get dashboard summary for the logged-in trainer
router.get("/dashboard", protectRoute, authorizeRoles("trainer"), getTrainerDashboard);

module.exports = router;
