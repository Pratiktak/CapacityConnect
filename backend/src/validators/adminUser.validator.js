const { param, body, query } = require("express-validator");

const adminUserListValidator = [
    query("search")
        .optional()
        .trim()
        .isLength({ max: 200 })
        .withMessage("Search cannot exceed 200 characters"),
    query("page")
        .optional()
        .isInt({ min: 1 })
        .withMessage("Page must be a positive integer")
        .toInt(),
    query("limit")
        .optional()
        .isInt({ min: 1, max: 100 })
        .withMessage("Limit must be between 1 and 100")
        .toInt(),
    query("role")
        .optional()
        .isIn(["trainee", "trainer", "admin"])
        .withMessage("Invalid role"),
    query("accountStatus")
        .optional()
        .isIn(["active", "suspended"])
        .withMessage("Invalid account status"),
    query("approvalStatus")
        .optional()
        .isIn(["pending", "approved", "rejected"])
        .withMessage("Invalid approval status"),
    query("emailStatus")
        .optional()
        .isIn(["verified", "unverified"])
        .withMessage("Invalid email status"),
];

const adminTraineeListValidator = [
    query("search")
        .optional()
        .trim()
        .isLength({ max: 200 })
        .withMessage("Search cannot exceed 200 characters"),
    query("page")
        .optional()
        .isInt({ min: 1 })
        .withMessage("Page must be a positive integer")
        .toInt(),
    query("limit")
        .optional()
        .isInt({ min: 1, max: 100 })
        .withMessage("Limit must be between 1 and 100")
        .toInt(),
    query("accountStatus")
        .optional()
        .isIn(["active", "suspended"])
        .withMessage("Invalid account status"),
    query("approvalStatus")
        .optional()
        .isIn(["pending", "approved", "rejected"])
        .withMessage("Invalid approval status"),
    query("emailStatus")
        .optional()
        .isIn(["verified", "unverified"])
        .withMessage("Invalid email status"),
];

const adminUserParamValidator = [
    param("userId")
        .isMongoId()
        .withMessage("Invalid user ID"),
];

const adminUserStatusValidator = [
    ...adminUserParamValidator,
    body("accountStatus")
        .isIn(["active", "suspended"])
        .withMessage("Account status must be active or suspended"),
];

module.exports = {
    adminUserListValidator,
    adminTraineeListValidator,
    adminUserParamValidator,
    adminUserStatusValidator,
};
