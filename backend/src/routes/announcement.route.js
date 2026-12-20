const express = require("express");

const { protectRoute } = require("../middleware/auth.middleware.js");
const authorizeRoles = require("../middleware/role.middleware.js");
const validate = require("../middleware/validate.middleware.js");
const { param, query, body } = require("express-validator");

const {
    createAnnouncement,
    publishAnnouncement,
    archiveAnnouncement,
    getAnnouncements,
    getAdminAnnouncements,
    getAnnouncementById,
    updateAnnouncement,
} = require("../controllers/announcement.controller.js");

const router = express.Router();

const announcementParam = [param("announcementId").isMongoId().withMessage("Invalid announcement ID")];
const announcementList = [
    query("page").optional().isInt({ min: 1 }).toInt(),
    query("limit").optional().isInt({ min: 1, max: 100 }).toInt(),
    query("status").optional().isIn(["draft", "published", "archived"]),
    query("targetAudience").optional().isIn(["all", "trainer", "trainee"]),
    query("search").optional().trim().isLength({ max: 200 }),
];
const announcementUpdate = [
    ...announcementParam,
    body("title").optional().isString().trim().isLength({ min: 1, max: 200 }),
    body("message").optional().isString().trim().isLength({ min: 1, max: 5000 }),
    body("targetAudience").optional().isIn(["all", "trainer", "trainee"]),
    body("expiresAt").optional({ nullable: true }).isISO8601(),
];
const announcementCreate = [
    body("title").isString().trim().isLength({ min: 1, max: 200 }),
    body("message").isString().trim().isLength({ min: 1, max: 5000 }),
    body("targetAudience").optional().isIn(["all", "trainer", "trainee"]),
    body("expiresAt").optional({ nullable: true }).isISO8601(),
];

// Fixed admin route must precede parameterized announcement routes.
router.get("/admin/all", protectRoute, authorizeRoles("admin"), announcementList, validate, getAdminAnnouncements);
// Get announcements for logged-in user
router.get("/", protectRoute, getAnnouncements);
// Create announcement (Admin only)
router.post("/", protectRoute, authorizeRoles("admin"), announcementCreate, validate, createAnnouncement);
router.get("/:announcementId", protectRoute, announcementParam, validate, getAnnouncementById);
router.patch("/:announcementId", protectRoute, authorizeRoles("admin"), announcementUpdate, validate, updateAnnouncement);
// Publish announcement (Admin only)
router.patch("/:announcementId/publish", protectRoute, authorizeRoles("admin"), announcementParam, validate, publishAnnouncement);
// Archive announcement (Admin only)
router.patch("/:announcementId/archive", protectRoute, authorizeRoles("admin"), announcementParam, validate, archiveAnnouncement);

module.exports = router;
