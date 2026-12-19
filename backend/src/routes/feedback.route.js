const express = require("express");

const { protectRoute, requireApprovedTrainer } = require("../middleware/auth.middleware.js");
const authorizeRoles = require("../middleware/role.middleware.js");

const {
    submitFeedback,
    getMyFeedback,
    getCourseFeedback,
    updateFeedbackStatus
} = require("../controllers/feedback.controller.js");

const router = express.Router();

// Submit feedback (Trainee only)
router.post("/:courseId", protectRoute, authorizeRoles("trainee"), submitFeedback);
// Get logged-in trainee's feedback
router.get("/my", protectRoute, authorizeRoles("trainee"), getMyFeedback);
// Get feedback for a course (Trainer/Admin)
router.get("/course/:courseId", protectRoute, authorizeRoles("trainer", "admin"), requireApprovedTrainer, getCourseFeedback);
// Admin can hide or restore feedback
router.patch("/:feedbackId/status", protectRoute, authorizeRoles("admin"), updateFeedbackStatus);

module.exports = router;