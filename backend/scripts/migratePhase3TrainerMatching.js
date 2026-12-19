require("dotenv").config({
    path: require("node:path").join(__dirname, "../.env"),
});
const mongoose = require("mongoose");
const TrainingRequirement = require("../src/models/traningRequirement.model.js");
const TrainerMatch = require("../src/models/trainerMatch.model.js");
const { DEFAULT_SCORING_WEIGHTS } = require("../src/utils/scoringWeights.js");

const previousDefaultWeights = {
    competencyMatch: 30,
    requiredSkills: 25,
    qualification: 15,
    industryExperience: 15,
    teachingExperience: 10,
    certification: 5,
};

const parseMigrationArgs = (args = process.argv.slice(2)) => ({
    apply: args.includes("--apply"),
    expectedDatabaseName:
        args.find((arg) => arg.startsWith("--expected-db="))
            ?.slice("--expected-db=".length) || "",
});

const validateApplySafety = ({
    expectedDatabaseName,
    actualDatabaseName,
    executionConfirmation,
}) => {
    if (!expectedDatabaseName) {
        throw new Error(
            "Migration not applied: --expected-db=<database-name> is required"
        );
    }
    if (actualDatabaseName !== expectedDatabaseName) {
        throw new Error(
            `Migration not applied: target database mismatch (expected ${expectedDatabaseName}, actual ${actualDatabaseName})`
        );
    }
    if (executionConfirmation !== "CONFIRM_PHASE3_MIGRATION") {
        throw new Error(
            "Migration not applied: MIGRATION_CONFIRM=CONFIRM_PHASE3_MIGRATION is required"
        );
    }
};

const migrate = async ({
    apply = false,
    expectedDatabaseName = "",
    executionConfirmation =
        process.env.MIGRATION_CONFIRM,
} = {}) => {
    if (!process.env.MONGODB_URI) {
        throw new Error("MONGODB_URI is required");
    }

    await mongoose.connect(process.env.MONGODB_URI);

    try {
        const actualDatabaseName =
            mongoose.connection.db?.databaseName ||
            mongoose.connection.name ||
            "";

        const legacyWeightFilter = Object.fromEntries(
            Object.entries(previousDefaultWeights).map(([key, value]) => [
                `scoringWeights.${key}`,
                value,
            ])
        );
        const missingCategoryFilter = { category: { $exists: false } };

        if (!apply) {
            const [legacyRequirements, missingCategories] = await Promise.all([
                TrainingRequirement.countDocuments(legacyWeightFilter),
                TrainerMatch.countDocuments(missingCategoryFilter),
            ]);

            console.log(JSON.stringify({
                mode: "dry-run",
                actualDatabaseName,
                legacyRequirements,
                matchesMissingCategory: missingCategories,
                changesApplied: false,
            }));
            return;
        }

        if (!expectedDatabaseName) {
            throw new Error(
                "Migration not applied: --expected-db=<database-name> is required"
            );
        }
        if (actualDatabaseName !== expectedDatabaseName) {
            throw new Error(
                `Migration not applied: target database mismatch (expected ${expectedDatabaseName}, actual ${actualDatabaseName})`
            );
        }
        if (executionConfirmation !== "CONFIRM_PHASE3_MIGRATION") {
            throw new Error(
                "Migration not applied: MIGRATION_CONFIRM=CONFIRM_PHASE3_MIGRATION is required"
            );
        }

        const weightResult = await TrainingRequirement.updateMany(
            legacyWeightFilter,
            { $set: { scoringWeights: DEFAULT_SCORING_WEIGHTS } }
        );

        const categoryResults = await Promise.all([
            TrainerMatch.updateMany(
                {
                    ...missingCategoryFilter,
                    isEligible: true,
                    matchScore: { $gte: 75 },
                },
                { $set: { category: "Strong Match" } }
            ),
            TrainerMatch.updateMany(
                {
                    ...missingCategoryFilter,
                    matchScore: { $gte: 50, $lt: 75 },
                },
                { $set: { category: "Partial Match" } }
            ),
            TrainerMatch.updateMany(
                {
                    ...missingCategoryFilter,
                    isEligible: false,
                    matchScore: { $gte: 75 },
                },
                { $set: { category: "Partial Match" } }
            ),
            TrainerMatch.updateMany(
                {
                    ...missingCategoryFilter,
                    matchScore: { $lt: 50 },
                },
                { $set: { category: "No Match" } }
            ),
        ]);

        console.log(JSON.stringify({
            mode: "applied",
            actualDatabaseName,
            requirementsUpdated: weightResult.modifiedCount,
            matchesCategorized: categoryResults.reduce(
                (total, result) => total + result.modifiedCount,
                0
            ),
            matchStatusesModified: false,
        }));
    } finally {
        await mongoose.disconnect();
    }
};

if (require.main === module) {
    const args = parseMigrationArgs();
    migrate(args).catch((error) => {
        console.error(`Phase 3 matching migration failed: ${error.message}`);
        process.exitCode = 1;
    });
}

module.exports = {
    migrate,
    parseMigrationArgs,
    validateApplySafety,
};
