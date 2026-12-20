const express = require("express");
const { protectRoute } = require("../middleware/auth.middleware.js");
const authorizeRoles = require("../middleware/role.middleware.js");
const validate = require("../middleware/validate.middleware.js");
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
} = require("../controllers/achievement.controller.js");

const router = express.Router();

router.get("/admin/all", protectRoute, authorizeRoles("admin"), achievementListValidator, validate, getAdminAchievements);
router.get("/", achievementListValidator, validate, getAchievements);
router.post("/", protectRoute, authorizeRoles("admin"), achievementCreateValidator, validate, createAchievement);
router.get("/:achievementId", achievementParamValidator, validate, getAchievementById);
router.patch("/:achievementId", protectRoute, authorizeRoles("admin"), achievementParamValidator, achievementUpdateValidator, validate, updateAchievement);
router.patch("/:achievementId/archive", protectRoute, authorizeRoles("admin"), achievementParamValidator, validate, archiveAchievement);

module.exports = router;
