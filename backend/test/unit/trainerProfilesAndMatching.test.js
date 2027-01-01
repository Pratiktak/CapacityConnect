const test = require("node:test");
const assert = require("node:assert/strict");
const { validationResult } = require("express-validator");

const Competency = require("../../src/models/competency.model.js");
const TrainerProfile = require("../../src/models/trainerProfile.model.js");
const TraineeProfile = require("../../src/models/traineeProfile.model.js");
const TrainingRequirement = require("../../src/models/traningRequirement.model.js");
const Course = require("../../src/models/course.model.js");
const Enrollment = require("../../src/models/enrollment.model.js");
const {
    createCompetency,
    getCompetencies,
    updateCompetency,
    deleteCompetency,
} = require("../../src/controllers/masterData.controller.js");
const {
    getTrainerProfile,
    updateTrainerProfile,
    getTrainerDocumentUrl,
    addSubresource,
} = require("../../src/controllers/profile.controller.js");
const {
    closeTrainingRequirement,
} = require("../../src/controllers/trainingRequirement.controller.js");
const { getTrainerProfile: getAdminTrainerProfile } =
    require("../../src/controllers/admin.controller.js");
const {
    masterListValidator,
} = require("../../src/validators/masterData.validator.js");
const {
    traineeProfileValidator,
    qualificationValidator,
    qualificationUpdateValidator,
    skillUpdateValidator,
    certificateValidator,
    certificateUpdateValidator,
    experienceValidator,
    experienceUpdateValidator,
} = require("../../src/validators/profile.validator.js");
const validate = require("../../src/middleware/validate.middleware.js");
const {
    calculateSkillMatch,
} = require("../../src/services/trainerMatching.service.js");
const {
    serializeTrainerDocument,
    serializeTrainerProfile,
} = require("../../src/utils/trainerProfileResponse.js");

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

const createMasterListQuery = (result, calls) => ({
    sort(sort) {
        calls.sort = sort;
        return this;
    },
    skip(skip) {
        calls.skip = skip;
        return this;
    },
    limit(limit) {
        calls.limit = limit;
        return Promise.resolve(result);
    },
});

const internalProfile = () => ({
    _id: "profile-id",
    userId: {
        _id: "trainer-id",
        fullName: "Trainer Name",
        email: "trainer@example.test",
        role: "trainer",
        password: "private",
    },
    phone: "123",
    bio: "Profile bio",
    qualifications: [{ degree: "Degree", internalState: "hidden" }],
    skills: [{ name: "Skill", competency: "competency-id" }],
    certificates: [{ title: "Certificate", certificateUrl: "public", isVerified: true }],
    experience: [{ title: "Role" }],
    documents: [{
        _id: "document-id",
        title: "Credential",
        publicId: "private/credential",
        originalName: "credential.pdf",
        operationId: "operation-id",
        leaseToken: "lease-secret",
        state: "committing",
    }],
    credentialOperations: [{
        operationId: "operation-id",
        leaseToken: "lease-secret",
        state: "committing",
    }],
    activeOperationCount: 1,
    toObject() {
        return this;
    },
});

test("master-data list converts Express 5 query strings and paginates pages 1, 2, and defaults", async () => {
    const originalFind = Competency.find;
    const originalCountDocuments = Competency.countDocuments;
    const calls = [];

    Competency.find = (filter) => {
        const call = { filter };
        calls.push(call);
        return createMasterListQuery([{ name: "result" }], call);
    };
    Competency.countDocuments = async () => 5;

    try {
        for (const [query, expectedPage, expectedLimit, expectedSkip] of [
            [{ page: "1", limit: "2" }, 1, 2, 0],
            [{ page: "2", limit: "2" }, 2, 2, 2],
            [{}, 1, 20, 0],
        ]) {
            const response = createResponse();
            await getCompetencies({ query }, response);
            assert.equal(response.statusCode, 200);
            assert.equal(response.body.page, expectedPage);
            assert.equal(response.body.limit, expectedLimit);
            assert.equal(response.body.totalPages, Math.ceil(5 / expectedLimit));
            assert.equal(calls.at(-1).skip, expectedSkip);
            assert.equal(calls.at(-1).limit, expectedLimit);
        }
    } finally {
        Competency.find = originalFind;
        Competency.countDocuments = originalCountDocuments;
    }
});

test("master-data list and query validation reject invalid pagination", async () => {
    const errors = await runValidation(masterListValidator, {
        query: { page: "0", limit: "101" },
        body: {},
        params: {},
    });
    assert.ok(errors.length > 0);

    const response = createResponse();
    await getCompetencies({ query: { page: "not-a-number" } }, response);
    assert.equal(response.statusCode, 400);

    const repeatedValueResponse = createResponse();
    await getCompetencies({ query: { page: ["2"] } }, repeatedValueResponse);
    assert.equal(repeatedValueResponse.statusCode, 400);
});

test("master-data CRUD handlers create, update, and delete records", async () => {
    const originalFindOne = Competency.findOne;
    const originalCreate = Competency.create;
    const originalFindById = Competency.findById;
    const originalDeleteOne = Competency.deleteOne;
    const originalTrainerExists = TrainerProfile.exists;
    const originalTraineeExists = TraineeProfile.exists;
    const originalRequirementExists = TrainingRequirement.exists;
    const item = {
        _id: "competency-id",
        name: "Old name",
        status: "active",
        async save() {},
    };

    Competency.findOne = async () => null;
    Competency.create = async (input) => ({ _id: "created-id", ...input });
    Competency.findById = async () => item;
    Competency.deleteOne = async () => ({ deletedCount: 1 });
    TrainerProfile.exists = async () => null;
    TraineeProfile.exists = async () => null;
    TrainingRequirement.exists = async () => null;

    try {
        const createdResponse = createResponse();
        await createCompetency({ body: { name: "  Safety  " } }, createdResponse);
        assert.equal(createdResponse.statusCode, 201);
        assert.equal(createdResponse.body.data.name, "Safety");

        const updatedResponse = createResponse();
        await updateCompetency({
            params: { competencyId: "competency-id" },
            body: { name: "Updated", status: "inactive" },
        }, updatedResponse);
        assert.equal(updatedResponse.statusCode, 200);
        assert.equal(item.name, "Updated");
        assert.equal(item.status, "inactive");

        const deletedResponse = createResponse();
        await deleteCompetency({
            params: { competencyId: "competency-id" },
        }, deletedResponse);
        assert.equal(deletedResponse.statusCode, 200);
    } finally {
        Competency.findOne = originalFindOne;
        Competency.create = originalCreate;
        Competency.findById = originalFindById;
        Competency.deleteOne = originalDeleteOne;
        TrainerProfile.exists = originalTrainerExists;
        TraineeProfile.exists = originalTraineeExists;
        TrainingRequirement.exists = originalRequirementExists;
    }
});

test("trainer GET/PUT and admin trainer-profile responses omit credential-operation internals", async () => {
    const originalFindOne = TrainerProfile.findOne;
    const originalFindOneAndUpdate = TrainerProfile.findOneAndUpdate;
    const profile = internalProfile();
    const findOneCalls = [];
    let updateCall;

    TrainerProfile.findOne = (filter) => {
        findOneCalls.push(filter);
        return {
            populate: async () => profile,
        };
    };
    TrainerProfile.findOneAndUpdate = (...args) => {
        updateCall = args;
        return {
            populate: async () => profile,
        };
    };

    try {
        const trainerResponse = createResponse();
        await getTrainerProfile({ user: { _id: "trainer-id" } }, trainerResponse);
        assert.deepEqual(findOneCalls[0], { userId: "trainer-id" });
        assert.equal(trainerResponse.body.data.phone, "123");
        assert.equal(trainerResponse.body.data.documents[0].publicId, "private/credential");
        assert.equal("credentialOperations" in trainerResponse.body.data, false);
        assert.equal("activeOperationCount" in trainerResponse.body.data, false);
        assert.equal("leaseToken" in trainerResponse.body.data.documents[0], false);
        assert.equal("operationId" in trainerResponse.body.data.documents[0], false);
        assert.equal("password" in trainerResponse.body.data.userId, false);

        const updatedResponse = createResponse();
        await updateTrainerProfile({
            user: { _id: "trainer-id" },
            body: { phone: "456", credentialOperations: [{ leaseToken: "injected" }] },
        }, updatedResponse);
        assert.deepEqual(updateCall[0], { userId: "trainer-id" });
        assert.deepEqual(updateCall[1], { $set: { phone: "456" } });
        assert.equal("credentialOperations" in updatedResponse.body.data, false);

        const adminResponse = createResponse();
        await getAdminTrainerProfile({
            params: { trainerId: "trainer-id" },
        }, adminResponse);
        assert.equal(adminResponse.statusCode, 200);
        assert.equal("credentialOperations" in adminResponse.body.trainerProfile, false);
        assert.equal("leaseToken" in adminResponse.body.trainerProfile.documents[0], false);
        assert.equal("certificateUrl" in adminResponse.body.trainerProfile.certificates[0], false);
    } finally {
        TrainerProfile.findOne = originalFindOne;
        TrainerProfile.findOneAndUpdate = originalFindOneAndUpdate;
    }
});

test("credential-document responses omit operation identifiers and lease data", () => {
    const safeDocument = serializeTrainerDocument({
        _id: "document-id",
        title: "Credential",
        publicId: "authenticated/document",
        operationId: "internal-operation",
        leaseToken: "secret",
        operationState: "committing",
    });

    assert.equal(safeDocument.title, "Credential");
    assert.equal(safeDocument.publicId, "authenticated/document");
    assert.equal("operationId" in safeDocument, false);
    assert.equal("leaseToken" in safeDocument, false);
    assert.equal("operationState" in safeDocument, false);
});

test("trainer document URL returns 403 for another trainer's existing document and 404 when missing", async () => {
    const originalFindOne = TrainerProfile.findOne;
    const docId = "64a000000000000000000001";
    const otherTrainerProfile = {
        userId: "64a000000000000000000002",
        documents: {
            id(id) {
                return id === docId ? { publicId: "authenticated/file" } : null;
            },
        },
    };

    TrainerProfile.findOne = async (filter) =>
        filter["documents._id"] === docId ? otherTrainerProfile : null;

    try {
        const forbiddenResponse = createResponse();
        await getTrainerDocumentUrl({
            params: { docId },
            user: { _id: "64a000000000000000000003" },
        }, forbiddenResponse);
        assert.equal(forbiddenResponse.statusCode, 403);

        const missingResponse = createResponse();
        await getTrainerDocumentUrl({
            params: { docId: "64a000000000000000000004" },
            user: { _id: "64a000000000000000000003" },
        }, missingResponse);
        assert.equal(missingResponse.statusCode, 404);
    } finally {
        TrainerProfile.findOne = originalFindOne;
    }
});

test("trainee profile arrays and trainer skill PATCH reject malformed nested fields", async () => {
    const validProfileErrors = await runValidation(traineeProfileValidator, {
        body: {
            qualifications: [{ degree: "Diploma", institution: "Technical College", passingYear: "2020" }],
            skills: [{
                name: "Safety",
                proficiency: "advanced",
                competency: "64a000000000000000000001",
            }],
            interests: ["Safety"],
            learningGoals: ["Improve safety skills"],
        },
        query: {},
        params: {},
    });
    assert.deepEqual(validProfileErrors, []);

    const invalidProfileRequest = {
        body: {
            qualifications: [{ degree: 4, extraField: true }],
            skills: [{ name: "x", proficiency: "master" }],
            interests: [12],
            learningGoals: [null],
        },
        query: {},
        params: {},
    };
    const invalidProfileErrors = await runValidation(traineeProfileValidator, invalidProfileRequest);
    const invalidProfileResponse = createResponse();
    validate(invalidProfileRequest, invalidProfileResponse, () => {
        assert.fail("Invalid trainee profile passed request validation");
    });
    assert.equal(invalidProfileResponse.statusCode, 400);
    assert.ok(invalidProfileErrors.length >= 4);

    const invalidSkillPatchRequest = {
        body: {
            proficiency: "master",
        },
        query: {},
        params: {},
    };
    const invalidSkillPatchErrors = await runValidation(skillUpdateValidator, invalidSkillPatchRequest);
    const invalidSkillPatchResponse = createResponse();
    validate(invalidSkillPatchRequest, invalidSkillPatchResponse, () => {
        assert.fail("Invalid skill PATCH passed request validation");
    });
    assert.equal(invalidSkillPatchResponse.statusCode, 400);
    assert.ok(invalidSkillPatchErrors.length > 0);

    const unknownSkillPatchRequest = {
        body: { name: "Safety", verificationStatus: "verified" },
        query: {},
        params: {},
    };
    const unknownSkillPatchErrors = await runValidation(skillUpdateValidator, unknownSkillPatchRequest);
    const unknownSkillPatchResponse = createResponse();
    validate(unknownSkillPatchRequest, unknownSkillPatchResponse, () => {
        assert.fail("Unknown skill PATCH field passed request validation");
    });
    assert.equal(unknownSkillPatchResponse.statusCode, 400);
    assert.ok(unknownSkillPatchErrors.length > 0);
});

test("trainer and trainee qualifications require degree and institution with an optional current four-digit year", async () => {
    const currentYear = new Date().getFullYear();
    const validTraineeProfile = (qualification) => runValidation(traineeProfileValidator, {
        body: { qualifications: [qualification] },
        query: {},
        params: {},
    });
    const validQualification = {
        degree: "Diploma",
        institution: "Technical College",
    };

    assert.deepEqual(await validTraineeProfile(validQualification), []);
    assert.deepEqual(await validTraineeProfile({ ...validQualification, passingYear: String(currentYear) }), []);
    assert.ok((await validTraineeProfile({ degree: "Diploma" })).length > 0);

    for (const validator of [qualificationValidator, qualificationUpdateValidator]) {
        const run = (body) => runValidation(validator, { body, query: {}, params: {} });
        assert.deepEqual(await run(validQualification), []);
        assert.deepEqual(await run({ ...validQualification, passingYear: String(currentYear) }), []);
        assert.ok((await run({ degree: "Diploma" })).length > 0);
        assert.ok((await run({ ...validQualification, passingYear: "20" })).length > 0);
        assert.ok((await run({ ...validQualification, passingYear: String(currentYear + 1) })).length > 0);
    }
});

test("trainer certificate and experience validators enforce required fields and date order on create and update", async () => {
    const validCertificate = { title: "Certificate", issueDate: "2025-03-01" };
    const validExperience = { role: "Trainer", organization: "Capacity Connect", startDate: "2025-03-01" };

    for (const validator of [certificateValidator, certificateUpdateValidator]) {
        assert.deepEqual(await runValidation(validator, {
            body: { ...validCertificate },
            query: {},
            params: {},
        }), []);
        assert.ok((await runValidation(validator, {
            body: { title: "Certificate" },
            query: {},
            params: {},
        })).length > 0);
        assert.ok((await runValidation(validator, {
            body: { ...validCertificate, expiryDate: "2025-02-28" },
            query: {},
            params: {},
        })).length > 0);
    }

    for (const validator of [experienceValidator, experienceUpdateValidator]) {
        assert.deepEqual(await runValidation(validator, {
            body: { ...validExperience },
            query: {},
            params: {},
        }), []);
        assert.deepEqual(await runValidation(validator, {
            body: { title: "Senior trainer", organization: "Capacity Connect", startDate: "2025-03-01" },
            query: {},
            params: {},
        }), []);
        assert.ok((await runValidation(validator, {
            body: { organization: "Capacity Connect", startDate: "2025-03-01" },
            query: {},
            params: {},
        })).length > 0);
        assert.ok((await runValidation(validator, {
            body: { role: "Trainer", startDate: "2025-03-01" },
            query: {},
            params: {},
        })).length > 0);
        assert.ok((await runValidation(validator, {
            body: { ...validExperience, endDate: "2025-02-28" },
            query: {},
            params: {},
        })).length > 0);
    }
});

test("trainer skill API IDs are embedded subdocument IDs preserved by profile serialization", () => {
    const profile = new TrainerProfile({
        userId: "64a000000000000000000003",
        skills: [{ name: "Safety", proficiency: "advanced" }],
    });
    const embeddedId = profile.skills[0]._id.toString();
    const serialized = serializeTrainerProfile(profile);

    assert.equal(serialized.skills[0]._id.toString(), embeddedId);
    assert.equal(profile.skills.id(embeddedId), profile.skills[0]);
});

test("matching prioritizes competency IDs and retains name-based fallback", () => {
    const competencyId = "64a000000000000000000001";
    const competencyMatched = calculateSkillMatch(
        [{
            name: "Required name",
            competency: competencyId,
            minimumProficiency: "intermediate",
            isMandatory: false,
        }],
        [{
            name: "Different name",
            competency: { toString: () => competencyId },
            proficiency: "advanced",
        }]
    );
    assert.equal(competencyMatched.matchedSkills.length, 1);
    assert.equal(competencyMatched.missingSkills.length, 0);

    const nameMatched = calculateSkillMatch(
        [{
            name: "Safety",
            minimumProficiency: "beginner",
            isMandatory: false,
        }],
        [{ name: " safety ", proficiency: "intermediate" }]
    );
    assert.equal(nameMatched.matchedSkills.length, 1);
    assert.equal(nameMatched.missingSkills.length, 0);
});

test("qualification evidence rejects a document owned by another trainer", async () => {
    const originalFindOne = TrainerProfile.findOne;
    const ownProfile = {
        documents: {
            id() {
                return null;
            },
        },
    };
    TrainerProfile.findOne = async () => ownProfile;

    try {
        const response = createResponse();
        await addSubresource("qualifications")({
            user: { _id: "64a000000000000000000001" },
            body: {
                degree: "Diploma",
                document: "64a000000000000000000002",
            },
        }, response);

        assert.equal(response.statusCode, 400);
        assert.equal(response.body.message, "Credential document not found");
    } finally {
        TrainerProfile.findOne = originalFindOne;
    }
});

test("requirement close allows no linked published course", async () => {
    const originalFindById = TrainingRequirement.findById;
    const originalCourseFind = Course.find;
    const originalEnrollmentExists = Enrollment.exists;
    const requirement = {
        _id: "64a000000000000000000001",
        status: "open",
        async save() {},
    };

    TrainingRequirement.findById = async () => requirement;
    Course.find = () => ({
        select() {
            return this;
        },
        async lean() {
            return [];
        },
    });

    try {
        const response = createResponse();
        await closeTrainingRequirement({
            params: { requirementId: "64a000000000000000000001" },
        }, response);
        assert.equal(response.statusCode, 200);
        assert.equal(requirement.status, "closed");
    } finally {
        TrainingRequirement.findById = originalFindById;
        Course.find = originalCourseFind;
        Enrollment.exists = originalEnrollmentExists;
    }
});

test("requirement close allows published courses with no enrollments", async () => {
    const originalFindById = TrainingRequirement.findById;
    const originalCourseFind = Course.find;
    const originalEnrollmentExists = Enrollment.exists;
    const requirement = {
        _id: "64a000000000000000000001",
        status: "open",
        async save() {},
    };

    TrainingRequirement.findById = async () => requirement;
    Course.find = () => ({
        select() {
            return this;
        },
        async lean() {
            return [{ _id: "64a000000000000000000002" }];
        },
    });
    Enrollment.exists = async (filter) => {
        assert.deepEqual(filter.status, { $in: ["pending", "enrolled"] });
        return null;
    };

    try {
        const response = createResponse();
        await closeTrainingRequirement({
            params: { requirementId: "64a000000000000000000001" },
        }, response);
        assert.equal(response.statusCode, 200);
        assert.equal(requirement.status, "closed");
    } finally {
        TrainingRequirement.findById = originalFindById;
        Course.find = originalCourseFind;
        Enrollment.exists = originalEnrollmentExists;
    }
});

test("requirement close allows published courses with only completed enrollments", async () => {
    const originalFindById = TrainingRequirement.findById;
    const originalCourseFind = Course.find;
    const originalEnrollmentExists = Enrollment.exists;
    const requirement = {
        _id: "64a000000000000000000001",
        status: "open",
        async save() {},
    };

    TrainingRequirement.findById = async () => requirement;
    Course.find = () => ({
        select() {
            return this;
        },
        async lean() {
            return [{ _id: "64a000000000000000000002" }];
        },
    });
    Enrollment.exists = async (filter) => {
        assert.deepEqual(filter.status, { $in: ["pending", "enrolled"] });
        return null;
    };

    try {
        const response = createResponse();
        await closeTrainingRequirement({
            params: { requirementId: "64a000000000000000000001" },
        }, response);
        assert.equal(response.statusCode, 200);
        assert.equal(requirement.status, "closed");
    } finally {
        TrainingRequirement.findById = originalFindById;
        Course.find = originalCourseFind;
        Enrollment.exists = originalEnrollmentExists;
    }
});

for (const activeStatus of ["pending", "enrolled"]) {
    test(`requirement close blocks published courses with ${activeStatus} enrollment`, async () => {
        const originalFindById = TrainingRequirement.findById;
        const originalCourseFind = Course.find;
        const originalEnrollmentExists = Enrollment.exists;
        const requirement = {
            _id: "64a000000000000000000001",
            status: "open",
            async save() {},
        };

        TrainingRequirement.findById = async () => requirement;
        Course.find = () => ({
            select() {
                return this;
            },
            async lean() {
                return [{ _id: "64a000000000000000000002" }];
            },
        });
        Enrollment.exists = async (filter) => {
            assert.deepEqual(filter.status, { $in: ["pending", "enrolled"] });
            return { _id: "64a000000000000000000003", status: activeStatus };
        };

        try {
            await assert.rejects(
                closeTrainingRequirement({
                    params: { requirementId: "64a000000000000000000001" },
                }, createResponse()),
                (error) => error.statusCode === 409
            );
            assert.equal(requirement.status, "open");
        } finally {
            TrainingRequirement.findById = originalFindById;
            Course.find = originalCourseFind;
            Enrollment.exists = originalEnrollmentExists;
        }
    });
}

test("Phase 3 migration defaults to dry-run and requires apply confirmation", () => {
    const { parseMigrationArgs, validateApplySafety } =
        require("../../scripts/migratePhase3TrainerMatching.js");

    assert.deepEqual(parseMigrationArgs([]), {
        apply: false,
        expectedDatabaseName: "",
    });
    assert.deepEqual(parseMigrationArgs([
        "--apply",
        "--expected-db=capacity-connect-test",
    ]), {
        apply: true,
        expectedDatabaseName: "capacity-connect-test",
    });
    assert.throws(() =>
        validateApplySafety({
            expectedDatabaseName: "",
            actualDatabaseName: "capacity-connect-test",
            executionConfirmation: "CONFIRM_PHASE3_MIGRATION",
        }),
        /--expected-db/
    );
    assert.throws(() =>
        validateApplySafety({
            expectedDatabaseName: "capacity-connect-test",
            actualDatabaseName: "other-database",
            executionConfirmation: "CONFIRM_PHASE3_MIGRATION",
        }),
        /target database mismatch/
    );
    assert.throws(() =>
        validateApplySafety({
            expectedDatabaseName: "capacity-connect-test",
            actualDatabaseName: "capacity-connect-test",
            executionConfirmation: "",
        }),
        /MIGRATION_CONFIRM/
    );
});
