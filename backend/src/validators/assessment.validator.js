const { body } = require("express-validator");

const createAssessmentValidator = [
    body("title")
        .trim()
        .notEmpty()
        .withMessage("Assessment title is required")
        .isLength({ min: 3, max: 150 })
        .withMessage("Assessment title must be between 3 and 150 characters"),

    body("description")
        .optional()
        .isString()
        .trim()
        .isLength({ max: 2000 })
        .withMessage("Description cannot exceed 2000 characters"),

    body("module")
        .optional({ nullable: true })
        .isMongoId()
        .withMessage("Invalid module ID"),

    body("questions")
        .isArray({ min: 1, max: 100 })
        .withMessage("Assessment must contain between 1 and 100 questions"),

    body("questions.*.questionText")
        .trim()
        .notEmpty()
        .withMessage("Question text is required")
        .isLength({ max: 1000 })
        .withMessage("Question text cannot exceed 1000 characters"),

    body("questions.*.options")
        .isArray({ min: 2, max: 6 })
        .withMessage("Each question must have between 2 and 6 options"),

    body("questions.*.options.*")
        .isString()
        .trim()
        .notEmpty()
        .withMessage("Each option must be a non-empty string")
        .isLength({ max: 300 })
        .withMessage("Each option cannot exceed 300 characters"),

    body("questions.*.correctAnswer")
        .custom((value, { req, path }) => {
            const match = path.match(/questions\[(\d+)\]/);
            const questionIndex = match
                ? Number(match[1])
                : null;

            const question = questionIndex !== null
                ? req.body.questions[questionIndex]
                : null;

            if (
                !Number.isInteger(value) ||
                !question ||
                !Array.isArray(question.options) ||
                value < 0 ||
                value >= question.options.length
            ) {
                throw new Error("Correct answer must be a valid option index");
            }

            return true;
        }),

    body("questions.*.marks")
        .optional()
        .isInt({ min: 1 })
        .withMessage("Question marks must be a positive integer")
        .toInt(),

    body("isRequired")
        .optional()
        .isBoolean()
        .withMessage("isRequired must be a boolean")
        .toBoolean(),

    body("maxAttempts")
        .optional()
        .isInt({ min: 1 })
        .withMessage("maxAttempts must be at least 1")
        .toInt(),

    body("duration")
        .isInt({ min: 1 })
        .withMessage("Assessment duration must be at least 1 minute")
        .toInt(),

    body("totalMarks")
        .isInt({ min: 1 })
        .withMessage("Total marks must be a positive integer")
        .toInt(),

    body("passingMarks")
        .isInt({ min: 1 })
        .withMessage("Passing marks must be a positive integer")
        .toInt(),

    body("passingMarks")
        .custom((value, { req }) => {
            if (
                Number.isInteger(value) &&
                Number.isInteger(req.body.totalMarks) &&
                value > req.body.totalMarks
            ) {
                throw new Error("Passing marks cannot exceed total marks");
            }

            return true;
        }),

    body("dueDate")
        .optional({ nullable: true })
        .isISO8601()
        .withMessage("Due date must be a valid date"),
];

module.exports = {
    createAssessmentValidator,
};
