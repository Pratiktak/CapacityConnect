require("dotenv").config({
    path: require("node:path").join(__dirname, "../.env"),
});

const mongoose = require("mongoose");
const AssessmentAttempt = require("../src/models/assessmentAttempt.model.js");

const createActiveAttemptIndex = async () => {
    await mongoose.connect(process.env.MONGODB_URI);

    const duplicateActiveAttempts = await AssessmentAttempt.aggregate([
        {
            $match: { status: "in-progress" },
        },
        {
            $group: {
                _id: {
                    assessment: "$assessment",
                    trainee: "$trainee",
                },
                count: { $sum: 1 },
            },
        },
        {
            $match: { count: { $gt: 1 } },
        },
        {
            $project: {
                _id: 0,
                assessment: "$_id.assessment",
                trainee: "$_id.trainee",
                duplicateCount: "$count",
            },
        },
        {
            $sort: { assessment: 1, trainee: 1 },
        },
    ]);

    if (duplicateActiveAttempts.length > 0) {
        console.error(
            "Index not created: duplicate active assessment attempts found."
        );
        duplicateActiveAttempts.forEach((duplicate) => {
            console.error(
                `assessment=${duplicate.assessment}, trainee=${duplicate.trainee}, count=${duplicate.duplicateCount}`
            );
        });
        await mongoose.disconnect();
        process.exitCode = 1;
        return;
    }

    try {
        await AssessmentAttempt.createIndex(
            { assessment: 1, trainee: 1 },
            {
                name: "unique_active_assessment_attempt",
                unique: true,
                partialFilterExpression: { status: "in-progress" },
            }
        );
    } catch (error) {
        console.error(
            `Active assessment attempt index creation failed: ${error.message}`
        );
        await mongoose.disconnect();
        process.exitCode = 1;
        return;
    }

    await mongoose.disconnect();
};

createActiveAttemptIndex().catch(async (error) => {
    console.error("Active assessment attempt index creation failed:", error.message);
    await mongoose.disconnect();
    process.exit(1);
});
