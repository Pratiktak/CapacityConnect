const { param, query } = require("express-validator");

const courseStatuses = [
    "draft",
    "submitted",
    "approved",
    "published",
    "rejected",
    "archived",
];

const enrollmentStatuses = [
    "pending",
    "enrolled",
    "completed",
    "rejected",
    "cancelled",
];

const adminCourseListValidator = [
    query("search").optional().trim().isLength({ max: 200 })
        .withMessage("Search cannot exceed 200 characters"),
    query("page").optional().isInt({ min: 1 })
        .withMessage("Page must be a positive integer").toInt(),
    query("limit").optional().isInt({ min: 1, max: 100 })
        .withMessage("Limit must be between 1 and 100").toInt(),
    query("status").optional().isIn(courseStatuses)
        .withMessage("Invalid course status"),
    query("trainer").optional().isMongoId()
        .withMessage("Invalid trainer ID"),
    query("requirement").optional().isMongoId()
        .withMessage("Invalid training requirement ID"),
];

const adminEnrollmentListValidator = [
    query("search").optional().trim().isLength({ max: 200 })
        .withMessage("Search cannot exceed 200 characters"),
    query("page").optional().isInt({ min: 1 })
        .withMessage("Page must be a positive integer").toInt(),
    query("limit").optional().isInt({ min: 1, max: 100 })
        .withMessage("Limit must be between 1 and 100").toInt(),
    query("course").optional().isMongoId()
        .withMessage("Invalid course ID"),
    query("trainee").optional().isMongoId()
        .withMessage("Invalid trainee ID"),
    query("status").optional().isIn(enrollmentStatuses)
        .withMessage("Invalid enrollment status"),
];

const adminCourseParamValidator = [
    param("courseId").isMongoId()
        .withMessage("Invalid course ID"),
];

const adminEnrollmentParamValidator = [
    param("enrollmentId").isMongoId()
        .withMessage("Invalid enrollment ID"),
];

module.exports = {
    courseStatuses,
    enrollmentStatuses,
    adminCourseListValidator,
    adminEnrollmentListValidator,
    adminCourseParamValidator,
    adminEnrollmentParamValidator,
};
