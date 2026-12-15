require("dotenv").config({
    path: require("node:path").join(__dirname, "../.env"),
});

const mongoose = require("mongoose");
const Enrollment = require("../src/models/enrollment.model.js");

const migrateEnrollmentStatuses = async () => {
    await mongoose.connect(process.env.MONGODB_URI);

    const cursor = Enrollment.collection.find({ status: "approved" });

    while (await cursor.hasNext()) {
        const record = await cursor.next();
        await Enrollment.collection.updateOne(
            { _id: record._id },
            {
                $set: { status: "enrolled" },
                $push: {
                    history: {
                        from: "approved",
                        to: "enrolled",
                        changedAt: new Date(),
                        changedBy: null,
                        reason: "Migration of legacy approved enrollment status",
                    },
                },
            }
        );
    }

    await mongoose.disconnect();
};

migrateEnrollmentStatuses().catch(async (error) => {
    console.error("Enrollment status migration failed:", error.message);
    await mongoose.disconnect();
    process.exit(1);
});
