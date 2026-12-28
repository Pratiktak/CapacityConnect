const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const express = require("express");

const adminRouter = require("../../src/routes/admin.route.js");
const trainerRouter = require("../../src/routes/trainer.route.js");
const {
    createUserRateLimiter,
    trainerMatchLimiter,
    trainerDocumentUploadLimiter,
    learningResourceUploadLimiter,
    adminReportsLimiter,
    profileImageUploadLimiter,
} = require("../../src/middleware/userRateLimit.middleware.js");
const { protectRoute, requireApprovedTrainer } = require("../../src/middleware/auth.middleware.js");

const request = (server, path = "/", headers = {}) => new Promise((resolve, reject) => {
    const address = server.address();
    const req = http.request({
        hostname: "127.0.0.1",
        port: address.port,
        method: "GET",
        path,
        headers,
    }, (res) => {
        let body = "";
        res.setEncoding("utf8");
        res.on("data", (chunk) => { body += chunk; });
        res.on("end", () => resolve({ statusCode: res.statusCode, body }));
    });
    req.on("error", reject);
    req.end();
});

const start = (handler) => new Promise((resolve) => {
    const server = http.createServer(handler);
    server.listen(0, "127.0.0.1", () => resolve(server));
});

const stop = (server) => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
});

const routeHandlers = (router, method, path) => {
    const layer = router.stack.find((item) =>
        item.route?.path === path && item.route.methods[method]
    );
    assert.ok(layer, `missing ${method.toUpperCase()} ${path}`);
    return layer.route.stack.map((item) => item.handle);
};

const assertLimiterBefore = (handlers, limiter, requiredAfter) => {
    const limiterIndex = handlers.indexOf(limiter);
    const requiredAfterIndex = handlers.findIndex((handler) =>
        handler.name.includes(requiredAfter)
    );
    assert.notEqual(limiterIndex, -1);
    assert.notEqual(requiredAfterIndex, -1);
    assert.ok(limiterIndex < requiredAfterIndex);
};

const assertRoleMiddleware = (handler, role) => {
    assert.equal(handler.displayName, `authorizeRoles(${role})`);
    assert.deepEqual(handler.allowedRoles, [role]);
};

test("operational limiters are attached after authentication and before uploads", () => {
    const traineeImageHandlers = routeHandlers(require("../../src/routes/trainee.routes.js"), "post", "/profile/image");
    assert.equal(traineeImageHandlers[0], protectRoute);
    assertRoleMiddleware(traineeImageHandlers[1], "trainee");
    assertLimiterBefore(traineeImageHandlers, profileImageUploadLimiter, "multer");

    const trainerImageHandlers = routeHandlers(trainerRouter, "post", "/profile/image");
    assert.equal(trainerImageHandlers[0], protectRoute);
    assertRoleMiddleware(trainerImageHandlers[1], "trainer");
    assertLimiterBefore(trainerImageHandlers, profileImageUploadLimiter, "multer");

    const documentUploadHandlers = routeHandlers(trainerRouter, "post", "/profile/documents");
    assert.equal(documentUploadHandlers[0], protectRoute);
    assertRoleMiddleware(documentUploadHandlers[1], "trainer");
    assertLimiterBefore(documentUploadHandlers, trainerDocumentUploadLimiter, "multer");

    const replacementHandlers = routeHandlers(trainerRouter, "put", "/profile/documents/:docId");
    assert.equal(replacementHandlers[0], protectRoute);
    assertRoleMiddleware(replacementHandlers[1], "trainer");
    assertLimiterBefore(replacementHandlers, trainerDocumentUploadLimiter, "multer");

    const resourceHandlers = routeHandlers(trainerRouter, "post", "/my-courses/topics/:topicId/resources");
    assert.equal(resourceHandlers[0], protectRoute);
    assertRoleMiddleware(resourceHandlers[1], "trainer");
    assert.equal(resourceHandlers[2], requireApprovedTrainer);
    assertLimiterBefore(resourceHandlers, learningResourceUploadLimiter, "multer");
});

test("match calculation and all admin report routes have their user limiter after auth", () => {
    const matchHandlers = routeHandlers(adminRouter, "get", "/training-requirements/:requirementId/matches");
    assert.equal(matchHandlers[0], protectRoute);
    assertRoleMiddleware(matchHandlers[1], "admin");
    assert.ok(matchHandlers.indexOf(trainerMatchLimiter) > 1);

    for (const path of [
        "/reports/courses",
        "/reports/enrollments",
        "/reports/assessments",
        "/reports/completion",
        "/trainees/:traineeId/performance",
    ]) {
        const handlers = routeHandlers(adminRouter, "get", path);
        assert.equal(handlers[0], protectRoute);
        assertRoleMiddleware(handlers[1], "admin");
        assert.ok(handlers.indexOf(adminReportsLimiter) > 1);
    }
});

test("each configured limiter returns the existing JSON 429 format at its limit", async () => {
    const cases = [
        [trainerMatchLimiter, 20],
        [trainerDocumentUploadLimiter, 20],
        [learningResourceUploadLimiter, 20],
        [adminReportsLimiter, 60],
    ];

    for (const [limiter, limit] of cases) {
        const app = express();
        app.use((req, _res, next) => {
            req.user = { _id: `rate-limit-test-${limit}` };
            next();
        });
        app.get("/", limiter, (_req, res) => res.status(200).json({ success: true }));
        const server = await start(app);
        try {
            let result;
            for (let index = 0; index <= limit; index += 1) {
                result = await request(server);
            }
            assert.equal(result.statusCode, 429);
            assert.deepEqual(JSON.parse(result.body).success, false);
            assert.equal(typeof JSON.parse(result.body).message, "string");
        } finally {
            await stop(server);
        }
    }
});

test("user limiters keep separate buckets for separate authenticated users", async () => {
    const limiter = createUserRateLimiter(1, "limited");
    const app = express();
    app.use((req, _res, next) => {
        req.user = { _id: req.headers["x-test-user"] };
        next();
    });
    app.get("/", limiter, (_req, res) => res.status(200).end());
    const server = await start(app);
    try {
        const firstUser = await request(server, "/", { "x-test-user": "first-user" });
        assert.equal(firstUser.statusCode, 200);
        const secondUser = await new Promise((resolve, reject) => {
            const address = server.address();
            const req = http.request({
                hostname: "127.0.0.1",
                port: address.port,
                method: "GET",
                path: "/",
                headers: { "x-test-user": "second-user" },
            }, (res) => resolve({ statusCode: res.statusCode }));
            req.on("error", reject);
            req.end();
        });
        assert.equal(secondUser.statusCode, 200);
    } finally {
        await stop(server);
    }
});
