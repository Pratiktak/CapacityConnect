require('dotenv').config();
const express = require("express");
const cookieParser = require("cookie-parser");
const cors = require("cors");
const helmet = require("helmet");

const authRoutes = require("./routes/auth.route.js");
const adminRoutes = require("./routes/admin.route.js");
const trainerRoutes = require("./routes/trainer.route.js");
const traineeRoutes = require("./routes/trainee.routes.js");
const certificateRoutes = require("./routes/certificate.route.js");
const feedbackRoutes = require("./routes/feedback.route.js");
const announcementRoutes = require("./routes/announcement.route.js");
const notificationRoutes = require("./routes/notification.route.js");
const achievementRoutes = require("./routes/achievement.route.js");
const { publicHomeLimiter } = require("./middleware/publicRateLimit.middleware.js");
const { publicHome } = require("./controllers/publicHome.controller.js");
const { readinessCheck } = require("./controllers/health.controller.js");
const { csrfProtection, csrfTokenHeader } = require("./middleware/csrf.middleware.js");
const { parseClientOrigins, createCorsOrigin } = require("./utils/origin.js");

const app = express();

app.use(helmet());
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true, limit: "1mb" }));
app.use(cookieParser());
app.use(cors({
    origin: createCorsOrigin(process.env.CLIENT_URL),
    credentials: true,
    allowedHeaders: ["Accept", "Content-Type", "X-CSRF-Token"],
    exposedHeaders: ["X-CSRF-Token"],
}));
app.use(csrfTokenHeader);
app.use(csrfProtection);

app.get("/health", (req, res) => {
    return res.status(200).json({
        success: true,
        status: "ok",
        service: "capacity-connect-backend",
        timestamp: new Date().toISOString(),
    });
});

app.get("/ready", readinessCheck);

app.use("/api/auth", authRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/trainer", trainerRoutes);
app.use("/api/trainee", traineeRoutes);
app.use("/api/certificates", certificateRoutes);
app.use("/api/feedback", feedbackRoutes);
app.use("/api/announcements", announcementRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/achievements", achievementRoutes);
app.get("/api/public/home", publicHomeLimiter, publicHome);

app.get("/", (req, res) => {
    res.send("hello");
});

// Handle routes that do not exist
app.use((req, res) => {
    return res.status(404).json({
        success: false,
        message: "Route not found",
    });
});

// Global error handling middleware
/*
1. Handles file upload errors
2. Handles invalid mongodb ids
3. Handles duplicate database values
4. Handles custom errors with status codes
5. Keeps unexpected errors hidden from the client
*/
app.use((err, req, res, next) => {
    console.error("Global Error:", err);

    // Multer file upload errors
    if (err instanceof require("multer").MulterError) {
        if (err.code === "LIMIT_FILE_SIZE") {
            return res.status(413).json({
                success: false,
                message: "File size exceeds the configured upload limit",
            });
        }

        return res.status(400).json({
            success: false,
            message: err.message,
        });
    }

    // Unsupported file types
    if (err.message === "Unsupported file type" ||
        err.message === "File extension does not match the uploaded MIME type") {
        return res.status(400).json({
            success: false,
            message: err.message,
        });
    }

    // Invalid MongoDB ObjectId
    if (err.name === "CastError") {
        return res.status(400).json({
            success: false,
            message: "Invalid resource ID",
        });
    }

    // MongoDB duplicate key error
    if (err.code === 11000) {
        return res.status(409).json({
            success: false,
            message: "Duplicate value already exists",
        });
    }

    // ensures malformed JSON receives the correct HTTP status
    if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
        return res.status(400).json({
            success: false,
            message: "Invalid JSON format",
        });
    }

    // Default server error
    return res.status(err.statusCode || 500).json({
        success: false,
        message: err.statusCode
            ? err.message
            : "Internal server error",
    });
});

module.exports = app;
module.exports.parseClientOrigins = parseClientOrigins;
module.exports.createCorsOrigin = createCorsOrigin;
