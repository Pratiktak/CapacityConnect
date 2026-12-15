const { param } = require("express-validator");

const requestEnrollmentValidator = [
    param("courseId")
        .isMongoId()
        .withMessage("Invalid course ID"),
];

module.exports = {
    requestEnrollmentValidator,
};