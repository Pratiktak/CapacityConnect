require('dotenv').config();
const app = require("./src/app.js");
const connectDB = require("./src/config/db.js");
const {
    startCloudinaryCleanupWorker,
    stopCloudinaryCleanupWorker,
} = require("./src/services/cloudinaryCleanup.service.js");
const mongoose = require("mongoose");
const { validateCookieConfiguration } = require("./src/utils/token.js");

const PORT = process.env.PORT || 5001;
const requiredEnvVars = [
    "MONGODB_URI",
    "JWT_SECRET",
    "CLIENT_URL",
    "EMAIL_HOST",
    "EMAIL_PORT",
    "EMAIL_USER",
    "EMAIL_PASS",
    "EMAIL_FROM",
    "CLOUDINARY_CLOUD_NAME",
    "CLOUDINARY_API_KEY",
    "CLOUDINARY_API_SECRET",
];

const missingEnvVars = requiredEnvVars.filter(
    (name) => !process.env[name] || !process.env[name].trim()
);

if (missingEnvVars.length > 0) {
    console.error(
        `Missing required environment variables: ${missingEnvVars.join(", ")}`
    );
    process.exit(1);
}

try {
    validateCookieConfiguration();
} catch (error) {
    console.error(`Invalid cookie configuration: ${error.message}`);
    process.exit(1);
}

const startServer = async () => {
    await connectDB();
    startCloudinaryCleanupWorker();

    const server = app.listen(PORT, () => {
        console.log("server is running on PORT: http://localhost:" + PORT);
    });

    let shuttingDown = false;
    const shutdown = async (signal) => {
        if (shuttingDown) {
            return;
        }
        shuttingDown = true;
        console.log(`Shutdown requested: ${signal}`);
        await stopCloudinaryCleanupWorker();
        await new Promise((resolve) => {
            server.close(() => resolve());
        });
        await mongoose.disconnect();
        process.exit(0);
    };

    process.once("SIGTERM", () => shutdown("SIGTERM"));
    process.once("SIGINT", () => shutdown("SIGINT"));
};

startServer().catch((error) => {
    console.error(error.message);
    process.exit(1);
});
