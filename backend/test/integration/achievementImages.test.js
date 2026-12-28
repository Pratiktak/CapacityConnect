const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");

process.env.JWT_SECRET = "achievement-images-test-secret";
process.env.JWT_EXPIRES_IN = "1h";
process.env.CLIENT_URL = "http://localhost:3000";
process.env.COOKIE_SECURE = "false";
process.env.COOKIE_SAME_SITE = "strict";

const app = require("../../src/app.js");
const cloudinary = require("../../src/config/cloudinary.js");
const User = require("../../src/models/user.model.js");
const Achievement = require("../../src/models/achievement.model.js");
const CloudinaryCleanupTask = require("../../src/models/cloudinaryCleanupTask.model.js");
const { loginUser } = require("../../src/controllers/auth.controller.js");
const { createCsrfToken } = require("../../src/utils/token.js");
const { hashPassword } = require("../../src/utils/password.js");
const { connectDatabase, closeDatabase, response } = require("../helpers/testDatabase.js");

let server;
let uploadCalls;
let destroyCalls;
let originalUploadStream;
let originalDestroy;

const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const createUser = async (role, email = `${role}-${Date.now()}-${Math.random()}@example.com`) => User.create({
    fullName: `${role} achievement user`,
    email,
    password: await hashPassword("password123"),
    role,
    emailStatus: "verified",
    approvalStatus: "approved",
    accountStatus: "active",
});

const login = async (user) => {
    const result = response();
    await loginUser({ body: { email: user.email, password: "password123" } }, result);
    assert.equal(result.statusCode, 200);
    return result.cookies.token.value;
};

const multipart = ({ filename = "achievement.png", contentType = "image/png", data = pngBytes } = {}) => {
    const boundary = `achievement-image-${Date.now()}-${Math.random()}`;
    const prefix = Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: ${contentType}\r\n\r\n`,
    );
    const suffix = Buffer.from(`\r\n--${boundary}--\r\n`);
    return { body: Buffer.concat([prefix, data, suffix]), contentType: `multipart/form-data; boundary=${boundary}` };
};

const request = (method, path, { cookie, body = "", contentType, csrf = true, origin = process.env.CLIENT_URL } = {}) => new Promise((resolve, reject) => {
    const headers = {};
    if (cookie) headers.Cookie = `token=${cookie}`;
    if (origin) headers.Origin = origin;
    if (csrf && cookie && ["POST", "PUT", "PATCH", "DELETE"].includes(method)) headers["X-CSRF-Token"] = createCsrfToken();
    if (contentType) headers["Content-Type"] = contentType;
    headers["Content-Length"] = Buffer.byteLength(body);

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
        res.on("end", () => {
            let parsed = null;
            try { parsed = JSON.parse(data); } catch (error) { parsed = data; }
            resolve({ statusCode: res.statusCode, body: parsed });
        });
    });
    req.on("error", reject);
    req.end(body);
});

const uploadRequest = (achievementId, cookie, options = {}) => {
    const payload = multipart(options);
    return request("POST", `/api/achievements/${achievementId}/image`, {
        cookie,
        body: payload.body,
        contentType: payload.contentType,
    });
};

test.before(async () => {
    await connectDatabase("achievement image tests");
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
});

test.after(async () => {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    await closeDatabase();
});

test.beforeEach(async () => {
    await Promise.all([
        User.deleteMany({}),
        Achievement.deleteMany({}),
        CloudinaryCleanupTask.deleteMany({}),
    ]);
    uploadCalls = [];
    destroyCalls = [];
    originalUploadStream = cloudinary.uploader.upload_stream;
    originalDestroy = cloudinary.uploader.destroy;
    cloudinary.uploader.upload_stream = (options, callback) => {
        uploadCalls.push(options);
        callback(null, {
            secure_url: `https://res.cloudinary.test/${options.public_id}`,
            public_id: options.public_id,
        });
        return { end() {} };
    };
    cloudinary.uploader.destroy = async (publicId, options) => {
        destroyCalls.push({ publicId, options });
        return { result: "ok" };
    };
});

test.afterEach(() => {
    cloudinary.uploader.upload_stream = originalUploadStream;
    cloudinary.uploader.destroy = originalDestroy;
});

test("achievement image upload is admin-only, validates signatures and hides public IDs", async () => {
    const admin = await createUser("admin");
    const trainee = await createUser("trainee");
    const adminToken = await login(admin);
    const traineeToken = await login(trainee);
    const achievement = await Achievement.create({ title: "Achievement", description: "Description", createdBy: admin._id });

    assert.equal((await uploadRequest(achievement._id, undefined)).statusCode, 401);
    assert.equal((await uploadRequest(achievement._id, traineeToken)).statusCode, 403);
    const missingCsrfPayload = multipart();
    const missingCsrf = await request("POST", `/api/achievements/${achievement._id}/image`, {
        cookie: adminToken,
        body: missingCsrfPayload.body,
        contentType: missingCsrfPayload.contentType,
        csrf: false,
    });
    assert.equal(missingCsrf.statusCode, 403);
    assert.equal(uploadCalls.length, 0);

    const invalidType = await uploadRequest(achievement._id, adminToken, {
        filename: "achievement.txt",
        contentType: "text/plain",
        data: Buffer.from("not an image"),
    });
    assert.equal(invalidType.statusCode, 400);

    const mismatched = await uploadRequest(achievement._id, adminToken, {
        filename: "achievement.jpg",
        contentType: "image/jpeg",
        data: pngBytes,
    });
    assert.equal(mismatched.statusCode, 400);

    const oversized = await uploadRequest(achievement._id, adminToken, {
        data: Buffer.concat([pngBytes, Buffer.alloc((2 * 1024 * 1024) + 1)]),
    });
    assert.equal(oversized.statusCode, 413);

    const uploaded = await uploadRequest(achievement._id, adminToken);
    assert.equal(uploaded.statusCode, 200);
    assert.equal(Object.hasOwn(uploaded.body.data, "publicId"), false);
    const stored = await Achievement.findById(achievement._id).select("+publicId imageUrl");
    assert.equal(stored.imageUrl, uploaded.body.data.imageUrl);
    assert.ok(stored.publicId);

    const adminList = await request("GET", "/api/achievements/admin/all?page=1&limit=20", { cookie: adminToken, csrf: false });
    assert.equal(adminList.statusCode, 200);
    assert.equal(Object.hasOwn(adminList.body.data[0], "publicId"), false);

    await Achievement.updateOne({ _id: achievement._id }, { $set: { status: "published" } });
    const publicList = await request("GET", "/api/achievements", { csrf: false });
    assert.equal(publicList.statusCode, 200);
    assert.equal(Object.hasOwn(publicList.body.data[0], "publicId"), false);
    const publicHome = await request("GET", "/api/public/home", { csrf: false });
    assert.equal(publicHome.statusCode, 200);
    assert.equal(Object.hasOwn(publicHome.body.data.achievements[0], "publicId"), false);
});

test("achievement image replacement, removal and entity deletion queue only stored public IDs", async () => {
    const admin = await createUser("admin");
    const token = await login(admin);
    const achievement = await Achievement.create({ title: "Achievement", description: "Description", createdBy: admin._id });

    await uploadRequest(achievement._id, token);
    const firstPublicId = (await Achievement.findById(achievement._id).select("+publicId")).publicId;
    await uploadRequest(achievement._id, token);
    const replaced = await Achievement.findById(achievement._id).select("+publicId imageUrl");
    assert.notEqual(firstPublicId, replaced.publicId);
    assert.ok(await CloudinaryCleanupTask.exists({ publicId: firstPublicId, reason: "achievement_image_replacement" }));
    assert.equal(await CloudinaryCleanupTask.exists({ publicId: replaced.publicId, reason: "achievement_image_replacement" }), null);

    const removed = await request("DELETE", `/api/achievements/${achievement._id}/image`, { cookie: token });
    assert.equal(removed.statusCode, 200);
    const afterRemoval = await Achievement.findById(achievement._id).select("+publicId imageUrl");
    assert.equal(afterRemoval.imageUrl, null);
    assert.equal(afterRemoval.publicId, null);
    assert.ok(await CloudinaryCleanupTask.exists({ publicId: replaced.publicId, reason: "achievement_image_removal" }));

    await uploadRequest(achievement._id, token);
    const beforeDelete = await Achievement.findById(achievement._id).select("+publicId");
    const deleted = await request("DELETE", `/api/achievements/${achievement._id}`, { cookie: token });
    assert.equal(deleted.statusCode, 200);
    assert.equal(await Achievement.exists({ _id: achievement._id }), null);
    assert.ok(await CloudinaryCleanupTask.exists({ publicId: beforeDelete.publicId, reason: "achievement_deletion" }));
});

test("achievement image upload compensates a failed database save", async () => {
    const admin = await createUser("admin");
    const token = await login(admin);
    const achievement = await Achievement.create({ title: "Achievement", description: "Description", createdBy: admin._id });
    const originalFindByIdAndUpdate = Achievement.findByIdAndUpdate;
    Achievement.findByIdAndUpdate = () => { throw new Error("simulated achievement save failure"); };
    try {
        const failed = await uploadRequest(achievement._id, token);
        assert.equal(failed.statusCode, 500);
        assert.equal(destroyCalls.length, 1);
        assert.equal(destroyCalls[0].options.resource_type, "image");
    } finally {
        Achievement.findByIdAndUpdate = originalFindByIdAndUpdate;
    }
});

test("changing a URL clears and queues the stored Cloudinary ID", async () => {
    const admin = await createUser("admin");
    const token = await login(admin);
    const achievement = await Achievement.create({
        title: "Achievement",
        description: "Description",
        imageUrl: "https://res.cloudinary.test/old",
        publicId: "old-achievement-image",
        createdBy: admin._id,
    });
    const updated = await request("PATCH", `/api/achievements/${achievement._id}`, {
        cookie: token,
        body: JSON.stringify({ imageUrl: "https://example.com/new.png" }),
        contentType: "application/json",
    });
    assert.equal(updated.statusCode, 200);
    assert.equal(Object.hasOwn(updated.body.data, "publicId"), false);
    assert.equal((await Achievement.findById(achievement._id).select("+publicId")).publicId, null);
    assert.ok(await CloudinaryCleanupTask.exists({ publicId: "old-achievement-image", reason: "achievement_image_url_replacement" }));
});
