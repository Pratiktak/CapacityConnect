const express = require("express");

const { protectRoute } = require("../middleware/auth.middleware.js");
const authorizeRoles = require("../middleware/role.middleware.js");
const validate = require("../middleware/validate.middleware.js");
const { param } = require("express-validator");

const {
    generateCertificate,
    getMyCertificates,
    downloadCertificate,
    verifyCertificate,
} = require("../controllers/certificate.controller.js");

const router = express.Router();

// Fixed public route must precede certificate ID parameter routes.
router.get("/verify/:certificateId", verifyCertificate);

// Certificate download by MongoDB _id.
router.get(
    "/:id/download",
    protectRoute,
    authorizeRoles("trainee", "admin"),
    param("id").isMongoId().withMessage("Invalid certificate ID"),
    validate,
    downloadCertificate
);

// Generate certificate for a completed course
router.post(
    "/:courseId/generate",
    protectRoute,
    authorizeRoles("trainee"),
    param("courseId").isMongoId().withMessage("Invalid course ID"),
    validate,
    generateCertificate
);
// Get all certificates of the logged-in trainee
router.get("/", protectRoute, authorizeRoles("trainee"), getMyCertificates);
module.exports = router;
