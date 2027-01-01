const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");

const mongoose = require("mongoose");
const User = require("../../src/models/user.model.js");
const Notification = require("../../src/models/notification.model.js");
const {
    notify,
    notifyBestEffort,
    notifyAdmins,
} = require("../../src/services/notification.service.js");
const { deleteNotification } = require("../../src/controllers/notification.controller.js");
const { updateTrainerApproval } = require("../../src/controllers/admin.controller.js");

let databaseName;

const response = () => ({
    statusCode: 200,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
});

const localDatabaseUri = () => {
    const value = process.env.MONGO_TEST_URI;
    if (!value) {
        throw new Error("MONGO_TEST_URI is required for Phase 5A real database tests");
    }
    let parsed;
    try {
        parsed = new URL(value);
    } catch {
        throw new Error("MONGO_TEST_URI must be a valid MongoDB URI");
    }
    if (!["127.0.0.1", "localhost"].includes(parsed.hostname)) {
        throw new Error("MONGO_TEST_URI must use host 127.0.0.1 or localhost");
    }
    databaseName = `capacity_connect_test_${crypto.randomUUID().replaceAll("-", "")}`;
    parsed.pathname = `/${databaseName}`;
    return parsed.toString();
};

const createUser = async (role, accountStatus = "active") => User.create({
    fullName: `${role} user`,
    email: `${role}-${crypto.randomUUID()}@example.com`,
    password: "password123",
    role,
    emailStatus: "verified",
    approvalStatus: role === "trainer" ? "pending" : "approved",
    accountStatus,
});

test.before(async () => {
    await mongoose.connect(localDatabaseUri(), { serverSelectionTimeoutMS: 5000 });
    await Promise.all([User.createIndexes(), Notification.createIndexes()]);
});

test.after(async () => {
    if (mongoose.connection.readyState === 1 && mongoose.connection.db) {
        await mongoose.connection.db.dropDatabase();
    }
    if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
});

test.beforeEach(async () => {
    await Promise.all([User.deleteMany({}), Notification.deleteMany({})]);
});

test("notify deduplicates concurrent requests and excludes suspended users", async () => {
    const active = await createUser("trainee");
    const suspended = await createUser("trainer", "suspended");
    const relatedId = new mongoose.Types.ObjectId();

    await Promise.all(Array.from({ length: 5 }, () => notify(
        [active._id, suspended._id],
        {
            title: "Course update",
            message: "The course changed.",
            type: "course_update",
            relatedId,
            event: "course-published",
        }
    )));

    assert.equal(await Notification.countDocuments({ recipient: active._id }), 1);
    assert.equal(await Notification.countDocuments({ recipient: suspended._id }), 0);
});

test("notification deduplication is scoped to the event and null related IDs normalize consistently", async () => {
    const active = await createUser("trainee");
    const relatedId = new mongoose.Types.ObjectId();

    await notify([active._id], {
        title: "Approved",
        message: "Approved",
        type: "course_update",
        relatedId,
        event: "course-approved",
    });

    await notify([active._id], {
        title: "Approved again",
        message: "Approved again",
        type: "course_update",
        relatedId,
        event: "course-approved",
    });

    await notify([active._id], {
        title: "Rejected",
        message: "Rejected",
        type: "course_update",
        relatedId,
        event: "course-rejected",
    });

    await notify([active._id], {
        title: "Null event",
        message: "Null event",
        type: "general",
        relatedId: null,
        event: "null-related-event",
    });

    assert.equal(await Notification.countDocuments({ recipient: active._id }), 3);
    const nullRelated = await Notification.findOne({
        recipient: active._id,
        event: "null-related-event",
    }).select("+dedupeKey +event");
    assert.equal(nullRelated.relatedId, null);
    assert.match(nullRelated.dedupeKey, /\|null-related-event$/);

    await assert.rejects(
        notify([active._id], {
            title: "Invalid",
            message: "Invalid",
            type: "general",
            relatedId: "not-an-object-id",
            event: "invalid-related-id",
        }),
        (error) => error.statusCode === 400 && /relatedId/i.test(error.message)
    );

    const bestEffortResult = await notifyBestEffort([active._id], {
        title: "Invalid best effort",
        message: "Invalid best effort",
        type: "general",
        relatedId: "not-an-object-id",
        event: "invalid-related-id-best-effort",
    });
    assert.deepEqual(bestEffortResult, { createdCount: 0, skippedCount: 1 });
    assert.equal(await Notification.countDocuments({ recipient: active._id }), 3);
});

test("reassignment event timestamps allow the same trainer to be notified after a later reassignment", async () => {
    const active = await createUser("trainer");
    const relatedId = new mongoose.Types.ObjectId();
    const firstEvent = "trainer-reassigned:2026-12-31T12:00:00.000Z";
    const laterEvent = "trainer-reassigned:2026-12-31T13:00:00.000Z";

    await notify([active._id], {
        title: "Trainer reassigned",
        message: "First assignment",
        type: "course_assignment",
        relatedId,
        event: firstEvent,
    });
    await notify([active._id], {
        title: "Trainer reassigned duplicate",
        message: "Duplicate assignment",
        type: "course_assignment",
        relatedId,
        event: firstEvent,
    });
    await notify([active._id], {
        title: "Trainer reassigned later",
        message: "Later assignment",
        type: "course_assignment",
        relatedId,
        event: laterEvent,
    });

    assert.equal(await Notification.countDocuments({ recipient: active._id }), 2);
    assert.equal(await Notification.countDocuments({ recipient: active._id, event: firstEvent }), 1);
    assert.equal(await Notification.countDocuments({ recipient: active._id, event: laterEvent }), 1);
});

test("notifyAdmins deduplicates active admins and excludes suspended admins", async () => {
    const activeAdmin = await createUser("admin");
    const suspendedAdmin = await createUser("admin", "suspended");
    const relatedId = new mongoose.Types.ObjectId();

    await Promise.all([
        notifyAdmins({
            title: "New request",
            message: "A request needs review.",
            type: "general",
            relatedId,
            event: "admin-review-request",
        }),
        notifyAdmins({
            title: "New request duplicate",
            message: "Duplicate.",
            type: "general",
            relatedId,
            event: "admin-review-request",
        }),
    ]);

    assert.equal(await Notification.countDocuments({ recipient: activeAdmin._id }), 1);
    assert.equal(await Notification.countDocuments({ recipient: suspendedAdmin._id }), 0);
});

test("trainer approval atomically transitions pending and rejects stale decisions", async () => {
    const trainer = await createUser("trainer");
    const first = response();
    await updateTrainerApproval({
        params: { trainerId: trainer._id.toString() },
        body: { approvalStatus: "approved" },
    }, first);
    const second = response();
    await updateTrainerApproval({
        params: { trainerId: trainer._id.toString() },
        body: { approvalStatus: "rejected", rejectionReason: "Stale rejection" },
    }, second);

    assert.equal(first.statusCode, 200);
    assert.equal(first.body.trainer.approvalStatus, "approved");
    assert.equal(second.statusCode, 409);
    const storedTrainer = await User.findById(trainer._id).lean();
    assert.equal(storedTrainer.approvalStatus, "approved");
    assert.equal(storedTrainer.rejectionReason, "");
    assert.equal(await Notification.countDocuments({
        recipient: trainer._id,
        type: "trainer_approval",
    }), 1);
});

test("trainer rejection persists its status and reason", async () => {
    const trainer = await createUser("trainer");
    const result = response();

    await updateTrainerApproval({
        params: { trainerId: trainer._id.toString() },
        body: { approvalStatus: "rejected", rejectionReason: "Incomplete application" },
    }, result);

    assert.equal(result.statusCode, 200);
    assert.equal(result.body.trainer.approvalStatus, "rejected");
    assert.equal(result.body.trainer.rejectionReason, "Incomplete application");
    const storedTrainer = await User.findById(trainer._id).lean();
    assert.equal(storedTrainer.approvalStatus, "rejected");
    assert.equal(storedTrainer.rejectionReason, "Incomplete application");
});

test("notification deletion is restricted to the notification owner", async () => {
    const owner = await createUser("trainee");
    const otherUser = await createUser("trainee");
    await notify([owner._id], {
        title: "Notice",
        message: "Owned notice",
        type: "general",
        relatedId: new mongoose.Types.ObjectId(),
    });
    const notification = await Notification.findOne({ recipient: owner._id });

    const denied = response();
    await deleteNotification({
        params: { notificationId: notification._id.toString() },
        user: { _id: otherUser._id },
    }, denied);
    assert.equal(denied.statusCode, 404);
    assert.ok(await Notification.exists({ _id: notification._id }));

    const deleted = response();
    await deleteNotification({
        params: { notificationId: notification._id.toString() },
        user: { _id: owner._id },
    }, deleted);
    assert.equal(deleted.statusCode, 200);
    assert.equal(await Notification.exists({ _id: notification._id }), null);
});
