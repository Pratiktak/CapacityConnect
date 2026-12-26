const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");

process.env.JWT_SECRET = "profile-images-test-secret";
process.env.JWT_EXPIRES_IN = "1h";
process.env.CLIENT_URL = "http://localhost:3000";
process.env.COOKIE_SECURE = "false";
process.env.COOKIE_SAME_SITE = "strict";

const app = require("../../src/app.js");
const cloudinary = require("../../src/config/cloudinary.js");
const User = require("../../src/models/user.model.js");
const TraineeProfile = require("../../src/models/traineeProfile.model.js");
const TrainerProfile = require("../../src/models/trainerProfile.model.js");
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

const createUser = async (role, email = `${role}-${Date.now()}-${Math.random()}@example.com`) => {
    const user = await User.create({
        fullName: `${role} profile image user`,
        email,
        password: await hashPassword("password123"),
        role,
        emailStatus: "verified",
        approvalStatus: "approved",
        accountStatus: "active",
    });
    if (role === "trainee") await TraineeProfile.create({ userId: user._id });
    if (role === "trainer") await TrainerProfile.create({ userId: user._id });
    return user;
};

const login = async (user) => {
    const result = response();
    await loginUser({ body: { email: user.email, password: "password123" } }, result);
    assert.equal(result.statusCode, 200);
    return result.cookies.token.value;
};

const multipart = ({ filename = "avatar.png", contentType = "image/png", data = pngBytes } = {}) => {
    const boundary = `profile-image-${Date.now()}-${Math.random()}`;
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

const uploadRequest = (path, cookie, options = {}) => {
    const payload = multipart(options);
    return request("POST", path, { cookie, body: payload.body, contentType: payload.contentType });
};

test.before(async () => {
    await connectDatabase("profile image tests");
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
        TraineeProfile.deleteMany({}),
        TrainerProfile.deleteMany({}),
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

test("trainee and trainer can upload, replace and remove profile images", async () => {
    for (const role of ["trainee", "trainer"]) {
        const user = await createUser(role);
        const token = await login(user);
        const path = `/api/${role}/profile/image`;

        const uploaded = await uploadRequest(path, token);
        assert.equal(uploaded.statusCode, 200);
        assert.match(uploaded.body.data.profileImage, /^https:\/\/res\.cloudinary\.test\//);
        const firstPublicId = uploadCalls.at(-1).public_id;
        assert.equal(Object.hasOwn(uploaded.body.data, "publicId"), false);
        assert.equal(Object.hasOwn(uploaded.body.data, "profileImagePublicId"), false);

        const replaced = await uploadRequest(path, token);
        assert.equal(replaced.statusCode, 200);
        const secondPublicId = uploadCalls.at(-1).public_id;
        assert.notEqual(firstPublicId, secondPublicId);

        const removed = await request("DELETE", path, { cookie: token });
        assert.equal(removed.statusCode, 200);
        assert.equal(removed.body.data.profileImage, "");
        assert.equal((await User.findById(user._id).select("+profileImagePublicId")).profileImagePublicId, "");
    }
});

test("profile image routes enforce authentication, role and CSRF before upload parsing", async () => {
    const trainee = await createUser("trainee");
    const trainer = await createUser("trainer");
    const traineeToken = await login(trainee);
    const trainerToken = await login(trainer);

    assert.equal((await uploadRequest("/api/trainee/profile/image", undefined)).statusCode, 401);
    assert.equal((await uploadRequest("/api/trainer/profile/image", traineeToken)).statusCode, 403);
    const payload = multipart();
    const missingCsrf = await request("POST", "/api/trainee/profile/image", {
        cookie: traineeToken,
        body: payload.body,
        contentType: payload.contentType,
        csrf: false,
    });
    assert.equal(missingCsrf.statusCode, 403);
    assert.equal(uploadCalls.length, 0);
    assert.ok(trainerToken);
});

test("profile image validation rejects invalid type, mismatched signature and files over 2 MB", async () => {
    const user = await createUser("trainee");
    const token = await login(user);

    const invalidType = await uploadRequest("/api/trainee/profile/image", token, {
        filename: "avatar.txt",
        contentType: "text/plain",
        data: Buffer.from("not-an-image"),
    });
    assert.equal(invalidType.statusCode, 400);

    const mismatched = await uploadRequest("/api/trainee/profile/image", token, {
        filename: "avatar.jpg",
        contentType: "image/jpeg",
        data: pngBytes,
    });
    assert.equal(mismatched.statusCode, 400);

    const oversized = await uploadRequest("/api/trainee/profile/image", token, {
        data: Buffer.concat([pngBytes, Buffer.alloc((2 * 1024 * 1024) + 1)]),
    });
    assert.equal(oversized.statusCode, 413);
    assert.equal(uploadCalls.length, 0);
});

test("Cloudinary failure returns an error and database failure cleans up the new public asset", async () => {
    const user = await createUser("trainee");
    const loginResponse = response();
    await loginUser({ body: { email: user.email, password: "password123" } }, loginResponse);
    const token = loginResponse.cookies.token.value;
    cloudinary.uploader.upload_stream = (_options, callback) => {
        callback({ http_code: 503 });
        return { end() {} };
    };
    const failedUpload = await uploadRequest("/api/trainee/profile/image", token);
    assert.equal(failedUpload.statusCode, 502);

    cloudinary.uploader.upload_stream = (options, callback) => {
        uploadCalls.push(options);
        callback(null, { secure_url: "https://res.cloudinary.test/new", public_id: options.public_id });
        return { end() {} };
    };
    const originalFindOneAndUpdate = User.findOneAndUpdate;
    User.findOneAndUpdate = () => { throw new Error("simulated user save failure"); };
    try {
        const failedSave = await uploadRequest("/api/trainee/profile/image", token);
        assert.equal(failedSave.statusCode, 500);
        assert.equal(destroyCalls.length, 1);
        assert.equal(destroyCalls[0].options.resource_type, "image");
    } finally {
        User.findOneAndUpdate = originalFindOneAndUpdate;
    }
});

test("concurrent uploads queue the replaced asset, never the active image, and PUT cleanup waits for save", async () => {
    const user = await createUser("trainee");
    await User.updateOne({ _id: user._id }, { $set: { profileImage: "https://old/image", profileImagePublicId: "old-profile-image" } });
    const token = await login(user);

    const results = await Promise.all([
        uploadRequest("/api/trainee/profile/image", token),
        uploadRequest("/api/trainee/profile/image", token),
    ]);
    assert.deepEqual(results.map((result) => result.statusCode).sort(), [200, 200]);
    const stored = await User.findById(user._id).select("+profileImagePublicId profileImage");
    const activeTasks = await CloudinaryCleanupTask.find({ active: true });
    assert.equal(activeTasks.some((task) => task.publicId === stored.profileImagePublicId), false);
    assert.ok(activeTasks.some((task) => task.publicId === "old-profile-image"));
    assert.ok(activeTasks.some((task) => uploadCalls.some((call) => call.public_id === task.publicId)));

    const putResult = await request("PUT", "/api/trainee/profile", {
        cookie: token,
        body: JSON.stringify({ profileImage: "https://manual/profile" }),
        contentType: "application/json",
    });
    assert.equal(putResult.statusCode, 200);
    const afterPut = await User.findById(user._id).select("+profileImagePublicId profileImage");
    assert.equal(afterPut.profileImage, "https://manual/profile");
    assert.equal(afterPut.profileImagePublicId, "");
});

test("profile image public IDs are excluded from login, current-user and profile responses", async () => {
    const user = await createUser("trainer");
    await User.updateOne({ _id: user._id }, {
        $set: {
            profileImage: "https://res.cloudinary.test/avatar",
            profileImagePublicId: "private-profile-public-id",
        },
    });
    const loginResponse = response();
    await loginUser({ body: { email: user.email, password: "password123" } }, loginResponse);
    const token = loginResponse.cookies.token.value;
    assert.equal(Object.hasOwn(loginResponse.body.user, "profileImagePublicId"), false);
    assert.equal(Object.hasOwn(loginResponse.body.user, "publicId"), false);
    const currentUser = await request("GET", "/api/auth/me", { cookie: token, csrf: false });
    assert.equal(currentUser.statusCode, 200);
    assert.equal(Object.hasOwn(currentUser.body.user, "profileImagePublicId"), false);
    assert.equal(Object.hasOwn(currentUser.body.user, "publicId"), false);
    const profile = await request("GET", "/api/trainer/profile", { cookie: token, csrf: false });
    assert.equal(profile.statusCode, 200);
    assert.equal(Object.hasOwn(profile.body.data.userId, "profileImagePublicId"), false);
    assert.equal(Object.hasOwn(profile.body.data.userId, "publicId"), false);
});
