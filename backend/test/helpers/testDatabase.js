const crypto = require("node:crypto");
const mongoose = require("mongoose");
const User = require("../../src/models/user.model.js");
const Course = require("../../src/models/course.model.js");

let databaseName;

const connectDatabase = async (label) => {
    if (!process.env.MONGO_TEST_URI) throw new Error(`MONGO_TEST_URI is required for ${label}`);
    const parsed = new URL(process.env.MONGO_TEST_URI);
    if (!["127.0.0.1", "localhost"].includes(parsed.hostname)) {
        throw new Error("MONGO_TEST_URI must use host 127.0.0.1 or localhost");
    }
    databaseName = `capacity_connect_test_${crypto.randomUUID().replaceAll("-", "")}`;
    parsed.pathname = `/${databaseName}`;
    await mongoose.connect(parsed.toString(), { serverSelectionTimeoutMS: 5000 });
};

const closeDatabase = async () => {
    if (mongoose.connection.readyState === 1 && mongoose.connection.db) {
        await mongoose.connection.db.dropDatabase();
    }
    if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
};

const response = () => ({
    statusCode: 200,
    cookies: {},
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
    cookie(name, value, options) { this.cookies[name] = { value, options }; },
});

const createUser = (role, options = {}) => User.create({
    fullName: options.fullName || `${role} user`,
    email: options.email || `${role}-${crypto.randomUUID()}@example.com`,
    password: options.password || "password123",
    role,
    emailStatus: options.emailStatus || "verified",
    approvalStatus: options.approvalStatus || "approved",
    accountStatus: options.accountStatus || "active",
});

const createCourse = (trainer, status = "published") => Course.create({
    title: `Course ${crypto.randomUUID()}`,
    description: "Critical flow course",
    trainingRequirement: new mongoose.Types.ObjectId(),
    trainer: trainer._id,
    createdBy: trainer._id,
    status,
});

module.exports = { mongoose, User, Course, connectDatabase, closeDatabase, response, createUser, createCourse };
