const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");

const TrainingRequirement = require("../../src/models/traningRequirement.model.js");
const TrainerProfile = require("../../src/models/trainerProfile.model.js");
const TrainerMatch = require("../../src/models/trainerMatch.model.js");
const Course = require("../../src/models/course.model.js");
const User = require("../../src/models/user.model.js");
const Notification = require("../../src/models/notification.model.js");
const notificationService = require("../../src/services/notification.service.js");
const { DEFAULT_SCORING_WEIGHTS } = require("../../src/utils/scoringWeights.js");
const {
    updateTrainerMatchStatus,
    selectTrainer,
    reassignTrainer,
} = require("../../src/controllers/trainerSelection.controller.js");

const requirementId = "64a000000000000000000010";
const trainerId = "64a000000000000000000011";

const baseRequirement = () => ({
    _id: requirementId,
    title: "Safety training",
    status: "open",
    assignedTrainer: null,
    reassignmentReason: "",
    reassignmentHistory: [],
    requiredSkills: [{
        name: "Safety",
        minimumProficiency: "advanced",
        isMandatory: true,
    }],
    requiredQualifications: [],
    mandatoryQualifications: [],
    requiredCertifications: [],
    mandatoryCertifications: [],
    minimumCompetencyLevel: { level: "beginner", isMandatory: false },
    minimumIndustryExperience: 0,
    minimumIndustryExperienceMandatory: false,
    minimumTeachingExperience: 0,
    minimumTeachingExperienceMandatory: false,
    scoringWeights: DEFAULT_SCORING_WEIGHTS,
    save: async function () { return this; },
});

const baseTrainer = () => ({
    _id: trainerId,
    role: "trainer",
    emailStatus: "verified",
    approvalStatus: "approved",
    accountStatus: "active",
});

const qualifiedProfile = () => ({
    userId: trainerId,
    skills: [{ name: "Safety", proficiency: "expert" }],
    qualifications: [],
    certificates: [],
    documents: [],
    industryExperience: 0,
    teachingExperience: 0,
});

const createMatch = (overrides = {}) => ({
    _id: "64a000000000000000000012",
    trainingRequirement: requirementId,
    trainer: trainerId,
    isEligible: true,
    status: "matched",
    save: async function () { return this; },
    ...overrides,
});

const response = () => ({
    statusCode: 200,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
});

const query = (value) => ({
    session() { return Promise.resolve(value); },
    then(resolve, reject) { return Promise.resolve(value).then(resolve, reject); },
});

const installReads = ({ requirement, trainer, profile, match }) => {
    const originals = {
        requirementFindById: TrainingRequirement.findById,
        requirementFindOne: TrainingRequirement.findOne,
        matchFindOne: TrainerMatch.findOne,
        userFindById: User.findById,
        profileFindOne: TrainerProfile.findOne,
    };

    TrainingRequirement.findById = () => query(requirement);
    TrainerMatch.findOne = () => query(match);
    User.findById = () => ({
        select: () => query(trainer),
    });
    TrainerProfile.findOne = () => query(profile);

    return () => {
        TrainingRequirement.findById = originals.requirementFindById;
        TrainingRequirement.findOne = originals.requirementFindOne;
        TrainerMatch.findOne = originals.matchFindOne;
        User.findById = originals.userFindById;
        TrainerProfile.findOne = originals.profileFindOne;
    };
};

test("fresh profile changes prevent shortlisting a stale eligible match", async () => {
    const requirement = baseRequirement();
    const match = createMatch();
    const profile = qualifiedProfile();
    const restore = installReads({ requirement, trainer: baseTrainer(), profile, match });

    try {
        profile.skills = [];
        const res = response();
        await updateTrainerMatchStatus({
            params: { requirementId, trainerId },
            body: { status: "shortlisted" },
        }, res);

        assert.equal(res.statusCode, 400);
        assert.equal(match.isEligible, false);
        assert.match(res.body.failedConditions[0], /Required skill: Safety/);
    } finally {
        restore();
    }
});

test("requirement changes and rejected required evidence prevent stale shortlisting", async () => {
    const requirement = baseRequirement();
    requirement.mandatoryCertifications = ["First Aid"];
    requirement.requiredCertifications = ["First Aid"];
    const match = createMatch();
    const profile = qualifiedProfile();
    profile.certificates = [{
        title: "First Aid",
        document: "64a000000000000000000099",
        expiryDate: "2030-01-01",
    }];
    profile.documents = [{
        _id: "64a000000000000000000099",
        verificationStatus: "rejected",
    }];
    const restore = installReads({ requirement, trainer: baseTrainer(), profile, match });

    try {
        requirement.requiredSkills = [{
            name: "Missing after edit",
            minimumProficiency: "advanced",
            isMandatory: true,
        }];
        const res = response();
        await updateTrainerMatchStatus({
            params: { requirementId, trainerId },
            body: { status: "shortlisted" },
        }, res);

        assert.equal(res.statusCode, 400);
        assert.equal(match.isEligible, false);
        assert.ok(res.body.failedConditions.length > 0);
    } finally {
        restore();
    }
});

test("an ineligible trainer can still be rejected after fresh recalculation", async () => {
    const requirement = baseRequirement();
    const match = createMatch({ isEligible: true, status: "shortlisted" });
    const profile = qualifiedProfile();
    profile.skills = [];
    const restore = installReads({ requirement, trainer: baseTrainer(), profile, match });

    try {
        const res = response();
        await updateTrainerMatchStatus({
            params: { requirementId, trainerId },
            body: { status: "rejected" },
        }, res);

        assert.equal(res.statusCode, 200);
        assert.equal(match.isEligible, false);
        assert.equal(match.status, "rejected");
    } finally {
        restore();
    }
});

test("an expired required certificate invalidates a previously eligible match", async () => {
    const requirement = baseRequirement();
    requirement.requiredCertifications = ["First Aid"];
    requirement.mandatoryCertifications = ["First Aid"];
    const match = createMatch();
    const profile = qualifiedProfile();
    profile.certificates = [{
        title: "First Aid",
        document: "64a000000000000000000099",
        expiryDate: "2020-01-01",
    }];
    profile.documents = [{
        _id: "64a000000000000000000099",
        verificationStatus: "verified",
        expiryDate: "2030-01-01",
    }];
    const restore = installReads({ requirement, trainer: baseTrainer(), profile, match });

    try {
        const res = response();
        await updateTrainerMatchStatus({
            params: { requirementId, trainerId },
            body: { status: "shortlisted" },
        }, res);

        assert.equal(res.statusCode, 400);
        assert.equal(match.isEligible, false);
        assert.match(res.body.failedConditions.join(" "), /Certification: First Aid/);
    } finally {
        restore();
    }
});

test("an eligible trainer can be shortlisted and selected after fresh validation", async () => {
    const requirement = baseRequirement();
    const match = createMatch();
    const profile = qualifiedProfile();
    const restoreReads = installReads({ requirement, trainer: baseTrainer(), profile, match });
    const originalUserFind = User.find;
    const originalNotificationFind = Notification.find;
    User.find = () => ({
        select: () => ({ lean: async () => [] }),
    });
    Notification.find = () => ({
        select: () => ({ lean: async () => [] }),
    });

    try {
        const shortlistResponse = response();
        await updateTrainerMatchStatus({
            params: { requirementId, trainerId },
            body: { status: "shortlisted" },
        }, shortlistResponse);
        assert.equal(shortlistResponse.statusCode, 200);
        assert.equal(match.status, "shortlisted");
        assert.equal(match.isEligible, true);

        TrainingRequirement.findOne = () => query(requirement);
        const originalStartSession = mongoose.startSession;
        mongoose.startSession = async () => ({
            async withTransaction(callback) { await callback(); },
            async endSession() {},
        });
        try {
            const selectResponse = response();
            await selectTrainer({ params: { requirementId, trainerId } }, selectResponse);
            assert.equal(selectResponse.statusCode, 200);
            assert.equal(match.status, "selected");
            assert.equal(requirement.status, "assigned");
            assert.equal(requirement.assignedTrainer, trainerId);
        } finally {
            mongoose.startSession = originalStartSession;
        }
    } finally {
        User.find = originalUserFind;
        Notification.find = originalNotificationFind;
        restoreReads();
    }
});

test("selection refreshes and commits ineligible state, returning 409", async () => {
    const requirement = baseRequirement();
    const match = createMatch({ isEligible: true, status: "shortlisted" });
    const profile = qualifiedProfile();
    profile.skills = [];
    const restoreReads = installReads({ requirement, trainer: baseTrainer(), profile, match });
    TrainingRequirement.findOne = () => query(requirement);
    const originalStartSession = mongoose.startSession;
    mongoose.startSession = async () => ({
        async withTransaction(callback) { await callback(); },
        async endSession() {},
    });

    try {
        const res = response();
        await selectTrainer({ params: { requirementId, trainerId } }, res);

        assert.equal(res.statusCode, 409);
        assert.equal(match.isEligible, false);
        assert.equal(match.status, "shortlisted");
        assert.match(res.body.message, /no longer eligible/);
        assert.equal(requirement.status, "open");
        assert.equal(requirement.assignedTrainer, null);
    } finally {
        mongoose.startSession = originalStartSession;
        restoreReads();
    }
});

test("suspended trainers cannot be shortlisted even when the saved match is eligible", async () => {
    const requirement = baseRequirement();
    const match = createMatch();
    const restore = installReads({
        requirement,
        trainer: { ...baseTrainer(), accountStatus: "suspended" },
        profile: qualifiedProfile(),
        match,
    });

    try {
        const res = response();
        await updateTrainerMatchStatus({
            params: { requirementId, trainerId },
            body: { status: "shortlisted" },
        }, res);

        assert.equal(res.statusCode, 400);
        assert.equal(match.isEligible, false);
        assert.match(res.body.failedConditions.join(" "), /not active/);
    } finally {
        restore();
    }
});

test("reassignment fresh-checks the new trainer and moves the linked course", async () => {
    const oldTrainerId = "64a000000000000000000020";
    const newTrainerId = "64a000000000000000000021";
    const requirement = baseRequirement();
    requirement.status = "assigned";
    requirement.assignedTrainer = oldTrainerId;
    const match = null;
    const profile = qualifiedProfile();
    profile.userId = newTrainerId;
    const restoreReads = installReads({
        requirement,
        trainer: { ...baseTrainer(), _id: newTrainerId },
        profile,
        match,
    });
    const originalRequirementFindOne = TrainingRequirement.findOne;
    const originalCourseFindOne = Course.findOne;
    const originalUserFind = User.find;
    const originalNotificationFind = Notification.find;
    const course = {
        trainer: oldTrainerId,
        save: async function () { return this; },
    };
    TrainingRequirement.findOne = () => query(requirement);
    Course.findOne = () => query(course);
    User.find = () => ({ select: () => ({ lean: async () => [] }) });
    Notification.find = () => ({ select: () => ({ lean: async () => [] }) });
    const originalStartSession = mongoose.startSession;
    const originalMatchSave = TrainerMatch.prototype.save;
    let createdMatch;
    TrainerMatch.prototype.save = async function () {
        createdMatch = this;
        return this;
    };
    const originalNotifyBestEffort = notificationService.notifyBestEffort;
    const notificationCalls = [];
    notificationService.notifyBestEffort = async (recipientIds, payload) => {
        notificationCalls.push({ recipientIds, payload });
        return { createdCount: 1, skippedCount: 0 };
    };
    mongoose.startSession = async () => ({
        async withTransaction(callback) { await callback(); },
        async endSession() {},
    });
    try {
        const res = response();
        await reassignTrainer({
            params: { requirementId },
            body: { trainerId: newTrainerId, reason: "Capacity changed" },
            user: { _id: "64a000000000000000000030" },
        }, res);
        assert.equal(res.statusCode, 200);
        assert.equal(requirement.assignedTrainer, newTrainerId);
        assert.equal(course.trainer, newTrainerId);
        assert.equal(requirement.reassignmentReason, "Capacity changed");
        assert.equal(requirement.reassignmentHistory[0].fromTrainer, oldTrainerId);
        assert.equal(requirement.reassignmentHistory[0].toTrainer, newTrainerId);
        assert.equal(createdMatch.status, "selected");
        assert.equal(String(createdMatch.trainer), newTrainerId);
        assert.deepEqual(notificationCalls.map((call) => call.recipientIds[0]), [newTrainerId, oldTrainerId]);
        assert.match(notificationCalls[0].payload.event, /^trainer-reassigned:/);
        assert.match(notificationCalls[1].payload.event, /^trainer-reassignment-removed:/);
        assert.equal(notificationCalls[0].payload.event.slice("trainer-reassigned:".length), notificationCalls[1].payload.event.slice("trainer-reassignment-removed:".length));
    } finally {
        mongoose.startSession = originalStartSession;
        TrainingRequirement.findOne = originalRequirementFindOne;
        Course.findOne = originalCourseFindOne;
        User.find = originalUserFind;
        Notification.find = originalNotificationFind;
        notificationService.notifyBestEffort = originalNotifyBestEffort;
        TrainerMatch.prototype.save = originalMatchSave;
        restoreReads();
    }
});

test("reassignment rejects an ineligible never-shortlisted trainer with failed conditions", async () => {
    const oldTrainerId = "64a000000000000000000020";
    const newTrainerId = "64a000000000000000000021";
    const requirement = baseRequirement();
    requirement.status = "assigned";
    requirement.assignedTrainer = oldTrainerId;
    const profile = qualifiedProfile();
    profile.userId = newTrainerId;
    profile.skills = [];
    const restoreReads = installReads({
        requirement,
        trainer: { ...baseTrainer(), _id: newTrainerId },
        profile,
        match: null,
    });

    const originalRequirementFindOne = TrainingRequirement.findOne;
    TrainingRequirement.findOne = () => query(requirement);
    const originalStartSession = mongoose.startSession;
    mongoose.startSession = async () => ({
        async withTransaction(callback) { await callback(); },
        async endSession() {},
    });

    try {
        const res = response();
        await reassignTrainer({
            params: { requirementId },
            body: { trainerId: newTrainerId, reason: "Capacity changed" },
            user: { _id: "64a000000000000000000030" },
        }, res);
        assert.equal(res.statusCode, 409);
        assert.ok(res.body.failedConditions.length > 0);
        assert.equal(requirement.assignedTrainer, oldTrainerId);
    } finally {
        mongoose.startSession = originalStartSession;
        TrainingRequirement.findOne = originalRequirementFindOne;
        restoreReads();
    }
});

test("reassignment resets the old selected match to calculated", async () => {
    const oldTrainerId = "64a000000000000000000020";
    const newTrainerId = "64a000000000000000000021";
    const requirement = baseRequirement();
    requirement.status = "assigned";
    requirement.assignedTrainer = oldTrainerId;
    const oldMatch = createMatch({ trainer: oldTrainerId, status: "selected" });
    const newMatch = createMatch({ trainer: newTrainerId, status: "shortlisted" });
    const profile = qualifiedProfile();
    profile.userId = newTrainerId;
    const restoreReads = installReads({
        requirement,
        trainer: { ...baseTrainer(), _id: newTrainerId },
        profile,
        match: newMatch,
    });
    const originalRequirementFindOne = TrainingRequirement.findOne;
    const originalCourseFindOne = Course.findOne;
    const originalMatchFindOne = TrainerMatch.findOne;
    const originalUserFind = User.find;
    const originalNotificationFind = Notification.find;
    const course = {
        trainer: oldTrainerId,
        save: async function () { return this; },
    };
    TrainingRequirement.findOne = () => query(requirement);
    Course.findOne = () => query(course);
    TrainerMatch.findOne = (filter) => query(
        String(filter.trainer) === oldTrainerId ? oldMatch : newMatch,
    );
    User.find = () => ({ select: () => ({ lean: async () => [] }) });
    Notification.find = () => ({ select: () => ({ lean: async () => [] }) });
    const originalStartSession = mongoose.startSession;
    const originalNotifyBestEffort = notificationService.notifyBestEffort;
    notificationService.notifyBestEffort = async () => ({ createdCount: 1, skippedCount: 0 });
    mongoose.startSession = async () => ({
        async withTransaction(callback) { await callback(); },
        async endSession() {},
    });
    try {
        const res = response();
        await reassignTrainer({
            params: { requirementId },
            body: { trainerId: newTrainerId, reason: "Capacity changed" },
            user: { _id: "64a000000000000000000030" },
        }, res);
        assert.equal(res.statusCode, 200);
        assert.equal(oldMatch.status, "matched");
        assert.equal(newMatch.status, "selected");
        assert.equal(requirement.assignedTrainer, newTrainerId);
    } finally {
        mongoose.startSession = originalStartSession;
        TrainingRequirement.findOne = originalRequirementFindOne;
        Course.findOne = originalCourseFindOne;
        TrainerMatch.findOne = originalMatchFindOne;
        User.find = originalUserFind;
        Notification.find = originalNotificationFind;
        notificationService.notifyBestEffort = originalNotifyBestEffort;
        restoreReads();
    }
});

test("reassignment rejects a suspended trainer with failed conditions", async () => {
    const oldTrainerId = "64a000000000000000000020";
    const newTrainerId = "64a000000000000000000021";
    const requirement = baseRequirement();
    requirement.status = "assigned";
    requirement.assignedTrainer = oldTrainerId;
    const profile = qualifiedProfile();
    profile.userId = newTrainerId;
    const restoreReads = installReads({
        requirement,
        trainer: { ...baseTrainer(), _id: newTrainerId, accountStatus: "suspended" },
        profile,
        match: null,
    });
    const originalRequirementFindOne = TrainingRequirement.findOne;
    TrainingRequirement.findOne = () => query(requirement);
    const originalStartSession = mongoose.startSession;
    mongoose.startSession = async () => ({
        async withTransaction(callback) { await callback(); },
        async endSession() {},
    });
    try {
        const res = response();
        await reassignTrainer({
            params: { requirementId },
            body: { trainerId: newTrainerId, reason: "Capacity changed" },
            user: { _id: "64a000000000000000000030" },
        }, res);
        assert.equal(res.statusCode, 409);
        assert.match(res.body.failedConditions.join(" "), /not active/);
        assert.equal(requirement.assignedTrainer, oldTrainerId);
    } finally {
        mongoose.startSession = originalStartSession;
        TrainingRequirement.findOne = originalRequirementFindOne;
        restoreReads();
    }
});

test("reassignment refuses the current trainer", async () => {
    const oldTrainerId = "64a000000000000000000020";
    const requirement = baseRequirement();
    requirement.status = "assigned";
    requirement.assignedTrainer = oldTrainerId;
    const originalRequirementFindOne = TrainingRequirement.findOne;
    TrainingRequirement.findOne = () => query(requirement);
    const originalStartSession = mongoose.startSession;
    mongoose.startSession = async () => ({
        async withTransaction(callback) { await callback(); },
        async endSession() {},
    });
    try {
        const res = response();
        await reassignTrainer({
            params: { requirementId },
            body: { trainerId: oldTrainerId, reason: "Same trainer" },
            user: { _id: "64a000000000000000000030" },
        }, res);
        assert.equal(res.statusCode, 400);
        assert.match(res.body.message, /different trainer/i);
    } finally {
        mongoose.startSession = originalStartSession;
        TrainingRequirement.findOne = originalRequirementFindOne;
    }
});

test("reassignment refuses a closed requirement", async () => {
    const originalRequirementFindOne = TrainingRequirement.findOne;
    TrainingRequirement.findOne = () => query(null);
    const originalStartSession = mongoose.startSession;
    const originalNotifyBestEffort = notificationService.notifyBestEffort;
    let notificationCalls = 0;
    notificationService.notifyBestEffort = async () => {
        notificationCalls += 1;
        return { createdCount: 0, skippedCount: 0 };
    };
    mongoose.startSession = async () => ({
        async withTransaction(callback) { await callback(); },
        async endSession() {},
    });
    try {
        const res = response();
        await reassignTrainer({
            params: { requirementId },
            body: {
                trainerId: "64a000000000000000000021",
                reason: "Closed requirement",
            },
            user: { _id: "64a000000000000000000030" },
        }, res);
        assert.equal(res.statusCode, 400);
        assert.match(res.body.message, /closed|not assigned/i);
        assert.equal(notificationCalls, 0);
    } finally {
        mongoose.startSession = originalStartSession;
        TrainingRequirement.findOne = originalRequirementFindOne;
        notificationService.notifyBestEffort = originalNotifyBestEffort;
    }
});
