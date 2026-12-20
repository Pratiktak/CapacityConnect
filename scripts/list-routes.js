/* eslint-disable no-console */
const path = require("node:path");

const mounts = [
    ["/api/auth", "../backend/src/routes/auth.route.js"],
    ["/api/admin", "../backend/src/routes/admin.route.js"],
    ["/api/trainer", "../backend/src/routes/trainer.route.js"],
    ["/api/trainee", "../backend/src/routes/trainee.routes.js"],
    ["/api/certificates", "../backend/src/routes/certificate.route.js"],
    ["/api/feedback", "../backend/src/routes/feedback.route.js"],
    ["/api/announcements", "../backend/src/routes/announcement.route.js"],
    ["/api/notifications", "../backend/src/routes/notification.route.js"],
    ["/api/achievements", "../backend/src/routes/achievement.route.js"],
];

const middlewareName = (middleware) => {
    if (middleware.displayName) return middleware.displayName;
    if (middleware.name) return middleware.name;
    return "anonymous";
};

const routeRows = [];
for (const [prefix, relativePath] of mounts) {
    const router = require(path.resolve(__dirname, relativePath));
    for (const layer of router.stack || []) {
        if (!layer.route) continue;
        const methods = Object.keys(layer.route.methods)
            .filter((method) => layer.route.methods[method])
            .map((method) => method.toUpperCase());
        routeRows.push({
            methods,
            path: `${prefix}${layer.route.path === "/" ? "" : layer.route.path}`,
            middleware: layer.route.stack.map((entry) => middlewareName(entry.handle)),
        });
    }
}

// These routes are declared directly in src/app.js. Keep this list explicit so
// the audit remains side-effect free and does not need to load the application.
routeRows.push(
    { methods: ["GET"], path: "/health", middleware: ["anonymous"] },
    { methods: ["GET"], path: "/api/public/home", middleware: ["publicHomeLimiter", "publicHome"] },
    { methods: ["GET"], path: "/", middleware: ["anonymous"] },
);

for (const row of routeRows) {
    for (const method of row.methods) {
        console.log(`${method}\t${row.path}\t${row.middleware.join(", ")}`);
    }
}

console.error(`Audited ${routeRows.reduce((count, row) => count + row.methods.length, 0)} routes`);
