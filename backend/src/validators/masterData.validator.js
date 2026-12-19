const { body, param, query } = require("express-validator");

const masterCreateValidator = [
    body("name").trim().notEmpty().isLength({ min: 2, max: 100 }),
    body("status").optional().isIn(["active", "inactive"]),
];

const masterUpdateValidator = [
    body("name").optional().trim().notEmpty().isLength({ min: 2, max: 100 }),
    body("status").optional().isIn(["active", "inactive"]),
];

const masterIdValidator = [
    param("id").isMongoId().withMessage("Invalid master data ID"),
];

const competencyIdValidator = [
    param("competencyId").isMongoId().withMessage("Invalid competency ID"),
];

const skillIdValidator = [
    param("skillId").isMongoId().withMessage("Invalid skill ID"),
];

const masterListValidator = [
    query("search").optional().trim().isLength({ max: 100 }),
    query("page").optional().isInt({ min: 1 }).toInt(),
    query("limit").optional().isInt({ min: 1, max: 100 }).toInt(),
    query("status").optional().isIn(["active", "inactive"]),
];

module.exports = {
    masterCreateValidator,
    masterUpdateValidator,
    masterIdValidator,
    competencyIdValidator,
    skillIdValidator,
    masterListValidator,
};
