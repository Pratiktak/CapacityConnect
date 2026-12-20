const mongoose = require("mongoose");
const Course = require("../models/course.model.js");
const CourseModule = require("../models/courseModule.model.js");
const CourseTopic = require("../models/courseTopic.model.js");
const LearningResource = require("../models/learningResource.model.js");
const {
    uploadFile,
    isCloudinaryUploadError,
} = require("../utils/uploadToCloudinary.js");
const { summarizeCloudinaryError } = require("../utils/cloudinaryErrorSummary.js");
const Progress = require("../models/progress.model.js");
const { createCleanupTask, processOneCleanupTask } =
    require("../services/cloudinaryCleanup.service.js");

// Create a learning resource for a topic
const createLearningResource = async (req, res) => {
    try {
        const { topicId } = req.params;
        const {
            title,
            description,
            resourceType,
            externalUrl,
        } = req.body;

        if (!mongoose.Types.ObjectId.isValid(topicId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid topic ID",
            });
        }

        if (!title || !title.trim() || !resourceType) {
            return res.status(400).json({
                success: false,
                message: "Title and resource type are required",
            });
        }

        const allowedTypes = [
            "pdf",
            "presentation",
            "video",
            "document",
            "link",
        ];

        if (!allowedTypes.includes(resourceType)) {
            return res.status(400).json({
                success: false,
                message: "Invalid resource type",
            });
        }

        if (resourceType === "link") {
            if (!externalUrl) {
                return res.status(400).json({
                    success: false,
                    message: "External URL is required for link resources",
                });
            }

            try {
                const parsedUrl = new URL(externalUrl);

                if (!["http:", "https:"].includes(parsedUrl.protocol)) {
                    throw new Error("Invalid protocol");
                }
            } catch (error) {
                return res.status(400).json({
                    success: false,
                    message: "Please provide a valid HTTP or HTTPS URL",
                });
            }
        }

        if (resourceType !== "link" && !req.file) {
            return res.status(400).json({
                success: false,
                message: "A file is required for this resource type",
            });
        }

        const topic = await CourseTopic.findById(topicId);

        if (!topic) {
            return res.status(404).json({
                success: false,
                message: "Course topic not found",
            });
        }

        if (topic.status !== "published") {
            return res.status(400).json({
                success: false,
                message: "Publish the topic before uploading learning resources",
            });
        }

        const courseModule = await CourseModule.findById(topic.module);

        if (!courseModule) {
            return res.status(404).json({
                success: false,
                message: "Course module not found",
            });
        }

        if (courseModule.status !== "published") {
            return res.status(400).json({
                success: false,
                message: "Publish the module before uploading learning resources",
            });
        }

        const course = await Course.findOne({
            _id: courseModule.course,
            trainer: req.user._id,
        });

        if (!course) {
            return res.status(404).json({
                success: false,
                message: "Topic not found or you are not its trainer",
            });
        }

        if (course.status === "archived") {
            return res.status(409).json({
                success: false,
                message: "Archived courses cannot be modified",
            });
        }
        if (["submitted", "approved"].includes(course.status)) {
            return res.status(409).json({
                success: false,
                message: `Cannot edit a resource while the course is ${course.status}`,
            });
        }

        let fileUrl = "";
        let fileName = "";
        let fileSize = 0;
        let publicId = "";

        if (req.file) {
            const uploadResult = await uploadFile(
                req.file.buffer,
                resourceType,
                req.file.originalname
            );

            fileUrl = uploadResult.secure_url;
            fileName = req.file.originalname;
            fileSize = req.file.size;
            publicId = uploadResult.public_id;
        }

        const resource = await LearningResource.create({
            topic: topicId,
            uploadedBy: req.user._id,
            title: title.trim(),
            description,
            resourceType,
            fileUrl,
            externalUrl: resourceType === "link" ? externalUrl : "",
            fileName,
            fileSize,
            publicId,
        });

        return res.status(201).json({
            success: true,
            message: "Learning resource created successfully",
            data: resource,
        });

    } catch (error) {
        if (isCloudinaryUploadError(error)) {
            console.error(summarizeCloudinaryError(error, "learning-resource-upload"));
            return res.status(error.statusCode || 502).json({
                success: false,
                message: "Learning resource file upload failed",
            });
        }
        console.error("Create learning resource error:", error);

        if (error.name === "ValidationError") {
            return res.status(400).json({
                success: false,
                message: error.message,
            });
        }

        return res.status(500).json({
            success: false,
            message: "Failed to create learning resource",
        });
    }
};

// Get learning resources for a topic
const getTopicResources = async (req, res) => {
    try {
        const { topicId } = req.params;

        if (!mongoose.Types.ObjectId.isValid(topicId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid topic ID",
            });
        }

        const topic = await CourseTopic.findById(topicId);

        if (!topic) {
            return res.status(404).json({
                success: false,
                message: "Course topic not found",
            });
        }

        const courseModule = await CourseModule.findById(topic.module);

        if (!courseModule) {
            return res.status(404).json({
                success: false,
                message: "Course module not found",
            });
        }

        const course = await Course.findOne({
            _id: courseModule.course,
            trainer: req.user._id,
        });

        if (!course) {
            return res.status(404).json({
                success: false,
                message: "Topic not found or you are not its trainer",
            });
        }

        const resources = await LearningResource.find({
            topic: topicId,
            status: "active",
        }).sort({ createdAt: -1 });

        return res.status(200).json({
            success: true,
            message: "Topic resources fetched successfully",
            totalResources: resources.length,
            data: resources,
        });

    } catch (error) {
        console.error("Get topic resources error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch topic resources",
        });
    }
};

// Archive a learning resource
const archiveLearningResource = async (req, res) => {
    try {
        const { resourceId } = req.params;

        if (!mongoose.Types.ObjectId.isValid(resourceId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid resource ID",
            });
        }

        const resource = await LearningResource.findById(resourceId);

        if (!resource) {
            return res.status(404).json({
                success: false,
                message: "Learning resource not found",
            });
        }

        const topic = await CourseTopic.findById(resource.topic);

        if (!topic) {
            return res.status(404).json({
                success: false,
                message: "Course topic not found",
            });
        }

        const courseModule = await CourseModule.findById(topic.module);

        if (!courseModule) {
            return res.status(404).json({
                success: false,
                message: "Course module not found",
            });
        }

        const course = await Course.findOne({
            _id: courseModule.course,
            trainer: req.user._id,
        });

        if (!course) {
            return res.status(404).json({
                success: false,
                message: "Resource not found or you are not its trainer",
            });
        }

        if (resource.status === "archived") {
            return res.status(400).json({
                success: false,
                message: "Resource is already archived",
            });
        }

        resource.status = "archived";
        await resource.save();

        return res.status(200).json({
            success: true,
            message: "Learning resource archived successfully",
            data: resource,
        });

    } catch (error) {
        console.error("Archive learning resource error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to archive learning resource",
        });
    }
};

const findOwnedResourceContext = async (resourceId, trainerId) => {
    const resource = await LearningResource.findById(resourceId);
    if (!resource) {
        return { resource: null, topic: null, courseModule: null, course: null };
    }
    const topic = await CourseTopic.findById(resource.topic);
    if (!topic) {
        return { resource, topic: null, courseModule: null, course: null };
    }
    const courseModule = await CourseModule.findById(topic.module);
    if (!courseModule) {
        return { resource, topic, courseModule: null, course: null };
    }
    const course = await Course.findOne({
        _id: courseModule.course,
        trainer: trainerId,
    });
    return { resource, topic, courseModule, course };
};

const updateTrainerResource = async (req, res) => {
    try {
        const { resource, topic, courseModule, course } =
            await findOwnedResourceContext(req.params.resourceId, req.user._id);
        if (!resource || !topic || !courseModule || !course) {
            return res.status(404).json({
                success: false,
                message: "Learning resource not found or access denied",
            });
        }
        if (course.status === "archived") {
            return res.status(409).json({
                success: false,
                message: "Archived courses cannot be modified",
            });
        }
        if (["submitted", "approved"].includes(course.status)) {
            return res.status(409).json({
                success: false,
                message: `Cannot delete a resource while the course is ${course.status}`,
            });
        }

        if (Object.prototype.hasOwnProperty.call(req.body, "title")) {
            resource.title = req.body.title;
        }
        if (Object.prototype.hasOwnProperty.call(req.body, "description")) {
            resource.description = req.body.description;
        }
        await resource.save();

        return res.status(200).json({
            success: true,
            message: "Learning resource updated successfully",
            data: resource,
        });
    } catch (error) {
        console.error("Update trainer resource error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to update learning resource",
        });
    }
};

const deleteTrainerResource = async (req, res) => {
    try {
        const { resource, topic, courseModule, course } =
            await findOwnedResourceContext(req.params.resourceId, req.user._id);
        if (!resource || !topic || !courseModule || !course) {
            return res.status(404).json({
                success: false,
                message: "Learning resource not found or access denied",
            });
        }
        if (course.status === "archived") {
            return res.status(409).json({
                success: false,
                message: "Archived courses cannot be modified",
            });
        }

        if (topic.status === "published") {
            const progress = await Progress.findOne({
                course: courseModule.course,
                completedTopics: topic._id,
            }).select("_id");
            if (progress) {
                return res.status(409).json({
                    success: false,
                    message: "Resource cannot be deleted because trainees have progress",
                });
            }
        }

        if (resource.publicId) {
            await createCleanupTask({
                publicId: resource.publicId,
                resourceType: resource.resourceType === "video" ? "video" : "raw",
                reason: "resource_deletion",
                trainerId: req.user._id,
                armed: true,
            });
        }

        await resource.deleteOne();

        if (resource.publicId) {
            try {
                await processOneCleanupTask();
            } catch (cleanupError) {
                console.error(
                    "Learning resource Cloudinary cleanup failed after database deletion:",
                    cleanupError.message
                );
                return res.status(202).json({
                    success: true,
                    message: "Resource deleted; Cloudinary cleanup requires retry",
                });
            }
        }

        return res.status(200).json({
            success: true,
            message: "Learning resource deleted successfully",
        });
    } catch (error) {
        console.error("Delete trainer resource error:", error);
        return res.status(503).json({
            success: false,
            message: "Resource deletion could not be completed safely",
        });
    }
};

module.exports = {
    createLearningResource,
    getTopicResources,
    archiveLearningResource,
    updateTrainerResource,
    deleteTrainerResource,
};
