require("dotenv").config();

const mongoose = require("mongoose");
const User = require("./src/models/user.model.js");
const { hashPassword } = require("./src/utils/password.js");
const normalizeEmail = require("./src/utils/normalizeEmail.js");

const createAdmin = async () => {
    try {
        // Connect to MongoDB
        await mongoose.connect(process.env.MONGODB_URI);
        console.log("MongoDB connected");

        const adminEmail = normalizeEmail(process.env.ADMIN_EMAIL);

        // Check whether an admin with the normalized email already exists
        const admins = await User.find({ role: "admin" }).select("email");
        const existingAdmin = admins.find(
            (admin) => normalizeEmail(admin.email) === adminEmail
        );

        if (existingAdmin) {
            console.log("An Admin account already exists.");
            return;
        }

        // Hash the admin password
        const hashedPassword = await hashPassword(
            process.env.ADMIN_PASSWORD
        );

        // Create the initial Admin account
        const admin = await User.create({
            fullName: process.env.ADMIN_NAME,
            email: adminEmail,
            password: hashedPassword,
            role: "admin",
            emailStatus: "verified",
            approvalStatus: "approved",
            accountStatus: "active",
        });

        console.log("Admin account created successfully!");
        console.log("Admin email:", admin.email);

    } catch (error) {
        console.error("Admin creation failed:", error.message);
    } finally {
        await mongoose.disconnect();
    }
};

createAdmin();
