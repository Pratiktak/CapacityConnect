const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
    {
        fullName: {
            type: String,
            required: true,
            trim: true,
        },

        email: {
            type: String,
            required: true,
            unique: true,
            trim: true,
        },

        password: {
            type: String,
            required: false,
            minlength: 8,
            trim: true,
        },

        role: {
            type: String,
            enum: ["trainee", "trainer", "admin"],
            required: true
        },

        emailStatus: {
            type: String,
            enum: ["verified", "unverified"],
            default: "unverified"
        },

        approvalStatus: {
            type: String,
            enum: ["pending", "approved", "rejected"],
            default: "pending"
        },

        rejectionReason: {
            type: String,
            default: "",
            trim: true,
        },

        accountStatus: {
            type: String,
            enum: ["active", "suspended"],
            default: "active"
        },

        profileImage: {
            type: String,
            default: "",
        },

        profileImagePublicId: {
            type: String,
            default: "",
            select: false,
        },

        emailVerificationToken: {
            type: String,
            default: undefined,
            select: false,
        },

        emailVerificationExpires: {
            type: Date,
            default: undefined,
            select: false,
        },

        passwordResetToken: {
            type: String,
            select: false,
        },

        passwordResetExpires: {
            type: Date,
            select: false,
        },

        passwordChangedAt: {
            type: Date,
            default: undefined,
            select: false,
        },

        tokenVersion: {
            type: Number,
            default: 0,
            min: 0,
            select: false,
        },

        oauthProviders: {
            type: [{
                provider: {
                    type: String,
                    enum: ["google", "github"],
                    required: true,
                },
                providerId: {
                    type: String,
                    required: true,
                },
                email: {
                    type: String,
                    default: "",
                },
                linkedAt: {
                    type: Date,
                    default: Date.now,
                },
            }],
            default: [],
        },
    },
    {
        timestamps: true
    }
);

userSchema.index(
    { "oauthProviders.provider": 1, "oauthProviders.providerId": 1 },
    { unique: true, sparse: true }
);

const User = mongoose.model("User", userSchema);
module.exports = User;
