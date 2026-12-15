const mongoose = require("mongoose");

const Course = require("../models/course.model.js");
const TrainingRequirement = require("../models/traningRequirement.model.js");

// Create a course for an assigned training requirement
const createCourse = async (req, res) => {
    try {
        const { requirementId } = req.params;

        const {
            title,
            description,
            learningObjectives,
            prerequisites,
            duration,
            level,
            startDate,
            endDate,
        } = req.body;

        // Validate requirement ID
        if (!mongoose.Types.ObjectId.isValid(requirementId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid training requirement ID",
            });
        }

        // Check required fields
        if (!title || !description) {
            return res.status(400).json({
                success: false,
                message: "Course title and description are required",
            });
        }

        // Find the training requirement assigned to this trainer
        const requirement = await TrainingRequirement.findOne({
            _id: requirementId,
            assignedTrainer: req.user._id,
            status: "assigned",
        });

        if (!requirement) {
            return res.status(404).json({
                success: false,
                message: "Assigned training requirement not found",
            });
        }

        // Prevent duplicate course creation
        const existingCourse = await Course.findOne({
            trainingRequirement: requirementId,
        });

        if (existingCourse) {
            return res.status(409).json({
                success: false,
                message: "A course already exists for this training requirement",
            });
        }

        // Create course
        const course = await Course.create({
            title,
            description,
            trainingRequirement: requirementId,
            trainer: req.user._id,
            createdBy: req.user._id,
            learningObjectives,
            prerequisites,
            duration,
            level,
            startDate,
            endDate,
        });

        return res.status(201).json({
            success: true,
            message: "Course created successfully",
            data: course,
        });

    } catch (error) {
        console.error("Create course error:", error);

        if (error.name === "ValidationError") {
            return res.status(400).json({
                success: false,
                message: error.message,
            });
        }

        return res.status(500).json({
            success: false,
            message: "Failed to create course",
        });
    }
};

// Get all courses created by the logged-in trainer
const getMyCourses = async (req, res) => {
    try {
        const courses = await Course.find({
            trainer: req.user._id,
        })
            .populate(
                "trainingRequirement",
                "title department status"
            )
            .sort({ updatedAt: -1 });

        return res.status(200).json({
            success: true,
            message: "Trainer courses fetched successfully",
            totalCourses: courses.length,
            data: courses,
        });

    } catch (error) {
        console.error("Get trainer courses error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch trainer courses",
        });
    }
};

// Submit a course for admin approval
const submitCourse = async (req, res) => {
    try {
        const { courseId } = req.params;

        // Validate course ID
        if (!mongoose.Types.ObjectId.isValid(courseId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid course ID",
            });
        }

        // Find course belonging to the logged-in trainer
        const course = await Course.findOne({
            _id: courseId,
            trainer: req.user._id,
        });

        if (!course) {
            return res.status(404).json({
                success: false,
                message: "Course not found or access denied",
            });
        }

        // Allow submission only for draft or rejected courses
        if (!["draft", "rejected"].includes(course.status)) {
            return res.status(400).json({
                success: false,
                message: `Cannot submit a course with status: ${course.status}`,
            });
        }

        // Update course status
        course.status = "submitted";
        course.rejectionReason = "";

        await course.save();

        return res.status(200).json({
            success: true,
            message: "Course submitted successfully for admin approval",
            data: course,
        });

    } catch (error) {
        console.error("Submit course error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to submit course",
        });
    }
};

// Get all published courses for trainees
const getPublishedCourses = async (req, res) => {
    try {
        const search = typeof req.query.search === "string"
            ? req.query.search.trim()
            : "";
        const page = Number.isInteger(req.query.page) ? req.query.page : 1;
        const limit = Number.isInteger(req.query.limit) ? req.query.limit : 10;
        const skip = (page - 1) * limit;

        const filter = {
            status: "published",
        };

        if (search) {
            const escapedSearch = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
            const searchRegex = new RegExp(escapedSearch, "i");
            filter.$or = [
                { title: searchRegex },
                { description: searchRegex },
            ];
        }

        const [courses, totalCourses] = await Promise.all([
            Course.find(filter)
            .populate("trainer", "fullName")
            .populate("trainingRequirement", "title department")
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit),
            Course.countDocuments(filter),
        ]);

        return res.status(200).json({
            success: true,
            message: "Published courses fetched successfully",
            totalCourses,
            page,
            limit,
            totalPages: Math.ceil(totalCourses / limit),
            data: courses,
        });

    } catch (error) {
        console.error("Get published courses error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch published courses",
        });
    }
};

// Get details of a single published course
const getPublishedCourseById = async (req, res) => {
    try {
        const { courseId } = req.params;

        if (!mongoose.Types.ObjectId.isValid(courseId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid course ID",
            });
        }

        const course = await Course.findOne({
            _id: courseId,
            status: "published",
        })
            .populate("trainer", "fullName")
            .populate("trainingRequirement", "title");

        if (!course) {
            return res.status(404).json({
                success: false,
                message: "Published course not found",
            });
        }

        return res.status(200).json({
            success: true,
            message: "Course details fetched successfully",
            data: course,
        });

    } catch (error) {
        console.error("Get published course details error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch course details",
        });
    }
};

module.exports = {
    createCourse,
    getMyCourses,
    submitCourse,
    getPublishedCourses,
    getPublishedCourseById
};
