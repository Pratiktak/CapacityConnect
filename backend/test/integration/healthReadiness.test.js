const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const mongoose = require("mongoose");

process.env.JWT_SECRET = "health-readiness-test-secret";
process.env.CLIENT_URL = "http://localhost:3000";
process.env.COOKIE_SECURE = "false";
process.env.COOKIE_SAME_SITE = "strict";

const app = require("../../src/app.js");

let server;

const request = (path) => new Promise((resolve, reject) => {
    const req = http.request({
        hostname: "127.0.0.1",
        port: server.address().port,
        method: "GET",
        path,
    }, (res) => {
        let data = "";
        res.setEncoding("utf8");
        res.on("data", (chunk) => { data += chunk; });
        res.on("end", () => resolve({ statusCode: res.statusCode, body: data ? JSON.parse(data) : null }));
    });
    req.on("error", reject);
    req.end();
});

test.before(async () => {
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
});

test.after(async () => {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
});

test("health remains successful while MongoDB is unavailable", async () => {
    const originalReadyState = mongoose.connection.readyState;
    mongoose.connection.readyState = 0;
    try {
        const result = await request("/health");
        assert.equal(result.statusCode, 200);
        assert.equal(result.body.status, "ok");
    } finally {
        mongoose.connection.readyState = originalReadyState;
    }
});

test("ready returns 200 only when MongoDB ping succeeds", async () => {
    const originalReadyState = mongoose.connection.readyState;
    const originalDb = mongoose.connection.db;
    mongoose.connection.readyState = 1;
    mongoose.connection.db = { command: async () => ({ ok: 1 }) };
    try {
        const result = await request("/ready");
        assert.equal(result.statusCode, 200);
        assert.deepEqual(result.body, {
            success: true,
            status: "ready",
            service: "capacity-connect-backend",
        });
    } finally {
        mongoose.connection.readyState = originalReadyState;
        mongoose.connection.db = originalDb;
    }
});

test("ready returns 503 for disconnected, failed, and timed-out database checks", async () => {
    const originalReadyState = mongoose.connection.readyState;
    const originalDb = mongoose.connection.db;
    try {
        mongoose.connection.readyState = 0;
        let result = await request("/ready");
        assert.equal(result.statusCode, 503);

        mongoose.connection.readyState = 1;
        mongoose.connection.db = { command: async () => { throw new Error("private database failure"); } };
        result = await request("/ready");
        assert.equal(result.statusCode, 503);
        assert.doesNotMatch(JSON.stringify(result.body), /private database failure|mongodb|secret/i);

        mongoose.connection.db = { command: () => new Promise(() => {}) };
        result = await request("/ready");
        assert.equal(result.statusCode, 503);
        assert.doesNotMatch(JSON.stringify(result.body), /timeout|stack|mongodb|secret/i);
    } finally {
        mongoose.connection.readyState = originalReadyState;
        mongoose.connection.db = originalDb;
    }
});
