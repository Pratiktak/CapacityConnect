const mongoose = require("mongoose");

const Course = require("../models/course.model.js");
const CourseModule = require("../models/courseModule.model.js");

// Create a module within a course owned by the logged-in trainer
const createCourseModule = async (req, res) => {
    try {
        const { courseId } = req.params;
        const {
            title,
            description,
            order,
            learningObjectives,
        } = req.body;

        if (!mongoose.Types.ObjectId.isValid(courseId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid course ID",
            });
        }

        if (!title || order === undefined) {
            return res.status(400).json({
                success: false,
                message: "Module title and order are required",
            });
        }

        // Confirm the course belongs to the logged-in trainer
        const course = await Course.findOne({
            _id: courseId,
            trainer: req.user._id,
        });

        if (!course) {
            return res.status(404).json({
                success: false,
                message: "Course not found or you are not its trainer",
            });
        }

        const courseModule = await CourseModule.create({
            course: courseId,
            title,
            description,
            order,
            learningObjectives,
        });

        return res.status(201).json({
            success: true,
            message: "Course module created successfully",
            data: courseModule,
        });

    } catch (error) {
        console.error("Create course module error:", error);

        if (error.code === 11000) {
            return res.status(409).json({
                success: false,
                message: "A module with this order already exists in the course",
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
            message: "Failed to create course module",
        });
    }
};

// Get modules for a course owned by the logged-in trainer
const getCourseModules = async (req, res) => {
    try {
        const { courseId } = req.params;

        if (!mongoose.Types.ObjectId.isValid(courseId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid course ID",
            });
        }

        // Confirm the course belongs to the logged-in trainer
        const course = await Course.findOne({
            _id: courseId,
            trainer: req.user._id,
        });

        if (!course) {
            return res.status(404).json({
                success: false,
                message: "Course not found or you are not its trainer",
            });
        }

        const modules = await CourseModule.find({
            course: courseId,
        }).sort({ order: 1 });

        return res.status(200).json({
            success: true,
            message: "Course modules fetched successfully",
            totalModules: modules.length,
            data: modules,
        });

    } catch (error) {
        console.error("Get course modules error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch course modules",
        });
    }
};

// Publish a course module owned by the logged-in trainer
const publishCourseModule = async (req, res) => {
    try {
        const { moduleId } = req.params;

        if (!mongoose.Types.ObjectId.isValid(moduleId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid module ID",
            });
        }

        // Find module
        const courseModule = await CourseModule.findById(moduleId);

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
                message: "You are not authorized to publish this module",
            });
        }

        // Publish module
        courseModule.status = "published";
        await courseModule.save();

        return res.status(200).json({
            success: true,
            message: "Course module published successfully",
            data: courseModule,
        });

    } catch (error) {
        console.error("Publish course module error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to publish course module",
        });
    }
};

module.exports = {
    createCourseModule,
    getCourseModules,
    publishCourseModule,
};
