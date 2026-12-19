const mongoose = require("mongoose");
const Course = require("../models/course.model.js");
const CourseModule = require("../models/courseModule.model.js");
const Assessment = require("../models/assessment.model.js");
const AssessmentAttempt = require("../models/assessmentAttempt.model.js");
const Enrollment = require("../models/enrollment.model.js");
const { calculateCourseCompletion } = require("../services/courseCompletion.service.js");
const { notifyBestEffort } = require("../services/notification.service.js");

// Create an assessment for a trainer's course
const createAssessment = async (req, res) => {
    try {
        const { courseId } = req.params;
        const {
            module,
            title,
            description,
            questions,
            duration,
            totalMarks,
            passingMarks,
            dueDate,
            isRequired = true,
            maxAttempts = 3,
        } = req.body;

        if (!mongoose.Types.ObjectId.isValid(courseId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid course ID",
            });
        }

        if (!title || !title.trim()) {
            return res.status(400).json({
                success: false,
                message: "Assessment title is required",
            });
        }

        if (
            !Array.isArray(questions) ||
            questions.length === 0
        ) {
            return res.status(400).json({
                success: false,
                message: "At least one question is required",
            });
        }

        if (
            !Number.isInteger(duration) ||
            duration < 1 ||
            !Number.isInteger(totalMarks) ||
            totalMarks < 1 ||
            !Number.isInteger(passingMarks) ||
            passingMarks < 1 ||
            passingMarks > totalMarks
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid duration, total marks, or passing marks",
            });
        }

        // Validate due date if provided
        if (dueDate && isNaN(Date.parse(dueDate))) {
            return res.status(400).json({
                success: false,
                message: "Please provide a valid due date",
            });
        }

        // Validate each question and its answer index
        for (const question of questions) {
            const marks = question.marks === undefined
                ? 1
                : question.marks;

            if (
                !question.questionText ||
                !question.questionText.trim() ||
                !Array.isArray(question.options) ||
                question.options.length < 2 ||
                question.options.some(
                    (option) => typeof option !== "string" || !option.trim()
                ) ||
                !Number.isInteger(question.correctAnswer) ||
                question.correctAnswer < 0 ||
                question.correctAnswer >= question.options.length ||
                !Number.isInteger(marks) ||
                marks < 1
            ) {
                return res.status(400).json({
                    success: false,
                    message: "One or more questions have invalid data",
                });
            }
        }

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

        // If a module is supplied, confirm it belongs to this course
        if (module) {
            if (!mongoose.Types.ObjectId.isValid(module)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid module ID",
                });
            }

            const courseModule = await CourseModule.findOne({
                _id: module,
                course: courseId,
            });

            if (!courseModule) {
                return res.status(404).json({
                    success: false,
                    message: "Module does not belong to this course",
                });
            }
        }

        const calculatedTotalMarks = questions.reduce(
            (sum, question) => sum + (question.marks ?? 1),
            0
        );

        if (calculatedTotalMarks !== totalMarks) {
            return res.status(400).json({
                success: false,
                message: "Total marks must equal the sum of question marks",
            });
        }

        const assessment = await Assessment.create({
            course: courseId,
            module: module || null,
            createdBy: req.user._id,
            title: title.trim(),
            description,
            questions: questions.map((question) => ({
                ...question,
                marks: question.marks ?? 1,
            })),
            duration,
            totalMarks,
            passingMarks,
            dueDate: dueDate || null,
            isRequired,
            maxAttempts,
            // status defaults to draft in the schema
        });

        return res.status(201).json({
            success: true,
            message: "Assessment created successfully",
            data: assessment,
        });

    } catch (error) {
        console.error("Create assessment error:", error);

        if (error.name === "ValidationError") {
            return res.status(400).json({
                success: false,
                message: error.message,
            });
        }

        return res.status(500).json({
            success: false,
            message: "Failed to create assessment",
        });
    }
};

// Get all assessments for a specific course created by the logged-in trainer
const getCourseAssessments = async (req, res) => {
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
                message: "Course not found or you are not assigned to it",
            });
        }

        const assessments = await Assessment.find({
            course: courseId,
            createdBy: req.user._id,
        }).sort({ createdAt: -1 });

        return res.status(200).json({
            success: true,
            message: "Course assessments fetched successfully",
            data: assessments,
        });
    } catch (error) {
        console.error("Get course assessments error:", error);

        return res.status(500).json({
            success: false,
            message: "Something went wrong",
        });
    }
};

// Publish an assessment
const publishAssessment = async (req, res) => {
    try {
        const { assessmentId } = req.params;

        if (!mongoose.Types.ObjectId.isValid(assessmentId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid assessment ID",
            });
        }

        const assessment = await Assessment.findOne({
            _id: assessmentId,
            createdBy: req.user._id,
        });

        if (!assessment) {
            return res.status(404).json({
                success: false,
                message: "Assessment not found",
            });
        }

        if (assessment.status === "archived") {
            return res.status(400).json({
                success: false,
                message: "Archived assessments cannot be published",
            });
        }

        // Check whether the parent course is published
        const course = await Course.findById(assessment.course);

        if (course?.status === "archived") {
            return res.status(409).json({
                success: false,
                message: "Archived courses cannot be modified",
            });
        }

        if (!course || course.status !== "published") {
            return res.status(400).json({
                success: false,
                message: "Publish the course before publishing its assessment",
            });
        }

        // If assessment belongs to a module, check module publication
        if (assessment.module) {
            const courseModule = await CourseModule.findOne({
                _id: assessment.module,
                course: assessment.course,
            });

            if (!courseModule || courseModule.status !== "published") {
                return res.status(400).json({
                    success: false,
                    message: "Publish the module before publishing its assessment",
                });
            }
        }

        const wasPublished = assessment.status === "published";
        assessment.status = "published";
        await assessment.save();

        if (!wasPublished) {
            try {
                const enrollments = await Enrollment.find({
                    course: assessment.course,
                    status: { $in: ["enrolled", "completed"] },
                }).select("trainee");
                await notifyBestEffort(enrollments.map((enrollment) => enrollment.trainee), {
                    title: "New assessment published",
                    message: `A new assessment \"${assessment.title}\" is available in your course.`,
                    type: "assessment",
                    relatedId: assessment._id,
                    event: "assessment-published",
                });
            } catch (notificationError) {
                console.error("Assessment notification preparation failed:", notificationError);
            }
        }

        return res.status(200).json({
            success: true,
            message: "Assessment published successfully",
            data: assessment,
        });
    } catch (error) {
        console.error("Publish assessment error:", error);

        return res.status(500).json({
            success: false,
            message: "Something went wrong",
        });
    }
};

const findOwnedAssessmentContext = async (assessmentId, trainerId) => {
    const assessment = await Assessment.findOne({
        _id: assessmentId,
        createdBy: trainerId,
    });
    if (!assessment) {
        return { assessment: null, course: null };
    }
    const course = await Course.findOne({
        _id: assessment.course,
        trainer: trainerId,
    });
    return { assessment, course };
};

const assessmentHasAttempts = async (assessmentId) =>
    Boolean(await AssessmentAttempt.exists({ assessment: assessmentId }));

const recalculateAssessmentChanges = async (courseId) => {
    const enrollments = await Enrollment.find({
        course: courseId,
        status: { $in: ["enrolled", "completed"] },
    }).select("trainee");
    for (const enrollment of enrollments) {
        await calculateCourseCompletion(courseId, enrollment.trainee);
    }
};

const updateTrainerAssessment = async (req, res) => {
    try {
        const { assessment, course } =
            await findOwnedAssessmentContext(req.params.assessmentId, req.user._id);
        if (!assessment || !course) {
            return res.status(404).json({
                success: false,
                message: "Assessment not found or access denied",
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
                message: `Cannot edit an assessment while the course is ${course.status}`,
            });
        }

        const hasAttempts = await assessmentHasAttempts(assessment._id);
        if (hasAttempts &&
            ["questions", "module", "totalMarks", "passingMarks"].some((field) =>
                Object.prototype.hasOwnProperty.call(req.body, field)
            )) {
            return res.status(409).json({
                success: false,
                message: "Assessment questions or scoring cannot be changed after attempts exist",
            });
        }

        if (Object.prototype.hasOwnProperty.call(req.body, "module") && req.body.module) {
            const ownedModule = await CourseModule.findOne({
                _id: req.body.module,
                course: course._id,
            }).select("_id");
            if (!ownedModule) {
                return res.status(400).json({
                    success: false,
                    message: "Assessment module must belong to this course",
                });
            }
        }

        if (Object.prototype.hasOwnProperty.call(req.body, "questions")) {
            for (const question of req.body.questions) {
                const marks = question.marks === undefined ? 1 : question.marks;
                if (!question.questionText || !Array.isArray(question.options) ||
                    question.options.length < 2 || !Number.isInteger(question.correctAnswer) ||
                    question.correctAnswer < 0 || question.correctAnswer >= question.options.length ||
                    !Number.isInteger(marks) || marks < 1) {
                    return res.status(400).json({
                        success: false,
                        message: "One or more questions have invalid data",
                    });
                }
                if (question.marks === undefined) question.marks = 1;
            }
        }

        const allowedFields = course.status === "published"
            ? ["title", "description", "dueDate", "isRequired", "maxAttempts", "duration"]
            : ["title", "description", "questions", "duration", "totalMarks",
                "passingMarks", "dueDate", "isRequired", "maxAttempts", "module"];

        for (const field of allowedFields) {
            if (Object.prototype.hasOwnProperty.call(req.body, field)) {
                assessment[field] = req.body[field];
            }
        }
        await assessment.save();
        await recalculateAssessmentChanges(course._id);

        return res.status(200).json({
            success: true,
            message: "Assessment updated successfully",
            data: assessment,
        });
    } catch (error) {
        console.error("Update trainer assessment error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to update assessment",
        });
    }
};

const deleteTrainerAssessment = async (req, res) => {
    try {
        const { assessment, course } =
            await findOwnedAssessmentContext(req.params.assessmentId, req.user._id);
        if (!assessment || !course) {
            return res.status(404).json({
                success: false,
                message: "Assessment not found or access denied",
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
                message: `Cannot delete an assessment while the course is ${course.status}`,
            });
        }
        if (await assessmentHasAttempts(assessment._id)) {
            return res.status(409).json({
                success: false,
                message: "Assessment cannot be deleted because attempts exist",
            });
        }

        await assessment.deleteOne();
        await recalculateAssessmentChanges(course._id);
        return res.status(200).json({
            success: true,
            message: "Assessment deleted successfully",
        });
    } catch (error) {
        console.error("Delete trainer assessment error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to delete assessment",
        });
    }
};

const unpublishTrainerAssessment = async (req, res) => {
    try {
        const { assessment, course } =
            await findOwnedAssessmentContext(req.params.assessmentId, req.user._id);
        if (!assessment || !course) {
            return res.status(404).json({
                success: false,
                message: "Assessment not found or access denied",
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
                message: `Cannot unpublish an assessment while the course is ${course.status}`,
            });
        }
        if (await assessmentHasAttempts(assessment._id)) {
            return res.status(409).json({
                success: false,
                message: "Assessment cannot be unpublished because attempts exist",
            });
        }

        assessment.status = "draft";
        await assessment.save();
        await recalculateAssessmentChanges(course._id);
        return res.status(200).json({
            success: true,
            message: "Assessment unpublished successfully",
            data: assessment,
        });
    } catch (error) {
        console.error("Unpublish trainer assessment error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to unpublish assessment",
        });
    }
};

const archiveTrainerAssessment = async (req, res) => {
    try {
        const { assessment, course } =
            await findOwnedAssessmentContext(req.params.assessmentId, req.user._id);
        if (!assessment || !course) {
            return res.status(404).json({
                success: false,
                message: "Assessment not found or access denied",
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
                message: `Cannot archive an assessment while the course is ${course.status}`,
            });
        }
        if (await assessmentHasAttempts(assessment._id)) {
            return res.status(409).json({
                success: false,
                message: "Assessment cannot be archived because attempts exist",
            });
        }
        if (assessment.status === "archived") {
            return res.status(409).json({
                success: false,
                message: "Assessment is already archived",
            });
        }

        assessment.status = "archived";
        await assessment.save();
        await recalculateAssessmentChanges(course._id);
        return res.status(200).json({
            success: true,
            message: "Assessment archived successfully",
            data: assessment,
        });
    } catch (error) {
        console.error("Archive trainer assessment error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to archive assessment",
        });
    }
};

module.exports = {
    createAssessment,
    getCourseAssessments,
    publishAssessment,
    updateTrainerAssessment,
    deleteTrainerAssessment,
    unpublishTrainerAssessment,
    archiveTrainerAssessment,
};
