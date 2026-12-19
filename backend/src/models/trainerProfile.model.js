const mongoose = require("mongoose");

const trainerProfileSchema = new mongoose.Schema(
{
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
    },

    phone: {
      type: String,
      trim: true,
    },

    bio: {
      type: String,
      trim: true,
      maxlength: 500,
    },

    qualifications: [
      {
        degree: {
          type: String,
          required: true,
        },
        institution: String,
        specialization: String,
        passingYear: Number,
        document: {
          type: mongoose.Schema.Types.ObjectId,
          default: null,
        },
      },
    ],

    experience: [
      {
        title: {
          type: String,
          trim: true,
        },
        organization: {
          type: String,
          trim: true,
        },
        role: {
          type: String,
          trim: true,
        },
        startDate: Date,
        endDate: Date,
        description: {
          type: String,
          trim: true,
          maxlength: 2000,
        },
      },
    ],

    skills: [
      {
        name: {
          type: String,
          required: true,
        },
        proficiency: {
          type: String,
          enum: ["beginner", "intermediate", "advanced", "expert"],
        },
        skill: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "Skill",
          default: null,
        },
        competency: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "Competency",
          default: null,
        },
        document: {
          type: mongoose.Schema.Types.ObjectId,
          default: null,
        },
      },
    ],

    industryExperience: {
      type: Number,
      default: 0,
      min: 0,
    },

    teachingExperience: {
      type: Number,
      default: 0,
      min: 0,
    },

    activeOperationCount: {
      type: Number,
      default: 0,
      min: 0,
      max: 3,
    },

    credentialOperations: [
      {
        operationId: {
          type: String,
          required: true,
          trim: true,
        },
        documentId: {
          type: mongoose.Schema.Types.ObjectId,
          default: null,
        },
        oldPublicId: {
          type: String,
          default: "",
          trim: true,
        },
        oldResourceType: {
          type: String,
          enum: ["raw", "image"],
          default: null,
        },
        publicId: {
          type: String,
          required: true,
          trim: true,
        },
        resourceType: {
          type: String,
          enum: ["raw", "image"],
          required: true,
        },
        operationType: {
          type: String,
          enum: ["upload", "replacement"],
          required: true,
        },
        state: {
          type: String,
          enum: [
            "uploading",
            "uploaded",
            "committing",
            "committed",
            "cleanup_won",
            "abandoned",
          ],
          default: "uploading",
        },
        leaseToken: {
          type: String,
          required: true,
          trim: true,
        },
        leaseExpiresAt: {
          type: Date,
          required: true,
        },
        documentVersion: {
          type: Number,
          default: 0,
          min: 0,
        },
      },
    ],
    
    certificates: [
      {
        title: {
          type: String,
          required: true,
        },
        issuingOrganization: String,
        issueDate: Date,
        expiryDate: Date,
        document: {
          type: mongoose.Schema.Types.ObjectId,
          default: null,
        },
        // Legacy field retained only for migration/backward compatibility.
        // Matching must not trust it; use credential document verification.
        isVerified: {
          type: Boolean,
          default: false,
        },
      },
    ],

    documents: [
      {
        operationId: {
          type: String,
          trim: true,
          default: "",
        },
        title: {
          type: String,
          required: true,
          trim: true,
        },
        documentType: {
          type: String,
          required: true,
          trim: true,
        },
        issuingOrganization: {
          type: String,
          trim: true,
        },
        issueDate: Date,
        expiryDate: Date,
        publicId: {
          type: String,
          required: true,
        },
        version: {
          type: Number,
          default: 0,
          min: 0,
        },
        originalName: {
          type: String,
          required: true,
        },
        mimeType: {
          type: String,
          required: true,
        },
        fileSize: {
          type: Number,
          min: 0,
        },
        resourceType: {
          type: String,
          enum: ["raw", "image"],
          default: "raw",
        },
        format: {
          type: String,
          trim: true,
        },
        verificationStatus: {
          type: String,
          enum: ["pending", "verified", "rejected"],
          default: "pending",
        },
        verificationRemarks: {
          type: String,
          trim: true,
          maxlength: 2000,
          default: "",
        },
        verifiedAt: {
          type: Date,
          default: null,
        },
        verifiedBy: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "User",
          default: null,
        },
        uploadedAt: {
          type: Date,
          default: Date.now,
        },
      },
    ],
  },
  {
    timestamps: true,
  }
);

trainerProfileSchema.index({
  "credentialOperations.operationId": 1,
});
trainerProfileSchema.index({
  "credentialOperations.documentId": 1,
  "credentialOperations.state": 1,
});
trainerProfileSchema.index({
  "credentialOperations.leaseExpiresAt": 1,
  "credentialOperations.state": 1,
});
trainerProfileSchema.index({
  "documents.publicId": 1,
});

trainerProfileSchema.statics.ACTIVE_CREDENTIAL_OPERATION_STATES =
  ["uploading", "uploaded", "committing"];

trainerProfileSchema.pre("validate", function () {
  const activeStates =
    trainerProfileSchema.statics.ACTIVE_CREDENTIAL_OPERATION_STATES;
  const operations = Array.isArray(this.credentialOperations)
    ? this.credentialOperations
    : [];
  const activeCount = operations.filter((operation) =>
    activeStates.includes(operation.state)
  ).length;

  if (activeCount > 3) {
    throw new Error("A trainer cannot have more than 3 active credential operations");
  }

  if (
    typeof this.activeOperationCount === "number" &&
    this.activeOperationCount !== activeCount
  ) {
    throw new Error(
      "activeOperationCount must match credentialOperations active state count"
    );
  }
});

const TrainerProfile = mongoose.model("TrainerProfile", trainerProfileSchema);
module.exports = TrainerProfile;