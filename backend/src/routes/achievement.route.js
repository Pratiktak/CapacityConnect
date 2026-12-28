const express = require("express");
const { protectRoute } = require("../middleware/auth.middleware.js");
const authorizeRoles = require("../middleware/role.middleware.js");
const validate = require("../middleware/validate.middleware.js");
const { profileImageUpload, validateUploadedFile, imageMimeTypes } = require("../middleware/upload.middleware.js");
const { achievementImageUploadLimiter } = require("../middleware/userRateLimit.middleware.js");
const {
    achievementListValidator,
    achievementParamValidator,
    achievementCreateValidator,
    achievementUpdateValidator,
} = require("../validators/achievement.validator.js");
const {
    getAchievements,
    getAchievementById,
    createAchievement,
    getAdminAchievements,
    updateAchievement,
    archiveAchievement,
    uploadAchievementImage,
    removeAchievementImage,
    deleteAchievement,
} = require("../controllers/achievement.controller.js");

const router = express.Router();

router.get("/admin/all", protectRoute, authorizeRoles("admin"), achievementListValidator, validate, getAdminAchievements);
router.get("/", achievementListValidator, validate, getAchievements);
router.post("/", protectRoute, authorizeRoles("admin"), achievementCreateValidator, validate, createAchievement);
router.get("/:achievementId", achievementParamValidator, validate, getAchievementById);
router.post(
    "/:achievementId/image",
    protectRoute,
    authorizeRoles("admin"),
    achievementParamValidator,
    validate,
    achievementImageUploadLimiter,
    profileImageUpload.single("file"),
    validateUploadedFile(imageMimeTypes, "ACHIEVEMENT_IMAGE_MAX_FILE_SIZE_MB"),
    uploadAchievementImage
);
router.delete("/:achievementId/image", protectRoute, authorizeRoles("admin"), achievementParamValidator, validate, removeAchievementImage);
router.patch("/:achievementId", protectRoute, authorizeRoles("admin"), achievementParamValidator, achievementUpdateValidator, validate, updateAchievement);
router.patch("/:achievementId/archive", protectRoute, authorizeRoles("admin"), achievementParamValidator, validate, archiveAchievement);
router.delete("/:achievementId", protectRoute, authorizeRoles("admin"), achievementParamValidator, validate, deleteAchievement);

module.exports = router;
