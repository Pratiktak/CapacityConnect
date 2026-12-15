
const { body } = require("express-validator");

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

    // Validate scoring weights (optional)
    body("scoringWeights")
        .optional()
        .custom((weights) => {
            if (
                weights === null ||
                typeof weights !== "object" ||
                Array.isArray(weights)
            ) {
                throw new Error("Scoring weights must be an object");
            }

            const defaults = {
                competencyMatch: 30,
                requiredSkills: 25,
                qualification: 15,
                industryExperience: 15,
                teachingExperience: 10,
                certification: 5,
            };

            const allowedKeys = Object.keys(defaults);

            for (const key of Object.keys(weights)) {
                if (!allowedKeys.includes(key)) {
                    throw new Error(`Invalid scoring weight: ${key}`);
                }

                if (
                    typeof weights[key] !== "number" ||
                    !Number.isFinite(weights[key]) ||
                    weights[key] < 0
                ) {
                    throw new Error(`${key} must be a non-negative number`);
                }
            }

            const finalWeights = {
                ...defaults,
                ...weights,
            };

            const total = Object.values(finalWeights).reduce(
                (sum, value) => sum + value,
                0
            );

            if (total !== 100) {
                throw new Error("Scoring weights must total exactly 100");
            }

            return true;
        }),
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

    body("scoringWeights")
        .optional()
        .custom((weights) => {
            if (
                weights === null ||
                typeof weights !== "object" ||
                Array.isArray(weights)
            ) {
                throw new Error("Scoring weights must be an object");
            }

            const allowedKeys = [
                "competencyMatch",
                "requiredSkills",
                "qualification",
                "industryExperience",
                "teachingExperience",
                "certification",
            ];

            for (const key of Object.keys(weights)) {
                if (!allowedKeys.includes(key)) {
                    throw new Error(`Invalid scoring weight: ${key}`);
                }

                if (
                    typeof weights[key] !== "number" ||
                    !Number.isFinite(weights[key]) ||
                    weights[key] < 0
                ) {
                    throw new Error(
                        `${key} must be a non-negative number`
                    );
                }
            }

            return true;
        }),

    body("status")
        .optional()
        .isIn(["draft", "open", "assigned", "closed"])
        .withMessage("Invalid training requirement status"),
];

module.exports = {
    trainingRequirementValidator,
    updateTrainingRequirementValidator
};
