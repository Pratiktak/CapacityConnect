const mongoose = require("mongoose");

const Course = require("../models/course.model.js");
const TrainingRequirement = require("../models/traningRequirement.model.js");
const Enrollment = require("../models/enrollment.model.js");
const Progress = require("../models/progress.model.js");
const AssessmentAttempt = require("../models/assessmentAttempt.model.js");
const Certificate = require("../models/certificate.model.js");
const { notifyAdmins } = require("../services/notification.service.js");
const CourseModule = require("../models/courseModule.model.js");
const CourseTopic = require("../models/courseTopic.model.js");
const Assessment = require("../models/assessment.model.js");
const LearningResource = require("../models/learningResource.model.js");
const { createCleanupTask, processOneCleanupTask } =
    require("../services/cloudinaryCleanup.service.js");
const { parsePagination } = require("./masterData.controller.js");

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

        const publishedModuleIds = await CourseModule.find({
            course: course._id,
            status: "published",
        }).distinct("_id");
        const publishedTopicExists = publishedModuleIds.length > 0 &&
            await CourseTopic.exists({
                module: { $in: publishedModuleIds },
                status: "published",
            });
        if (!publishedTopicExists) {
            return res.status(400).json({
                success: false,
                message: "A course must have at least one published module containing a published topic before submission",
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

        await notifyAdmins({
            title: "Course submitted for review",
            message: `${course.title} was submitted by a trainer for admin approval.`,
            type: "course_update",
            relatedId: course._id,
            event: "course-submitted",
        });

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
        const level = typeof req.query.level === "string"
            ? req.query.level.trim()
            : "";
        // Reuse the Express 5-safe pagination parser while preserving this
        // route's existing default limit of 10.
        const pagination = parsePagination({
            ...req.query,
            limit: req.query.limit === undefined ? "10" : req.query.limit,
        });
        const page = pagination.page;
        const limit = pagination.limit;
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

        if (level) {
            filter.level = level;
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

// Update a course owned by the logged-in trainer
const updateTrainerCourse = async (req, res) => {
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
            trainer: req.user._id,
        });

        if (!course) {
            return res.status(404).json({
                success: false,
                message: "Course not found or access denied",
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
                message: `Cannot edit a course with status: ${course.status}`,
            });
        }

        const protectedFields = [
            "trainer",
            "trainingRequirement",
            "createdBy",
            "status",
            "rejectionReason",
        ];
        const protectedField = protectedFields.find((field) =>
            Object.prototype.hasOwnProperty.call(req.body, field)
        );
        if (protectedField) {
            return res.status(400).json({
                success: false,
                message: `${protectedField} cannot be changed`,
            });
        }

        const allowedFields = course.status === "published"
            ? ["title", "description", "learningObjectives"]
            : ["title", "description", "learningObjectives", "prerequisites", "duration", "level", "startDate", "endDate"];

        const nextStartDate = Object.prototype.hasOwnProperty.call(req.body, "startDate")
            ? req.body.startDate
            : course.startDate;
        const nextEndDate = Object.prototype.hasOwnProperty.call(req.body, "endDate")
            ? req.body.endDate
            : course.endDate;
        if (nextStartDate && nextEndDate && new Date(nextEndDate).getTime() <= new Date(nextStartDate).getTime()) {
            return res.status(400).json({
                success: false,
                message: "End date must be later than start date",
            });
        }

        for (const field of allowedFields) {
            if (Object.prototype.hasOwnProperty.call(req.body, field)) {
                course[field] = req.body[field];
            }
        }

        await course.save();

        return res.status(200).json({
            success: true,
            message: "Course updated successfully",
            data: course,
        });
    } catch (error) {
        console.error("Update trainer course error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to update course",
        });
    }
};

// Hard-delete a course only when it has no learner or certificate dependencies
const deleteTrainerCourse = async (req, res) => {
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
            trainer: req.user._id,
        });

        if (!course) {
            return res.status(404).json({
                success: false,
                message: "Course not found or access denied",
            });
        }

        if (course.status === "archived") {
            return res.status(409).json({
                success: false,
                message: "Archived courses cannot be modified",
            });
        }

        if (!["draft", "rejected"].includes(course.status)) {
            return res.status(409).json({
                success: false,
                message: `Cannot delete a course with status: ${course.status}`,
            });
        }

        const assessmentIds = await Assessment.find({ course: courseId }).distinct("_id");
        const [enrollmentCount, progressCount, attemptCount, certificateCount] =
            await Promise.all([
                Enrollment.countDocuments({ course: courseId }),
                Progress.countDocuments({ course: courseId }),
                AssessmentAttempt.countDocuments({ assessment: { $in: assessmentIds } }),
                Certificate.countDocuments({ course: courseId }),
            ]);

        if (enrollmentCount > 0 || progressCount > 0 ||
            attemptCount > 0 || certificateCount > 0) {
            return res.status(409).json({
                success: false,
                message: "Course has learner progress or certificates and cannot be deleted",
            });
        }

        const modules = await CourseModule.find({ course: courseId }).select("_id");
        const moduleIds = modules.map((module) => module._id);
        const topics = await CourseTopic.find({ module: { $in: moduleIds } }).select("_id");
        const topicIds = topics.map((topic) => topic._id);
        const resources = await LearningResource.find({ topic: { $in: topicIds } })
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

        await LearningResource.deleteMany({ topic: { $in: topicIds } });
        await CourseTopic.deleteMany({ module: { $in: moduleIds } });
        await CourseModule.deleteMany({ course: courseId });
        await Assessment.deleteMany({ course: courseId });
        await course.deleteOne();

        for (const resource of resources) {
            if (resource.publicId) {
                await processOneCleanupTask();
            }
        }

        return res.status(200).json({
            success: true,
            message: "Course deleted successfully",
        });
    } catch (error) {
        console.error("Delete trainer course error:", error);
        return res.status(503).json({
            success: false,
            message: "Course deletion could not be completed safely",
        });
    }
};

module.exports = {
    createCourse,
    getMyCourses,
    submitCourse,
    updateTrainerCourse,
    deleteTrainerCourse,
    getPublishedCourses,
    getPublishedCourseById
};
