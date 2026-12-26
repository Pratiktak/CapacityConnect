const mongoose = require("mongoose");
const TrainerProfile = require("../models/trainerProfile.model.js");
const TraineeProfile = require("../models/traineeProfile.model.js");
const User = require("../models/user.model.js");
const Skill = require("../models/skill.model.js");
const Competency = require("../models/competency.model.js");
const {
    uploadAuthenticatedFile,
    uploadPublicImage,
    getAuthenticatedDocumentUrl,
    deleteAuthenticatedFile,
    generateAuthenticatedPublicId,
    isCloudinaryUploadError,
} = require("../utils/uploadToCloudinary.js");
const { summarizeCloudinaryError } = require("../utils/cloudinaryErrorSummary.js");
const CloudinaryCleanupTask = require("../models/cloudinaryCleanupTask.model.js");
const {
    createCleanupTask,
    completeCleanupTask,
    armCleanupTask,
    processOneCleanupTask,
    markCloudinaryUploaded,
    markProfileSaveInProgress,
} = require("../services/cloudinaryCleanup.service.js");

const profileImageCleanupReason = "profile_image_replacement";
const profileImageRemovalReason = "profile_image_removal";

const createProfileImageCleanupIntent = async (userId, user) => {
    if (!user?.profileImagePublicId) return null;
    return createCleanupTask({
        publicId: user.profileImagePublicId,
        resourceType: "image",
        reason: profileImageCleanupReason,
        trainerId: userId,
        armed: false,
    });
};

const armProfileImageCleanup = async (task) => {
    if (task?._id) await armCleanupTask(task._id);
};

const {
    serializeTrainerDocument,
    serializeTrainerProfile,
} = require("../utils/trainerProfileResponse.js");

const getTrainerProfile = async (req, res) => {
    const profile = await TrainerProfile.findOne({ userId: req.user._id })
        .populate("userId", "fullName email role approvalStatus accountStatus profileImage");

    if (!profile) {
        return res.status(404).json({
            success: false,
            message: "Trainer profile not found",
        });
    }

    return res.status(200).json({
        success: true,
        message: "Trainer profile fetched successfully",
        data: serializeTrainerProfile(profile),
    });
};

const updateTrainerProfile = async (req, res) => {
    const allowed = ["phone", "bio", "industryExperience", "teachingExperience"];
    const update = {};

    for (const field of allowed) {
        if (Object.prototype.hasOwnProperty.call(req.body, field)) {
            update[field] = req.body[field];
        }
    }

    const hasProfileImageUpdate = Object.prototype.hasOwnProperty.call(req.body, "profileImage");

    const profile = await TraineeProfile.findOneAndUpdate(
        { userId: req.user._id },
        { $set: profileUpdate },
        { returnDocument: "after", runValidators: true }
    ).populate("userId", "fullName email role approvalStatus accountStatus profileImage");

    if (!profile) {
        return res.status(404).json({
            success: false,
            message: "Trainer profile not found",
        });
    }

    if (hasProfileImageUpdate) {
        const previousUser = await User.findOneAndUpdate(
            { _id: req.user._id },
            { $set: { profileImage: req.body.profileImage }, $unset: { profileImagePublicId: 1 } },
            { runValidators: true, returnDocument: "before" }
        ).select("+profileImagePublicId profileImage");
        if (previousUser?.profileImagePublicId && previousUser.profileImage !== req.body.profileImage) {
            const oldImageTask = await createProfileImageCleanupIntent(req.user._id, previousUser);
            await armProfileImageCleanup(oldImageTask);
        }
    }

    return res.status(200).json({
        success: true,
        message: "Trainer profile updated successfully",
        data: serializeTrainerProfile(profile),
    });
};

const getTraineeProfile = async (req, res) => {
    const profile = await TraineeProfile.findOne({ userId: req.user._id })
        .populate("userId", "fullName email role approvalStatus accountStatus profileImage");

    if (!profile) {
        return res.status(404).json({
            success: false,
            message: "Trainee profile not found",
        });
    }

    return res.status(200).json({
        success: true,
        message: "Trainee profile fetched successfully",
        data: profile,
    });
};

const updateTraineeProfile = async (req, res) => {
    const allowed = [
        "phone",
        "bio",
        "qualifications",
        "interests",
        "skills",
        "workExperience",
        "learningGoals",
    ];
    const profileUpdate = {};

    for (const field of allowed) {
        if (Object.prototype.hasOwnProperty.call(req.body, field)) {
            profileUpdate[field] = req.body[field];
        }
    }

    const hasProfileImageUpdate = Object.prototype.hasOwnProperty.call(req.body, "profileImage");

    if (Array.isArray(profileUpdate.skills)) {
        for (const traineeSkill of profileUpdate.skills) {
            if (!traineeSkill || typeof traineeSkill !== "object") {
                return res.status(400).json({
                    success: false,
                    message: "Invalid trainee skill entry",
                });
            }
            if (Object.prototype.hasOwnProperty.call(traineeSkill, "skill")) {
                if (!traineeSkill.skill) {
                    return res.status(400).json({
                        success: false,
                        message: "Skill reference is required",
                    });
                }
                const skill = await Skill.findOne({
                    _id: traineeSkill.skill,
                    status: "active",
                }).select("_id");
                if (!skill) {
                    return res.status(400).json({
                        success: false,
                        message: "Invalid or inactive skill",
                    });
                }
            }
            if (Object.prototype.hasOwnProperty.call(traineeSkill, "competency")) {
                if (!traineeSkill.competency) {
                    return res.status(400).json({
                        success: false,
                        message: "Competency reference is required",
                    });
                }
                const competency = await Competency.findOne({
                    _id: traineeSkill.competency,
                    status: "active",
                }).select("_id");
                if (!competency) {
                    return res.status(400).json({
                        success: false,
                        message: "Invalid or inactive competency",
                    });
                }
            }
        }
    }

    const profile = await TraineeProfile.findOneAndUpdate(
        { userId: req.user._id },
        { $set: profileUpdate },
        { returnDocument: "after", runValidators: true }
    );

    if (!profile) {
        return res.status(404).json({
            success: false,
            message: "Trainee profile not found",
        });
    }

    if (hasProfileImageUpdate) {
        const previousUser = await User.findOneAndUpdate(
            { _id: req.user._id },
            { $set: { profileImage: req.body.profileImage }, $unset: { profileImagePublicId: 1 } },
            { runValidators: true, returnDocument: "before" }
        ).select("+profileImagePublicId profileImage");
        if (previousUser?.profileImagePublicId && previousUser.profileImage !== req.body.profileImage) {
            const oldImageTask = await createProfileImageCleanupIntent(req.user._id, previousUser);
            await armProfileImageCleanup(oldImageTask);
        }
    }

    return res.status(200).json({
        success: true,
        message: "Trainee profile updated successfully",
        data: profile,
    });
};

const uploadProfileImage = async (req, res) => {
    if (!req.file) {
        return res.status(400).json({ success: false, message: "A profile image is required" });
    }

    let compensationTask = null;
    let cloudinaryUploaded = false;
    const newPublicId = generateAuthenticatedPublicId(req.file.originalname);

    try {
        compensationTask = await createCleanupTask({
            publicId: newPublicId,
            resourceType: "image",
            reason: "profile_image_upload_compensation",
            trainerId: req.user._id,
            armed: false,
        });

        const uploadResult = await uploadPublicImage(
            req.file.buffer,
            req.file.originalname,
            newPublicId
        );
        cloudinaryUploaded = true;
        await markCloudinaryUploaded(compensationTask._id);

        const previousUser = await User.findOneAndUpdate(
            { _id: req.user._id },
            {
                $set: {
                    profileImage: uploadResult.secure_url || uploadResult.url,
                    profileImagePublicId: uploadResult.public_id || newPublicId,
                },
            },
            { returnDocument: "before", runValidators: true }
        ).select("+profileImagePublicId profileImage");

        if (!previousUser) throw new Error("User not found");
        await completeCleanupTask(compensationTask._id);
        if (previousUser.profileImagePublicId) {
            try {
                const oldImageTask = await createProfileImageCleanupIntent(req.user._id, previousUser);
                await armProfileImageCleanup(oldImageTask);
            } catch (cleanupError) {
                console.error("Previous profile image cleanup task creation failed");
            }
        }

        return res.status(200).json({
            success: true,
            message: "Profile image updated successfully",
            data: { profileImage: uploadResult.secure_url || uploadResult.url || "" },
        });
    } catch (error) {
        if (compensationTask && cloudinaryUploaded) {
            await armCleanupTask(compensationTask._id);
            await processOneCleanupTask().catch(() => undefined);
        }
        if (isCloudinaryUploadError(error)) {
            return res.status(error.statusCode || 502).json({
                success: false,
                message: "Profile image upload failed",
            });
        }
        console.error("Profile image update failed:", error.message);
        return res.status(500).json({ success: false, message: "Failed to update profile image" });
    }
};

const removeProfileImage = async (req, res) => {
    let cleanupTask = null;
    try {
        const previousUser = await User.findOneAndUpdate(
            { _id: req.user._id },
            { $set: { profileImage: "" }, $unset: { profileImagePublicId: 1 } },
            { returnDocument: "before", runValidators: true }
        ).select("+profileImagePublicId profileImage");
        if (!previousUser) throw new Error("User not found");
        if (previousUser.profileImagePublicId) {
            cleanupTask = await createCleanupTask({
                publicId: previousUser.profileImagePublicId,
                resourceType: "image",
                reason: profileImageRemovalReason,
                trainerId: req.user._id,
                armed: false,
            });
        }
        if (cleanupTask) await armCleanupTask(cleanupTask._id);

        return res.status(200).json({
            success: true,
            message: "Profile image removed",
            data: { profileImage: "" },
        });
    } catch (error) {
        console.error("Profile image removal failed:", error.message);
        return res.status(500).json({ success: false, message: "Failed to remove profile image" });
    }
};

const subresourceConfig = {
    qualifications: ["degree", "institution", "specialization", "passingYear", "document"],
    skills: ["name", "proficiency", "skill", "competency", "document"],
    certificates: ["title", "issuingOrganization", "issueDate", "expiryDate", "document"],
    experience: ["title", "organization", "role", "startDate", "endDate", "description"],
};

const stripSubresource = (resource, allowedFields) => {
    const update = {};
    for (const field of allowedFields) {
        if (Object.prototype.hasOwnProperty.call(resource, field)) {
            update[field] = resource[field];
        }
    }
    return update;
};

const addSubresource = (resourceName) => async (req, res) => {
    const update = stripSubresource(req.body, subresourceConfig[resourceName]);
    const profile = await TrainerProfile.findOne({ userId: req.user._id });

    if (!profile) {
        return res.status(404).json({
            success: false,
            message: "Trainer profile not found",
        });
    }

    if (resourceName === "skills") {
        if (update.skill) {
            const skill = await Skill.findOne({ _id: update.skill, status: "active" });
            if (!skill) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid or inactive skill",
                });
            }
        }
        if (update.competency) {
            const competency = await Competency.findOne({ _id: update.competency, status: "active" });
            if (!competency) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid or inactive competency",
                });
            }
        }
        if (update.document && !profile.documents.id(update.document)) {
            return res.status(400).json({
                success: false,
                message: "Credential document not found",
            });
        }
    }

    if (resourceName === "certificates" &&
        update.document &&
        !profile.documents.id(update.document)) {
        return res.status(400).json({
            success: false,
            message: "Credential document not found",
        });
    }

    if (resourceName === "qualifications" &&
        update.document &&
        !profile.documents.id(update.document)) {
        return res.status(400).json({
            success: false,
            message: "Credential document not found",
        });
    }

    profile[resourceName].push(update);
    await profile.save();

    const created = profile[resourceName][profile[resourceName].length - 1];
    return res.status(201).json({
        success: true,
        message: `${resourceName.slice(0, -1)} added successfully`,
        data: created,
    });
};

const updateSubresource = (resourceName) => async (req, res) => {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({
            success: false,
            message: "Invalid subresource ID",
        });
    }

    const update = stripSubresource(req.body, subresourceConfig[resourceName]);
    const profile = await TrainerProfile.findOne({ userId: req.user._id });

    if (!profile) {
        return res.status(404).json({
            success: false,
            message: "Trainer profile not found",
        });
    }

    if (resourceName === "skills") {
        if (update.skill) {
            const skill = await Skill.findOne({ _id: update.skill, status: "active" });
            if (!skill) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid or inactive skill",
                });
            }
        }
        if (update.competency) {
            const competency = await Competency.findOne({ _id: update.competency, status: "active" });
            if (!competency) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid or inactive competency",
                });
            }
        }
        if (update.document && !profile.documents.id(update.document)) {
            return res.status(400).json({
                success: false,
                message: "Credential document not found",
            });
        }
    }

    if (resourceName === "certificates" &&
        update.document &&
        !profile.documents.id(update.document)) {
        return res.status(400).json({
            success: false,
            message: "Credential document not found",
        });
    }

    if (resourceName === "qualifications" &&
        update.document &&
        !profile.documents.id(update.document)) {
        return res.status(400).json({
            success: false,
            message: "Credential document not found",
        });
    }

    const subresource = profile[resourceName].id(id);
    if (!subresource) {
        return res.status(404).json({
            success: false,
            message: "Profile subresource not found",
        });
    }

    for (const [field, value] of Object.entries(update)) {
        subresource[field] = value;
    }
    await profile.save();

    return res.status(200).json({
        success: true,
        message: "Profile subresource updated successfully",
        data: subresource,
    });
};

const deleteSubresource = (resourceName) => async (req, res) => {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({
            success: false,
            message: "Invalid subresource ID",
        });
    }

    const profile = await TrainerProfile.findOne({ userId: req.user._id });
    if (!profile) {
        return res.status(404).json({
            success: false,
            message: "Trainer profile not found",
        });
    }

    const subresource = profile[resourceName].id(id);
    if (!subresource) {
        return res.status(404).json({
            success: false,
            message: "Profile subresource not found",
        });
    }

    subresource.deleteOne();
    await profile.save();

    return res.status(200).json({
        success: true,
        message: "Profile subresource deleted successfully",
    });
};

const uploadTrainerDocument = async (req, res) => {
    if (!req.file) {
        return res.status(400).json({
            success: false,
            message: "A credential file is required",
        });
    }

    const extension = req.file.originalname.includes(".")
        ? req.file.originalname.split(".").pop().toLowerCase()
        : "";
    const allowedExtensionsByMime = {
        "application/pdf": ["pdf"],
        "application/msword": ["doc"],
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ["docx"],
        "image/jpeg": ["jpg", "jpeg"],
        "image/png": ["png"],
    };

    if (!allowedExtensionsByMime[req.file.mimetype]?.includes(extension)) {
        return res.status(400).json({
            success: false,
            message: "File extension does not match the uploaded MIME type",
        });
    }

    const profile = await TrainerProfile.findOne({ userId: req.user._id });
    if (!profile) {
        return res.status(404).json({
            success: false,
            message: "Trainer profile not found",
        });
    }

    let uploadResult = null;
    let compensationTask = null;
    const publicId = generateAuthenticatedPublicId(req.file.originalname);

    try {
        compensationTask = await createCleanupTask({
            publicId,
            resourceType: req.file.mimetype.startsWith("image/")
                ? "image"
                : "raw",
            reason: "upload_compensation",
            trainerId: req.user._id,
            armed: false,
        });
    } catch (taskError) {
        console.error("Credential cleanup intent creation failed");
        return res.status(500).json({
            success: false,
            message: "Failed to prepare credential upload",
        });
    }

    try {
        uploadResult = await uploadAuthenticatedFile(
            req.file.buffer,
            req.file.originalname,
            req.file.mimetype,
            publicId
        );
        await markCloudinaryUploaded(compensationTask._id);
        await markProfileSaveInProgress(compensationTask._id);

        const resourceType = req.file.mimetype.startsWith("image/")
            ? "image"
            : "raw";
        const format = req.file.originalname.includes(".")
            ? req.file.originalname.split(".").pop().toLowerCase()
            : "";

        profile.documents.push({
            title: req.body.title.trim(),
            documentType: req.body.documentType.trim(),
            issuingOrganization: req.body.issuingOrganization?.trim() || "",
            issueDate: req.body.issueDate ? new Date(req.body.issueDate) : null,
            expiryDate: req.body.expiryDate ? new Date(req.body.expiryDate) : null,
            publicId: uploadResult.public_id,
            originalName: req.file.originalname,
            mimeType: req.file.mimetype,
            fileSize: req.file.size,
            resourceType,
            format,
            verificationStatus: "pending",
            verificationRemarks: "",
            verifiedAt: null,
            verifiedBy: null,
            uploadedAt: new Date(),
        });

        try {
            await profile.save();
        } catch (databaseError) {
            await armCleanupTask(compensationTask._id);
            try {
                await processOneCleanupTask();
            } catch (cleanupError) {
                console.error("Credential compensation worker dispatch failed");
            }
            console.error("Credential database persistence failed:", databaseError.message);
            return res.status(500).json({
                success: false,
                message: "Failed to save credential document",
            });
        }
        await completeCleanupTask(compensationTask._id);
        const document = profile.documents[profile.documents.length - 1];

        return res.status(201).json({
            success: true,
            message: "Credential document uploaded successfully",
            data: serializeTrainerDocument(document),
        });
    } catch (error) {
        if (compensationTask) {
            await armCleanupTask(compensationTask._id);
        }
        if (isCloudinaryUploadError(error)) {
            console.error(summarizeCloudinaryError(error, "credential-upload"));
            return res.status(error.statusCode || 502).json({
                success: false,
                message: "Credential file upload failed",
            });
        }
        console.error("Trainer credential upload failed");
        return res.status(500).json({
            success: false,
            message: "Failed to upload credential document",
        });
    }
};

const findDocumentProfile = async (trainerId, docId) => {
    if (!mongoose.Types.ObjectId.isValid(trainerId) ||
        !mongoose.Types.ObjectId.isValid(docId)) {
        const error = new Error("Invalid document or trainer ID");
        error.statusCode = 400;
        throw error;
    }
    return TrainerProfile.findOne({ userId: trainerId });
};

const getTrainerDocumentUrl = async (req, res) => {
    const profile = await TrainerProfile.findOne({
        "documents._id": req.params.docId,
    });
    if (!profile) {
        return res.status(404).json({
            success: false,
            message: "Credential document not found",
        });
    }

    const ownerId = profile.userId?._id || profile.userId;
    if (ownerId.toString() !== req.user._id.toString()) {
        return res.status(403).json({
            success: false,
            message: "You are not authorized to access this credential document",
        });
    }

    const document = profile.documents.id(req.params.docId);
    if (!document) {
        return res.status(404).json({
            success: false,
            message: "Credential document not found",
        });
    }

    const url = getAuthenticatedDocumentUrl({
        publicId: document.publicId,
        originalName: document.originalName,
        resourceType: document.resourceType,
    });

    return res.status(200).json({
        success: true,
        message: "Signed credential URL generated successfully",
        data: {
            url,
            expiresInSeconds: 300,
        },
    });
};

const deleteTrainerDocument = async (req, res) => {
    const profile = await TrainerProfile.findOne({ userId: req.user._id });
    if (!profile) {
        return res.status(404).json({
            success: false,
            message: "Trainer profile not found",
        });
    }

    const document = profile.documents.id(req.params.docId);
    if (!document) {
        return res.status(404).json({
            success: false,
            message: "Credential document not found",
        });
    }

    const referencedBySkill = (profile.skills || []).some((skill) =>
        skill.document && skill.document.toString() === document._id.toString()
    );
    const referencedByCertificate = (profile.certificates || []).some((certificate) =>
        certificate.document &&
        certificate.document.toString() === document._id.toString()
    );
    const referencedByQualification = (profile.qualifications || []).some((qualification) =>
        qualification.document &&
        qualification.document.toString() === document._id.toString()
    );

    if (referencedBySkill || referencedByCertificate || referencedByQualification) {
        return res.status(409).json({
            success: false,
            message: "Credential document is referenced by profile evidence",
        });
    }

    let cleanupTask;
    try {
        cleanupTask = await createCleanupTask({
            publicId: document.publicId,
            resourceType: document.resourceType,
            reason: "document_deletion",
            trainerId: req.user._id,
            documentId: document._id,
            armed: true,
        });
    } catch (taskError) {
        console.error("Document deletion cleanup intent creation failed");
        return res.status(500).json({
            success: false,
            message: "Failed to prepare credential deletion",
        });
    }

    document.deleteOne();
    try {
        await profile.save();
    } catch (databaseError) {
        console.error("Credential database removal failed:", databaseError.message);
        return res.status(500).json({
            success: false,
            message: "Failed to delete credential document",
        });
    }

    try {
        await processOneCleanupTask();
    } catch (cleanupError) {
        console.error(
            `Authenticated credential cleanup failed after database removal: publicId=${document.publicId}`
        );
        return res.status(202).json({
            success: true,
            message: "Credential removed from database; Cloudinary cleanup requires retry",
        });
    }

    return res.status(200).json({
        success: true,
        message: "Credential document deleted successfully",
    });
};

const updateTrainerDocument = async (req, res) => {
    const profile = await TrainerProfile.findOne({ userId: req.user._id });
    if (!profile) {
        return res.status(404).json({
            success: false,
            message: "Trainer profile not found",
        });
    }

    const document = profile.documents.id(req.params.docId);
    if (!document) {
        return res.status(404).json({
            success: false,
            message: "Credential document not found",
        });
    }

    const allowed = [
        "title",
        "documentType",
        "issuingOrganization",
        "issueDate",
        "expiryDate",
    ];
    for (const field of allowed) {
        if (Object.prototype.hasOwnProperty.call(req.body, field)) {
            document[field] = req.body[field];
        }
    }

    if (document.verificationStatus === "verified") {
        document.verificationStatus = "pending";
        document.verificationRemarks = "";
        document.verifiedAt = null;
        document.verifiedBy = null;
    }

    await profile.save();

    return res.status(200).json({
        success: true,
        message: "Credential document updated successfully",
        data: serializeTrainerDocument(document),
    });
};

const replaceTrainerDocument = async (req, res) => {
    if (!req.file) {
        return res.status(400).json({
            success: false,
            message: "A replacement credential file is required",
        });
    }

    const extension = req.file.originalname.includes(".")
        ? req.file.originalname.split(".").pop().toLowerCase()
        : "";
    const allowedExtensionsByMime = {
        "application/pdf": ["pdf"],
        "application/msword": ["doc"],
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ["docx"],
        "image/jpeg": ["jpg", "jpeg"],
        "image/png": ["png"],
    };

    if (!allowedExtensionsByMime[req.file.mimetype]?.includes(extension)) {
        return res.status(400).json({
            success: false,
            message: "File extension does not match the uploaded MIME type",
        });
    }

    const profile = await TrainerProfile.findOne({ userId: req.user._id });
    if (!profile) {
        return res.status(404).json({
            success: false,
            message: "Trainer profile not found",
        });
    }

    const document = profile.documents.id(req.params.docId);
    if (!document) {
        return res.status(404).json({
            success: false,
            message: "Credential document not found",
        });
    }

    const previousAsset = {
        publicId: document.publicId,
        resourceType: document.resourceType,
    };

    let compensationTask;
    const newPublicId = generateAuthenticatedPublicId(req.file.originalname);
    try {
        compensationTask = await createCleanupTask({
            publicId: newPublicId,
            resourceType: req.file.mimetype.startsWith("image/")
                ? "image"
                : "raw",
            reason: "upload_compensation",
            trainerId: req.user._id,
            documentId: document._id,
            armed: false,
        });
    } catch (taskError) {
        console.error("Replacement cleanup intent creation failed");
        return res.status(500).json({
            success: false,
            message: "Failed to prepare credential replacement",
        });
    }

    let uploadResult;
    try {
        uploadResult = await uploadAuthenticatedFile(
            req.file.buffer,
            req.file.originalname,
            req.file.mimetype,
            newPublicId
        );
        await markCloudinaryUploaded(compensationTask._id);
        await markProfileSaveInProgress(compensationTask._id);
    } catch (error) {
        await armCleanupTask(compensationTask._id);
        if (isCloudinaryUploadError(error)) {
            console.error(summarizeCloudinaryError(error, "credential-replacement"));
            return res.status(error.statusCode || 502).json({
                success: false,
                message: "Credential replacement upload failed",
            });
        }
        console.error("Credential replacement upload failed");
        return res.status(500).json({
            success: false,
            message: "Failed to upload replacement credential",
        });
    }

    const resourceType = req.file.mimetype.startsWith("image/")
        ? "image"
        : "raw";

    const allowedMetadata = [
        "title",
        "documentType",
        "issuingOrganization",
        "issueDate",
        "expiryDate",
    ];
    for (const field of allowedMetadata) {
        if (Object.prototype.hasOwnProperty.call(req.body, field)) {
            // Applied inside the transaction below.
        }
    }

    const session = await mongoose.startSession();
    let replacementSaved = false;

    try {
        await session.withTransaction(async () => {
            const transactionalProfile = await TrainerProfile.findOne({
                userId: req.user._id,
            }).session(session);
            if (!transactionalProfile) {
                throw new Error("Trainer profile not found");
            }

            const transactionalDocument =
                transactionalProfile.documents.id(req.params.docId);
            if (!transactionalDocument) {
                throw new Error("Credential document not found");
            }

            transactionalDocument.publicId = uploadResult.public_id;
            transactionalDocument.originalName = req.file.originalname;
            transactionalDocument.mimeType = req.file.mimetype;
            transactionalDocument.fileSize = req.file.size;
            transactionalDocument.resourceType = resourceType;
            transactionalDocument.format = extension;
            transactionalDocument.verificationStatus = "pending";
            transactionalDocument.verificationRemarks = "";
            transactionalDocument.verifiedAt = null;
            transactionalDocument.verifiedBy = null;

            for (const field of allowedMetadata) {
                if (Object.prototype.hasOwnProperty.call(req.body, field)) {
                    transactionalDocument[field] = req.body[field];
                }
            }

            let oldTask = await CloudinaryCleanupTask.findOne({
                publicId: previousAsset.publicId,
                active: true,
            }).session(session);

            if (oldTask) {
                oldTask.status = "pending";
                oldTask.active = true;
                oldTask.armed = true;
                oldTask.nextRetryAt = new Date();
                oldTask.trainerId = req.user._id;
                oldTask.documentId = transactionalDocument._id;
                await oldTask.save({ session });
            } else {
                await CloudinaryCleanupTask.create(
                    [{
                        publicId: previousAsset.publicId,
                        resourceType: previousAsset.resourceType,
                        reason: "document_replacement",
                        status: "pending",
                        active: true,
                        armed: true,
                        nextRetryAt: new Date(),
                        trainerId: req.user._id,
                        documentId: transactionalDocument._id,
                    }],
                    { session }
                );
            }

            await CloudinaryCleanupTask.findByIdAndUpdate(
                compensationTask._id,
                {
                    $set: {
                        status: "completed",
                        active: false,
                        armed: false,
                        processingLockedUntil: null,
                        lastError: "",
                    },
                },
                { session }
            );

            await transactionalProfile.save({ session });
            replacementSaved = true;
        });
    } catch (databaseError) {
        replacementSaved = false;
        await armCleanupTask(compensationTask._id);
        try {
            await processOneCleanupTask();
        } catch (cleanupError) {
            console.error(
                `Replacement credential cleanup failed after database persistence failure: publicId=${uploadResult.public_id}`
            );
        }
        console.error("Replacement credential database persistence failed:", databaseError.message);
        return res.status(500).json({
            success: false,
            message: "Failed to persist replacement credential",
        });
    } finally {
        await session.endSession();
    }

    if (!replacementSaved) {
        return res.status(500).json({
            success: false,
            message: "Failed to persist replacement credential",
        });
    }

    const cleanupResult = await processOneCleanupTask().catch((cleanupError) => {
        console.error("Previous credential cleanup dispatch failed");
        return null;
    });

    const updatedDocument = await TrainerProfile.findOne({
        userId: req.user._id,
    }).then((updatedProfile) =>
        updatedProfile ? updatedProfile.documents.id(req.params.docId) : null
    );

    if (cleanupResult?.result === "failed") {
        return res.status(202).json({
            success: true,
            message: "Credential replaced; previous Cloudinary asset requires cleanup retry",
            data: serializeTrainerDocument(updatedDocument),
        });
    }

    return res.status(200).json({
        success: true,
        message: "Credential document replaced successfully",
        data: serializeTrainerDocument(updatedDocument),
    });
};

const getAdminTrainerDocuments = async (req, res) => {
    if (!mongoose.Types.ObjectId.isValid(req.params.trainerId)) {
        return res.status(400).json({
            success: false,
            message: "Invalid trainer ID",
        });
    }
    const profile = await TrainerProfile.findOne({ userId: req.params.trainerId });
    if (!profile) {
        return res.status(404).json({
            success: false,
            message: "Trainer profile not found",
        });
    }
    return res.status(200).json({
        success: true,
        message: "Trainer credential documents fetched successfully",
        data: profile.documents.map(serializeTrainerDocument),
    });
};

const getAdminDocumentUrl = async (req, res) => {
    const profile = await findDocumentProfile(req.params.trainerId, req.params.docId);
    if (!profile) {
        return res.status(404).json({
            success: false,
            message: "Trainer profile not found",
        });
    }

    const document = profile.documents.id(req.params.docId);
    if (!document) {
        return res.status(404).json({
            success: false,
            message: "Credential document not found",
        });
    }

    const url = getAuthenticatedDocumentUrl({
        publicId: document.publicId,
        originalName: document.originalName,
        resourceType: document.resourceType,
    });

    return res.status(200).json({
        success: true,
        message: "Signed credential URL generated successfully",
        data: { url, expiresInSeconds: 300 },
    });
};

const verifyTrainerDocument = async (req, res) => {
    const profile = await findDocumentProfile(req.params.trainerId, req.params.docId);
    if (!profile) {
        return res.status(404).json({
            success: false,
            message: "Trainer profile not found",
        });
    }

    const document = profile.documents.id(req.params.docId);
    if (!document) {
        return res.status(404).json({
            success: false,
            message: "Credential document not found",
        });
    }

    const status = req.body.status;
    if (status === "rejected" && (!req.body.remarks || !req.body.remarks.trim())) {
        return res.status(400).json({
            success: false,
            message: "Remarks are required for rejected documents",
        });
    }

    document.verificationStatus = status;
    document.verificationRemarks =
        status === "rejected" ? req.body.remarks.trim() : "";
    document.verifiedAt = new Date();
    document.verifiedBy = req.user._id;

    await profile.save();

    return res.status(200).json({
        success: true,
        message: "Credential document verification updated",
        data: serializeTrainerDocument(document),
    });
};

module.exports = {
    getTrainerProfile,
    updateTrainerProfile,
    getTraineeProfile,
    updateTraineeProfile,
    uploadProfileImage,
    removeProfileImage,
    addSubresource,
    updateSubresource,
    deleteSubresource,
    uploadTrainerDocument,
    getTrainerDocumentUrl,
    updateTrainerDocument,
    replaceTrainerDocument,
    deleteTrainerDocument,
    getAdminTrainerDocuments,
    getAdminDocumentUrl,
    verifyTrainerDocument,
    serializeTrainerProfile,
    serializeTrainerDocument,
};
