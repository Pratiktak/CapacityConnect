const { param, body } = require("express-validator");

const submitAssessmentValidator = [
    param("attemptId")
        .isMongoId()
        .withMessage("Invalid attempt ID"),
    body("answers")
        .isArray()
        .withMessage("Answers must be an array"),
];

module.exports = {
    submitAssessmentValidator,
};
