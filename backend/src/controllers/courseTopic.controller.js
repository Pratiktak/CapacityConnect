const mongoose = require("mongoose");

const Course = require("../models/course.model.js");
const CourseModule = require("../models/courseModule.model.js");
const CourseTopic = require("../models/courseTopic.model.js");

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

        // Ensure parent module is published
        if (courseModule.status !== "published") {
            return res.status(400).json({
                success: false,
                message: "Publish the module before publishing its topics",
            });
        }

        // Publish topic
        topic.status = "published";
        await topic.save();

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

module.exports = {
    createCourseTopic,
    getModuleTopics,
    publishCourseTopic,
};