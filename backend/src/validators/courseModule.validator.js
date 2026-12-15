
const { body } = require("express-validator");

const createCourseModuleValidator = [
    body("title")
        .trim()
        .notEmpty()
        .withMessage("Module title is required")
        .isLength({ min: 3, max: 150 })
        .withMessage("Module title must be between 3 and 150 characters"),

    body("description")
        .optional()
        .isString()
        .trim()
        .isLength({ max: 2000 })
        .withMessage("Module description cannot exceed 2000 characters"),

    body("order")
        .isInt({ min: 1 })
        .withMessage("Module order must be a positive integer")
        .toInt(),

    body("learningObjectives")
        .optional()
        .isArray({ max: 30 })
        .withMessage("Learning objectives must be an array with at most 30 items"),

    body("learningObjectives.*")
        .optional()
        .isString()
        .trim()
        .notEmpty()
        .withMessage("Each learning objective must be a non-empty string")
        .isLength({ max: 300 })
        .withMessage("Each learning objective cannot exceed 300 characters"),
];

module.exports = {
    createCourseModuleValidator,
};
