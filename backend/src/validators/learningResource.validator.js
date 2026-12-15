const { body } = require("express-validator");

const createLearningResourceValidator = [
    body("title")
        .trim()
        .notEmpty()
        .withMessage("Resource title is required")
        .isLength({ min: 3, max: 150 })
        .withMessage("Resource title must be between 3 and 150 characters"),

    body("description")
        .optional()
        .isString()
        .trim()
        .isLength({ max: 2000 })
        .withMessage("Description cannot exceed 2000 characters"),

    body("resourceType")
        .notEmpty()
        .withMessage("Resource type is required")
        .isIn(["pdf", "presentation", "video", "document", "link"])
        .withMessage("Invalid resource type"),

    body("externalUrl")
        .if(body("resourceType").equals("link"))
        .trim()
        .notEmpty()
        .withMessage("External URL is required for link resources")
        .isURL({ protocols: ["http", "https"], require_protocol: true })
        .withMessage("Please provide a valid HTTP or HTTPS URL"),
];

module.exports = {
    createLearningResourceValidator,
};
