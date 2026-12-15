require('dotenv').config();
const app = require("./src/app.js");
const connectDB = require("./src/config/db.js");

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

const startServer = async () => {
    await connectDB();

    app.listen(PORT, () => {
        console.log("server is running on PORT: http://localhost:" + PORT);
    });
};

startServer().catch((error) => {
    console.error(error.message);
    process.exit(1);
});