const { body, param } = require("express-validator");

// Validate course creation
const createCourseValidator = [
    body("title")
        .isString()
        .withMessage("Course title must be a string")
        .bail()
        .trim()
        .notEmpty()
        .withMessage("Course title is required")
        .bail()
        .isLength({ min: 3, max: 150 })
        .withMessage("Course title must be between 3 and 150 characters"),

    body("description")
        .isString()
        .withMessage("Description must be a string")
        .bail()
        .trim()
        .notEmpty()
        .withMessage("Course description is required")
        .bail()
        .isLength({ max: 3000 })
        .withMessage("Description cannot exceed 3000 characters"),

    param("requirementId")
        .isMongoId()
        .withMessage("Valid training requirement ID is required"),

    body("learningObjectives")
        .optional()
        .isArray({ max: 30 })
        .withMessage("Learning objectives must be an array"),

    body("learningObjectives.*")
        .isString()
        .withMessage("Each learning objective must be a string")
        .bail()
        .trim()
        .notEmpty()
        .withMessage("Learning objectives cannot be empty")
        .bail()
        .isLength({ max: 300 })
        .withMessage("Each objective cannot exceed 300 characters"),

    body("prerequisites")
        .optional()
        .isArray({ max: 30 })
        .withMessage("Prerequisites must be an array"),

    body("prerequisites.*")
        .isString()
        .withMessage("Each prerequisite must be a string")
        .bail()
        .trim()
        .notEmpty()
        .withMessage("Prerequisites cannot be empty")
        .bail()
        .isLength({ max: 300 })
        .withMessage("Each prerequisite cannot exceed 300 characters"),

    body("duration")
        .optional()
        .isInt({ min: 1, max: 10000 })
        .withMessage("Duration must be a positive integer")
        .toInt(),

    body("level")
        .optional()
        .isIn(["beginner", "intermediate", "advanced"])
        .withMessage("Invalid course level"),

    body("startDate")
        .optional({ nullable: true })
        .isISO8601()
        .withMessage("Start date must be a valid ISO date"),

    body("endDate")
        .optional({ nullable: true })
        .isISO8601()
        .withMessage("End date must be a valid ISO date")
        .custom((value, { req }) => {
            if (value && req.body.startDate &&
                new Date(value).getTime() <= new Date(req.body.startDate).getTime()) {
                throw new Error("End date must be later than start date");
            }
            return true;
        }),
];

// Validate course updates
const updateCourseValidator = [
    body("title")
        .optional()
        .isString()
        .withMessage("Course title must be a string")
        .bail()
        .trim()
        .notEmpty()
        .withMessage("Course title cannot be empty")
        .bail()
        .isLength({ min: 3, max: 150 })
        .withMessage("Course title must be between 3 and 150 characters"),

    body("description")
        .optional()
        .isString()
        .withMessage("Description must be a string")
        .bail()
        .trim()
        .notEmpty()
        .withMessage("Description cannot be empty")
        .bail()
        .isLength({ max: 3000 })
        .withMessage("Description cannot exceed 3000 characters"),

    body("learningObjectives")
        .optional()
        .isArray({ max: 30 })
        .withMessage("Learning objectives must be an array"),

    body("learningObjectives.*")
        .isString()
        .withMessage("Each learning objective must be a string")
        .bail()
        .trim()
        .notEmpty()
        .withMessage("Learning objectives cannot be empty"),

    body("prerequisites")
        .optional()
        .isArray({ max: 30 })
        .withMessage("Prerequisites must be an array"),

    body("prerequisites.*")
        .isString()
        .withMessage("Each prerequisite must be a string")
        .bail()
        .trim()
        .notEmpty()
        .withMessage("Prerequisites cannot be empty"),

    body("duration")
        .optional()
        .isInt({ min: 1, max: 10000 })
        .withMessage("Duration must be a positive integer")
        .toInt(),

    body("level")
        .optional()
        .isIn(["beginner", "intermediate", "advanced"])
        .withMessage("Invalid course level"),
];

module.exports = {
    createCourseValidator,
    updateCourseValidator,
};
