const { param, body } = require("express-validator");

const requestEnrollmentValidator = [
    param("courseId")
        .isMongoId()
        .withMessage("Invalid course ID"),
];

module.exports = {
    requestEnrollmentValidator,
    updateEnrollmentStatusValidator: [
        param("enrollmentId")
            .isMongoId()
            .withMessage("Invalid enrollment ID"),
        body("status")
            .isIn(["enrolled", "rejected"])
            .withMessage("Status must be enrolled or rejected"),
    ],
};