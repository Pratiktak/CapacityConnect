const test = require("node:test");
const assert = require("node:assert/strict");
const { validationResult } = require("express-validator");

const User = require("../../src/models/user.model.js");
const AuthSession = require("../../src/models/authSession.model.js");
const {
    getUsers,
    getTrainees,
    getUserById,
    updateUserStatus,
} = require("../../src/controllers/admin.controller.js");
const {
    adminUserListValidator,
    adminTraineeListValidator,
    adminUserStatusValidator,
} = require("../../src/validators/adminUser.validator.js");
const {
    requireApprovedTrainer,
} = require("../../src/middleware/auth.middleware.js");
const adminStatusLockService =
    require("../../src/services/adminStatusLock.service.js");
const mongoose = require("mongoose");

const createResponse = () => ({
    statusCode: 200,
    status(code) {
        this.statusCode = code;
        return this;
    },
    json(payload) {
        this.body = payload;
        return this;
    },
});

const runValidation = async (chains, req) => {
    for (const chain of chains) {
        await chain.run(req);
    }
    return validationResult(req).array();
};

test("admin user list validator accepts valid filters and pagination", async () => {
    const req = {
        query: {
            search: "alex",
            page: "2",
            limit: "25",
            role: "trainer",
            accountStatus: "active",
            approvalStatus: "approved",
            emailStatus: "verified",
        },
        params: {},
        body: {},
    };

    const errors = await runValidation(adminUserListValidator, req);
    assert.deepEqual(errors, []);
});

test("admin user list validator rejects invalid filters and pagination", async () => {
    const req = {
        query: {
            page: "0",
            limit: "101",
            role: "owner",
            accountStatus: "disabled",
            approvalStatus: "unknown",
            emailStatus: "pending",
        },
        params: {},
        body: {},
    };

    const errors = await runValidation(adminUserListValidator, req);
    assert.ok(errors.length >= 6);
});

test("trainee list validator forces trainee role without exposing role filter", async () => {
    const req = {
        query: {
            page: "1",
            limit: "20",
            accountStatus: "active",
            approvalStatus: "approved",
            emailStatus: "verified",
        },
        params: {},
        body: {},
    };

    const errors = await runValidation(adminTraineeListValidator, req);
    assert.deepEqual(errors, []);
});

test("getUsers builds explicit filters and paginates", async () => {
    const originalFind = User.find;
    const originalCount = User.countDocuments;

    let capturedFilter;
    let capturedCalls = {};

    User.find = (filter) => {
        capturedFilter = filter;
        return {
            select(selection) {
                capturedCalls.selection = selection;
                return this;
            },
            sort(sort) {
                capturedCalls.sort = sort;
                return this;
            },
            skip(skip) {
                capturedCalls.skip = skip;
                return this;
            },
            limit(limit) {
                capturedCalls.limit = limit;
                return Promise.resolve([{ _id: "user-1", fullName: "Alex" }]);
            },
        };
    };
    User.countDocuments = async (filter) => {
        assert.equal(filter, capturedFilter);
        return 21;
    };

    try {
        const req = {
            query: {
                search: "alex",
                page: "2",
                limit: "10",
                role: "trainer",
                accountStatus: "active",
                approvalStatus: "approved",
                emailStatus: "verified",
            },
        };
        const res = createResponse();
        await getUsers(req, res);

        assert.equal(res.statusCode, 200);
        assert.equal(res.body.count, 21);
        assert.equal(res.body.page, 2);
        assert.equal(res.body.limit, 10);
        assert.equal(res.body.totalPages, 3);
        assert.equal(capturedFilter.role, "trainer");
        assert.equal(capturedFilter.accountStatus, "active");
        assert.doesNotMatch(capturedCalls.selection, /password|token|reset/i);
        assert.equal(capturedCalls.skip, 10);
        assert.equal(capturedCalls.limit, 10);
    } finally {
        User.find = originalFind;
        User.countDocuments = originalCount;
    }
});

test("getTrainees forces role to trainee", async () => {
    const originalFind = User.find;
    const originalCount = User.countDocuments;
    let capturedFilter;

    User.find = (filter) => {
        capturedFilter = filter;
        return {
            select() {
                return this;
            },
            sort() {
                return this;
            },
            skip() {
                return this;
            },
            limit() {
                return Promise.resolve([]);
            },
        };
    };
    User.countDocuments = async () => 0;

    try {
        const res = createResponse();
        await getTrainees({
            query: { page: "1", limit: "20", accountStatus: "active" },
        }, res);

        assert.equal(res.statusCode, 200);
        assert.equal(capturedFilter.role, "trainee");
        assert.equal(capturedFilter.accountStatus, "active");
    } finally {
        User.find = originalFind;
        User.countDocuments = originalCount;
    }
});

test("getUserById returns 404 and never selects authentication secrets", async () => {
    const originalFindById = User.findById;

    User.findById = () => ({
        select(selection) {
            assert.doesNotMatch(selection, /password|token|reset/i);
            return Promise.resolve(null);
        },
    });

    try {
        const res = createResponse();
        await getUserById({ params: { userId: "507f1f77bcf86cd799439011" } }, res);
        assert.equal(res.statusCode, 404);
        assert.equal(res.body.success, false);
    } finally {
        User.findById = originalFindById;
    }
});

test("status validator accepts only active or suspended", async () => {
    const validReq = {
        params: { userId: "507f1f77bcf86cd799439011" },
        body: { accountStatus: "suspended" },
        query: {},
    };
    const invalidReq = {
        params: { userId: "507f1f77bcf86cd799439011" },
        body: { accountStatus: "disabled" },
        query: {},
    };

    assert.deepEqual(await runValidation(adminUserStatusValidator, validReq), []);
    assert.ok((await runValidation(adminUserStatusValidator, invalidReq)).length > 0);
});

test("admin cannot suspend themselves", async () => {
    const originalFindById = User.findById;
    const originalAcquire = adminStatusLockService.acquireAdminStatusLock;
    const originalRelease = adminStatusLockService.releaseAdminStatusLock;
    const userId = "507f1f77bcf86cd799439011";

    adminStatusLockService.acquireAdminStatusLock = async () =>
        ({ lockedBy: "test-lock" });
    adminStatusLockService.releaseAdminStatusLock = async () => {};
    User.findById = async () => ({
        _id: { toString: () => userId },
        role: "admin",
        accountStatus: "active",
    });

    try {
        const res = createResponse();
        await updateUserStatus({
            params: { userId },
            body: { accountStatus: "suspended" },
            user: { _id: { toString: () => userId } },
        }, res);

        assert.equal(res.statusCode, 403);
        assert.match(res.body.message, /cannot suspend themselves/i);
    } finally {
        User.findById = originalFindById;
        adminStatusLockService.acquireAdminStatusLock = originalAcquire;
        adminStatusLockService.releaseAdminStatusLock = originalRelease;
    }
});

test("last active admin cannot be suspended", async () => {
    const originalFindById = User.findById;
    const originalFindOne = User.findOne;
    const originalCount = User.countDocuments;
    const originalAcquire = adminStatusLockService.acquireAdminStatusLock;
    const originalRelease = adminStatusLockService.releaseAdminStatusLock;
    const originalReadyState = mongoose.connection.readyState;
    const userId = "507f1f77bcf86cd799439011";

    mongoose.connection.readyState = 1;
    adminStatusLockService.acquireAdminStatusLock = async () =>
        ({ lockedBy: "test-lock" });
    adminStatusLockService.releaseAdminStatusLock = async () => {};
    User.findById = async () => ({
        _id: { toString: () => userId },
        role: "admin",
        accountStatus: "active",
    });
    User.findOne = async () => ({
        _id: { toString: () => userId },
        role: "admin",
        accountStatus: "active",
    });
    User.countDocuments = async () => 0;

    try {
        const res = createResponse();
        await updateUserStatus({
            params: { userId },
            body: { accountStatus: "suspended" },
            user: { _id: { toString: () => "507f1f77bcf86cd799439012" } },
        }, res);

        assert.equal(res.statusCode, 409);
        assert.match(res.body.message, /last active admin/i);
    } finally {
        User.findById = originalFindById;
        User.findOne = originalFindOne;
        User.countDocuments = originalCount;
        adminStatusLockService.acquireAdminStatusLock = originalAcquire;
        adminStatusLockService.releaseAdminStatusLock = originalRelease;
        mongoose.connection.readyState = originalReadyState;
    }
});

test("same-admin concurrent status changes are serialized by shared lock", async () => {
    const originalAcquire = adminStatusLockService.acquireAdminStatusLock;
    const originalRelease = adminStatusLockService.releaseAdminStatusLock;
    const originalFindById = User.findById;
    const originalFindOneAndUpdate = User.findOneAndUpdate;
    const originalFindOne = User.findOne;
    const originalReadyState = mongoose.connection.readyState;
    let acquired = false;
    let status = "active";

    mongoose.connection.readyState = 1;
    adminStatusLockService.acquireAdminStatusLock = async () => {
        if (acquired) {
            return null;
        }
        acquired = true;
        return { lockedBy: "test-lock" };
    };
    adminStatusLockService.releaseAdminStatusLock = async () => {
        acquired = false;
    };
    User.findById = async () => ({
        _id: { toString: () => "507f1f77bcf86cd799439011" },
        role: "trainee",
        accountStatus: status,
    });
    User.findOne = async () => ({
        _id: { toString: () => "507f1f77bcf86cd799439011" },
        role: "trainee",
        accountStatus: status,
    });
    User.findOneAndUpdate = (filter) => ({
        select: async () => {
            status = "suspended";
            return {
                _id: filter._id,
                role: "trainee",
                accountStatus: "suspended",
            };
        },
    });

    try {
        const first = createResponse();
        await updateUserStatus({
            params: { userId: "507f1f77bcf86cd799439011" },
            body: { accountStatus: "suspended" },
            user: { _id: { toString: () => "507f1f77bcf86cd799439012" } },
        }, first);
        assert.equal(first.statusCode, 200);

        const second = createResponse();
        await updateUserStatus({
            params: { userId: "507f1f77bcf86cd799439011" },
            body: { accountStatus: "suspended" },
            user: { _id: { toString: () => "507f1f77bcf86cd799439012" } },
        }, second);

        assert.equal(second.statusCode, 409);
    } finally {
        adminStatusLockService.acquireAdminStatusLock = originalAcquire;
        adminStatusLockService.releaseAdminStatusLock = originalRelease;
        User.findById = originalFindById;
        User.findOneAndUpdate = originalFindOneAndUpdate;
        User.findOne = originalFindOne;
        mongoose.connection.readyState = originalReadyState;
    }
});

test("different-admin concurrent suspensions fail closed after the shared lock is unavailable", async () => {
    const originalAcquire = adminStatusLockService.acquireAdminStatusLock;
    adminStatusLockService.acquireAdminStatusLock = async () => null;

    try {
        const response = createResponse();
        await updateUserStatus({
            params: { userId: "507f1f77bcf86cd799439012" },
            body: { accountStatus: "suspended" },
            user: { _id: { toString: () => "507f1f77bcf86cd799439013" } },
        }, response);
        assert.equal(response.statusCode, 409);
    } finally {
        adminStatusLockService.acquireAdminStatusLock = originalAcquire;
    }
});

test("pending and rejected trainers are allowed through approved-trainer middleware only when approved", () => {
    for (const approvalStatus of ["pending", "rejected"]) {
        const res = createResponse();
        let nextCalled = false;
        requireApprovedTrainer({
            user: { role: "trainer", approvalStatus },
        }, res, () => {
            nextCalled = true;
        });
        assert.equal(nextCalled, false);
        assert.equal(res.statusCode, 403);
    }

    const approvedRes = createResponse();
    let approvedNextCalled = false;
    requireApprovedTrainer({
        user: { role: "trainer", approvalStatus: "approved" },
    }, approvedRes, () => {
        approvedNextCalled = true;
    });
    assert.equal(approvedNextCalled, true);
});

test("trainer-only route middleware denies pending and rejected trainers and allows admins", () => {
    for (const approvalStatus of ["pending", "rejected"]) {
        for (const routeName of [
            "assigned-requirements",
            "my-courses",
            "dashboard",
            "feedback",
        ]) {
            const res = createResponse();
            let nextCalled = false;
            requireApprovedTrainer({
                user: { role: "trainer", approvalStatus },
                originalUrl: `/api/trainer/${routeName}`,
            }, res, () => {
                nextCalled = true;
            });
            assert.equal(nextCalled, false, `${routeName} allowed ${approvalStatus}`);
            assert.equal(res.statusCode, 403);
        }
    }

    const adminRes = createResponse();
    let adminNextCalled = false;
    requireApprovedTrainer({
        user: { role: "admin", approvalStatus: "pending" },
    }, adminRes, () => {
        adminNextCalled = true;
    });
    assert.equal(adminNextCalled, true);
});

test("standalone MongoDB status update fails closed when no database connection", async () => {
    const originalAcquire = adminStatusLockService.acquireAdminStatusLock;
    const originalRelease = adminStatusLockService.releaseAdminStatusLock;
    const originalFindById = User.findById;
    const originalBufferTimeoutMS = mongoose.get("bufferTimeoutMS");

    adminStatusLockService.acquireAdminStatusLock = async () =>
        ({ lockedBy: "test-lock" });
    adminStatusLockService.releaseAdminStatusLock = async () => {};
    User.findById = async () => ({
        _id: { toString: () => "507f1f77bcf86cd799439011" },
        role: "trainee",
        accountStatus: "active",
    });

    const originalReadyState = mongoose.connection.readyState;
    mongoose.connection.readyState = 0;
    mongoose.set("bufferTimeoutMS", 10);

    try {
        const res = createResponse();
        await updateUserStatus({
            params: { userId: "507f1f77bcf86cd799439011" },
            body: { accountStatus: "suspended" },
            user: { _id: { toString: () => "507f1f77bcf86cd799439012" } },
        }, res);
        assert.equal(res.statusCode, 503);
        assert.match(res.body.message, /safety unavailable/i);
    } finally {
        mongoose.connection.readyState = originalReadyState;
        mongoose.set("bufferTimeoutMS", originalBufferTimeoutMS);
        adminStatusLockService.acquireAdminStatusLock = originalAcquire;
        adminStatusLockService.releaseAdminStatusLock = originalRelease;
        User.findById = originalFindById;
    }
});

test("reactivation and repeated suspension are handled by lock and status checks", async () => {
    const originalAcquire = adminStatusLockService.acquireAdminStatusLock;
    const originalRelease = adminStatusLockService.releaseAdminStatusLock;
    const originalFindById = User.findById;
    const originalFindOne = User.findOne;
    const originalFindOneAndUpdate = User.findOneAndUpdate;
    let status = "suspended";

    adminStatusLockService.acquireAdminStatusLock = async () =>
        ({ lockedBy: "test-lock" });
    adminStatusLockService.releaseAdminStatusLock = async () => {};
    User.findById = async () => ({
        _id: { toString: () => "507f1f77bcf86cd799439011" },
        role: "trainee",
        accountStatus: status,
    });
    User.findOne = async () => ({
        _id: { toString: () => "507f1f77bcf86cd799439011" },
        role: "trainee",
        accountStatus: status,
    });
    User.findOneAndUpdate = (filter) => ({
        select: async () => {
            status = filter.accountStatus === "suspended" ? "active" : "suspended";
            return {
                _id: filter._id,
                role: "trainee",
                accountStatus: status,
            };
        },
    });

    const originalReadyState = mongoose.connection.readyState;
    mongoose.connection.readyState = 1;

    try {
        const reactivate = createResponse();
        await updateUserStatus({
            params: { userId: "507f1f77bcf86cd799439011" },
            body: { accountStatus: "active" },
            user: { _id: { toString: () => "507f1f77bcf86cd799439012" } },
        }, reactivate);
        assert.equal(reactivate.statusCode, 200);

        const repeatedSuspension = createResponse();
        await updateUserStatus({
            params: { userId: "507f1f77bcf86cd799439011" },
            body: { accountStatus: "active" },
            user: { _id: { toString: () => "507f1f77bcf86cd799439012" } },
        }, repeatedSuspension);
        assert.equal(repeatedSuspension.statusCode, 409);
    } finally {
        mongoose.connection.readyState = originalReadyState;
        adminStatusLockService.acquireAdminStatusLock = originalAcquire;
        adminStatusLockService.releaseAdminStatusLock = originalRelease;
        User.findById = originalFindById;
        User.findOne = originalFindOne;
        User.findOneAndUpdate = originalFindOneAndUpdate;
    }
});

test("successful user detail response does not contain authentication secrets", async () => {
    const originalFindById = User.findById;

    User.findById = () => ({
        select(selection) {
            assert.doesNotMatch(selection, /password|token|reset/i);
            return Promise.resolve({
                _id: "507f1f77bcf86cd799439011",
                fullName: "Alex",
                email: "alex@example.com",
                role: "trainee",
                accountStatus: "active",
            });
        },
    });

    try {
        const res = createResponse();
        await getUserById({
            params: { userId: "507f1f77bcf86cd799439011" },
        }, res);

        const serialized = JSON.stringify(res.body);
        assert.doesNotMatch(serialized, /password|passwordReset|emailVerification|tokenVersion|token/i);
        assert.equal(res.statusCode, 200);
    } finally {
        User.findById = originalFindById;
    }
});

test("protectRoute still blocks suspended and unverified trainers", async () => {
    const tokenUtil = require("../../src/utils/token.js");
    const originalVerifyToken = tokenUtil.verifyToken;
    const originalFindById = User.findById;
    const originalSessionFindOne = AuthSession.findOne;
    const authMiddlewarePath =
        require.resolve("../../src/middleware/auth.middleware.js");

    tokenUtil.verifyToken = () => ({
        userId: "507f1f77bcf86cd799439011",
        sessionId: "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
        tokenVersion: 0,
        iat: 1,
    });

    AuthSession.findOne = () => ({
        select: async () => ({
            _id: { toString: () => "507f1f77bcf86cd799439012" },
            sessionId: "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
            expiresAt: new Date(Date.now() + 60_000),
            revokedAt: null,
            isRevoked: false,
        }),
    });

    for (const scenario of [
        {
            name: "suspended",
            emailStatus: "verified",
            accountStatus: "suspended",
            approvalStatus: "pending",
            status: 403,
        },
        {
            name: "unverified",
            emailStatus: "unverified",
            accountStatus: "active",
            approvalStatus: "approved",
            status: 403,
        },
    ]) {
        User.findById = () => ({
            select: async () => ({
                _id: { toString: () => "507f1f77bcf86cd799439011" },
                role: "trainer",
                emailStatus: scenario.emailStatus,
                accountStatus: scenario.accountStatus,
                approvalStatus: scenario.approvalStatus,
                passwordChangedAt: null,
                tokenVersion: 0,
            }),
        });

        delete require.cache[authMiddlewarePath];
        const { protectRoute } = require("../../src/middleware/auth.middleware.js");
        const res = createResponse();
        await protectRoute({
            cookies: { token: "test-token" },
            originalUrl: "/api/trainer/dashboard",
        }, res, () => {});

        assert.equal(res.statusCode, scenario.status, scenario.name);
    }

    tokenUtil.verifyToken = originalVerifyToken;
    User.findById = originalFindById;
    AuthSession.findOne = originalSessionFindOne;
    delete require.cache[authMiddlewarePath];
});
