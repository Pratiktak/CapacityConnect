const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const net = require("node:net");
const os = require("node:os");
const path = require("node:path");
const { spawn, spawnSync } = require("node:child_process");
const mongoose = require("mongoose");

const TrainerProfile = require("../../src/models/trainerProfile.model.js");
const CloudinaryCleanupTask =
    require("../../src/models/cloudinaryCleanupTask.model.js");
const CredentialOperationResult =
    require("../../src/models/credentialOperationResult.model.js");
const {
    createCredentialOperation,
    renewCredentialOperationLease,
    markCredentialOperationUploaded,
    beginCredentialOperationCommit,
    commitCredentialOperation,
    claimCredentialOperationCleanup,
    recoverExpiredCredentialOperations,
} = require("../../src/services/credentialOperation.service.js");

const TEST_DATABASE_PREFIX = "capacity_connect_stage2_test_";
const FAILPOINT_APP_NAME = `cc-credential-failpoint-${process.pid}`;
const wait = (milliseconds) =>
    new Promise((resolve) => setTimeout(resolve, milliseconds));

let mongod;
let dbPath;
let connectionUri;
let mongodSpawnError = null;
let mongodStartupOutput = "";
let usingExternalReplicaSet = false;
let testDatabaseName;

const assertLocalMongoUri = (value) => {
    let parsed;
    try {
        parsed = new URL(value);
    } catch {
        throw new Error("MONGO_TEST_REPLSET_URI must be a valid MongoDB URI");
    }
    if (!parsed.hostname || !["127.0.0.1", "localhost"].includes(parsed.hostname)) {
        throw new Error("MONGO_TEST_REPLSET_URI must use host 127.0.0.1 or localhost");
    }
    return parsed;
};

const uriForDatabase = (value, databaseName) => {
    const parsed = new URL(value);
    parsed.pathname = `/${databaseName}`;
    return parsed.toString();
};

const assertTestMongoCompatibility = () => {
    if (process.platform === "linux" && process.arch === "x64") {
        const cpuInfo = fs.readFileSync("/proc/cpuinfo", "utf8");
        const flags = cpuInfo.match(/^flags\s*:\s*(.+)$/m)?.[1]?.split(/\s+/) || [];
        if (!flags.includes("avx")) {
            throw new Error(
                "MongoDB replica-set tests require an AVX-capable CPU; use a compatible test runner"
            );
        }
    }

    const versionCheck = spawnSync("mongod", ["--version"], {
        encoding: "utf8",
        timeout: 5000,
    });
    if (versionCheck.error || versionCheck.status !== 0) {
        throw new Error(
            `Could not verify local mongod: ${versionCheck.error?.message || versionCheck.stderr}`
        );
    }
    const versionOutput = `${versionCheck.stdout}\n${versionCheck.stderr}`;
    const majorVersion = Number(versionOutput.match(/db version v(\d+)\./)?.[1]);
    if (!Number.isInteger(majorVersion) || majorVersion < 6) {
        throw new Error(
            "MongoDB replica-set tests require MongoDB Server 6.0 or later with Mongoose 9"
        );
    }
};

const findAvailablePort = async () => {
    const server = net.createServer();
    await new Promise((resolve, reject) => {
        server.once("error", reject);
        server.listen(0, "127.0.0.1", resolve);
    });
    const { port } = server.address();
    await new Promise((resolve, reject) =>
        server.close((error) => error ? reject(error) : resolve())
    );
    return port;
};

const waitForPrimary = async (timeoutMs = 20000) => {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
        if (!usingExternalReplicaSet && mongod &&
            (mongod.exitCode !== null || mongod.signalCode !== null)) {
            throw new Error(`Disposable mongod exited with code ${mongod.exitCode}`);
        }
        try {
            const hello = await mongoose.connection.db.admin().command({ hello: 1 });
            if (hello.isWritablePrimary) {
                return;
            }
        } catch {
            // The replica set is still starting or electing its single test member.
        }
        await wait(200);
    }
    throw new Error("Disposable MongoDB replica set did not elect a primary");
};

const startDisposableReplicaSet = async () => {
    const externalUri = process.env.MONGO_TEST_REPLSET_URI;
    if (externalUri) {
        assertLocalMongoUri(externalUri);
        usingExternalReplicaSet = true;
        testDatabaseName = `${TEST_DATABASE_PREFIX}${crypto.randomUUID().replaceAll("-", "")}`;
        connectionUri = uriForDatabase(externalUri, testDatabaseName);
        await mongoose.connect(connectionUri, {
            serverSelectionTimeoutMS: 10000,
            appName: FAILPOINT_APP_NAME,
        });
        await waitForPrimary();
        await Promise.all([
            TrainerProfile.createIndexes(),
            CloudinaryCleanupTask.createIndexes(),
            CredentialOperationResult.createIndexes(),
        ]);
        return;
    }

    assertTestMongoCompatibility();
    dbPath = fs.mkdtempSync(path.join(os.tmpdir(), "capacity-connect-stage2-test-"));
    const port = await findAvailablePort();
    const databaseName =
        `${TEST_DATABASE_PREFIX}${crypto.randomUUID().replaceAll("-", "")}`;
    assert.match(databaseName, /^capacity_connect_stage2_test_[a-f0-9]{32}$/);

    mongod = spawn("mongod", [
        "--replSet", "capacity-connect-stage2",
        "--bind_ip", "127.0.0.1",
        "--port", String(port),
        "--dbpath", dbPath,
        "--setParameter", "enableTestCommands=1",
        "--quiet",
    ], { stdio: ["ignore", "ignore", "pipe"] });
    mongod.on("error", (error) => {
        mongodSpawnError = error;
    });
    mongod.stderr.setEncoding("utf8");
    mongod.stderr.on("data", (chunk) => {
        mongodStartupOutput = (mongodStartupOutput + chunk).slice(-2000);
    });

    connectionUri =
        `mongodb://127.0.0.1:${port}/${databaseName}` +
        "?replicaSet=capacity-connect-stage2&directConnection=true";
    assert.match(connectionUri, /\/capacity_connect_stage2_test_[a-f0-9]{32}\?/);
    assert.match(connectionUri, /replicaSet=capacity-connect-stage2/);

    const directClient = new mongoose.mongo.MongoClient(
        `mongodb://127.0.0.1:${port}/?directConnection=true`,
        { serverSelectionTimeoutMS: 1000 }
    );
    const deadline = Date.now() + 20000;
    let connected = false;
    while (Date.now() < deadline) {
        if (mongodSpawnError) {
            throw new Error(
                `Could not start disposable mongod: ${mongodSpawnError.message}`
            );
        }
        if (mongod.exitCode !== null || mongod.signalCode !== null) {
            throw new Error(
                `Disposable mongod exited with code ${mongod.exitCode} and signal ${mongod.signalCode}`
            );
        }
        try {
            await directClient.connect();
            connected = true;
            break;
        } catch {
            await wait(200);
        }
    }
    if (!connected) {
        throw new Error(
            `Disposable mongod did not accept local test connections: ${mongodStartupOutput}`
        );
    }

    try {
        await directClient.db("admin").command({
            replSetInitiate: {
                _id: "capacity-connect-stage2",
                members: [{ _id: 0, host: `127.0.0.1:${port}` }],
            },
        });
    } finally {
        await directClient.close();
    }

    await mongoose.connect(connectionUri, {
        serverSelectionTimeoutMS: 10000,
        appName: FAILPOINT_APP_NAME,
    });
    await waitForPrimary();
    await Promise.all([
        TrainerProfile.createIndexes(),
        CloudinaryCleanupTask.createIndexes(),
        CredentialOperationResult.createIndexes(),
    ]);
};

const stopDisposableReplicaSet = async () => {
    if (mongoose.connection.readyState === 1 && mongoose.connection.db) {
        await mongoose.connection.db.dropDatabase();
    }
    await mongoose.disconnect();
    if (mongod && mongod.exitCode === null && mongod.signalCode === null) {
        await new Promise((resolve) => {
            const timeout = setTimeout(() => {
                if (mongod.exitCode === null) {
                    mongod.kill("SIGKILL");
                }
                resolve();
            }, 5000);
            mongod.once("exit", () => {
                clearTimeout(timeout);
                resolve();
            });
            mongod.kill("SIGTERM");
        });
    }
    if (dbPath && dbPath.startsWith(path.join(os.tmpdir(), "capacity-connect-stage2-test-"))) {
        fs.rmSync(dbPath, { recursive: true, force: true });
    }
    usingExternalReplicaSet = false;
    testDatabaseName = undefined;
};

const createTrainer = async ({ documents = [] } = {}) => {
    const trainerId = new mongoose.Types.ObjectId();
    await TrainerProfile.create({
        userId: trainerId,
        activeOperationCount: 0,
        credentialOperations: [],
        documents,
    });
    return trainerId;
};

const makeRequest = (operationId = crypto.randomUUID()) => ({
    operationId,
    requestFingerprint: crypto.createHash("sha256")
        .update(`request:${operationId}`)
        .digest("hex"),
    filename: "credential.pdf",
    fileSize: 64,
    fileHash: crypto.createHash("sha256").update("test file bytes").digest("hex"),
    metadata: { title: "Test credential" },
});

const reserveUpload = async (trainerId, overrides = {}) =>
    createCredentialOperation({
        trainerId,
        ...makeRequest(),
        ...overrides,
    });

const prepareCommit = async (trainerId, operationId) => {
    const reservation = await reserveUpload(trainerId, { operationId });
    await markCredentialOperationUploaded({
        trainerId,
        operationId,
        leaseToken: reservation.leaseToken,
        documentVersion: 0,
    });
    await beginCredentialOperationCommit({
        trainerId,
        operationId,
        leaseToken: reservation.leaseToken,
        documentVersion: 0,
    });
    return reservation;
};

const credentialPayload = (resourceType = "raw") => ({
    title: "Test credential",
    documentType: "certificate",
    originalName: "credential.pdf",
    mimeType: "application/pdf",
    fileSize: 64,
    resourceType,
    format: "pdf",
});

const assertCounterMatches = async (trainerId) => {
    const profile = await TrainerProfile.findOne({ userId: trainerId }).lean();
    const actual = profile.credentialOperations.filter((operation) =>
        TrainerProfile.ACTIVE_CREDENTIAL_OPERATION_STATES.includes(operation.state)
    ).length;
    assert.equal(profile.activeOperationCount, actual);
    return profile;
};

const clearTestData = async () => {
    await Promise.all([
        TrainerProfile.deleteMany({}),
        CloudinaryCleanupTask.deleteMany({}),
        CredentialOperationResult.deleteMany({}),
    ]);
};

const runWithReservationReadBarrier = async ({
    trainerId,
    operationId,
    actions,
}) => {
    const originalFindOne = TrainerProfile.findOne;
    let arrivals = 0;
    let timedOut = false;
    let releaseBarrier;
    const barrier = new Promise((resolve) => {
        releaseBarrier = resolve;
    });
    const timeout = setTimeout(() => {
        timedOut = true;
        releaseBarrier();
    }, 10000);

    TrainerProfile.findOne = function (filter, ...args) {
        const query = originalFindOne.call(this, filter, ...args);
        if (
            String(filter?.userId) !== String(trainerId) ||
            filter?.["credentialOperations.operationId"] !== operationId
        ) {
            return query;
        }

        const originalLean = query.lean;
        query.lean = function (...leanArgs) {
            return originalLean.apply(this, leanArgs).then(async (value) => {
                if (arrivals < actions.length) {
                    arrivals += 1;
                    if (arrivals === actions.length) {
                        releaseBarrier();
                    }
                    await barrier;
                }
                return value;
            });
        };
        return query;
    };

    try {
        const outcomes = await Promise.allSettled(actions.map((action) => action()));
        assert.equal(timedOut, false, "both transitions must reach the reservation read barrier");
        assert.equal(arrivals, actions.length);
        return outcomes;
    } finally {
        clearTimeout(timeout);
        TrainerProfile.findOne = originalFindOne;
    }
};

test("credential state transitions are atomic on a disposable MongoDB replica set", async (t) => {
    t.after(stopDisposableReplicaSet);
    await startDisposableReplicaSet();
    t.beforeEach(clearTestData);

    await t.test("commit and cleanup race has exactly one winner", async () => {
        const trainerId = await createTrainer();
        const operationId = crypto.randomUUID();
        const reservation = await prepareCommit(trainerId, operationId);
        const cleanupNow = new Date(reservation.leaseExpiresAt.getTime() + 1);
        const commitNow = new Date(reservation.leaseExpiresAt.getTime() - 1);

        const outcomes = await runWithReservationReadBarrier({
            trainerId,
            operationId,
            actions: [
                () => commitCredentialOperation({
                    trainerId,
                    operationId,
                    leaseToken: reservation.leaseToken,
                    documentVersion: 0,
                    credential: credentialPayload(),
                    now: commitNow,
                }),
                () => claimCredentialOperationCleanup({
                    trainerId,
                    operationId,
                    leaseToken: reservation.leaseToken,
                    documentVersion: 0,
                    now: cleanupNow,
                }),
            ],
        });
        assert.equal(outcomes.filter((outcome) => outcome.status === "fulfilled").length, 1);
        assert.equal(outcomes.filter((outcome) => outcome.status === "rejected").length, 1);

        const profile = await assertCounterMatches(trainerId);
        assert.equal(
            profile.credentialOperations.some((item) => item.operationId === operationId),
            false
        );
        const result = await CredentialOperationResult.findOne({ trainerId, operationId }).lean();
        if (result.status === "committed") {
            assert.equal(profile.documents.length, 1);
            assert.equal(
                await CloudinaryCleanupTask.countDocuments({ operationId, active: true }),
                0
            );
        } else {
            assert.equal(result.status, "cleanup_pending");
            assert.equal(profile.documents.length, 0);
            assert.equal(
                await CloudinaryCleanupTask.countDocuments({
                    operationId,
                    publicId: reservation.publicId,
                    active: true,
                }),
                1
            );
        }
    });

    await t.test("concurrent reservations enforce the three-operation cap and counter", async () => {
        const trainerId = await createTrainer();
        const requests = Array.from({ length: 8 }, () => reserveUpload(trainerId));
        const outcomes = await Promise.allSettled(requests);
        const created = outcomes.filter(
            (outcome) => outcome.status === "fulfilled" && outcome.value.created
        );
        assert.ok(created.length <= 3);
        assert.ok(created.length > 0);
        const profile = await assertCounterMatches(trainerId);
        assert.ok(profile.activeOperationCount <= 3);
        assert.equal(
            profile.credentialOperations.filter((operation) =>
                TrainerProfile.ACTIVE_CREDENTIAL_OPERATION_STATES.includes(operation.state)
            ).length,
            created.length
        );
    });

    await t.test("concurrent replacement reservations allow one per document", async () => {
        const documentId = new mongoose.Types.ObjectId();
        const trainerId = await createTrainer({
            documents: [{
                title: "Existing credential",
                documentType: "certificate",
                publicId: "capacity-connect/test-existing",
                originalName: "existing.pdf",
                mimeType: "application/pdf",
                fileSize: 64,
                resourceType: "raw",
                version: 0,
                _id: documentId,
            }],
        });
        const makeReplacement = () => reserveUpload(trainerId, {
            ...makeRequest(),
            operationType: "replacement",
            documentId,
            oldPublicId: "capacity-connect/test-existing",
            oldResourceType: "raw",
            documentVersion: 0,
        });
        const outcomes = await Promise.allSettled([
            makeReplacement(),
            makeReplacement(),
        ]);
        assert.equal(outcomes.filter(
            (outcome) => outcome.status === "fulfilled" && outcome.value.created
        ).length, 1);
        assert.equal(outcomes.filter(
            (outcome) => outcome.status === "rejected" && outcome.reason.statusCode === 409
        ).length, 1);
        await assertCounterMatches(trainerId);
        const profile = await TrainerProfile.findOne({ userId: trainerId }).lean();
        assert.equal(profile.activeOperationCount, 1);
        assert.equal(
            profile.credentialOperations.filter((operation) =>
                operation.operationType === "replacement" &&
                operation.documentId?.toString() === documentId.toString() &&
                TrainerProfile.ACTIVE_CREDENTIAL_OPERATION_STATES.includes(operation.state)
            ).length,
            1
        );
    });

    await t.test("concurrent replacements for different documents both reserve", async () => {
        const firstDocumentId = new mongoose.Types.ObjectId();
        const secondDocumentId = new mongoose.Types.ObjectId();
        const trainerId = await createTrainer({
            documents: [
                {
                    title: "First credential",
                    documentType: "certificate",
                    publicId: "capacity-connect/test-first",
                    originalName: "first.pdf",
                    mimeType: "application/pdf",
                    fileSize: 64,
                    resourceType: "raw",
                    version: 0,
                    _id: firstDocumentId,
                },
                {
                    title: "Second credential",
                    documentType: "certificate",
                    publicId: "capacity-connect/test-second",
                    originalName: "second.pdf",
                    mimeType: "application/pdf",
                    fileSize: 64,
                    resourceType: "raw",
                    version: 0,
                    _id: secondDocumentId,
                },
            ],
        });
        const makeReplacement = (documentId, oldPublicId) => reserveUpload(trainerId, {
            ...makeRequest(),
            operationType: "replacement",
            documentId,
            oldPublicId,
            oldResourceType: "raw",
            documentVersion: 0,
        });

        const outcomes = await Promise.all([
            makeReplacement(firstDocumentId, "capacity-connect/test-first"),
            makeReplacement(secondDocumentId, "capacity-connect/test-second"),
        ]);
        assert.equal(outcomes.filter((outcome) => outcome.created).length, 2);
        const profile = await assertCounterMatches(trainerId);
        assert.equal(profile.activeOperationCount, 2);
        assert.equal(
            profile.credentialOperations.filter((operation) =>
                operation.operationType === "replacement" &&
                TrainerProfile.ACTIVE_CREDENTIAL_OPERATION_STATES.includes(operation.state)
            ).length,
            2
        );
    });

    await t.test("same idempotency key reserves once, conflicts while active, and reuses committed result", async () => {
        const trainerId = await createTrainer();
        const request = makeRequest();
        const reserve = () => createCredentialOperation({ trainerId, ...request });
        const concurrent = await Promise.allSettled([reserve(), reserve()]);
        const winner = concurrent.find(
            (outcome) => outcome.status === "fulfilled" && outcome.value.created
        );
        assert.ok(winner);
        assert.equal(concurrent.filter(
            (outcome) => outcome.status === "rejected" && outcome.reason.statusCode === 409
        ).length, 1);

        const reservation = winner.value;
        await markCredentialOperationUploaded({
            trainerId,
            operationId: request.operationId,
            leaseToken: reservation.leaseToken,
            documentVersion: 0,
        });
        await beginCredentialOperationCommit({
            trainerId,
            operationId: request.operationId,
            leaseToken: reservation.leaseToken,
            documentVersion: 0,
        });
        await commitCredentialOperation({
            trainerId,
            operationId: request.operationId,
            leaseToken: reservation.leaseToken,
            documentVersion: 0,
            credential: credentialPayload(),
        });

        const retry = await reserve();
        assert.equal(retry.created, false);
        assert.equal(retry.result.status, "committed");
        const profile = await assertCounterMatches(trainerId);
        assert.equal(profile.credentialOperations.length, 0);
        assert.equal(
            (await CredentialOperationResult.findOne({
                trainerId,
                operationId: request.operationId,
            })).status,
            "committed"
        );

        await assert.rejects(
            createCredentialOperation({
                trainerId,
                ...request,
                requestFingerprint: crypto.createHash("sha256")
                    .update("different request")
                    .digest("hex"),
            }),
            { statusCode: 422 }
        );
    });

    await t.test("stale lease tokens cannot renew, transition, commit or clean up", async () => {
        const trainerId = await createTrainer();
        const operationId = crypto.randomUUID();
        const reservation = await reserveUpload(trainerId, { operationId });
        const currentToken = reservation.leaseToken;
        const staleToken = crypto.randomUUID();

        await renewCredentialOperationLease({
            trainerId,
            operationId,
            leaseToken: currentToken,
            documentVersion: 0,
        });
        await assert.rejects(
            renewCredentialOperationLease({
                trainerId,
                operationId,
                leaseToken: staleToken,
                documentVersion: 0,
            }),
            { statusCode: 409 }
        );
        await assert.rejects(
            markCredentialOperationUploaded({
                trainerId,
                operationId,
                leaseToken: staleToken,
                documentVersion: 0,
            }),
            { statusCode: 409 }
        );
        await assert.rejects(
            claimCredentialOperationCleanup({
                trainerId,
                operationId,
                leaseToken: staleToken,
                documentVersion: 0,
                now: new Date(reservation.leaseExpiresAt.getTime() + 1),
            }),
            { statusCode: 409 }
        );
        await markCredentialOperationUploaded({
            trainerId,
            operationId,
            leaseToken: currentToken,
            documentVersion: 0,
        });
        await beginCredentialOperationCommit({
            trainerId,
            operationId,
            leaseToken: currentToken,
            documentVersion: 0,
        });
        await assert.rejects(
            commitCredentialOperation({
                trainerId,
                operationId,
                leaseToken: staleToken,
                documentVersion: 0,
                credential: credentialPayload(),
            }),
            { statusCode: 409 }
        );
        await assertCounterMatches(trainerId);
    });

    await t.test("valid lease owner cannot renew or commit after expiry before recovery", async () => {
        const trainerId = await createTrainer();
        const operationId = crypto.randomUUID();
        const reservation = await reserveUpload(trainerId, { operationId });
        const beforeExpiry = new Date(reservation.leaseExpiresAt.getTime() - 1);
        const atExpiry = reservation.leaseExpiresAt;

        await markCredentialOperationUploaded({
            trainerId,
            operationId,
            leaseToken: reservation.leaseToken,
            documentVersion: 0,
            now: beforeExpiry,
        });
        await beginCredentialOperationCommit({
            trainerId,
            operationId,
            leaseToken: reservation.leaseToken,
            documentVersion: 0,
            now: beforeExpiry,
        });

        await assert.rejects(
            renewCredentialOperationLease({
                trainerId,
                operationId,
                leaseToken: reservation.leaseToken,
                documentVersion: 0,
                now: atExpiry,
            }),
            { statusCode: 409 }
        );
        await assert.rejects(
            commitCredentialOperation({
                trainerId,
                operationId,
                leaseToken: reservation.leaseToken,
                documentVersion: 0,
                credential: credentialPayload(),
                now: atExpiry,
            }),
            { statusCode: 409 }
        );

        const profile = await assertCounterMatches(trainerId);
        assert.equal(profile.activeOperationCount, 1);
        assert.equal(profile.documents.length, 0);
        assert.equal(
            profile.credentialOperations.find((item) => item.operationId === operationId).state,
            "committing"
        );
        assert.equal(
            (await CredentialOperationResult.findOne({ trainerId, operationId })).status,
            "processing"
        );
    });

    await t.test("expired reservations recover once and reject their former owner", async () => {
        const trainerId = await createTrainer();
        const operationId = crypto.randomUUID();
        const reservation = await reserveUpload(trainerId, { operationId });
        const recoveryTime = new Date(reservation.leaseExpiresAt.getTime() + 1);
        const recovered = await recoverExpiredCredentialOperations({ now: recoveryTime });
        assert.ok(recovered.some((result) => result.operationId === operationId && result.won));

        const profile = await assertCounterMatches(trainerId);
        assert.equal(
            profile.credentialOperations.some((item) => item.operationId === operationId),
            false
        );
        assert.equal(profile.activeOperationCount, 0);
        assert.equal(
            (await CredentialOperationResult.findOne({ trainerId, operationId })).status,
            "cleanup_pending"
        );
        assert.equal(
            await CloudinaryCleanupTask.countDocuments({ operationId, active: true }),
            1
        );
        await assert.rejects(
            renewCredentialOperationLease({
                trainerId,
                operationId,
                leaseToken: reservation.leaseToken,
                documentVersion: 0,
                now: recoveryTime,
            }),
            { statusCode: 409 }
        );
        await assert.rejects(
            claimCredentialOperationCleanup({
                trainerId,
                operationId,
                leaseToken: reservation.leaseToken,
                documentVersion: 0,
                now: recoveryTime,
            }),
            { statusCode: 409 }
        );
        const repeatedRecovery =
            await recoverExpiredCredentialOperations({ now: recoveryTime });
        assert.ok(!repeatedRecovery.some((result) => result.operationId === operationId && result.won));
        await assertCounterMatches(trainerId);
        assert.equal(
            await CloudinaryCleanupTask.countDocuments({ operationId, active: true }),
            1
        );
    });

    await t.test("cleanup-pending retries reuse the durable result without duplicate tasks", async () => {
        const trainerId = await createTrainer();
        const request = makeRequest();
        const reservation = await createCredentialOperation({ trainerId, ...request });
        const cleanupNow = new Date(reservation.leaseExpiresAt.getTime() + 1);

        await claimCredentialOperationCleanup({
            trainerId,
            operationId: request.operationId,
            leaseToken: reservation.leaseToken,
            documentVersion: 0,
            now: cleanupNow,
        });

        const retry = await createCredentialOperation({ trainerId, ...request });
        assert.equal(retry.created, false);
        assert.equal(retry.result.status, "cleanup_pending");
        await assert.rejects(
            claimCredentialOperationCleanup({
                trainerId,
                operationId: request.operationId,
                leaseToken: reservation.leaseToken,
                documentVersion: 0,
                now: cleanupNow,
            }),
            { statusCode: 404 }
        );

        await assert.rejects(
            CloudinaryCleanupTask.create({
                publicId: reservation.publicId,
                operationId: crypto.randomUUID(),
                resourceType: "raw",
                reason: "upload_compensation",
                status: "pending",
                active: true,
                armed: true,
                lifecycle: "cleanup_pending",
            }),
            (error) => error.code === 11000
        );

        const profile = await assertCounterMatches(trainerId);
        assert.equal(profile.credentialOperations.length, 0);
        assert.equal(profile.activeOperationCount, 0);
        assert.equal(
            await CloudinaryCleanupTask.countDocuments({
                publicId: reservation.publicId,
                active: true,
            }),
            1
        );
        assert.equal(
            (await CredentialOperationResult.findOne({
                trainerId,
                operationId: request.operationId,
            })).status,
            "cleanup_pending"
        );
    });

    await t.test("cleanup transition and cleanup task roll back together on transaction failure", async () => {
        const trainerId = await createTrainer();
        const operationId = crypto.randomUUID();
        const reservation = await reserveUpload(trainerId, { operationId });
        const now = new Date(reservation.leaseExpiresAt.getTime() + 1);
        const admin = mongoose.connection.db.admin();
        await admin.command({
            configureFailPoint: "failCommand",
            mode: { times: 1 },
            data: {
                failCommands: ["insert"],
                errorCode: 2,
                errorMsg: "injected cleanup-task insert failure",
                appName: FAILPOINT_APP_NAME,
            },
        });

        try {
            await assert.rejects(
                claimCredentialOperationCleanup({
                    trainerId,
                    operationId,
                    leaseToken: reservation.leaseToken,
                    documentVersion: 0,
                    now,
                }),
                (error) => {
                    assert.equal(error.code, 2);
                    assert.match(
                        error.message,
                        /injected cleanup-task insert failure|Failing command (?:due to|via) ['"]failCommand['"] failpoint/
                    );
                    return true;
                }
            );
        } finally {
            await admin.command({
                configureFailPoint: "failCommand",
                mode: "off",
            });
        }

        const profile = await assertCounterMatches(trainerId);
        const operation = profile.credentialOperations.find(
            (item) => item.operationId === operationId
        );
        assert.equal(operation.state, "uploading");
        assert.equal(profile.activeOperationCount, 1);
        assert.equal(
            await CloudinaryCleanupTask.countDocuments({ operationId, active: true }),
            0
        );
        assert.equal(
            (await CredentialOperationResult.findOne({ trainerId, operationId })).status,
            "processing"
        );
    });

    await t.test("successful commit decrements once; failed transitions do not decrement", async () => {
        const trainerId = await createTrainer();
        const operationId = crypto.randomUUID();
        const reservation = await prepareCommit(trainerId, operationId);
        await assert.rejects(
            markCredentialOperationUploaded({
                trainerId,
                operationId,
                leaseToken: reservation.leaseToken,
                documentVersion: 0,
            }),
            { statusCode: 409 }
        );
        assert.equal((await assertCounterMatches(trainerId)).activeOperationCount, 1);

        const committed = await commitCredentialOperation({
            trainerId,
            operationId,
            leaseToken: reservation.leaseToken,
            documentVersion: 0,
            credential: credentialPayload(),
        });
        assert.equal(committed.committed, true);
        const retry = await commitCredentialOperation({
            trainerId,
            operationId,
            leaseToken: reservation.leaseToken,
            documentVersion: 0,
            credential: credentialPayload(),
        });
        assert.equal(retry.committed, false);
        const profile = await assertCounterMatches(trainerId);
        assert.equal(profile.activeOperationCount, 0);
        assert.equal(profile.documents.length, 1);
        assert.equal(profile.credentialOperations.length, 0);
        assert.equal(
            (await CredentialOperationResult.findOne({ trainerId, operationId })).status,
            "committed"
        );
    });

    await t.test("replacement commit increments document version and schedules old asset transactionally", async () => {
        const documentId = new mongoose.Types.ObjectId();
        const trainerId = await createTrainer({
            documents: [{
                title: "Existing credential",
                documentType: "certificate",
                publicId: "capacity-connect/test-replaced",
                originalName: "existing.pdf",
                mimeType: "application/pdf",
                fileSize: 64,
                resourceType: "raw",
                version: 0,
                _id: documentId,
            }],
        });
        const operationId = crypto.randomUUID();
        const reservation = await reserveUpload(trainerId, {
            ...makeRequest(operationId),
            operationType: "replacement",
            documentId,
            oldPublicId: "capacity-connect/test-replaced",
            oldResourceType: "raw",
            documentVersion: 0,
        });
        await markCredentialOperationUploaded({
            trainerId,
            operationId,
            leaseToken: reservation.leaseToken,
            documentVersion: 0,
        });
        await beginCredentialOperationCommit({
            trainerId,
            operationId,
            leaseToken: reservation.leaseToken,
            documentVersion: 0,
        });
        await commitCredentialOperation({
            trainerId,
            operationId,
            leaseToken: reservation.leaseToken,
            documentVersion: 0,
            credential: credentialPayload(),
        });

        const profile = await assertCounterMatches(trainerId);
        assert.equal(profile.documents.length, 1);
        assert.equal(profile.documents[0].publicId, reservation.publicId);
        assert.equal(profile.documents[0].version, 1);
        assert.equal(profile.credentialOperations.length, 0);
        assert.equal(
            await CloudinaryCleanupTask.countDocuments({
                publicId: "capacity-connect/test-replaced",
                operationId,
                active: true,
            }),
            1
        );
        assert.equal(
            (await CredentialOperationResult.findOne({ trainerId, operationId })).status,
            "committed"
        );
    });
});
