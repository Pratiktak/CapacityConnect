const { param, body } = require("express-validator");

const mongoParam = (name) => param(name)
    .isMongoId()
    .withMessage(`Invalid ${name}`);

const updateCourseValidator = [
    mongoParam("courseId"),
    body("title").optional().isString().trim().isLength({ min: 3, max: 150 }),
    body("description").optional().isString().trim().isLength({ min: 1, max: 3000 }),
    body("learningObjectives").optional().isArray({ max: 30 }),
    body("learningObjectives.*").optional().isString().trim().isLength({ min: 1, max: 300 }),
    body("prerequisites").optional().isArray({ max: 30 }),
    body("prerequisites.*").optional().isString().trim().isLength({ min: 1, max: 300 }),
    body("duration").optional().isInt({ min: 1, max: 10000 }).toInt(),
    body("level").optional().isIn(["beginner", "intermediate", "advanced"]),
    body("startDate").optional({ nullable: true }).isISO8601(),
    body("endDate")
        .optional({ nullable: true })
        .isISO8601()
        .custom((value, { req }) => {
            if (value && req.body.startDate &&
                new Date(value).getTime() <= new Date(req.body.startDate).getTime()) {
                throw new Error("End date must be later than start date");
            }
            return true;
        }),
];

const updateModuleValidator = [
    mongoParam("moduleId"),
    body("title").optional().isString().trim().isLength({ min: 3, max: 150 }),
    body("description").optional().isString().trim().isLength({ max: 2000 }),
    body("learningObjectives").optional().isArray({ max: 30 }),
    body("learningObjectives.*").optional().isString().trim().isLength({ min: 1, max: 300 }),
];

const reorderValidator = [
    mongoParam("moduleId").bail(),
    body("order").isInt({ min: 1 }).withMessage("Order must be a positive integer").toInt(),
];

const reorderTopicValidator = [
    mongoParam("topicId").bail(),
    body("order").isInt({ min: 1 }).withMessage("Order must be a positive integer").toInt(),
];

const updateTopicValidator = [
    mongoParam("topicId"),
    body("title").optional().isString().trim().isLength({ min: 3, max: 150 }),
    body("description").optional().isString().trim().isLength({ max: 2000 }),
    body("learningObjectives").optional().isArray({ max: 30 }),
    body("learningObjectives.*").optional().isString().trim().isLength({ min: 1, max: 300 }),
    body("estimatedDuration").optional().isFloat({ min: 0 }).toFloat(),
];

const updateResourceValidator = [
    mongoParam("resourceId"),
    body("title").optional().isString().trim().isLength({ min: 3, max: 150 }),
    body("description").optional().isString().trim().isLength({ max: 2000 }),
];

const updateAssessmentValidator = [
    mongoParam("assessmentId"),
    body("title").optional().isString().trim().isLength({ min: 3, max: 150 }),
    body("description").optional().isString().trim().isLength({ max: 2000 }),
    body("questions").optional().isArray({ min: 1, max: 100 }),
    body("questions.*.questionText").optional().isString().trim().isLength({ min: 1, max: 1000 }),
    body("questions.*.options").optional().isArray({ min: 2, max: 6 }),
    body("questions.*.options.*").optional().isString().trim().isLength({ min: 1, max: 300 }),
    body("questions.*.correctAnswer").optional().isInt({ min: 0 }),
    body("questions.*.marks").optional().isInt({ min: 1 }).toInt(),
    body("module").optional({ nullable: true }).isMongoId().withMessage("Invalid module ID"),
    body("dueDate").optional({ nullable: true }).isISO8601(),
    body("isRequired").optional().isBoolean().toBoolean(),
    body("maxAttempts").optional().isInt({ min: 1 }).toInt(),
    body("duration").optional().isInt({ min: 1 }).toInt(),
    body("totalMarks").optional().isInt({ min: 1 }).toInt(),
    body("passingMarks").optional().isInt({ min: 1 }).toInt(),
];

module.exports = {
    mongoParam,
    updateCourseValidator,
    updateModuleValidator,
    reorderValidator,
    reorderTopicValidator,
    updateTopicValidator,
    updateResourceValidator,
    updateAssessmentValidator,
};
