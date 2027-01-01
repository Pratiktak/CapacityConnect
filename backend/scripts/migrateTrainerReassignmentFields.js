const mongoose = require("mongoose");
const TrainingRequirement = require("../src/models/traningRequirement.model.js");

const migrate = async () => {
    if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI is required");
    await mongoose.connect(process.env.MONGODB_URI);
    await TrainingRequirement.updateMany(
        { reassignmentReason: { $exists: false } },
        { $set: { reassignmentReason: "", reassignmentHistory: [] } }
    );
    await mongoose.disconnect();
};

migrate().catch(async (error) => {
    console.error(error);
    await mongoose.disconnect();
    process.exitCode = 1;
});
