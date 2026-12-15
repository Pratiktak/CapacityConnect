const express = require("express");

const { protectRoute } = require("../middleware/auth.middleware.js");

const {
    getMyNotifications,
    markNotificationAsRead,
    markAllNotificationsAsRead,
    getUnreadNotificationCount,
} = require("../controllers/notification.controller.js");

const router = express.Router();

// Get all notifications for logged-in user
router.get("/", protectRoute, getMyNotifications);
// Get unread notification count
router.get("/unread-count", protectRoute, getUnreadNotificationCount);
// Mark all notifications as read
router.patch("/read-all", protectRoute, markAllNotificationsAsRead);
// Mark one notification as read
router.patch("/:notificationId/read", protectRoute, markNotificationAsRead);

module.exports = router;