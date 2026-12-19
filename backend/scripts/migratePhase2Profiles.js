require("dotenv").config({
    path: require("node:path").join(__dirname, "../.env"),
});

const mongoose = require("mongoose");
const TrainerProfile = require("../src/models/trainerProfile.model.js");

const migrateLegacyCertificates = async (options = {}) => {
    await mongoose.connect(process.env.MONGODB_URI);

    const actualDatabaseName =
        mongoose.connection.db?.databaseName ||
        mongoose.connection.name ||
        "";

    if (options.expectedDatabaseName &&
        actualDatabaseName !== options.expectedDatabaseName) {
        console.error(
            "Migration not executed: connected database name does not match the expected database name."
        );
        await mongoose.disconnect();
        process.exitCode = 1;
        return;
    }

    const profiles = await TrainerProfile.find(
        {
            $or: [
                { "certificates.certificateUrl": { $exists: true } },
                { "certificates.isVerified": true },
            ],
        },
        { certificates: 1 }
    ).lean();

    console.log(
        `Planned Phase 2 legacy certificate changes: ${profiles.length} profile(s).`
    );

    if (!options.execute) {
        console.log(
            "Dry-run only: no records will be changed. Re-run with --execute and --expected-db=<database-name> plus MIGRATION_CONFIRM=CONFIRM_PHASE2_MIGRATION."
        );
        await mongoose.disconnect();
        return;
    }

    if (process.env.MIGRATION_CONFIRM !== "CONFIRM_PHASE2_MIGRATION") {
        console.error(
            "Migration not executed: explicit MIGRATION_CONFIRM is required."
        );
        await mongoose.disconnect();
        process.exitCode = 1;
        return;
    }

    const result = await TrainerProfile.updateMany(
        {},
        [
            {
                $set: {
                    certificates: {
                        $map: {
                            input: { $ifNull: ["$certificates", []] },
                            as: "certificate",
                            in: {
                                $mergeObjects: [
                                    "$$certificate",
                                    {
                                        certificateUrl: "$$REMOVE",
                                        isVerified: false,
                                    },
                                ],
                            },
                        },
                    },
                },
            },
        ]
    );

    console.log(
        `Migration applied: matched=${result.matchedCount || 0}, modified=${result.modifiedCount || 0}.`
    );

    await mongoose.disconnect();
};

const execute = process.argv.includes("--execute");
const expectedDatabaseArg = process.argv.find((arg) =>
    arg.startsWith("--expected-db=")
);
const expectedDatabaseName = expectedDatabaseArg
    ? expectedDatabaseArg.split("=")[1]
    : "";

if (execute && !expectedDatabaseName) {
    console.error(
        "Migration not executed: --expected-db=<database-name> is required."
    );
    process.exitCode = 1;
} else {
    migrateLegacyCertificates({
        execute,
        expectedDatabaseName,
    }).catch(async (error) => {
    console.error("Legacy certificate migration failed:", error.message);
    await mongoose.disconnect();
    process.exit(1);
});
}
