const mongoose = require("mongoose");

const Course = require("../models/course.model.js");
const CourseModule = require("../models/courseModule.model.js");
const CourseTopic = require("../models/courseTopic.model.js");
const Progress = require("../models/progress.model.js");
const Assessment = require("../models/assessment.model.js");
const AssessmentAttempt = require("../models/assessmentAttempt.model.js");
const Enrollment = require("../models/enrollment.model.js");
const {
    calculateCourseCompletion,
    recalculateCourseCompletionForEnrollments,
} = require("../services/courseCompletion.service.js");
const LearningResource = require("../models/learningResource.model.js");
const { createCleanupTask, processOneCleanupTask } =
    require("../services/cloudinaryCleanup.service.js");

// Create a topic inside a module belonging to the logged-in trainer
const createCourseTopic = async (req, res) => {
    try {
        const { moduleId } = req.params;
        const {
            title,
            description,
            order,
            learningObjectives,
            estimatedDuration,
        } = req.body;

        if (!mongoose.Types.ObjectId.isValid(moduleId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid module ID",
            });
        }

        if (!title || order === undefined) {
            return res.status(400).json({
                success: false,
                message: "Topic title and order are required",
            });
        }

        // Find the module
        const courseModule = await CourseModule.findById(moduleId);

        if (!courseModule) {
            return res.status(404).json({
                success: false,
                message: "Course module not found",
            });
        }

        // Verify that the module's course belongs to this trainer
        const course = await Course.findOne({
            _id: courseModule.course,
            trainer: req.user._id,
        });

        if (!course) {
            return res.status(404).json({
                success: false,
                message: "Module not found or you are not its trainer",
            });
        }

        if (course.status === "archived") {
            return res.status(409).json({
                success: false,
                message: "Archived courses cannot be modified",
            });
        }

        const topic = await CourseTopic.create({
            module: moduleId,
            title,
            description,
            order,
            learningObjectives,
            estimatedDuration,
        });

        return res.status(201).json({
            success: true,
            message: "Course topic created successfully",
            data: topic,
        });

    } catch (error) {
        console.error("Create course topic error:", error);

        if (error.code === 11000) {
            return res.status(409).json({
                success: false,
                message: "A topic with this order already exists in the module",
            });
        }

        if (error.name === "ValidationError") {
            return res.status(400).json({
                success: false,
                message: error.message,
            });
        }

        return res.status(500).json({
            success: false,
            message: "Failed to create course topic",
        });
    }
};

// Get topics for a module belonging to the logged-in trainer
const getModuleTopics = async (req, res) => {
    try {
        const { moduleId } = req.params;

        if (!mongoose.Types.ObjectId.isValid(moduleId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid module ID",
            });
        }

        const courseModule = await CourseModule.findById(moduleId);

        if (!courseModule) {
            return res.status(404).json({
                success: false,
                message: "Course module not found",
            });
        }

        // Verify that the module's course belongs to this trainer
        const course = await Course.findOne({
            _id: courseModule.course,
            trainer: req.user._id,
        });

        if (!course) {
            return res.status(404).json({
                success: false,
                message: "Module not found or you are not its trainer",
            });
        }

        const topics = await CourseTopic.find({
            module: moduleId,
        }).sort({ order: 1 });

        return res.status(200).json({
            success: true,
            message: "Module topics fetched successfully",
            totalTopics: topics.length,
            data: topics,
        });

    } catch (error) {
        console.error("Get module topics error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch module topics",
        });
    }
};

// Publish a course topic owned by the logged-in trainer
const publishCourseTopic = async (req, res) => {
    try {
        const { topicId } = req.params;

        // Validate topic ID
        if (!mongoose.Types.ObjectId.isValid(topicId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid topic ID",
            });
        }

        // Find topic
        const topic = await CourseTopic.findById(topicId);

        if (!topic) {
            return res.status(404).json({
                success: false,
                message: "Course topic not found",
            });
        }

        // Find the module containing this topic
        const courseModule = await CourseModule.findById(topic.module);

        if (!courseModule) {
            return res.status(404).json({
                success: false,
                message: "Course module not found",
            });
        }

        // Verify course ownership
        const course = await Course.findOne({
            _id: courseModule.course,
            trainer: req.user._id,
        });

        if (!course) {
            return res.status(403).json({
                success: false,
                message: "You are not authorized to publish this topic",
            });
        }

        if (course.status === "archived") {
            return res.status(409).json({
                success: false,
                message: "Archived courses cannot be modified",
            });
        }

        // Ensure parent module is published
        if (courseModule.status !== "published") {
            return res.status(400).json({
                success: false,
                message: "Publish the module before publishing its topics",
            });
        }

        // Publish topic
        const wasPublished = topic.status === "published";
        topic.status = "published";
        await topic.save();

        if (!wasPublished) {
            await recalculateCourseCompletionForEnrollments(course._id);
        }

        return res.status(200).json({
            success: true,
            message: "Course topic published successfully",
            data: topic,
        });

    } catch (error) {
        console.error("Publish course topic error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to publish course topic",
        });
    }
};

const findOwnedTopicCourse = async (topicId, trainerId) => {
    const topic = await CourseTopic.findById(topicId);
    if (!topic) {
        return { topic: null, courseModule: null, course: null };
    }
    const courseModule = await CourseModule.findById(topic.module);
    if (!courseModule) {
        return { topic, courseModule: null, course: null };
    }
    const course = await Course.findOne({
        _id: courseModule.course,
        trainer: trainerId,
    });
    return { topic, courseModule, course };
};

const topicHasProgressOrAttempts = async (topic, courseModule) => {
    const progress = await Progress.findOne({
        course: courseModule.course,
        completedTopics: topic._id,
    }).select("_id");
    if (progress) {
        return true;
    }

    const assessmentIds = await Assessment.find({
        course: courseModule.course,
        module: courseModule._id,
    }).distinct("_id");
    return AssessmentAttempt.exists({
        assessment: { $in: assessmentIds },
    });
};

const recalculatePublishedTopicChanges = async (courseId) => {
    return recalculateCourseCompletionForEnrollments(courseId);
};

const updateTrainerTopic = async (req, res) => {
    try {
        const { topic, courseModule, course } =
            await findOwnedTopicCourse(req.params.topicId, req.user._id);
        if (!topic || !courseModule || !course) {
            return res.status(404).json({
                success: false,
                message: "Course topic not found or access denied",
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
                message: `Cannot edit a topic while the course is ${course.status}`,
            });
        }

        const allowedFields = course.status === "published"
            ? ["title", "description", "learningObjectives"]
            : ["title", "description", "learningObjectives", "estimatedDuration", "order"];

        for (const field of allowedFields) {
            if (Object.prototype.hasOwnProperty.call(req.body, field)) {
                topic[field] = req.body[field];
            }
        }
        await topic.save();
        if (course.status === "published") {
            await recalculatePublishedTopicChanges(courseModule.course);
        }

        return res.status(200).json({
            success: true,
            message: "Course topic updated successfully",
            data: topic,
        });
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({
                success: false,
                message: "A topic with this order already exists",
            });
        }
        console.error("Update trainer topic error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to update course topic",
        });
    }
};

const deleteTrainerTopic = async (req, res) => {
    try {
        const { topic, courseModule, course } =
            await findOwnedTopicCourse(req.params.topicId, req.user._id);
        if (!topic || !courseModule || !course) {
            return res.status(404).json({
                success: false,
                message: "Course topic not found or access denied",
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
                message: `Cannot delete a topic while the course is ${course.status}`,
            });
        }
        if (course.status === "published" &&
            await topicHasProgressOrAttempts(topic, courseModule)) {
            return res.status(409).json({
                success: false,
                message: "Topic cannot be deleted because trainees have progress or assessment attempts",
            });
        }

        const resources = await LearningResource.find({ topic: topic._id })
            .select("publicId resourceType");
        for (const resource of resources) {
            if (resource.publicId) {
                await createCleanupTask({
                    publicId: resource.publicId,
                    resourceType: resource.resourceType === "video" ? "video" : "raw",
                    reason: "resource_deletion",
                    trainerId: req.user._id,
                    armed: true,
                });
            }
        }
        await LearningResource.deleteMany({ topic: topic._id });
        await topic.deleteOne();
        for (const resource of resources) {
            if (resource.publicId) {
                await processOneCleanupTask();
            }
        }
        if (course.status === "published") {
            await recalculatePublishedTopicChanges(courseModule.course);
        }
        return res.status(200).json({
            success: true,
            message: "Course topic deleted successfully",
        });
    } catch (error) {
        console.error("Delete trainer topic error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to delete course topic",
        });
    }
};

const reorderTrainerTopic = async (req, res) => {
    try {
        const { topic, courseModule, course } =
            await findOwnedTopicCourse(req.params.topicId, req.user._id);
        if (!topic || !courseModule || !course) {
            return res.status(404).json({
                success: false,
                message: "Course topic not found or access denied",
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
                message: `Cannot reorder a topic while the course is ${course.status}`,
            });
        }
        if (course.status === "published" &&
            await topicHasProgressOrAttempts(topic, courseModule)) {
            return res.status(409).json({
                success: false,
                message: "Topic cannot be reordered because trainees have progress or assessment attempts",
            });
        }

        const requestedOrder = req.body.order;
        const siblings = await CourseTopic.find({ module: topic.module })
            .sort({ order: 1 });
        if (requestedOrder > siblings.length) {
            return res.status(400).json({
                success: false,
                message: "Requested order exceeds the number of topics",
            });
        }

        const remaining = siblings.filter((item) =>
            item._id.toString() !== topic._id.toString()
        );
        remaining.splice(requestedOrder - 1, 0, topic);

        await CourseTopic.updateMany(
            { module: topic.module },
            { $inc: { order: siblings.length + 100 } }
        );
        for (let index = 0; index < remaining.length; index += 1) {
            remaining[index].order = index + 1;
            await remaining[index].save();
        }

        return res.status(200).json({
            success: true,
            message: "Course topic reordered successfully",
            data: remaining,
        });
    } catch (error) {
        console.error("Reorder trainer topic error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to reorder course topic",
        });
    }
};

const unpublishTrainerTopic = async (req, res) => {
    try {
        const { topic, courseModule, course } =
            await findOwnedTopicCourse(req.params.topicId, req.user._id);
        if (!topic || !courseModule || !course) {
            return res.status(404).json({
                success: false,
                message: "Course topic not found or access denied",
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
                message: `Cannot unpublish a topic while the course is ${course.status}`,
            });
        }
        if (course.status === "published" &&
            await topicHasProgressOrAttempts(topic, courseModule)) {
            return res.status(409).json({
                success: false,
                message: "Topic cannot be unpublished because trainees have progress or assessment attempts",
            });
        }

        topic.status = "draft";
        await topic.save();
        await recalculatePublishedTopicChanges(courseModule.course);
        return res.status(200).json({
            success: true,
            message: "Course topic unpublished successfully",
            data: topic,
        });
    } catch (error) {
        console.error("Unpublish trainer topic error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to unpublish course topic",
        });
    }
};

module.exports = {
    createCourseTopic,
    getModuleTopics,
    publishCourseTopic,
    updateTrainerTopic,
    deleteTrainerTopic,
    reorderTrainerTopic,
    unpublishTrainerTopic,
};
