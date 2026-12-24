const mongoose = require("mongoose");
const { calculateCourseCompletion } = require("../services/courseCompletion.service.js");

const Progress = require("../models/progress.model.js");
const Enrollment = require("../models/enrollment.model.js");
const Course = require("../models/course.model.js");
const CourseModule = require("../models/courseModule.model.js");
const CourseTopic = require("../models/courseTopic.model.js");
const AssessmentAttempt = require("../models/assessmentAttempt.model.js");

// Get progress of a specific course for the logged-in trainee
const getCourseProgress = async (req, res) => {
    try {
        const { courseId } = req.params;

        // Validate course ID
        if (!mongoose.Types.ObjectId.isValid(courseId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid course ID",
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
        }).select("_id title order");

        const moduleIds = modules.map((item) => item._id);

        // Fetch published topics of those modules
        const topics = await CourseTopic.find({
            module: { $in: moduleIds },
            status: "published",
        }).select("_id module title order");

        // Fetch trainee progress
        const progress = await Progress.findOne({
            course: courseId,
            trainee: req.user._id,
        });

        // Keep only completed topics that are currently published
        const completedTopicIds = progress
            ? progress.completedTopics
                .map((id) => id.toString())
                .filter((id) =>
                    topics.some((topic) => topic._id.toString() === id)
                )
            : [];

        const completedTopics = completedTopicIds.length;
        const totalTopics = topics.length;
        const pendingTopics = totalTopics - completedTopics;

        // Fetch assessment attempts for this trainee
        const assessmentAttempts = await AssessmentAttempt.find({
            trainee: req.user._id,
        })
            .select("assessment score totalMarks isPassed status submittedAt")
            .populate("assessment", "title course")
            .sort({ createdAt: -1 });

        // Keep only attempts belonging to this course
        const courseAssessmentAttempts = assessmentAttempts.filter(
            (attempt) =>
                attempt.assessment &&
                attempt.assessment.course.toString() === courseId
        );

        const completionPercentage = totalTopics > 0
            ? Math.round((completedTopics / totalTopics) * 100)
            : 0;

        return res.status(200).json({
            success: true,
            message: "Course progress fetched successfully",
            data: {
                course: courseId,
                totalModules: modules.length,
                totalTopics,
                completedTopics,
                pendingTopics,
                completionPercentage,
                lastAccessedAt: progress?.lastAccessedAt || null,
                assessmentResults: courseAssessmentAttempts,
            },
        });

    } catch (error) {
        console.error("Get course progress error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch course progress",
        });
    }
};

// Mark a topic as completed by the logged-in trainee
const markTopicCompleted = async (req, res) => {
    try {
        const { topicId } = req.params;

        // Validate topic ID
        if (!mongoose.Types.ObjectId.isValid(topicId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid topic ID",
            });
        }

        // Find published topic and its module
        const topic = await CourseTopic.findOne({
            _id: topicId,
            status: "published",
        }).populate("module");

        if (!topic || !topic.module || topic.module.status !== "published") {
            return res.status(404).json({
                success: false,
                message: "Published topic not found",
            });
        }

        // Check trainee enrollment
        const enrollment = await Enrollment.findOne({
            course: topic.module.course,
            trainee: req.user._id,
            status: { $in: ["enrolled", "completed"] },
        });

        if (!enrollment) {
            return res.status(403).json({
                success: false,
                message: "You are not enrolled in this course",
            });
        }

        // Add topic to completed topics without creating duplicates
        let progress;
        try {
            progress = await Progress.findOneAndUpdate(
                {
                    course: topic.module.course,
                    trainee: req.user._id,
                },
                {
                    $addToSet: {
                        completedTopics: topic._id,
                    },
                    $set: {
                        lastAccessedAt: new Date(),
                    },
                },
                {
                    returnDocument: "after",
                    upsert: true,
                    setDefaultsOnInsert: true,
                }
            );
        } catch (error) {
            if (error.code !== 11000) throw error;
            progress = await Progress.findOneAndUpdate(
                {
                    course: topic.module.course,
                    trainee: req.user._id,
                },
                {
                    $addToSet: {
                        completedTopics: topic._id,
                    },
                    $set: {
                        lastAccessedAt: new Date(),
                    },
                },
                { returnDocument: "after" }
            );
        }

        const completion = await calculateCourseCompletion(
            topic.module.course,
            req.user._id
        );

        return res.status(200).json({
            success: true,
            message: "Topic marked as completed successfully",
            data: {
                topicId: topic._id,
                courseId: topic.module.course,
                completedTopics: progress.completedTopics.length,
                lastAccessedAt: progress.lastAccessedAt,
                isComplete: completion.isComplete,
            },
        });

    } catch (error) {
        console.error("Mark topic completed error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to mark topic as completed",
        });
    }
};

// Get progress of all courses for the logged-in trainee
const getMyAllCourseProgress = async (req, res) => {
    try {
        // Fetch all active and completed enrollments
        const enrollments = await Enrollment.find({
            trainee: req.user._id,
            status: { $in: ["enrolled", "completed"] },
        }).populate("course", "title description");

        const courseProgress = await Promise.all(
            enrollments.map(async (enrollment) => {
                const courseId = enrollment.course._id;

                const progress = await Progress.findOne({
                    course: courseId,
                    trainee: req.user._id,
                });

                return {
                    course: enrollment.course,
                    completionPercentage: progress?.completionPercentage || 0,
                    lastAccessedAt: progress?.lastAccessedAt || null,
                    completedAt: progress?.completedAt || null,
                    enrollmentStatus: enrollment.status,
                };
            })
        );

        return res.status(200).json({
            success: true,
            message: "All course progress fetched successfully",
            count: courseProgress.length,
            data: courseProgress,
        });

    } catch (error) {
        console.error("Get all course progress error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch all course progress",
        });
    }
};

module.exports = {
    getCourseProgress,
    markTopicCompleted,
    getMyAllCourseProgress,
};
