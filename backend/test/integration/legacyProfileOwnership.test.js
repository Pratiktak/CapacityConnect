const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");

const originalClientUrl = process.env.CLIENT_URL;
process.env.CLIENT_URL = "http://localhost:5173";
process.env.JWT_SECRET = "gap3-ownership-test-secret";
process.env.JWT_EXPIRES_IN = "1h";
process.env.COOKIE_SECURE = "false";
process.env.COOKIE_SAME_SITE = "strict";

const app = require("../../src/app.js");
const TrainerProfile = require("../../src/models/trainerProfile.model.js");
const TraineeProfile = require("../../src/models/traineeProfile.model.js");
const { hashPassword } = require("../../src/utils/password.js");
const { User, connectDatabase, closeDatabase, createUser } = require("../helpers/testDatabase.js");
const { createCsrfToken } = require("../../src/utils/token.js");

let server;
let users;

const request = (method, path, body, cookie, origin = process.env.CLIENT_URL) => new Promise((resolve, reject) => {
    const payload = body === undefined ? "" : JSON.stringify(body);
    const headers = {};
    if (body !== undefined) {
        headers["content-type"] = "application/json";
        headers["content-length"] = Buffer.byteLength(payload);
    }
    if (cookie) headers.cookie = cookie;
    if (cookie && ["POST", "PUT", "PATCH", "DELETE"].includes(method)) {
        if (origin !== undefined && origin !== null) headers.origin = origin;
        headers["x-csrf-token"] = createCsrfToken();
    }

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
            try { parsed = data ? JSON.parse(data) : null; } catch (error) { parsed = data; }
            resolve({ statusCode: res.statusCode, headers: res.headers, body: parsed });
        });
    });
    req.on("error", reject);
    req.end(payload);
});

const login = async (user) => {
    const result = await request("POST", "/api/auth/login", {
        email: user.email,
        password: "password123",
    });
    assert.equal(result.statusCode, 200);
    const setCookie = result.headers["set-cookie"]?.[0];
    assert.ok(setCookie);
    return setCookie.split(";", 1)[0];
};

const createTrainerProfile = (userId, documentTitle, skillName) => TrainerProfile.create({
    userId,
    skills: [{ name: skillName, proficiency: "beginner" }],
    documents: [{
        title: documentTitle,
        documentType: "certificate",
        publicId: `private/${userId}/credential`,
        originalName: `${documentTitle}.pdf`,
        mimeType: "application/pdf",
        fileSize: 10,
        resourceType: "raw",
        format: "pdf",
    }],
});

test.before(async () => {
    await connectDatabase("Gap 3 profile ownership integration tests");
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
});

test.after(async () => {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    await closeDatabase();
    if (originalClientUrl === undefined) delete process.env.CLIENT_URL;
    else process.env.CLIENT_URL = originalClientUrl;
});

test.beforeEach(async () => {
    await Promise.all([
        User.deleteMany({}),
        TrainerProfile.deleteMany({}),
        TraineeProfile.deleteMany({}),
    ]);

    const password = await hashPassword("password123");
    const [admin, trainerA, trainerB, traineeA, traineeB] = await Promise.all([
        createUser("admin", { password }),
        createUser("trainer", { password }),
        createUser("trainer", { password }),
        createUser("trainee", { password }),
        createUser("trainee", { password }),
    ]);
    const [profileA, profileB, traineeProfileA, traineeProfileB] = await Promise.all([
        createTrainerProfile(trainerA._id, "Trainer A credential", "Trainer A skill"),
        createTrainerProfile(trainerB._id, "Trainer B credential", "Trainer B skill"),
        TraineeProfile.create({ userId: traineeA._id, bio: "Trainee A bio" }),
        TraineeProfile.create({ userId: traineeB._id, bio: "Trainee B bio" }),
    ]);
    users = { admin, trainerA, trainerB, traineeA, traineeB, profileA, profileB, traineeProfileA, traineeProfileB };
});

test("mounted admin routes reject unauthenticated and non-admin users while allowing admins", async () => {
    const unauthenticated = await request("GET", "/api/admin/users");
    assert.equal(unauthenticated.statusCode, 401);
    assert.equal((await request("GET", "/api/trainer/profile")).statusCode, 401);
    assert.equal((await request("GET", "/api/trainee/profile")).statusCode, 401);

    const trainerCookie = await login(users.trainerA);
    const traineeCookie = await login(users.traineeA);
    const adminCookie = await login(users.admin);

    assert.equal((await request("GET", "/api/admin/users", undefined, trainerCookie)).statusCode, 403);
    assert.equal((await request("GET", "/api/admin/users", undefined, traineeCookie)).statusCode, 403);
    assert.equal((await request("GET", "/api/admin/users", undefined, adminCookie)).statusCode, 200);

    const documentPath = `/api/admin/trainers/${users.trainerB._id}/documents`;
    assert.equal((await request("GET", documentPath, undefined, trainerCookie)).statusCode, 403);
    assert.equal((await request("GET", documentPath, undefined, traineeCookie)).statusCode, 403);
    assert.equal((await request("GET", documentPath, undefined, adminCookie)).statusCode, 200);
});

test("trainer document replacement/deletion routes reject other roles before resource access", async () => {
    const traineeCookie = await login(users.traineeA);
    const documentId = users.profileB.documents[0]._id;
    const path = `/api/trainer/profile/documents/${documentId}`;

    assert.equal((await request("PUT", path, {}, traineeCookie)).statusCode, 403);
    assert.equal((await request("DELETE", path, undefined, traineeCookie)).statusCode, 403);
    assert.equal((await request("GET", `/api/admin/trainers/${users.trainerB._id}/documents/${documentId}/url`, undefined, traineeCookie)).statusCode, 403);
});

test("trainer profile subresources remain scoped to the authenticated trainer", async () => {
    const trainerCookie = await login(users.trainerA);
    const otherDocumentId = users.profileB.documents[0]._id;
    const otherSkillId = users.profileB.skills[0]._id;
    const ownSkillId = users.profileA.skills[0]._id;

    const otherDocument = await request("GET", `/api/trainer/profile/documents/${otherDocumentId}/url`, undefined, trainerCookie);
    assert.equal(otherDocument.statusCode, 403);

    const otherSkill = await request("PATCH", `/api/trainer/profile/skills/${otherSkillId}`, { name: "Hijacked skill" }, trainerCookie);
    assert.equal(otherSkill.statusCode, 404);

    const ownSkill = await request("PATCH", `/api/trainer/profile/skills/${ownSkillId}`, { name: "Updated own skill" }, trainerCookie);
    assert.equal(ownSkill.statusCode, 200);
    const untouchedOtherProfile = await TrainerProfile.findById(users.profileB._id).lean();
    assert.equal(untouchedOtherProfile.skills[0].name, "Trainer B skill");
});

test("trainee profile routes always operate on the authenticated trainee", async () => {
    const traineeCookie = await login(users.traineeA);
    const getResult = await request("GET", "/api/trainee/profile", undefined, traineeCookie);
    assert.equal(getResult.statusCode, 200);
    assert.equal(String(getResult.body.data.userId._id), users.traineeA._id.toString());

    const updateResult = await request("PUT", "/api/trainee/profile", {
        userId: users.traineeB._id.toString(),
        bio: "Updated A bio",
    }, traineeCookie);
    assert.equal(updateResult.statusCode, 200);

    const [profileA, profileB] = await Promise.all([
        TraineeProfile.findOne({ userId: users.traineeA._id }),
        TraineeProfile.findOne({ userId: users.traineeB._id }),
    ]);
    assert.equal(profileA.bio, "Updated A bio");
    assert.equal(profileB.bio, "Trainee B bio");
});
