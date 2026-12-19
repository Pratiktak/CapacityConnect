const ApiError = require("./ApiError.js");

const DEFAULT_SCORING_WEIGHTS = Object.freeze({
    competencyMatch: 35,
    requiredSkills: 20,
    qualification: 10,
    industryExperience: 20,
    teachingExperience: 10,
    certification: 5,
});

const validateWeightOverrides = (weights) => {
    if (
        !weights ||
        typeof weights !== "object" ||
        Array.isArray(weights)
    ) {
        throw new ApiError(400, "Scoring weights must be an object");
    }

    for (const [key, value] of Object.entries(weights)) {
        if (!Object.prototype.hasOwnProperty.call(DEFAULT_SCORING_WEIGHTS, key)) {
            throw new ApiError(400, `Invalid scoring weight: ${key}`);
        }
        if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
            throw new ApiError(400, `${key} must be a non-negative number`);
        }
    }

    return weights;
};

const mergeScoringWeights = (baseWeights, overrides = {}) => {
    validateWeightOverrides(overrides);
    const base = baseWeights?.toObject
        ? baseWeights.toObject()
        : baseWeights || {};
    if (Object.keys(base).length > 0) {
        validateWeightOverrides(base);
    }
    const weights = {
        ...DEFAULT_SCORING_WEIGHTS,
        ...base,
        ...overrides,
    };
    const total = Object.values(weights).reduce((sum, value) => sum + value, 0);

    if (total !== 100) {
        throw new ApiError(400, "Scoring weights must total exactly 100");
    }

    return weights;
};

module.exports = {
    DEFAULT_SCORING_WEIGHTS,
    mergeScoringWeights,
    validateWeightOverrides,
};
