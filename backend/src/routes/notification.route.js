const express = require("express");
const { param } = require("express-validator");

const { protectRoute } = require("../middleware/auth.middleware.js");
const validate = require("../middleware/validate.middleware.js");

const {
    getMyNotifications,
    markNotificationAsRead,
    markAllNotificationsAsRead,
    getUnreadNotificationCount,
    deleteNotification,
} = require("../controllers/notification.controller.js");

const router = express.Router();

// Get all notifications for logged-in user
router.get("/", protectRoute, getMyNotifications);
// Get unread notification count
router.get("/unread-count", protectRoute, getUnreadNotificationCount);
// Mark all notifications as read
router.patch("/read-all", protectRoute, markAllNotificationsAsRead);
// Mark one notification as read
router.patch("/:notificationId/read", protectRoute, param("notificationId").isMongoId().withMessage("Invalid notification ID"), validate, markNotificationAsRead);
// Delete one notification owned by the authenticated user
router.delete(
    "/:notificationId",
    protectRoute,
    param("notificationId").isMongoId().withMessage("Invalid notification ID"),
    validate,
    deleteNotification
);

module.exports = router;
