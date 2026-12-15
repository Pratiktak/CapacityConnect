const mongoose = require("mongoose");

const Assessment = require("../models/assessment.model.js");
const AssessmentAttempt = require("../models/assessmentAttempt.model.js");
const Enrollment = require("../models/enrollment.model.js");
const CourseModule = require("../models/courseModule.model.js");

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

        // Create a new attempt
        const attempt = await AssessmentAttempt.create({
            assessment: assessment._id,
            trainee: req.user._id,
            totalMarks: assessment.totalMarks,
            status: "in-progress",
        });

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

        // Find attempt belonging to logged-in trainee
        const attempt = await AssessmentAttempt.findOne({
            _id: attemptId,
            trainee: req.user._id,
        });

        if (!attempt) {
            return res.status(404).json({
                success: false,
                message: "Assessment attempt not found",
            });
        }

        // Prevent multiple submissions
        if (attempt.status !== "in-progress") {
            return res.status(400).json({
                success: false,
                message: "This assessment attempt has already been submitted",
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

        // Check assessment duration
        const durationInMilliseconds = assessment.duration * 60 * 1000;
        const elapsedTime = Date.now() - attempt.startedAt.getTime();

        if (elapsedTime > durationInMilliseconds) {
            return res.status(400).json({
                success: false,
                message: "Assessment time has expired",
            });
        }

        // Validate submitted answers
        const answeredQuestions = new Set();

        for (const answer of answers) {
            if (
                !Number.isInteger(answer.questionIndex) ||
                answer.questionIndex < 0 ||
                answer.questionIndex >= assessment.questions.length ||
                !Number.isInteger(answer.selectedOption) ||
                answer.selectedOption < 0 ||
                answer.selectedOption >= assessment.questions[answer.questionIndex].options.length ||
                answeredQuestions.has(answer.questionIndex)
            ) {
                return res.status(400).json({
                    success: false,
                    message: "One or more submitted answers are invalid",
                });
            }

            answeredQuestions.add(answer.questionIndex);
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

        // Save attempt result
        attempt.answers = answers;
        attempt.score = score;
        attempt.totalMarks = assessment.totalMarks;
        attempt.isPassed = isPassed;
        attempt.status = "evaluated";
        attempt.submittedAt = new Date();

        await attempt.save();

        return res.status(200).json({
            success: true,
            message: "Assessment submitted successfully",
            result: {
                attemptId: attempt._id,
                score,
                totalMarks: assessment.totalMarks,
                passingMarks: assessment.passingMarks,
                isPassed,
                status: attempt.status,
                submittedAt: attempt.submittedAt,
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

        // Verify assessment exists
        const assessment = await Assessment.findById(assessmentId)
            .select("title totalMarks passingMarks duration");

        if (!assessment) {
            return res.status(404).json({
                success: false,
                message: "Assessment not found",
            });
        }

        // Fetch attempts belonging to this trainee
        const attempts = await AssessmentAttempt.find({
            assessment: assessmentId,
            trainee: req.user._id,
        }).sort({ createdAt: -1 });

        return res.status(200).json({
            success: true,
            message: "Assessment attempts fetched successfully",
            assessment,
            count: attempts.length,
            attempts,
        });

    } catch (error) {
        console.error("Get assessment attempts error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch assessment attempts",
        });
    }
};

module.exports = {
    startAssessment,
    submitAssessment,
    getMyAssessmentAttempts,
};