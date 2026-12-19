const { param, query } = require("express-validator");

const cleanupListValidator = [
    query("status")
        .optional()
        .isIn(["pending", "processing", "completed", "failed"])
        .withMessage("Invalid cleanup status"),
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
];

const cleanupTaskIdValidator = [
    param("taskId")
        .isMongoId()
        .withMessage("Invalid cleanup task ID"),
];

module.exports = {
    cleanupListValidator,
    cleanupTaskIdValidator,
};
