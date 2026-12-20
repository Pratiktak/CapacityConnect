const { param, query } = require("express-validator");

const pagination = [
    query("page").optional().isInt({ min: 1 }).toInt(),
    query("limit").optional().isInt({ min: 1, max: 100 }).toInt(),
    query("startDate").optional().isISO8601().toDate(),
    query("endDate").optional().isISO8601().toDate(),
];

const objectIdQuery = (name, label = name) => query(name).optional().isMongoId().withMessage(`Invalid ${label} ID`);

const courseReportValidator = [
    ...pagination,
    objectIdQuery("course", "course"),
    objectIdQuery("trainer", "trainer"),
    query("status").optional().isIn(["draft", "submitted", "approved", "published", "rejected", "archived"]),
];

const enrollmentReportValidator = [
    ...pagination,
    objectIdQuery("course", "course"),
    objectIdQuery("trainee", "trainee"),
    query("status").optional().isIn(["pending", "enrolled", "completed", "rejected", "cancelled"]),
];

const assessmentReportValidator = [
    ...pagination,
    objectIdQuery("course", "course"),
    objectIdQuery("assessment", "assessment"),
    query("status").optional().isIn(["in-progress", "submitted", "evaluated", "expired"]),
];

const completionReportValidator = [
    ...pagination,
    objectIdQuery("course", "course"),
    objectIdQuery("trainee", "trainee"),
    query("status").optional().isIn(["enrolled", "completed"]),
];

const traineePerformanceValidator = [
    param("traineeId").isMongoId().withMessage("Invalid trainee ID"),
    ...pagination,
];

module.exports = {
    courseReportValidator,
    enrollmentReportValidator,
    assessmentReportValidator,
    completionReportValidator,
    traineePerformanceValidator,
};
