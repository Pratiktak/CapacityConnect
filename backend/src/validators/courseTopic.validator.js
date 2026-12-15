const { body } = require("express-validator");

const createCourseTopicValidator = [
    body("title")
        .trim()
        .notEmpty()
        .withMessage("Topic title is required")
        .isLength({ min: 3, max: 150 })
        .withMessage("Topic title must be between 3 and 150 characters"),

    body("description")
        .optional()
        .isString()
        .trim()
        .isLength({ max: 2000 })
        .withMessage("Topic description cannot exceed 2000 characters"),

    body("order")
        .isInt({ min: 1 })
        .withMessage("Topic order must be a positive integer")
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

    body("estimatedDuration")
        .optional()
        .isFloat({ min: 0 })
        .withMessage("Estimated duration must be zero or a positive number")
        .toFloat(),
];

module.exports = {
    createCourseTopicValidator,
};
