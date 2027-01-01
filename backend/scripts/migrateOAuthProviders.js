const mongoose = require("mongoose");
const User = require("../src/models/user.model.js");

const migrate = async () => {
    if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI is required");
    await mongoose.connect(process.env.MONGODB_URI);
    await User.updateMany(
        { oauthProviders: { $exists: false } },
        { $set: { oauthProviders: [] } }
    );
    await mongoose.disconnect();
};

migrate().catch(async (error) => {
    console.error(error);
    await mongoose.disconnect();
    process.exitCode = 1;
});
