const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const jwt = require("jsonwebtoken");

process.env.JWT_SECRET = "phase6c-route-validation-secret";
process.env.JWT_EXPIRES_IN = "1h";
process.env.CLIENT_URL = "http://localhost:3000";

const app = require("../../src/app.js");
const { createCsrfToken } = require("../../src/utils/token.js");
const { User, connectDatabase, closeDatabase, createUser } = require("../helpers/testDatabase.js");

let server;
let baseUrl;
let trainer;

const request = (method, path, token) => new Promise((resolve, reject) => {
    const url = new URL(path, baseUrl);
    const req = http.request(url, {
        method,
        headers: {
            Cookie: `token=${token}`,
            Origin: process.env.CLIENT_URL,
            "X-CSRF-Token": createCsrfToken(),
        },
    }, (res) => {
        let body = "";
        res.setEncoding("utf8");
        res.on("data", (chunk) => { body += chunk; });
        res.on("end", () => resolve({ statusCode: res.statusCode, body: body ? JSON.parse(body) : null }));
    });
    req.on("error", reject);
    req.end();
});

test.before(async () => {
    await connectDatabase("Phase 6C route validation tests");
    trainer = await createUser("trainer", { approvalStatus: "approved" });
    server = app.listen(0, "127.0.0.1");
    await new Promise((resolve) => server.once("listening", resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
    if (server) await new Promise((resolve) => server.close(resolve));
    await closeDatabase();
});

test("trainer and notification ID routes reject invalid ObjectIds with 400", async () => {
    const token = jwt.sign({ userId: trainer._id.toString(), tokenVersion: 0 }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN });
    const cases = [
        ["PATCH", "/api/trainer/my-courses/not-an-id/submit"],
        ["GET", "/api/trainer/my-courses/not-an-id/modules"],
        ["GET", "/api/trainer/my-courses/not-an-id/assessments"],
        ["PATCH", "/api/trainer/my-courses/resources/not-an-id/archive"],
        ["PATCH", "/api/notifications/not-an-id/read"],
    ];
    for (const [method, path] of cases) {
        const result = await request(method, path, token);
        assert.equal(result.statusCode, 400, `${method} ${path}`);
    }
});
