const mongoose = require("mongoose");

const Course = require("../models/course.model.js");
const CourseModule = require("../models/courseModule.model.js");
const CourseTopic = require("../models/courseTopic.model.js");
const Progress = require("../models/progress.model.js");
const Assessment = require("../models/assessment.model.js");
const AssessmentAttempt = require("../models/assessmentAttempt.model.js");
const LearningResource = require("../models/learningResource.model.js");
const { createCleanupTask, processOneCleanupTask } =
    require("../services/cloudinaryCleanup.service.js");
const Enrollment = require("../models/enrollment.model.js");
const {
    calculateCourseCompletion,
    recalculateCourseCompletionForEnrollments,
} = require("../services/courseCompletion.service.js");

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

        if (course.status === "archived") {
            return res.status(409).json({
                success: false,
                message: "Archived courses cannot be modified",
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

        if (course.status === "archived") {
            return res.status(409).json({
                success: false,
                message: "Archived courses cannot be modified",
            });
        }

        const wasPublished = courseModule.status === "published";
        courseModule.status = "published";
        await courseModule.save();

        if (!wasPublished) {
            await recalculateCourseCompletionForEnrollments(course._id);
        }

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

const findOwnedModuleCourse = async (moduleId, trainerId) => {
    const courseModule = await CourseModule.findById(moduleId);
    if (!courseModule) {
        return { courseModule: null, course: null };
    }
    const course = await Course.findOne({
        _id: courseModule.course,
        trainer: trainerId,
    });
    return { courseModule, course };
};

const moduleHasProgressOrAttempts = async (courseModule) => {
    const topicIds = await CourseTopic.find({ module: courseModule._id }).distinct("_id");
    const progress = await Progress.findOne({
        course: courseModule.course,
        $or: [
            { completedModules: courseModule._id },
            { completedTopics: { $in: topicIds } },
        ],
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

const updateTrainerModule = async (req, res) => {
    try {
        const { courseModule, course } =
            await findOwnedModuleCourse(req.params.moduleId, req.user._id);
        if (!courseModule || !course) {
            return res.status(404).json({
                success: false,
                message: "Course module not found or access denied",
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
                message: `Cannot edit a module while the course is ${course.status}`,
            });
        }

        const allowedFields = course.status === "published"
            ? ["title", "description", "learningObjectives"]
            : ["title", "description", "learningObjectives", "order"];

        for (const field of allowedFields) {
            if (Object.prototype.hasOwnProperty.call(req.body, field)) {
                courseModule[field] = req.body[field];
            }
        }
        await courseModule.save();

        return res.status(200).json({
            success: true,
            message: "Course module updated successfully",
            data: courseModule,
        });
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({
                success: false,
                message: "A module with this order already exists",
            });
        }
        console.error("Update trainer module error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to update course module",
        });
    }
};

const deleteTrainerModule = async (req, res) => {
    try {
        const { courseModule, course } =
            await findOwnedModuleCourse(req.params.moduleId, req.user._id);
        if (!courseModule || !course) {
            return res.status(404).json({
                success: false,
                message: "Course module not found or access denied",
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
                message: `Cannot delete a module while the course is ${course.status}`,
            });
        }
        if (course.status === "published" &&
            await moduleHasProgressOrAttempts(courseModule)) {
            return res.status(409).json({
                success: false,
                message: "Module cannot be deleted because trainees have progress or assessment attempts",
            });
        }

        const topics = await CourseTopic.find({ module: courseModule._id }).select("_id");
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
        await CourseTopic.deleteMany({ module: courseModule._id });
        await Assessment.deleteMany({ module: courseModule._id });
        await courseModule.deleteOne();

        for (const resource of resources) {
            if (resource.publicId) {
                await processOneCleanupTask();
            }
        }

        if (course.status === "published") {
            const enrollments = await Enrollment.find({
                course: courseModule.course,
                status: { $in: ["enrolled", "completed"] },
            }).select("trainee");
            for (const enrollment of enrollments) {
                await calculateCourseCompletion(courseModule.course, enrollment.trainee);
            }
        }
        return res.status(200).json({
            success: true,
            message: "Course module deleted successfully",
        });
    } catch (error) {
        console.error("Delete trainer module error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to delete course module",
        });
    }
};

const reorderTrainerModule = async (req, res) => {
    try {
        const { courseModule, course } =
            await findOwnedModuleCourse(req.params.moduleId, req.user._id);
        if (!courseModule || !course) {
            return res.status(404).json({
                success: false,
                message: "Course module not found or access denied",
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
                message: `Cannot reorder a module while the course is ${course.status}`,
            });
        }
        if (course.status === "published" &&
            await moduleHasProgressOrAttempts(courseModule)) {
            return res.status(409).json({
                success: false,
                message: "Module cannot be reordered because trainees have progress or assessment attempts",
            });
        }

        const requestedOrder = req.body.order;
        const siblings = await CourseModule.find({ course: courseModule.course })
            .sort({ order: 1 });
        if (requestedOrder > siblings.length) {
            return res.status(400).json({
                success: false,
                message: "Requested order exceeds the number of modules",
            });
        }

        const remaining = siblings.filter((item) =>
            item._id.toString() !== courseModule._id.toString()
        );
        remaining.splice(requestedOrder - 1, 0, courseModule);

        await CourseModule.updateMany(
            { course: courseModule.course },
            { $inc: { order: siblings.length + 100 } }
        );
        for (let index = 0; index < remaining.length; index += 1) {
            remaining[index].order = index + 1;
            await remaining[index].save();
        }

        return res.status(200).json({
            success: true,
            message: "Course module reordered successfully",
            data: remaining,
        });
    } catch (error) {
        console.error("Reorder trainer module error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to reorder course module",
        });
    }
};

const unpublishTrainerModule = async (req, res) => {
    try {
        const { courseModule, course } =
            await findOwnedModuleCourse(req.params.moduleId, req.user._id);
        if (!courseModule || !course) {
            return res.status(404).json({
                success: false,
                message: "Course module not found or access denied",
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
                message: `Cannot unpublish a module while the course is ${course.status}`,
            });
        }
        if (course.status === "published" &&
            await moduleHasProgressOrAttempts(courseModule)) {
            return res.status(409).json({
                success: false,
                message: "Module cannot be unpublished because trainees have progress or assessment attempts",
            });
        }

        courseModule.status = "draft";
        await courseModule.save();
        if (course.status === "published") {
            const enrollments = await Enrollment.find({
                course: courseModule.course,
                status: { $in: ["enrolled", "completed"] },
            }).select("trainee");
            for (const enrollment of enrollments) {
                await calculateCourseCompletion(courseModule.course, enrollment.trainee);
            }
        }
        return res.status(200).json({
            success: true,
            message: "Course module unpublished successfully",
            data: courseModule,
        });
    } catch (error) {
        console.error("Unpublish trainer module error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to unpublish course module",
        });
    }
};

module.exports = {
    createCourseModule,
    getCourseModules,
    publishCourseModule,
    updateTrainerModule,
    deleteTrainerModule,
    reorderTrainerModule,
    unpublishTrainerModule,
};
