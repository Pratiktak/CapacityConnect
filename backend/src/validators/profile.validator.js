const { body, param } = require("express-validator");

const mongoParam = (name) => param(name)
    .isMongoId()
    .withMessage(`Invalid ${name}`);

const arrayEntryValidator = (field, allowedFields) => body(field)
    .optional()
    .isArray()
    .withMessage(`${field} must be an array`)
    .bail()
    .custom((entries) => {
        const valid = entries.every((entry) =>
            entry &&
            typeof entry === "object" &&
            !Array.isArray(entry) &&
            Object.keys(entry).every((key) => allowedFields.includes(key))
        );
        if (!valid) {
            throw new Error(`Invalid ${field} entry`);
        }
        return true;
    });

const trainerProfileValidator = [
    body("phone").optional().isString().trim().isLength({ max: 30 }),
    body("bio").optional().isString().trim().isLength({ max: 500 }),
    body("industryExperience").optional().isFloat({ min: 0 }).toFloat(),
    body("teachingExperience").optional().isFloat({ min: 0 }).toFloat(),
    body("profileImage").optional().isString().trim().isLength({ max: 2048 }),
];

const traineeProfileValidator = [
    body("phone").optional().isString().trim().isLength({ max: 30 }),
    body("bio").optional().isString().trim().isLength({ max: 500 }),
    body("qualifications").optional().isArray({ max: 30 }),
    arrayEntryValidator("qualifications", ["degree", "institution", "specialization", "passingYear"]),
    body("qualifications.*.degree").isString().trim().notEmpty().isLength({ max: 200 }),
    body("qualifications.*.institution").optional().isString().trim().isLength({ max: 200 }),
    body("qualifications.*.specialization").optional().isString().trim().isLength({ max: 200 }),
    body("qualifications.*.passingYear").optional().isInt({ min: 1900, max: 2100 }).toInt(),
    body("interests").optional().isArray({ max: 100 }),
    body("interests.*").isString().trim().isLength({ min: 1, max: 100 }),
    body("skills").optional().isArray({ max: 100 }),
    arrayEntryValidator("skills", ["name", "proficiency", "skill", "competency"]),
    body("skills.*.name").isString().trim().notEmpty().isLength({ min: 2, max: 80 }),
    body("skills.*.proficiency").optional().isIn(["beginner", "intermediate", "advanced", "expert"]),
    body("skills.*.skill").optional().isMongoId(),
    body("skills.*.competency").optional().isMongoId(),
    body("workExperience").optional().isFloat({ min: 0 }).toFloat(),
    body("learningGoals").optional().isArray({ max: 100 }),
    body("learningGoals.*").isString().trim().isLength({ min: 1, max: 500 }),
    body("profileImage").optional().isString().trim().isLength({ max: 2048 }),
];

const qualificationValidator = [
    body("degree").trim().notEmpty().isLength({ max: 200 }),
    body("institution").optional().isString().trim().isLength({ max: 200 }),
    body("specialization").optional().isString().trim().isLength({ max: 200 }),
    body("passingYear").optional().isInt({ min: 1900, max: 2100 }).toInt(),
    body("document").optional({ nullable: true }).isMongoId(),
];

const skillValidator = [
    body("name").trim().notEmpty().isLength({ min: 2, max: 80 }),
    body("proficiency").optional().isIn(["beginner", "intermediate", "advanced", "expert"]),
    body("skill").optional({ nullable: true }).isMongoId(),
    body("competency").optional({ nullable: true }).isMongoId(),
    body("document").optional({ nullable: true }).isMongoId(),
];

const certificateValidator = [
    body("title").trim().notEmpty().isLength({ max: 200 }),
    body("issuingOrganization").optional().isString().trim().isLength({ max: 200 }),
    body("issueDate").optional({ nullable: true }).isISO8601(),
    body("expiryDate").optional({ nullable: true }).isISO8601(),
    body("document").optional({ nullable: true }).isMongoId(),
];

const experienceValidator = [
    body("title").optional().isString().trim().isLength({ max: 200 }),
    body("organization").optional().isString().trim().isLength({ max: 200 }),
    body("role").optional().isString().trim().isLength({ max: 200 }),
    body("startDate").optional({ nullable: true }).isISO8601(),
    body("endDate").optional({ nullable: true }).isISO8601(),
    body("description").optional().isString().trim().isLength({ max: 2000 }),
];

const skillUpdateValidator = [
    body().custom((value) => {
        if (!value || typeof value !== "object" || Object.keys(value).length === 0) {
            throw new Error("At least one field is required");
        }
        const allowed = ["name", "proficiency", "skill", "competency", "document"];
        if (Object.keys(value).some((key) => !allowed.includes(key))) {
            throw new Error("Unknown skill fields");
        }
        return true;
    }),
    body("name").optional().isString().trim().notEmpty().isLength({ min: 2, max: 80 }),
    body("proficiency").optional().isIn(["beginner", "intermediate", "advanced", "expert"]),
    body("skill").optional({ nullable: true }).isMongoId(),
    body("competency").optional({ nullable: true }).isMongoId(),
    body("document").optional({ nullable: true }).isMongoId(),
];

const qualificationUpdateValidator = [
    body().custom((value) => {
        if (!value || typeof value !== "object" || Object.keys(value).length === 0) {
            throw new Error("At least one field is required");
        }
        const allowed = ["degree", "institution", "specialization", "passingYear", "document"];
        if (Object.keys(value).some((key) => !allowed.includes(key))) {
            throw new Error("Unknown qualification fields");
        }
        return true;
    }),
    body("degree").optional().trim().notEmpty().isLength({ max: 200 }),
    body("institution").optional().isString().trim().isLength({ max: 200 }),
    body("specialization").optional().isString().trim().isLength({ max: 200 }),
    body("passingYear").optional().isInt({ min: 1900, max: 2100 }).toInt(),
    body("document").optional({ nullable: true }).isMongoId(),
];

const certificateUpdateValidator = [
    body().custom((value) => {
        if (!value || typeof value !== "object" || Object.keys(value).length === 0) {
            throw new Error("At least one field is required");
        }
        const allowed = ["title", "issuingOrganization", "issueDate", "expiryDate", "document"];
        if (Object.keys(value).some((key) => !allowed.includes(key))) {
            throw new Error("Unknown certificate fields");
        }
        return true;
    }),
    body("title").optional().trim().notEmpty().isLength({ max: 200 }),
    body("issuingOrganization").optional().isString().trim().isLength({ max: 200 }),
    body("issueDate").optional({ nullable: true }).isISO8601(),
    body("expiryDate").optional({ nullable: true }).isISO8601(),
    body("document").optional({ nullable: true }).isMongoId(),
];

const experienceUpdateValidator = [
    body().custom((value) => {
        if (!value || typeof value !== "object" || Object.keys(value).length === 0) {
            throw new Error("At least one field is required");
        }
        const allowed = ["title", "organization", "role", "startDate", "endDate", "description"];
        if (Object.keys(value).some((key) => !allowed.includes(key))) {
            throw new Error("Unknown experience fields");
        }
        return true;
    }),
    body("title").optional().isString().trim().isLength({ max: 200 }),
    body("organization").optional().isString().trim().isLength({ max: 200 }),
    body("role").optional().isString().trim().isLength({ max: 200 }),
    body("startDate").optional({ nullable: true }).isISO8601(),
    body("endDate").optional({ nullable: true }).isISO8601(),
    body("description").optional().isString().trim().isLength({ max: 2000 }),
];

const documentValidator = [
    body("title").trim().notEmpty().isLength({ min: 2, max: 200 }),
    body("documentType").trim().notEmpty().isLength({ min: 2, max: 100 }),
    body("issuingOrganization").optional().isString().trim().isLength({ max: 200 }),
    body("issueDate").optional({ nullable: true }).isISO8601(),
    body("expiryDate").optional({ nullable: true }).isISO8601(),
];

const documentUpdateValidator = [
    body().custom((value) => {
        if (!value || typeof value !== "object" || Object.keys(value).length === 0) {
            throw new Error("At least one field is required");
        }
        const allowed = ["title", "documentType", "issuingOrganization", "issueDate", "expiryDate"];
        if (Object.keys(value).some((key) => !allowed.includes(key))) {
            throw new Error("Unknown credential document fields");
        }
        return true;
    }),
    body("title").optional().trim().notEmpty().isLength({ min: 2, max: 200 }),
    body("documentType").optional().trim().notEmpty().isLength({ min: 2, max: 100 }),
    body("issuingOrganization").optional().isString().trim().isLength({ max: 200 }),
    body("issueDate").optional({ nullable: true }).isISO8601(),
    body("expiryDate").optional({ nullable: true }).isISO8601(),
];

const documentReplacementValidator = [
    body("title").optional().trim().notEmpty().isLength({ min: 2, max: 200 }),
    body("documentType").optional().trim().notEmpty().isLength({ min: 2, max: 100 }),
    body("issuingOrganization").optional().isString().trim().isLength({ max: 200 }),
    body("issueDate").optional({ nullable: true }).isISO8601(),
    body("expiryDate").optional({ nullable: true }).isISO8601(),
];

const documentVerifyValidator = [
    body("status").isIn(["verified", "rejected"]).withMessage("Invalid verification status"),
    body("remarks").if(body("status").equals("rejected")).trim().notEmpty().withMessage("Remarks are required for rejected documents"),
];

module.exports = {
    mongoParam,
    trainerProfileValidator,
    traineeProfileValidator,
    qualificationValidator,
    skillValidator,
    certificateValidator,
    experienceValidator,
    skillUpdateValidator,
    documentValidator,
    qualificationUpdateValidator,
    certificateUpdateValidator,
    experienceUpdateValidator,
    documentUpdateValidator,
    documentReplacementValidator,
    documentVerifyValidator,
};
