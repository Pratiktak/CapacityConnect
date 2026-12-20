const test = require("node:test");
const assert = require("node:assert/strict");
const cloudinary = require("../../src/config/cloudinary.js");
const { uploadAuthenticatedFile } = require("../../src/utils/uploadToCloudinary.js");
const { User, connectDatabase, closeDatabase, createUser } = require("../helpers/testDatabase.js");

test.before(() => connectDatabase("Phase 6C upload tests"));
test.after(() => closeDatabase());
test.beforeEach(() => User.deleteMany({}));

test("same filename uploaded by two trainers receives different authenticated public IDs", async () => {
    await createUser("trainer", { approvalStatus: "approved" });
    await createUser("trainer", { approvalStatus: "approved" });
    const originalUploadStream = cloudinary.uploader.upload_stream;
    cloudinary.uploader.upload_stream = (options, callback) => {
        callback(null, { secure_url: "https://signed.example/file", public_id: options.public_id });
        return { end() {} };
    };
    try {
        const first = await uploadAuthenticatedFile(Buffer.from("one"), "same.pdf", "application/pdf");
        const second = await uploadAuthenticatedFile(Buffer.from("two"), "same.pdf", "application/pdf");
        assert.notEqual(first.public_id, second.public_id);
    } finally {
        cloudinary.uploader.upload_stream = originalUploadStream;
    }
});
