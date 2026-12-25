const mongoose = require("mongoose");

const READINESS_TIMEOUT_MS = 1000;

const readinessFailure = (res) => res.status(503).json({
    success: false,
    status: "not_ready",
    service: "capacity-connect-backend",
});

const readinessCheck = async (req, res) => {
    const connection = mongoose.connection;

    if (connection.readyState !== 1 || !connection.db) {
        return readinessFailure(res);
    }

    let timeout;
    try {
        await Promise.race([
            connection.db.command({ ping: 1 }),
            new Promise((_, reject) => {
                timeout = setTimeout(() => reject(new Error("readiness check timed out")), READINESS_TIMEOUT_MS);
            }),
        ]);

        return res.status(200).json({
            success: true,
            status: "ready",
            service: "capacity-connect-backend",
        });
    } catch (error) {
        return readinessFailure(res);
    } finally {
        if (timeout) clearTimeout(timeout);
    }
};

module.exports = { readinessCheck, READINESS_TIMEOUT_MS };
