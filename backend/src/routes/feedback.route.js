const express = require("express");

const { protectRoute, requireApprovedTrainer } = require("../middleware/auth.middleware.js");
const authorizeRoles = require("../middleware/role.middleware.js");
const validate = require("../middleware/validate.middleware.js");
const { param } = require("express-validator");

const {
    submitFeedback,
    getMyFeedback,
    getCourseFeedback,
    updateFeedbackStatus
} = require("../controllers/feedback.controller.js");

const router = express.Router();

// Submit feedback (Trainee only)
router.post("/:courseId", protectRoute, authorizeRoles("trainee"), param("courseId").isMongoId(), validate, submitFeedback);
// Get logged-in trainee's feedback
router.get("/my", protectRoute, authorizeRoles("trainee"), getMyFeedback);
// Get feedback for a course (Trainer/Admin)
router.get("/course/:courseId", protectRoute, authorizeRoles("trainer", "admin"), requireApprovedTrainer, param("courseId").isMongoId(), validate, getCourseFeedback);
// Admin can hide or restore feedback
router.patch("/:feedbackId/status", protectRoute, authorizeRoles("admin"), param("feedbackId").isMongoId(), validate, updateFeedbackStatus);

module.exports = router;
