const mongoose = require("mongoose");
const crypto = require("node:crypto");

const Assessment = require("../models/assessment.model.js");
const AssessmentAttempt = require("../models/assessmentAttempt.model.js");
const Course = require("../models/course.model.js");
const Enrollment = require("../models/enrollment.model.js");
const CourseModule = require("../models/courseModule.model.js");
const { calculateCourseCompletion } = require("../services/courseCompletion.service.js");
const ApiError = require("../utils/ApiError.js");

const SUBMISSION_CLAIM_TIMEOUT_MS = 5 * 60 * 1000;

const releaseSubmissionClaim = (attemptId, traineeId, claimId, status = "in-progress") =>
    AssessmentAttempt.findOneAndUpdate(
        {
            _id: attemptId,
            trainee: traineeId,
            status: "in-progress",
            submissionClaimId: claimId,
        },
        {
            $set: { status },
            $unset: { submissionClaimId: 1, submissionClaimedAt: 1 },
        },
        { returnDocument: "after" }
    );

const recoverStaleSubmissionClaim = (attemptId, traineeId) =>
    AssessmentAttempt.updateOne(
        {
            _id: attemptId,
            trainee: traineeId,
            status: "in-progress",
            submissionClaimedAt: { $lte: new Date(Date.now() - SUBMISSION_CLAIM_TIMEOUT_MS) },
        },
        {
            $set: { status: "in-progress" },
            $unset: { submissionClaimId: 1, submissionClaimedAt: 1 },
        }
    );

const submissionConflict = (attempt) => {
    if (attempt?.status === "in-progress" && attempt?.submissionClaimId) {
        return {
            status: 409,
            message: "Assessment submission is already in progress",
        };
    }
    return {
        status: 400,
        message: "This assessment attempt has already been submitted",
    };
};

const validateSubmittedAnswers = (answers, questions) => {
    const answeredQuestions = new Set();

    for (const answer of answers) {
        if (
            !Number.isInteger(answer.questionIndex) ||
            answer.questionIndex < 0 ||
            answer.questionIndex >= questions.length ||
            !Number.isInteger(answer.selectedOption) ||
            answer.selectedOption < 0 ||
            answer.selectedOption >= questions[answer.questionIndex].options.length ||
            answeredQuestions.has(answer.questionIndex)
        ) {
            return false;
        }

        answeredQuestions.add(answer.questionIndex);
    }

    return true;
};

// Start an assessment for the logged-in trainee
const startAssessment = async (req, res) => {
    try {
        const { assessmentId } = req.params;

        // Validate assessment ID
        if (!mongoose.Types.ObjectId.isValid(assessmentId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid assessment ID",
            });
        }

        // Find published assessment
        const assessment = await Assessment.findOne({
            _id: assessmentId,
            status: "published",
        }).select("-questions.correctAnswer");

        if (!assessment) {
            return res.status(404).json({
                success: false,
                message: "Published assessment not found",
            });
        }

        if (assessment.dueDate && new Date(assessment.dueDate).getTime() <= Date.now()) {
            return res.status(400).json({
                success: false,
                message: "The assessment due date has passed",
            });
        }

        // Check trainee enrollment
        const enrollment = await Enrollment.findOne({
            course: assessment.course,
            trainee: req.user._id,
            status: { $in: ["enrolled", "completed"] },
        });

        if (!enrollment) {
            return res.status(403).json({
                success: false,
                message: "You are not enrolled in this course",
            });
        }

        // If assessment belongs to a module, verify module publication
        if (assessment.module) {
            const courseModule = await CourseModule.findOne({
                _id: assessment.module,
                course: assessment.course,
                status: "published",
            });

            if (!courseModule) {
                return res.status(404).json({
                    success: false,
                    message: "Published course module not found",
                });
            }
        }

        const now = new Date();
        const durationExpiresAt = new Date(
            now.getTime() + assessment.duration * 60 * 1000
        );
        const expiresAt = assessment.dueDate &&
            new Date(assessment.dueDate).getTime() < durationExpiresAt.getTime()
            ? new Date(assessment.dueDate)
            : durationExpiresAt;

        await AssessmentAttempt.updateMany(
            {
                assessment: assessment._id,
                trainee: req.user._id,
                status: "in-progress",
                $or: [
                    { expiresAt: { $ne: null, $lte: now } },
                    { startedAt: { $lte: new Date(now.getTime() - assessment.duration * 60 * 1000) } },
                ],
            },
            { $set: { status: "expired" } }
        );

        await AssessmentAttempt.updateMany(
            {
                assessment: assessment._id,
                trainee: req.user._id,
                status: "in-progress",
                submissionClaimedAt: { $lte: new Date(now.getTime() - SUBMISSION_CLAIM_TIMEOUT_MS) },
            },
            {
                $unset: { submissionClaimId: 1, submissionClaimedAt: 1 },
            }
        );

        let attempt = await AssessmentAttempt.findOne({
            assessment: assessment._id,
            trainee: req.user._id,
            status: "in-progress",
            $or: [
                { expiresAt: { $gt: now } },
                { expiresAt: null },
            ],
        }).select("+submissionClaimId").sort({ startedAt: -1 });

        if (attempt?.submissionClaimId) {
            return res.status(409).json({
                success: false,
                message: "Assessment submission is already in progress",
            });
        }

        if (attempt && !attempt.expiresAt) {
            attempt.expiresAt = expiresAt;
            await attempt.save();
        }

        if (!attempt) {
            const attemptedCount = await AssessmentAttempt.countDocuments({
                assessment: assessment._id,
                trainee: req.user._id,
                status: { $in: ["in-progress", "submitted", "evaluated"] },
            });

            if (attemptedCount >= assessment.maxAttempts) {
                return res.status(400).json({
                    success: false,
                    message: "Maximum assessment attempts reached",
                });
            }

            attempt = await AssessmentAttempt.create({
                assessment: assessment._id,
                trainee: req.user._id,
                totalMarks: assessment.totalMarks,
                status: "in-progress",
                expiresAt,
            });
        }

        return res.status(201).json({
            success: true,
            message: "Assessment started successfully",
            attempt: {
                _id: attempt._id,
                assessment: assessment._id,
                title: assessment.title,
                duration: assessment.duration,
                totalMarks: assessment.totalMarks,
                passingMarks: assessment.passingMarks,
                questions: assessment.questions,
                startedAt: attempt.startedAt,
                status: attempt.status,
            },
        });

    } catch (error) {
        console.error("Start assessment error:", error);

        if (error.code === 11000) {
            const activeAttempt = await AssessmentAttempt.findOne({
                assessment: req.params.assessmentId,
                trainee: req.user._id,
                status: "in-progress",
            }).select("+submissionClaimId").sort({ startedAt: -1 });

            if (activeAttempt) {
                if (activeAttempt.submissionClaimId) {
                    return res.status(409).json({
                        success: false,
                        message: "Assessment submission is already in progress",
                    });
                }
                const assessment = await Assessment.findById(req.params.assessmentId)
                    .select("-questions.correctAnswer");

                return res.status(201).json({
                    success: true,
                    message: "Assessment started successfully",
                    attempt: {
                        _id: activeAttempt._id,
                        assessment: activeAttempt.assessment,
                        title: assessment?.title,
                        duration: assessment?.duration,
                        totalMarks: activeAttempt.totalMarks,
                        passingMarks: assessment?.passingMarks,
                        questions: assessment?.questions,
                        startedAt: activeAttempt.startedAt,
                        status: activeAttempt.status,
                    },
                });
            }
        }

        return res.status(500).json({
            success: false,
            message: "Failed to start assessment",
        });
    }
};

// Submit an assessment and calculate the trainee's result
const submitAssessment = async (req, res) => {
    try {
        const { attemptId } = req.params;
        const { answers } = req.body;

        // Validate attempt ID
        if (!mongoose.Types.ObjectId.isValid(attemptId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid attempt ID",
            });
        }

        // Validate answers array
        if (!Array.isArray(answers)) {
            return res.status(400).json({
                success: false,
                message: "Answers must be an array",
            });
        }

        // Recover only claims that have been abandoned long enough to be stale.
        // The claim token prevents the abandoned worker from finalizing later.
        await recoverStaleSubmissionClaim(attemptId, req.user._id);

        // Find attempt belonging to logged-in trainee
        let attempt = await AssessmentAttempt.findOne({
            _id: attemptId,
            trainee: req.user._id,
        }).select("+submissionClaimId");

        if (!attempt) {
            return res.status(404).json({
                success: false,
                message: "Assessment attempt not found",
            });
        }

        // Prevent multiple submissions
        if (attempt.status === "expired") {
            return res.status(400).json({
                success: false,
                message: "Assessment time has expired",
            });
        }

        if (attempt.status !== "in-progress") {
            const conflict = submissionConflict(attempt);
            return res.status(conflict.status).json({
                success: false,
                message: conflict.message,
            });
        }

        // Fetch assessment with correct answers
        const assessment = await Assessment.findById(attempt.assessment);

        if (!assessment) {
            return res.status(404).json({
                success: false,
                message: "Assessment not found",
            });
        }

        if (assessment.dueDate && new Date(assessment.dueDate).getTime() <= Date.now()) {
            await AssessmentAttempt.findOneAndUpdate(
                { _id: attempt._id, trainee: req.user._id, status: "in-progress" },
                { $set: { status: "expired" }, $unset: { submissionClaimId: 1, submissionClaimedAt: 1 } },
            );
            return res.status(400).json({
                success: false,
                message: "The assessment due date has passed",
            });
        }

        if (
            attempt.expiresAt &&
            new Date(attempt.expiresAt).getTime() <= Date.now()
        ) {
            await AssessmentAttempt.findOneAndUpdate(
                { _id: attempt._id, trainee: req.user._id, status: "in-progress" },
                { $set: { status: "expired" }, $unset: { submissionClaimId: 1, submissionClaimedAt: 1 } },
            );
            return res.status(400).json({
                success: false,
                message: "Assessment time has expired",
            });
        }

        // Check assessment duration
        const durationInMilliseconds = assessment.duration * 60 * 1000;
        const elapsedTime = Date.now() - attempt.startedAt.getTime();

        if (elapsedTime > durationInMilliseconds) {
            await AssessmentAttempt.findOneAndUpdate(
                { _id: attempt._id, trainee: req.user._id, status: "in-progress" },
                { $set: { status: "expired" }, $unset: { submissionClaimId: 1, submissionClaimedAt: 1 } },
            );
            return res.status(400).json({
                success: false,
                message: "Assessment time has expired",
            });
        }

        if (!validateSubmittedAnswers(answers, assessment.questions)) {
            return res.status(400).json({
                success: false,
                message: "One or more submitted answers are invalid",
            });
        }

        const claimId = crypto.randomUUID();
        const claimedAttempt = await AssessmentAttempt.findOneAndUpdate(
            {
                _id: attempt._id,
                trainee: req.user._id,
                status: "in-progress",
                submissionClaimId: null,
                $or: [
                    { expiresAt: { $gt: new Date() } },
                    { expiresAt: null },
                ],
            },
            {
                $set: {
                    submissionClaimId: claimId,
                    submissionClaimedAt: new Date(),
                },
            },
            { returnDocument: "after" }
        );

        if (!claimedAttempt) {
            attempt = await AssessmentAttempt.findOne({
                _id: attemptId,
                trainee: req.user._id,
            }).select("status +submissionClaimId submissionClaimedAt");
            const conflict = submissionConflict(attempt);
            return res.status(conflict.status).json({
                success: false,
                message: conflict.message,
            });
        }

        // Recheck the time boundary after the atomic claim. A request that
        // crossed the boundary while validating must not be finalized.
        if (
            (assessment.dueDate && new Date(assessment.dueDate).getTime() <= Date.now()) ||
            Date.now() - attempt.startedAt.getTime() > durationInMilliseconds
        ) {
            await releaseSubmissionClaim(attempt._id, req.user._id, claimId, "expired");
            return res.status(400).json({
                success: false,
                message: "Assessment time has expired",
            });
        }

        // Calculate score
        let score = 0;

        for (const answer of answers) {
            const question = assessment.questions[answer.questionIndex];

            if (answer.selectedOption === question.correctAnswer) {
                score += question.marks;
            }
        }

        // Determine pass or fail
        const isPassed = score >= assessment.passingMarks;

        const percentage = assessment.totalMarks > 0
            ? (score / assessment.totalMarks) * 100
            : 0;

        const submittedAt = new Date();
        const finalizedAttempt = await AssessmentAttempt.findOneAndUpdate(
            {
                _id: attempt._id,
                trainee: req.user._id,
                status: "in-progress",
                submissionClaimId: claimId,
            },
            {
                $set: {
                    answers,
                    score,
                    totalMarks: assessment.totalMarks,
                    isPassed,
                    percentage,
                    status: "evaluated",
                    submittedAt,
                },
                $unset: {
                    submissionClaimId: 1,
                    submissionClaimedAt: 1,
                },
            },
            { returnDocument: "after", runValidators: true }
        );

        if (!finalizedAttempt) {
            return res.status(409).json({
                success: false,
                message: "Assessment submission could not be finalized",
            });
        }

        await calculateCourseCompletion(assessment.course, req.user._id);

        return res.status(200).json({
            success: true,
            message: "Assessment submitted successfully",
            result: {
                attemptId: finalizedAttempt._id,
                score,
                totalMarks: assessment.totalMarks,
                passingMarks: assessment.passingMarks,
                isPassed,
                status: finalizedAttempt.status,
                submittedAt: finalizedAttempt.submittedAt,
            },
        });

    } catch (error) {
        console.error("Submit assessment error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to submit assessment",
        });
    }
};

// Get all attempts of the logged-in trainee for a specific assessment
const getMyAssessmentAttempts = async (req, res) => {
    try {
        const { assessmentId } = req.params;

        if (!mongoose.Types.ObjectId.isValid(assessmentId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid assessment ID",
            });
        }

        // Only published assessments from published courses are visible to
        // trainees. This endpoint must enforce the same access rules as the
        // course assessment listing and assessment start endpoints because it
        // can be called directly without those preceding requests.
        const assessment = await Assessment.findOne({
            _id: assessmentId,
            status: "published",
        }).select("title totalMarks passingMarks duration course module");

        if (!assessment) {
            throw new ApiError(404, "Published assessment not found");
        }

        const course = await Course.findOne({
            _id: assessment.course,
            status: "published",
        }).select("_id");

        if (!course) {
            throw new ApiError(404, "Published course not found");
        }

        const enrollment = await Enrollment.findOne({
            course: course._id,
            trainee: req.user._id,
            status: { $in: ["enrolled", "completed"] },
        }).select("_id");

        if (!enrollment) {
            throw new ApiError(403, "You are not enrolled in this course");
        }

        if (assessment.module) {
            const courseModule = await CourseModule.findOne({
                _id: assessment.module,
                course: course._id,
                status: "published",
            }).select("_id");

            if (!courseModule) {
                throw new ApiError(404, "Published course module not found");
            }
        }

        // Fetch attempts belonging to this trainee
        const attempts = await AssessmentAttempt.find({
            assessment: assessmentId,
            trainee: req.user._id,
        }).sort({ createdAt: -1 });

        return res.status(200).json({
            success: true,
            message: "Assessment attempts fetched successfully",
            assessment: {
                _id: assessment._id,
                title: assessment.title,
                totalMarks: assessment.totalMarks,
                passingMarks: assessment.passingMarks,
                duration: assessment.duration,
            },
            count: attempts.length,
            attempts,
        });

    } catch (error) {
        console.error("Get assessment attempts error:", error);

        if (error instanceof ApiError) {
            return res.status(error.statusCode).json({
                success: false,
                message: error.message,
            });
        }

        return res.status(500).json({
            success: false,
            message: "Failed to fetch assessment attempts",
        });
    }
};

// Return one result to its owner. Correct answers are revealed only after the
// due date or after the trainee has used every allowed attempt.
const getAssessmentAttemptResult = async (req, res) => {
    try {
        const { attemptId } = req.params;
        if (!mongoose.Types.ObjectId.isValid(attemptId)) {
            return res.status(400).json({ success: false, message: "Invalid attempt ID" });
        }

        const attempt = await AssessmentAttempt.findOne({
            _id: attemptId,
            trainee: req.user._id,
        }).select("_id assessment trainee answers score totalMarks isPassed percentage expiresAt startedAt submittedAt status createdAt");
        if (!attempt) {
            return res.status(404).json({ success: false, message: "Assessment attempt not found" });
        }

        const assessment = await Assessment.findById(attempt.assessment)
            .select("_id course title description questions duration totalMarks passingMarks dueDate maxAttempts isRequired");
        if (!assessment) {
            return res.status(404).json({ success: false, message: "Assessment not found" });
        }

        const completedAttemptCount = await AssessmentAttempt.countDocuments({
            assessment: assessment._id,
            trainee: req.user._id,
            status: { $in: ["submitted", "evaluated", "expired"] },
        });
        const dueDatePassed = Boolean(assessment.dueDate && new Date(assessment.dueDate).getTime() <= Date.now());
        const revealAnswers = dueDatePassed || completedAttemptCount >= assessment.maxAttempts;
        const assessmentData = assessment.toObject ? assessment.toObject() : { ...assessment };
        if (!revealAnswers && Array.isArray(assessmentData.questions)) {
            assessmentData.questions = assessmentData.questions.map(({ correctAnswer, ...question }) => question);
        }

        return res.status(200).json({
            success: true,
            message: "Assessment attempt result fetched successfully",
            data: {
                attempt,
                assessment: assessmentData,
                correctAnswersRevealed: revealAnswers,
            },
        });
    } catch (error) {
        console.error("Get assessment attempt result error:", error);
        return res.status(500).json({ success: false, message: "Failed to fetch assessment attempt result" });
    }
};

module.exports = {
    startAssessment,
    submitAssessment,
    getMyAssessmentAttempts,
    getAssessmentAttemptResult,
};
