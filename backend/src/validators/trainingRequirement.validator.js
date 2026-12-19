
const { body } = require("express-validator");
const {
    mergeScoringWeights,
    validateWeightOverrides,
} = require("../utils/scoringWeights.js");

const competencyLevelValidator = [
    body("minimumCompetencyLevel")
        .optional()
        .custom((value) =>
            value !== null &&
            typeof value === "object" &&
            !Array.isArray(value) &&
            Object.keys(value).every((key) => ["level", "isMandatory"].includes(key))
        )
        .withMessage("Minimum competency level must contain only level and isMandatory"),
    body("minimumCompetencyLevel.level")
        .optional()
        .isIn(["beginner", "intermediate", "advanced", "expert"])
        .withMessage("Invalid minimum competency level"),
    body("minimumCompetencyLevel.isMandatory")
        .optional()
        .custom((value) => typeof value === "boolean")
        .withMessage("Minimum competency isMandatory must be a boolean"),
];

const mandatoryExperienceValidator = (field) =>
    body(field)
        .optional()
        .custom((value) => typeof value === "boolean")
        .withMessage(`${field} must be a boolean`);

const mandatoryNamesValidator = (field, maximum, maxLength) =>
    body(field)
        .optional()
        .isArray({ max: maximum })
        .withMessage(`${field} must be an array`)
        .bail()
        .custom((items) =>
            items.every((item) =>
                typeof item === "string" &&
                item.trim().length >= 2 &&
                item.trim().length <= maxLength
            )
        )
        .withMessage(`Each ${field} entry must contain 2 to ${maxLength} characters`);

const createWeightsValidator = body("scoringWeights")
    .optional()
    .custom((weights) => {
        mergeScoringWeights(undefined, weights);
        return true;
    });

const updateWeightsValidator = body("scoringWeights")
    .optional()
    .custom((weights) => {
        validateWeightOverrides(weights);
        return true;
    });

const trainingRequirementValidator = [
    // Validate title
    body("title")
        .isString()
        .withMessage("Training title must be a string")
        .bail()
        .trim()
        .notEmpty()
        .withMessage("Training title is required")
        .bail()
        .isLength({ min: 3, max: 150 })
        .withMessage("Training title must be between 3 and 150 characters"),

    // Validate description
    body("description")
        .isString()
        .withMessage("Description must be a string")
        .bail()
        .trim()
        .notEmpty()
        .withMessage("Training description is required")
        .bail()
        .isLength({ max: 2000 })
        .withMessage("Description cannot exceed 2000 characters"),

    // Validate department (optional)
    body("department")
        .optional()
        .isString()
        .withMessage("Department must be a string")
        .bail()
        .trim()
        .isLength({ max: 100 })
        .withMessage("Department cannot exceed 100 characters"),

    // Validate required skills
    body("requiredSkills")
        .isArray({ min: 1, max: 30 })
        .withMessage("At least one required skill must be provided"),

    body("requiredSkills.*")
        .custom((value) => {
            return (
                value !== null &&
                typeof value === "object" &&
                !Array.isArray(value)
            );
        })
        .withMessage("Each skill must be a valid object"),

    body("requiredSkills.*.name")
        .isString()
        .withMessage("Skill name must be a string")
        .bail()
        .trim()
        .notEmpty()
        .withMessage("Skill name is required")
        .bail()
        .isLength({ min: 2, max: 80 })
        .withMessage("Skill name must be between 2 and 80 characters"),

    body("requiredSkills.*.minimumProficiency")
        .optional()
        .isIn(["beginner", "intermediate", "advanced", "expert"])
        .withMessage("Invalid skill proficiency level"),

    body("requiredSkills.*.isMandatory")
        .optional()
        .custom((value) => typeof value === "boolean")
        .withMessage("isMandatory must be a boolean value"),
    body("requiredSkills.*.skill")
        .optional({ nullable: true })
        .isMongoId()
        .withMessage("Invalid skill ID"),
    body("requiredSkills.*.competency")
        .optional({ nullable: true })
        .isMongoId()
        .withMessage("Invalid competency ID"),

    ...competencyLevelValidator,
    mandatoryExperienceValidator("minimumIndustryExperienceMandatory"),
    mandatoryExperienceValidator("minimumTeachingExperienceMandatory"),

    // Validate required qualifications (optional)
    body("requiredQualifications")
        .optional()
        .isArray({ max: 20 })
        .withMessage("Required qualifications must be an array")
        .bail()
        .custom((qualifications) =>
            qualifications.every(
                (item) =>
                    typeof item === "string" &&
                    item.trim().length >= 2 &&
                    item.trim().length <= 100
            )
        )
        .withMessage("Each qualification must be between 2 and 100 characters"),

    // Validate industry experience (optional)
    body("minimumIndustryExperience")
        .optional()
        .isFloat({ min: 0, max: 50 })
        .withMessage("Industry experience must be between 0 and 50 years")
        .toFloat(),

    // Validate teaching experience (optional)
    body("minimumTeachingExperience")
        .optional()
        .isFloat({ min: 0, max: 50 })
        .withMessage("Teaching experience must be between 0 and 50 years")
        .toFloat(),

    // Validate required certifications (optional)
    body("requiredCertifications")
        .optional()
        .isArray({ max: 20 })
        .withMessage("Required certifications must be an array")
        .bail()
        .custom((certifications) =>
            certifications.every(
                (item) =>
                    typeof item === "string" &&
                    item.trim().length >= 2 &&
                    item.trim().length <= 150
            )
        )
        .withMessage("Each certification must be between 2 and 150 characters"),
    mandatoryNamesValidator("mandatoryCertifications", 20, 150),
    mandatoryNamesValidator("mandatoryQualifications", 20, 100),

    createWeightsValidator,
];

const updateTrainingRequirementValidator = [
    body("title")
        .optional()
        .isString()
        .withMessage("Training title must be a string")
        .bail()
        .trim()
        .notEmpty()
        .withMessage("Training title cannot be empty")
        .bail()
        .isLength({ min: 3, max: 150 })
        .withMessage("Training title must be between 3 and 150 characters"),

    body("description")
        .optional()
        .isString()
        .withMessage("Description must be a string")
        .bail()
        .trim()
        .notEmpty()
        .withMessage("Description cannot be empty")
        .bail()
        .isLength({ max: 2000 })
        .withMessage("Description cannot exceed 2000 characters"),

    body("department")
        .optional()
        .isString()
        .withMessage("Department must be a string")
        .bail()
        .trim()
        .isLength({ max: 100 })
        .withMessage("Department cannot exceed 100 characters"),

    body("requiredSkills")
        .optional()
        .isArray({ min: 1, max: 30 })
        .withMessage("Required skills must be an array containing 1 to 30 skills"),

    body("requiredSkills.*")
        .custom((value) =>
            value !== null &&
            typeof value === "object" &&
            !Array.isArray(value)
        )
        .withMessage("Each skill must be a valid object"),

    body("requiredSkills.*.name")
        .isString()
        .withMessage("Skill name must be a string")
        .bail()
        .trim()
        .notEmpty()
        .withMessage("Skill name is required")
        .bail()
        .isLength({ min: 2, max: 80 })
        .withMessage("Skill name must be between 2 and 80 characters"),

    body("requiredSkills.*.minimumProficiency")
        .optional()
        .isIn(["beginner", "intermediate", "advanced", "expert"])
        .withMessage("Invalid skill proficiency level"),

    body("requiredSkills.*.isMandatory")
        .optional()
        .isBoolean()
        .withMessage("isMandatory must be a boolean"),
    body("requiredSkills.*.skill")
        .optional({ nullable: true })
        .isMongoId()
        .withMessage("Invalid skill ID"),
    body("requiredSkills.*.competency")
        .optional({ nullable: true })
        .isMongoId()
        .withMessage("Invalid competency ID"),

    ...competencyLevelValidator,
    mandatoryExperienceValidator("minimumIndustryExperienceMandatory"),
    mandatoryExperienceValidator("minimumTeachingExperienceMandatory"),

    body("requiredQualifications")
        .optional()
        .isArray({ max: 20 })
        .withMessage("Qualifications must be an array")
        .bail()
        .custom((items) =>
            items.every(
                (item) =>
                    typeof item === "string" &&
                    item.trim().length >= 2 &&
                    item.trim().length <= 100
            )
        )
        .withMessage("Each qualification must be between 2 and 100 characters"),

    body("minimumIndustryExperience")
        .optional()
        .isFloat({ min: 0, max: 50 })
        .withMessage("Industry experience must be between 0 and 50 years")
        .toFloat(),

    body("minimumTeachingExperience")
        .optional()
        .isFloat({ min: 0, max: 50 })
        .withMessage("Teaching experience must be between 0 and 50 years")
        .toFloat(),

    body("requiredCertifications")
        .optional()
        .isArray({ max: 20 })
        .withMessage("Certifications must be an array")
        .bail()
        .custom((items) =>
            items.every(
                (item) =>
                    typeof item === "string" &&
                    item.trim().length >= 2 &&
                    item.trim().length <= 150
            )
        )
        .withMessage("Each certification must be between 2 and 150 characters"),
    mandatoryNamesValidator("mandatoryCertifications", 20, 150),
    mandatoryNamesValidator("mandatoryQualifications", 20, 100),

    updateWeightsValidator,

    body("status")
        .optional()
        .isIn(["draft", "open", "assigned"])
        .withMessage("Invalid training requirement status"),
];

module.exports = {
    trainingRequirementValidator,
    updateTrainingRequirementValidator
};
