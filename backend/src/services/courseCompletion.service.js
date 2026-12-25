const Assessment = require("../models/assessment.model.js");
const AssessmentAttempt = require("../models/assessmentAttempt.model.js");
const CourseModule = require("../models/courseModule.model.js");
const CourseTopic = require("../models/courseTopic.model.js");
const Enrollment = require("../models/enrollment.model.js");
const Progress = require("../models/progress.model.js");
const { canTransitionEnrollment } = require("../utils/enrollmentTransitions.js");

const MAX_COMPLETION_RETRIES = 3;

const calculateCourseCompletionOnce = async (courseId, traineeId) => {
    const publishedModules = await CourseModule.find({
        course: courseId,
        status: "published",
    }).select("_id");

    let progress = await Progress.findOne({
        course: courseId,
        trainee: traineeId,
    });

    // Materialize the unique progress record before calculating so a
    // concurrent topic update cannot race an upsert and create a stale
    // aggregate snapshot.
    if (!progress) {
        try {
            await Progress.create({ course: courseId, trainee: traineeId });
        } catch (error) {
            if (error.code !== 11000) throw error;
        }
        return { retry: true };
    }

    const publishedTopics = publishedModules.length > 0
        ? await CourseTopic.find({
            module: { $in: publishedModules.map((module) => module._id) },
            status: "published",
        }).select("_id module")
        : [];

    const completedTopicIds = new Set(
        (progress?.completedTopics || []).map((topicId) => topicId.toString())
    );
    const completedPublishedTopics = publishedTopics.filter((topic) =>
        completedTopicIds.has(topic._id.toString())
    ).length;

    const topicPercentage = publishedTopics.length > 0
        ? Math.round((completedPublishedTopics / publishedTopics.length) * 100)
        : 0;

    const requiredAssessments = await Assessment.find({
        course: courseId,
        status: "published",
        isRequired: true,
    }).select("_id dueDate");

    let requiredAssessmentPassed = true;
    const assessmentResults = [];

    for (const assessment of requiredAssessments) {
        const validAttempts = await AssessmentAttempt.find({
            assessment: assessment._id,
            trainee: traineeId,
            status: { $in: ["submitted", "evaluated"] },
            isPassed: { $exists: true },
        }).sort({ score: -1 });

        const bestAttempt = validAttempts.find((attempt) => {
            if (!attempt.isPassed || attempt.status === "expired") {
                return false;
            }
            if (assessment.dueDate && attempt.submittedAt &&
                attempt.submittedAt.getTime() > assessment.dueDate.getTime()) {
                return false;
            }
            return true;
        });

        const passed = Boolean(bestAttempt?.isPassed);
        assessmentResults.push({
            assessmentId: assessment._id,
            passed,
            bestScore: bestAttempt?.score ?? null,
            bestPercentage: bestAttempt?.percentage ?? null,
        });

        if (!passed) {
            requiredAssessmentPassed = false;
        }
    }

    const isComplete =
        publishedTopics.length > 0 &&
        completedPublishedTopics === publishedTopics.length &&
        requiredAssessmentPassed;

    const completedModules = publishedModules.filter((module) => {
        const moduleTopics = publishedTopics.filter(
            (topic) => topic.module?.toString() === module._id.toString()
        );
        return moduleTopics.length > 0 &&
            moduleTopics.every((topic) =>
                completedTopicIds.has(topic._id.toString())
            );
    }).map((module) => module._id);

    const enrollment = await Enrollment.findOne({
        course: courseId,
        trainee: traineeId,
    });

    const historicalCompletedAt = enrollment?.status === "completed"
        ? progress?.completedAt || null
        : null;

    const updatedProgress = await Progress.findOneAndUpdate(
        {
            course: courseId,
            trainee: traineeId,
            updatedAt: progress.updatedAt,
        },
        {
            $set: {
                completedModules,
                topicCompletionPercentage: topicPercentage,
                completionPercentage: isComplete ? 100 : 0,
                completedAt: isComplete
                    ? (progress?.completedAt || new Date())
                    : historicalCompletedAt,
            },
        },
        {
            returnDocument: "after",
        }
    );

    if (!updatedProgress) {
        return { retry: true };
    }

    if (enrollment) {
        const nextStatus = isComplete && enrollment.status !== "completed"
            ? "completed"
            : !isComplete && enrollment.status === "completed"
                ? "enrolled"
                : enrollment.status;

        if (nextStatus !== enrollment.status) {
            if (!canTransitionEnrollment(enrollment.status, nextStatus)) {
                const error = new Error(
                    `Enrollment transition from ${enrollment.status} to ${nextStatus} is not allowed`
                );
                error.statusCode = 400;
                throw error;
            }

            const changedAt = new Date();
            const updatedEnrollment = await Enrollment.findOneAndUpdate(
                { _id: enrollment._id, status: enrollment.status },
                {
                    $set: {
                        status: nextStatus,
                        completedAt: isComplete ? changedAt : null,
                    },
                    $push: {
                        history: {
                            from: enrollment.status,
                            to: nextStatus,
                            changedAt,
                            changedBy: traineeId,
                            reason: isComplete
                                ? "Course completion requirements satisfied"
                                : "Course completion requirements no longer satisfied",
                        },
                    },
                },
                { returnDocument: "after", runValidators: true }
            );

            if (!updatedEnrollment) {
                return { retry: true };
            }
        }
    }

    return {
        isComplete,
        completionPercentage: isComplete ? 100 : 0,
        topicCompletionPercentage: topicPercentage,
        overallCompletionPercentage: isComplete ? 100 : 0,
        completedTopics: completedPublishedTopics,
        totalTopics: publishedTopics.length,
        requiredAssessmentPassed,
        assessmentResults,
        progress: updatedProgress,
    };
};

const calculateCourseCompletion = async (courseId, traineeId) => {
    for (let attempt = 0; attempt < MAX_COMPLETION_RETRIES; attempt += 1) {
        const result = await calculateCourseCompletionOnce(courseId, traineeId);
        if (!result?.retry) return result;
    }

    throw new Error("Course completion changed concurrently; retry required");
};

const recalculateCourseCompletionForEnrollments = async (courseId) => {
    const enrollments = await Enrollment.find({
        course: courseId,
        status: { $in: ["enrolled", "completed"] },
    }).select("trainee");

    const traineeIds = new Set(enrollments.map((enrollment) => enrollment.trainee.toString()));
    for (const traineeId of traineeIds) {
        await calculateCourseCompletion(courseId, traineeId);
    }
};

module.exports = {
    calculateCourseCompletion,
    recalculateCourseCompletionForEnrollments,
};
