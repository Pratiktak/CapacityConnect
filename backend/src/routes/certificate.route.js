const express = require("express");

const { protectRoute } = require("../middleware/auth.middleware.js");
const authorizeRoles = require("../middleware/role.middleware.js");

const {
    generateCertificate,
    getMyCertificates,
    verifyCertificate,
} = require("../controllers/certificate.controller.js");

const router = express.Router();

// Generate certificate for a completed course
router.post("/:courseId/generate", protectRoute, authorizeRoles("trainee"), generateCertificate);
// Get all certificates of the logged-in trainee
router.get("/", protectRoute, authorizeRoles("trainee"), getMyCertificates);
// Public certificate verification
router.get("/verify/:certificateId", verifyCertificate);

module.exports = router;