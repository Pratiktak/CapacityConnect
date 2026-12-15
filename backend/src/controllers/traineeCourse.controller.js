const mongoose = require("mongoose");

const Course = require("../models/course.model.js");
const Enrollment = require("../models/enrollment.model.js");
const CourseModule = require("../models/courseModule.model.js");
const CourseTopic = require("../models/courseTopic.model.js");
const LearningResource = require("../models/learningResource.model.js");

// Get all published modules of an enrolled course
const getCourseModules = async (req, res) => {
    try {
        const { courseId } = req.params;

        // Validate course ID
        if (!mongoose.Types.ObjectId.isValid(courseId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid course ID",
            });
        }

        // Check whether the course is published
        const course = await Course.findOne({
            _id: courseId,
            status: "published",
        });

        if (!course) {
            return res.status(404).json({
                success: false,
                message: "Published course not found",
            });
        }

        // Check trainee enrollment
        const enrollment = await Enrollment.findOne({
            course: courseId,
            trainee: req.user._id,
            status: { $in: ["enrolled", "completed"] },
        });

        if (!enrollment) {
            return res.status(403).json({
                success: false,
                message: "You are not enrolled in this course",
            });
        }

        // Fetch published modules
        const modules = await CourseModule.find({
            course: courseId,
            status: "published",
        }).sort({ order: 1 });

        return res.status(200).json({
            success: true,
            message: "Course modules fetched successfully",
            count: modules.length,
            course: {
                id: course._id,
                title: course.title,
            },
            modules,
        });

    } catch (error) {
        console.error("Get course modules error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch course modules",
        });
    }
};

// Get all published topics of an enrolled course module
const getModuleTopics = async (req, res) => {
    try {
        const { courseId, moduleId } = req.params;

        // Validate IDs
        if (
            !mongoose.Types.ObjectId.isValid(courseId) ||
            !mongoose.Types.ObjectId.isValid(moduleId)
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid course or module ID",
            });
        }

        // Check whether the course is published
        const course = await Course.findOne({
            _id: courseId,
            status: "published",
        });

        if (!course) {
            return res.status(404).json({
                success: false,
                message: "Published course not found",
            });
        }

        // Check whether the module belongs to this course and is published
        const courseModule = await CourseModule.findOne({
            _id: moduleId,
            course: courseId,
            status: "published",
        });

        if (!courseModule) {
            return res.status(404).json({
                success: false,
                message: "Published module not found in this course",
            });
        }

        // Check trainee enrollment
        const enrollment = await Enrollment.findOne({
            course: courseId,
            trainee: req.user._id,
            status: { $in: ["enrolled", "completed"] }, 
        });

        if (!enrollment) {
            return res.status(403).json({
                success: false,
                message: "You are not enrolled in this course",
            });
        }

        // Fetch published topics
        const topics = await CourseTopic.find({
            module: moduleId,
            status: "published",
        }).sort({ order: 1 });

        return res.status(200).json({
            success: true,
            message: "Module topics fetched successfully",
            count: topics.length,
            module: {
                id: courseModule._id,
                title: courseModule.title,
            },
            topics,
        });

    } catch (error) {
        console.error("Get module topics error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch module topics",
        });
    }
};

// Get all active learning resources of a published topic
const getTopicResources = async (req, res) => {
    try {
        const { courseId, moduleId, topicId } = req.params;

        // Validate IDs
        if (
            !mongoose.Types.ObjectId.isValid(courseId) ||
            !mongoose.Types.ObjectId.isValid(moduleId) ||
            !mongoose.Types.ObjectId.isValid(topicId)
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid course, module or topic ID",
            });
        }

        // Check published course
        const course = await Course.findOne({
            _id: courseId,
            status: "published",
        });

        if (!course) {
            return res.status(404).json({
                success: false,
                message: "Published course not found",
            });
        }

        // Check published module belonging to the course
        const courseModule = await CourseModule.findOne({
            _id: moduleId,
            course: courseId,
            status: "published",
        });

        if (!courseModule) {
            return res.status(404).json({
                success: false,
                message: "Published module not found",
            });
        }

        // Check published topic belonging to the module
        const topic = await CourseTopic.findOne({
            _id: topicId,
            module: moduleId,
            status: "published",
        });

        if (!topic) {
            return res.status(404).json({
                success: false,
                message: "Published topic not found",
            });
        }

        // Check trainee enrollment
        const enrollment = await Enrollment.findOne({
            course: courseId,
            trainee: req.user._id,
            status: { $in: ["enrolled", "completed"] },
        });

        if (!enrollment) {
            return res.status(403).json({
                success: false,
                message: "You are not enrolled in this course",
            });
        }

        // Fetch active learning resources
        const resources = await LearningResource.find({
            topic: topicId,
            status: "active",
        }).sort({ createdAt: 1 });

        return res.status(200).json({
            success: true,
            message: "Topic learning resources fetched successfully",
            count: resources.length,
            topic: {
                id: topic._id,
                title: topic.title,
            },
            resources,
        });

    } catch (error) {
        console.error("Get topic resources error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch topic learning resources",
        });
    }
};

module.exports = {
    getCourseModules,
    getModuleTopics,
    getTopicResources,
};