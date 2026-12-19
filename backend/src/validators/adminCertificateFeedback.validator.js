const { param, body, query } = require("express-validator");

const paginationValidators = [
    query("page").optional().isInt({ min: 1 }).toInt(),
    query("limit").optional().isInt({ min: 1, max: 100 }).toInt(),
    query("from").optional().isISO8601().toDate(),
    query("to").optional().isISO8601().toDate(),
];

const adminCertificateListValidator = [
    ...paginationValidators,
    query("course").optional().isMongoId(),
    query("trainee").optional().isMongoId(),
    query("status").optional().isIn(["issued", "revoked"]),
];

const adminCertificateParamValidator = [
    param("id").isMongoId().withMessage("Invalid certificate ID"),
];

const revokeCertificateValidator = [
    ...adminCertificateParamValidator,
    body("reason").isString().trim().isLength({ min: 1, max: 1000 }),
];

const adminFeedbackListValidator = [
    ...paginationValidators,
    query("course").optional().isMongoId(),
    query("trainer").optional().isMongoId(),
    query("status").optional().isIn(["visible", "hidden"]),
    query("rating").optional().isInt({ min: 1, max: 5 }).toInt(),
];

module.exports = {
    adminCertificateListValidator,
    adminCertificateParamValidator,
    revokeCertificateValidator,
    adminFeedbackListValidator,
};
