const { param, query } = require("express-validator");

const pagination = [
    query("page").optional().isInt({ min: 1 }).toInt(),
    query("limit").optional().isInt({ min: 1, max: 100 }).toInt(),
];

const courseMonitoringParam = [
    param("courseId").isMongoId().withMessage("Invalid course ID"),
    ...pagination,
];

const assessmentAttemptsParam = [
    param("courseId").isMongoId().withMessage("Invalid course ID"),
    param("assessmentId").isMongoId().withMessage("Invalid assessment ID"),
    ...pagination,
];

module.exports = {
    courseMonitoringParam,
    assessmentAttemptsParam,
};
