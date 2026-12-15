const express = require("express");

const { protectRoute } = require("../middleware/auth.middleware.js");
const authorizeRoles = require("../middleware/role.middleware.js");

const {
    createAnnouncement,
    publishAnnouncement,
    archiveAnnouncement,
    getAnnouncements,
} = require("../controllers/announcement.controller.js");

const router = express.Router();

// Get announcements for logged-in user
router.get("/", protectRoute, getAnnouncements);
// Create announcement (Admin only)
router.post("/", protectRoute, authorizeRoles("admin"), createAnnouncement);
// Publish announcement (Admin only)
router.patch("/:announcementId/publish", protectRoute, authorizeRoles("admin"), publishAnnouncement);
// Archive announcement (Admin only)
router.patch("/:announcementId/archive", protectRoute, authorizeRoles("admin"), archiveAnnouncement);

module.exports = router;