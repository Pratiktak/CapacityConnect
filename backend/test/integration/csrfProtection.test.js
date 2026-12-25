const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");

process.env.JWT_SECRET = "csrf-protection-test-secret";
process.env.CLIENT_URL = "http://localhost:3000";
process.env.COOKIE_SECURE = "false";
process.env.COOKIE_SAME_SITE = "strict";

const app = require("../../src/app.js");
const { createCsrfToken } = require("../../src/utils/token.js");

let server;

const request = (method, path, headers = {}, body = "") => new Promise((resolve, reject) => {
    const req = http.request({
        hostname: "127.0.0.1",
        port: server.address().port,
        method,
        path,
        headers,
    }, (res) => {
        let data = "";
        res.setEncoding("utf8");
        res.on("data", (chunk) => { data += chunk; });
        res.on("end", () => resolve({ statusCode: res.statusCode, headers: res.headers, body: data }));
    });
    req.on("error", reject);
    req.end(body);
});

test.before(async () => {
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
});

test.after(async () => {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
});

test("unsafe cookie-authenticated logout requests require CSRF proof", async () => {
    const result = await request("POST", "/api/auth/logout", {
        Cookie: "token=present",
        Origin: process.env.CLIENT_URL,
    });
    assert.equal(result.statusCode, 403);
    assert.match(result.body, /CSRF token|csrf/i);
});

test("CSRF protection runs before multipart upload handling", async () => {
    const boundary = "csrf-test-boundary";
    const result = await request("POST", "/api/trainer/profile/documents", {
        Cookie: "token=present",
        Origin: process.env.CLIENT_URL,
        "Content-Type": `multipart/form-data; boundary=${boundary}`,
    }, `--${boundary}--\r\n`);
    assert.equal(result.statusCode, 403);
});

test("trusted CSRF proof allows the request to reach the logout route", async () => {
    const result = await request("POST", "/api/auth/logout", {
        Cookie: "token=malformed-but-present",
        Origin: process.env.CLIENT_URL,
        "X-CSRF-Token": createCsrfToken(),
    });
    assert.equal(result.statusCode, 200);
});

test("GET requests remain unaffected by CSRF proof", async () => {
    const result = await request("GET", "/health", { Cookie: "token=present" });
    assert.equal(result.statusCode, 200);
});
