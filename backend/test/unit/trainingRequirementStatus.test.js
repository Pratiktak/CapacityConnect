const test = require("node:test");
const assert = require("node:assert/strict");

const TrainingRequirement = require("../../src/models/traningRequirement.model.js");
const { updateTrainingRequirement } = require("../../src/controllers/trainingRequirement.controller.js");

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

const createRequirement = (status) => ({
    status,
    title: "Existing requirement",
    save: async function save() {
        this.saved = true;
    },
});

const runUpdate = async (requirement, body) => {
    const originalFindById = TrainingRequirement.findById;
    TrainingRequirement.findById = async () => requirement;

    try {
        const response = createResponse();
        await updateTrainingRequirement({ params: { requirementId: "requirement-id" }, body }, response);
        return response;
    } finally {
        TrainingRequirement.findById = originalFindById;
    }
};

test("requirements can move from draft to open and open to draft", async () => {
    const draft = createRequirement("draft");
    const draftResponse = await runUpdate(draft, { status: "open" });
    assert.equal(draftResponse.statusCode, 200);
    assert.equal(draft.status, "open");
    assert.equal(draft.saved, true);

    const open = createRequirement("open");
    const openResponse = await runUpdate(open, { status: "draft" });
    assert.equal(openResponse.statusCode, 200);
    assert.equal(open.status, "draft");
    assert.equal(open.saved, true);
});

test("the update endpoint cannot assign a trainer", async () => {
    const requirement = createRequirement("open");
    const response = await runUpdate(requirement, { status: "assigned" });

    assert.equal(response.statusCode, 400);
    assert.match(response.body.message, /trainer selection flow/i);
    assert.equal(requirement.status, "open");
    assert.equal(requirement.saved, undefined);
});

test("assigned requirements reject status changes with conflict", async () => {
    const requirement = createRequirement("assigned");
    const response = await runUpdate(requirement, { status: "draft" });

    assert.equal(response.statusCode, 409);
    assert.match(response.body.message, /assigned or closed/i);
    assert.equal(requirement.status, "assigned");
    assert.equal(requirement.saved, undefined);
});

test("closed requirements reject status changes with conflict", async () => {
    const requirement = createRequirement("closed");
    const response = await runUpdate(requirement, { status: "open" });

    assert.equal(response.statusCode, 409);
    assert.match(response.body.message, /assigned or closed/i);
    assert.equal(requirement.status, "closed");
    assert.equal(requirement.saved, undefined);
});
