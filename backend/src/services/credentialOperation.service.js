const crypto = require("node:crypto");
const mongoose = require("mongoose");
const ApiError = require("../utils/ApiError.js");
const CloudinaryCleanupTask = require("../models/cloudinaryCleanupTask.model.js");
const CredentialOperationResult = require("../models/credentialOperationResult.model.js");
const TrainerProfile = require("../models/trainerProfile.model.js");
const sanitizeFileName = require("../utils/sanitizeFileName.js");

const MAX_ACTIVE_OPERATIONS = 3;
const OPERATION_LEASE_MS = 5 * 60 * 1000;
const MAX_TRANSACTION_ATTEMPTS = 3;
const ACTIVE_STATES = TrainerProfile.ACTIVE_CREDENTIAL_OPERATION_STATES;
const UUID_V4_PATTERN =
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CREDENTIAL_FIELDS = [
    "title",
    "documentType",
    "issuingOrganization",
    "issueDate",
    "expiryDate",
    "originalName",
    "mimeType",
    "fileSize",
    "resourceType",
    "format",
];

const isValidObjectId = (value) =>
    typeof value === "string" && /^[0-9a-f]{24}$/i.test(value);

const toObjectId = (value, label) => {
    if (!isValidObjectId(String(value))) {
        throw new ApiError(400, `Invalid ${label}`);
    }
    return new mongoose.Types.ObjectId(String(value));
};

const assertOperationId = (operationId) => {
    if (typeof operationId !== "string" || !UUID_V4_PATTERN.test(operationId)) {
        throw new ApiError(400, "operationId must be a UUID v4");
    }
    return operationId.toLowerCase();
};

const assertFingerprint = (requestFingerprint) => {
    if (
        typeof requestFingerprint !== "string" ||
        !/^[a-f0-9]{64}$/i.test(requestFingerprint)
    ) {
        throw new ApiError(400, "requestFingerprint must be a SHA-256 hash");
    }
};

const deriveCredentialPublicId = (trainerId, operationId, filename) => {
    // The public ID is `${trainerId}-${operationId}-${sanitizeFileName(filename)}`.
    // The trainer ObjectId scopes identical UUID v4 keys across trainers.
    return `${trainerId.toString()}-${operationId}-${sanitizeFileName(filename)}`;
};

const hasLabel = (error, label) =>
    typeof error?.hasErrorLabel === "function" && error.hasErrorLabel(label);

const runTransaction = async (
    callback,
    { startSession = () => mongoose.startSession() } = {}
) => {
    const session = await startSession();
    try {
        for (let attempt = 1; attempt <= MAX_TRANSACTION_ATTEMPTS; attempt += 1) {
            session.startTransaction({
                readConcern: { level: "snapshot" },
                writeConcern: { w: "majority" },
                readPreference: "primary",
            });

            try {
                const result = await callback(session);
                while (true) {
                    try {
                        await session.commitTransaction();
                        break;
                    } catch (error) {
                        if (!hasLabel(error, "UnknownTransactionCommitResult")) {
                            throw error;
                        }
                    }
                }
                return result;
            } catch (error) {
                if (session.inTransaction()) {
                    try {
                        await session.abortTransaction();
                    } catch {
                        throw new ApiError(
                            503,
                            "Credential operation transaction outcome is uncertain; retry with the same operationId"
                        );
                    }
                }

                if (!hasLabel(error, "TransientTransactionError")) {
                    throw error;
                }

                if (attempt === MAX_TRANSACTION_ATTEMPTS) {
                    throw new ApiError(
                        503,
                        "Credential operation transaction could not be completed; it remains recoverable"
                    );
                }
            }
        }

        throw new ApiError(
            503,
            "Credential operation transaction could not be completed; it remains recoverable"
        );
    } finally {
        await session.endSession();
    }
};

const activeCountMatchesExpression = () => ({
    $eq: [
        { $ifNull: ["$activeOperationCount", 0] },
        {
            $size: {
                $filter: {
                    input: { $ifNull: ["$credentialOperations", []] },
                    as: "operation",
                    cond: { $in: ["$$operation.state", ACTIVE_STATES] },
                },
            },
        },
    ],
});

const operationCountExpression = (operationId) => ({
    $eq: [
        {
            $size: {
                $filter: {
                    input: { $ifNull: ["$credentialOperations", []] },
                    as: "operation",
                    cond: { $eq: ["$$operation.operationId", operationId] },
                },
            },
        },
        1,
    ],
});

const versionMatchesExpression = (documentId, documentVersion) => ({
    $eq: [
        {
            $size: {
                $filter: {
                    input: { $ifNull: ["$documents", []] },
                    as: "document",
                    cond: {
                        $and: [
                            { $eq: ["$$document._id", documentId] },
                            {
                                $eq: [
                                    { $ifNull: ["$$document.version", 0] },
                                    documentVersion,
                                ],
                            },
                        ],
                    },
                },
            },
        },
        1,
    ],
});

const createReservationFilter = ({
    trainerId,
    operationId,
    operationType,
    documentId,
    oldPublicId,
    documentVersion,
}) => {
    const conditions = [
        { credentialOperations: { $not: { $elemMatch: { operationId } } } },
    ];

    if (operationType === "replacement") {
        conditions.push({
            credentialOperations: {
                $not: {
                    $elemMatch: {
                        documentId,
                        state: { $in: ACTIVE_STATES },
                    },
                },
            },
        });
        conditions.push({
            documents: {
                $elemMatch: {
                    _id: documentId,
                    publicId: oldPublicId,
                },
            },
        });
        conditions.push({
            $expr: versionMatchesExpression(documentId, documentVersion),
        });
    }

    conditions.push({
        $expr: {
            $and: [
                { $lt: [{ $ifNull: ["$activeOperationCount", 0] }, MAX_ACTIVE_OPERATIONS] },
                activeCountMatchesExpression(),
            ],
        },
    });

    return {
        userId: trainerId,
        $and: conditions,
    };
};

const reservationStateFilter = ({
    trainerId,
    operationId,
    leaseToken,
    documentVersion,
    states,
    lease,
    now,
}) => {
    const reservation = {
        operationId,
        leaseToken,
        documentVersion,
        state: { $in: states },
    };

    if (lease === "valid") {
        reservation.leaseExpiresAt = { $gt: now };
    } else if (lease === "expired") {
        reservation.leaseExpiresAt = { $lte: now };
    }

    return {
        userId: trainerId,
        $and: [
            { credentialOperations: { $elemMatch: reservation } },
            { $expr: operationCountExpression(operationId) },
            { $expr: activeCountMatchesExpression() },
        ],
    };
};

const reservationArrayFilter = ({
    operationId,
    leaseToken,
    documentVersion,
    states,
    lease,
    now,
}) => {
    const filter = {
        "operation.operationId": operationId,
        "operation.leaseToken": leaseToken,
        "operation.documentVersion": documentVersion,
        "operation.state": { $in: states },
    };

    if (lease === "valid") {
        filter["operation.leaseExpiresAt"] = { $gt: now };
    } else if (lease === "expired") {
        filter["operation.leaseExpiresAt"] = { $lte: now };
    }
    return filter;
};

const getReservation = async ({
    trainerId,
    operationId,
    session,
}) => {
    const profile = await TrainerProfile.findOne({
        userId: trainerId,
        "credentialOperations.operationId": operationId,
    })
        .select("credentialOperations")
        .session(session)
        .lean();

    return profile?.credentialOperations?.find(
        (operation) => operation.operationId === operationId
    ) || null;
};

const resolveDuplicateOperation = async ({
    trainerId,
    operationId,
    requestFingerprint,
}) => {
    const existing = await CredentialOperationResult.findOne({
        trainerId,
        operationId,
    }).lean();

    if (!existing) {
        throw new ApiError(409, "Credential operation conflicts with an existing reservation");
    }
    if (existing.requestFingerprint !== requestFingerprint) {
        throw new ApiError(422, "Idempotency key was already used with a different request");
    }
    if (existing.status === "processing") {
        throw new ApiError(409, "Credential operation is already in progress");
    }
    return { created: false, result: existing };
};

const createCredentialOperation = async ({
    trainerId: trainerIdInput,
    operationId,
    requestFingerprint,
    filename,
    fileSize,
    fileHash,
    metadata = {},
    operationType = "upload",
    documentId: documentIdInput = null,
    oldPublicId = "",
    oldResourceType = null,
    resourceType = "raw",
    documentVersion = 0,
    now = new Date(),
}) => {
    const trainerId = toObjectId(trainerIdInput, "trainer ID");
    operationId = assertOperationId(operationId);
    assertFingerprint(requestFingerprint);
    requestFingerprint = requestFingerprint.toLowerCase();
    fileHash = typeof fileHash === "string" ? fileHash.toLowerCase() : fileHash;

    if (!["upload", "replacement"].includes(operationType)) {
        throw new ApiError(400, "Invalid credential operation type");
    }
    if (!["raw", "image"].includes(resourceType)) {
        throw new ApiError(400, "Invalid credential resource type");
    }
    if (!Number.isSafeInteger(documentVersion) || documentVersion < 0) {
        throw new ApiError(400, "Invalid credential document version");
    }
    if (
        typeof filename !== "string" ||
        !filename.trim() ||
        !Number.isSafeInteger(fileSize) ||
        fileSize < 0 ||
        typeof fileHash !== "string" ||
        !/^[a-f0-9]{64}$/i.test(fileHash)
    ) {
        throw new ApiError(400, "Invalid credential file fingerprint");
    }

    let documentId = null;
    if (operationType === "replacement") {
        documentId = toObjectId(documentIdInput, "credential document ID");
        if (
            typeof oldPublicId !== "string" ||
            !oldPublicId.trim() ||
            !["raw", "image"].includes(oldResourceType) ||
            !Number.isSafeInteger(documentVersion) ||
            documentVersion < 0
        ) {
            throw new ApiError(400, "Invalid credential replacement reservation");
        }
    } else if (documentIdInput !== null) {
        throw new ApiError(400, "New uploads cannot reserve an existing document");
    } else {
        oldResourceType = null;
    }

    const publicId = deriveCredentialPublicId(trainerId, operationId, filename);
    const leaseToken = crypto.randomUUID();
    const reservation = {
        operationId,
        documentId,
        oldPublicId,
        oldResourceType,
        publicId,
        resourceType,
        operationType,
        state: "uploading",
        leaseToken,
        leaseExpiresAt: new Date(now.getTime() + OPERATION_LEASE_MS),
        documentVersion,
    };

    try {
        return await runTransaction(async (session) => {
            const existing = await CredentialOperationResult.findOne({
                trainerId,
                operationId,
            }).session(session);

            if (existing) {
                if (existing.requestFingerprint !== requestFingerprint) {
                    throw new ApiError(
                        422,
                        "Idempotency key was already used with a different request"
                    );
                }
                if (existing.status === "processing") {
                    throw new ApiError(409, "Credential operation is already in progress");
                }
                return { created: false, result: existing.toObject() };
            }

            await CredentialOperationResult.create(
                [{
                    trainerId,
                    operationId,
                    documentId,
                    publicId,
                    oldPublicId,
                    operationType,
                    requestFingerprint,
                    filename: filename.trim(),
                    fileSize,
                    fileHash,
                    metadata,
                    status: "processing",
                }],
                { session }
            );

            const profileUpdate = await TrainerProfile.updateOne(
                createReservationFilter({
                    trainerId,
                    operationId,
                    operationType,
                    documentId,
                    oldPublicId,
                    documentVersion,
                }),
                {
                    $inc: { activeOperationCount: 1 },
                    $push: { credentialOperations: reservation },
                },
                { session, runValidators: false }
            );

            if (profileUpdate.modifiedCount !== 1) {
                const profile = await TrainerProfile.findOne({ userId: trainerId })
                    .select("activeOperationCount credentialOperations documents")
                    .session(session)
                    .lean();

                if (!profile) {
                    throw new ApiError(404, "Trainer profile not found");
                }
                const activeOperationCount = profile.activeOperationCount ?? 0;
                if (
                    activeOperationCount >= MAX_ACTIVE_OPERATIONS ||
                    !Number.isInteger(activeOperationCount)
                ) {
                    throw new ApiError(409, "Trainer has reached the active credential operation limit");
                }
                const actualActiveCount = (profile.credentialOperations || []).filter(
                    (operation) => ACTIVE_STATES.includes(operation.state)
                ).length;
                if (activeOperationCount !== actualActiveCount) {
                    throw new ApiError(409, "Trainer credential operation counter is inconsistent");
                }
                if (profile.credentialOperations?.some(
                    (operation) => operation.operationId === operationId
                )) {
                    throw new ApiError(409, "Credential operation is already reserved");
                }
                if (operationType === "replacement") {
                    const activeReplacement = profile.credentialOperations?.some(
                        (operation) =>
                            String(operation.documentId) === String(documentId) &&
                            ACTIVE_STATES.includes(operation.state)
                    );
                    if (activeReplacement) {
                        throw new ApiError(409, "A replacement is already active for this document");
                    }
                    throw new ApiError(409, "Credential document changed before replacement reservation");
                }
                throw new ApiError(409, "Credential operation reservation could not be created");
            }

            return {
                created: true,
                reservation,
                publicId,
                leaseToken,
                leaseExpiresAt: reservation.leaseExpiresAt,
            };
        });
    } catch (error) {
        if (error.code === 11000) {
            return resolveDuplicateOperation({
                trainerId,
                operationId,
                requestFingerprint,
            });
        }
        throw error;
    }
};

const renewCredentialOperationLease = async ({
    trainerId: trainerIdInput,
    operationId,
    leaseToken,
    documentVersion,
    now = new Date(),
}) => {
    const trainerId = toObjectId(trainerIdInput, "trainer ID");
    operationId = assertOperationId(operationId);
    const leaseExpiresAt = new Date(now.getTime() + OPERATION_LEASE_MS);
    const result = await TrainerProfile.updateOne(
        reservationStateFilter({
            trainerId,
            operationId,
            leaseToken,
            documentVersion,
            states: ACTIVE_STATES,
            lease: "valid",
            now,
        }),
        {
            $set: { "credentialOperations.$[operation].leaseExpiresAt": leaseExpiresAt },
        },
        {
            arrayFilters: [
                reservationArrayFilter({
                    operationId,
                    leaseToken,
                    documentVersion,
                    states: ACTIVE_STATES,
                    lease: "valid",
                    now,
                }),
            ],
            runValidators: false,
        }
    );

    if (result.modifiedCount !== 1) {
        throw new ApiError(409, "Credential operation lease is stale or expired");
    }
    return { leaseExpiresAt };
};

const transitionOperation = async ({
    trainerId: trainerIdInput,
    operationId,
    leaseToken,
    documentVersion,
    fromState,
    toState,
    now = new Date(),
}) => {
    const trainerId = toObjectId(trainerIdInput, "trainer ID");
    operationId = assertOperationId(operationId);
    const states = [fromState];
    const result = await TrainerProfile.updateOne(
        reservationStateFilter({
            trainerId,
            operationId,
            leaseToken,
            documentVersion,
            states,
            lease: "valid",
            now,
        }),
        {
            $set: { "credentialOperations.$[operation].state": toState },
        },
        {
            arrayFilters: [
                reservationArrayFilter({
                    operationId,
                    leaseToken,
                    documentVersion,
                    states,
                    lease: "valid",
                    now,
                }),
            ],
            runValidators: false,
        }
    );

    if (result.modifiedCount !== 1) {
        throw new ApiError(409, "Credential operation state or lease no longer permits this transition");
    }
    return { operationId, state: toState };
};

const markCredentialOperationUploaded = (input) =>
    transitionOperation({
        ...input,
        fromState: "uploading",
        toState: "uploaded",
    });

const beginCredentialOperationCommit = (input) =>
    transitionOperation({
        ...input,
        fromState: "uploaded",
        toState: "committing",
    });

const buildCredentialDocument = ({
    credential,
    operation,
    now,
}) => {
    if (!credential || typeof credential !== "object" || Array.isArray(credential)) {
        throw new ApiError(400, "Credential document data is required");
    }
    const data = {};
    for (const field of CREDENTIAL_FIELDS) {
        if (Object.prototype.hasOwnProperty.call(credential, field)) {
            data[field] = credential[field];
        }
    }
    for (const field of ["title", "documentType", "originalName", "mimeType"]) {
        if (typeof data[field] !== "string" || !data[field].trim()) {
            throw new ApiError(400, `Credential ${field} is required`);
        }
    }
    if (!Number.isSafeInteger(data.fileSize) || data.fileSize < 0) {
        throw new ApiError(400, "Credential fileSize must be a non-negative integer");
    }
    if (data.resourceType !== operation.resourceType) {
        throw new ApiError(400, "Credential resource type does not match its reservation");
    }

    return {
        ...data,
        operationId: operation.operationId,
        publicId: operation.publicId,
        resourceType: operation.resourceType,
        version: operation.operationType === "replacement"
            ? operation.documentVersion + 1
            : 0,
        verificationStatus: "pending",
        verificationRemarks: "",
        verifiedAt: null,
        verifiedBy: null,
        uploadedAt: now,
    };
};

const activateCleanupTask = async ({
    publicId,
    operationId,
    documentVersion,
    resourceType,
    reason,
    trainerId,
    documentId,
    now,
    session,
}) => {
    let task = await CloudinaryCleanupTask.findOne({
        publicId,
        active: true,
    }).session(session);

    if (task) {
        if (task.operationId && task.operationId !== operationId) {
            throw new ApiError(409, "Cloudinary asset already has a different active cleanup operation");
        }
        task.operationId = operationId;
        task.documentVersion = documentVersion;
        task.resourceType = resourceType;
        task.reason = reason;
        task.trainerId = trainerId;
        task.documentId = documentId;
        task.armed = true;
        task.active = true;
        if (task.status !== "processing") {
            task.status = "pending";
            task.lifecycle = "cleanup_pending";
            task.nextRetryAt = now;
            task.cleanupEligibleAt = now;
            task.processingLockedUntil = null;
            task.leaseToken = null;
            task.leaseExpiresAt = null;
        }
        await task.save({ session });
        return task;
    }

    [task] = await CloudinaryCleanupTask.create(
        [{
            publicId,
            operationId,
            documentVersion,
            resourceType,
            reason,
            status: "pending",
            active: true,
            armed: true,
            lifecycle: "cleanup_pending",
            cleanupEligibleAt: now,
            nextRetryAt: now,
            trainerId,
            documentId,
        }],
        { session }
    );
    return task;
};

const commitCredentialOperation = async ({
    trainerId: trainerIdInput,
    operationId,
    leaseToken,
    documentVersion,
    credential,
    now = new Date(),
}) => {
    const trainerId = toObjectId(trainerIdInput, "trainer ID");
    operationId = assertOperationId(operationId);

    const priorResult = await CredentialOperationResult.findOne({
        trainerId,
        operationId,
    }).lean();
    if (priorResult?.status === "committed") {
        return { committed: false, result: priorResult };
    }

    return runTransaction(async (session) => {
        const operation = await getReservation({
            trainerId,
            operationId,
            session,
        });
        if (!operation) {
            throw new ApiError(404, "Credential operation reservation not found");
        }
        if (operation.leaseToken !== leaseToken ||
            operation.documentVersion !== documentVersion ||
            operation.state !== "committing" ||
            new Date(operation.leaseExpiresAt) <= now) {
            throw new ApiError(409, "Credential operation lease or state is stale");
        }

        const data = buildCredentialDocument({ credential, operation, now });
        const profileFilter = reservationStateFilter({
            trainerId,
            operationId,
            leaseToken,
            documentVersion,
            states: ["committing"],
            lease: "valid",
            now,
        });
        const update = {
            $inc: { activeOperationCount: -1 },
            $pull: {
                credentialOperations: {
                    operationId,
                    leaseToken,
                    documentVersion,
                    state: "committing",
                },
            },
        };
        const arrayFilters = [];

        if (operation.operationType === "replacement") {
            profileFilter.$and.push({
                documents: {
                    $elemMatch: {
                        _id: operation.documentId,
                        publicId: operation.oldPublicId,
                    },
                },
            });
            profileFilter.$and.push({
                $expr: versionMatchesExpression(
                    operation.documentId,
                    documentVersion
                ),
            });

            for (const [field, value] of Object.entries(data)) {
                update.$set ??= {};
                update.$set[`documents.$[document].${field}`] = value;
            }
            arrayFilters.push({
                "document._id": operation.documentId,
                "document.publicId": operation.oldPublicId,
            });
        } else {
            update.$push = { documents: data };
        }

        const resultUpdate = await CredentialOperationResult.updateOne(
            { trainerId, operationId, status: "processing" },
            { $set: { status: "committed", lastError: "" } },
            { session }
        );
        if (resultUpdate.modifiedCount !== 1) {
            throw new ApiError(409, "Credential operation result is no longer commit eligible");
        }

        const committedProfile = await TrainerProfile.updateOne(
            profileFilter,
            update,
            {
                session,
                ...(arrayFilters.length ? { arrayFilters } : {}),
                runValidators: false,
            }
        );
        if (committedProfile.modifiedCount !== 1) {
            throw new ApiError(409, "Credential operation could not commit from its current state");
        }

        if (operation.operationType === "replacement") {
            await activateCleanupTask({
                publicId: operation.oldPublicId,
                operationId,
                documentVersion,
                resourceType: operation.oldResourceType,
                reason: "document_replacement",
                trainerId,
                documentId: operation.documentId,
                now,
                session,
            });
        }

        return {
            committed: true,
            operationId,
            documentId: operation.documentId,
            publicId: operation.publicId,
        };
    });
};

const claimCredentialOperationCleanup = async ({
    trainerId: trainerIdInput,
    operationId,
    leaseToken,
    documentVersion,
    now = new Date(),
    cleanupOrigin = "claimed",
}) => {
    const trainerId = toObjectId(trainerIdInput, "trainer ID");
    operationId = assertOperationId(operationId);

    try {
        return await runTransaction(async (session) => {
            const operation = await getReservation({
                trainerId,
                operationId,
                session,
            });
            if (!operation) {
                const durableResult = await CredentialOperationResult.findOne({
                    trainerId,
                    operationId,
                }).session(session).select("status cleanupOrigin").lean();
                if (durableResult?.cleanupOrigin === "recovered") {
                    // A former lease owner is retrying after the recovery
                    // worker already reclaimed the expired reservation.
                    throw new ApiError(409, "Credential operation reservation is no longer active");
                }
                throw new ApiError(404, "Credential operation reservation not found");
            }
            if (
                operation.leaseToken !== leaseToken ||
                operation.documentVersion !== documentVersion ||
                !ACTIVE_STATES.includes(operation.state) ||
                new Date(operation.leaseExpiresAt) > now
            ) {
                throw new ApiError(409, "Credential operation is not eligible for cleanup");
            }

            const resultUpdate = await CredentialOperationResult.updateOne(
                { trainerId, operationId, status: "processing" },
                { $set: { status: "cleanup_pending", cleanupOrigin } },
                { session }
            );
            if (resultUpdate.modifiedCount !== 1) {
                throw new ApiError(409, "Credential operation result is no longer cleanup eligible");
            }

            const profileUpdate = await TrainerProfile.updateOne(
                reservationStateFilter({
                    trainerId,
                    operationId,
                    leaseToken,
                    documentVersion,
                    states: ACTIVE_STATES,
                    lease: "expired",
                    now,
                }),
                {
                    $pull: {
                        credentialOperations: {
                            operationId,
                            leaseToken,
                            documentVersion,
                            state: { $in: ACTIVE_STATES },
                        },
                    },
                    $inc: { activeOperationCount: -1 },
                },
                { session, runValidators: false }
            );
            if (profileUpdate.modifiedCount !== 1) {
                throw new ApiError(409, "Credential operation cleanup transition lost ownership");
            }

            const task = await activateCleanupTask({
                publicId: operation.publicId,
                operationId,
                documentVersion,
                resourceType: operation.resourceType,
                reason: "upload_compensation",
                trainerId,
                documentId: operation.documentId,
                now,
                session,
            });

            return { won: true, taskId: task._id };
        });
    } catch (error) {
        if (error.code === 11000) {
            throw new ApiError(409, "Credential operation cleanup task conflicts with an active task");
        }
        throw error;
    }
};

const recoverExpiredCredentialOperations = async ({
    limit = 100,
    now = new Date(),
} = {}) => {
    if (!Number.isInteger(limit) || limit < 1 || limit > 1000) {
        throw new ApiError(400, "Recovery limit must be between 1 and 1000");
    }
    const profiles = await TrainerProfile.find({
        credentialOperations: {
            $elemMatch: {
                state: { $in: ACTIVE_STATES },
                leaseExpiresAt: { $lte: now },
            },
        },
    })
        .select("userId credentialOperations")
        .limit(limit)
        .lean();

    const results = [];
    for (const profile of profiles) {
        for (const operation of profile.credentialOperations || []) {
            if (
                !ACTIVE_STATES.includes(operation.state) ||
                new Date(operation.leaseExpiresAt) > now
            ) {
                continue;
            }
            try {
                results.push({
                    operationId: operation.operationId,
                    ...(await claimCredentialOperationCleanup({
                        trainerId: profile.userId,
                        operationId: operation.operationId,
                        leaseToken: operation.leaseToken,
                        documentVersion: operation.documentVersion,
                        now,
                        cleanupOrigin: "recovered",
                    })),
                });
            } catch (error) {
                if (error.statusCode !== 409 && error.statusCode !== 404) {
                    throw error;
                }
                results.push({
                    operationId: operation.operationId,
                    won: false,
                    reason: error.message,
                });
            }
        }
    }
    return results;
};

module.exports = {
    MAX_ACTIVE_OPERATIONS,
    OPERATION_LEASE_MS,
    MAX_TRANSACTION_ATTEMPTS,
    deriveCredentialPublicId,
    runTransaction,
    createCredentialOperation,
    renewCredentialOperationLease,
    markCredentialOperationUploaded,
    beginCredentialOperationCommit,
    commitCredentialOperation,
    claimCredentialOperationCleanup,
    recoverExpiredCredentialOperations,
};
