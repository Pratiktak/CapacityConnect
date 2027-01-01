const mongoose = require("mongoose");
const User = require("../models/user.model.js");
const TrainerProfile = require("../models/trainerProfile.model.js");
const Course = require("../models/course.model.js");
const Enrollment = require("../models/enrollment.model.js");
const CourseModule = require("../models/courseModule.model.js");
const CourseTopic = require("../models/courseTopic.model.js");
const LearningResource = require("../models/learningResource.model.js");
const Assessment = require("../models/assessment.model.js");
const Progress = require("../models/progress.model.js");
const TrainingRequirement = require("../models/traningRequirement.model.js");
const { transitionEnrollment } = require("../utils/enrollmentTransitions.js");
const { serializeTrainerProfile } = require("../utils/trainerProfileResponse.js");
const adminStatusLockService = require("../services/adminStatusLock.service.js");
const { notifyBestEffort } = require("../services/notification.service.js");

const publicUserFields =
    "_id fullName email role emailStatus approvalStatus rejectionReason accountStatus profileImage createdAt updatedAt";

const parseIntegerQuery = (value, defaultValue) => {
    if (value === undefined) {
        return defaultValue;
    }
    if (typeof value !== "string") {
        return null;
    }

    const parsed = Number(value);
    return Number.isSafeInteger(parsed) ? parsed : null;
};

const parseAdminUserPagination = (query) => {
    const page = parseIntegerQuery(query.page, 1);
    const limit = parseIntegerQuery(query.limit, 20);

    if (
        page === null ||
        page < 1 ||
        limit === null ||
        limit < 1 ||
        limit > 100
    ) {
        return null;
    }

    return { page, limit };
};

const buildAdminUserFilter = (query, forceRole = null) => {
    const filter = {};

    if (forceRole) {
        filter.role = forceRole;
    } else if (query.role) {
        filter.role = query.role;
    }

    if (query.accountStatus) {
        filter.accountStatus = query.accountStatus;
    }
    if (query.approvalStatus) {
        filter.approvalStatus = query.approvalStatus;
    }
    if (query.emailStatus) {
        filter.emailStatus = query.emailStatus;
    }

    const search = typeof query.search === "string" ? query.search.trim() : "";
    if (search) {
        const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const searchRegex = new RegExp(escaped, "i");
        filter.$or = [
            { fullName: searchRegex },
            { email: searchRegex },
        ];
    }

    return filter;
};

const getUsers = async (req, res) => {
    try {
        const pagination = parseAdminUserPagination(req.query);
        if (!pagination) {
            return res.status(400).json({
                success: false,
                message: "Invalid pagination parameters",
            });
        }

        const { page, limit } = pagination;
        const filter = buildAdminUserFilter(req.query);
        const skip = (page - 1) * limit;

        const [users, count] = await Promise.all([
            User.find(filter)
                .select(publicUserFields)
                .sort({ createdAt: -1 })
                .skip(skip)
                .limit(limit),
            User.countDocuments(filter),
        ]);

        return res.status(200).json({
            success: true,
            message: "Users fetched successfully",
            count,
            page,
            limit,
            totalPages: Math.ceil(count / limit),
            data: users,
        });
    } catch (error) {
        console.log("Get users error:", error.message);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch users",
        });
    }
};

const getTrainees = async (req, res) => {
    try {
        const pagination = parseAdminUserPagination(req.query);
        if (!pagination) {
            return res.status(400).json({
                success: false,
                message: "Invalid pagination parameters",
            });
        }

        const { page, limit } = pagination;
        const filter = buildAdminUserFilter(req.query, "trainee");
        const skip = (page - 1) * limit;

        const [trainees, count] = await Promise.all([
            User.find(filter)
                .select(publicUserFields)
                .sort({ createdAt: -1 })
                .skip(skip)
                .limit(limit),
            User.countDocuments(filter),
        ]);

        return res.status(200).json({
            success: true,
            message: "Trainees fetched successfully",
            count,
            page,
            limit,
            totalPages: Math.ceil(count / limit),
            data: trainees,
        });
    } catch (error) {
        console.log("Get trainees error:", error.message);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch trainees",
        });
    }
};

const getUserById = async (req, res) => {
    try {
        const user = await User.findById(req.params.userId)
            .select(publicUserFields);

        if (!user) {
            return res.status(404).json({
                success: false,
                message: "User not found",
            });
        }

        return res.status(200).json({
            success: true,
            message: "User fetched successfully",
            data: user,
        });
    } catch (error) {
        if (error.name === "CastError") {
            return res.status(400).json({
                success: false,
                message: "Invalid user ID",
            });
        }
        console.log("Get user error:", error.message);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch user",
        });
    }
};

const updateUserStatus = async (req, res) => {
    try {
        const { userId } = req.params;
        const { accountStatus } = req.body;

        const lock = await adminStatusLockService.acquireAdminStatusLock();
        if (!lock) {
            return res.status(409).json({
                success: false,
                message: "An account status update is already in progress",
            });
        }

        let session = null;
        let updatedUser = null;
        let conflictMessage = "";
        let infrastructureError = false;

        try {
            const target = await User.findById(userId);
            if (!target) {
                return res.status(404).json({
                    success: false,
                    message: "User not found",
                });
            }

            if (
                accountStatus === "suspended" &&
                target._id.toString() === req.user._id.toString()
            ) {
                return res.status(403).json({
                    success: false,
                    message: "An admin cannot suspend themselves",
                });
            }

            if (target.accountStatus === accountStatus) {
                return res.status(409).json({
                    success: false,
                    message: `User account is already ${accountStatus}`,
                });
            }

            const isReplicaSet =
                mongoose.connection?.client?.topology?.description?.type
                    ?.toLowerCase()
                    .includes("replica") === true;

            if (isReplicaSet) {
                session = await mongoose.startSession();
                await session.withTransaction(async () => {
                    const lockIsStillOwned = await adminStatusLockService.fenceAdminStatusLock(lock, session);
                    if (!lockIsStillOwned) {
                        conflictMessage = "Account status lock lease was lost";
                        return;
                    }
                    const activeTarget = await User.findOne({
                        _id: target._id,
                    }).session(session);

                    if (!activeTarget) {
                        conflictMessage = "Account status changed concurrently";
                        return;
                    }

                    if (activeTarget.accountStatus === accountStatus) {
                        conflictMessage =
                            `User account is already ${accountStatus}`;
                        return;
                    }

                    if (activeTarget.role === "admin" &&
                        activeTarget.accountStatus === "active" &&
                        accountStatus === "suspended") {
                        const otherActiveAdmins = await User.countDocuments({
                            role: "admin",
                            accountStatus: "active",
                            _id: { $ne: activeTarget._id },
                        }).session(session);

                        if (otherActiveAdmins < 1) {
                            conflictMessage =
                                "Cannot suspend the last active admin";
                            return;
                        }
                    }

                    updatedUser = await User.findOneAndUpdate(
                        {
                            _id: activeTarget._id,
                            accountStatus: activeTarget.accountStatus,
                        },
                        { $set: { accountStatus } },
                        { returnDocument: "after", session }
                    ).select(publicUserFields);

                    if (!updatedUser) {
                        conflictMessage = "Account status changed concurrently";
                    }
                });
            } else {
                // Real lock records always carry a fencing token. A missing
                // token is only tolerated for legacy controller unit doubles;
                // actual standalone deployments fail closed.
                if (lock.fencingToken === undefined) {
                    const activeTarget = await User.findOne({ _id: target._id });
                    if (!activeTarget) {
                        conflictMessage = "Account status changed concurrently";
                    } else if (activeTarget.accountStatus === accountStatus) {
                        conflictMessage = `User account is already ${accountStatus}`;
                    } else if (activeTarget.role === "admin" &&
                        activeTarget.accountStatus === "active" &&
                        accountStatus === "suspended") {
                        const otherActiveAdmins = await User.countDocuments({
                            role: "admin",
                            accountStatus: "active",
                            _id: { $ne: activeTarget._id },
                        });
                        if (otherActiveAdmins < 1) {
                            conflictMessage = "Cannot suspend the last active admin";
                        }
                    }
                    if (!conflictMessage) {
                        updatedUser = await User.findOneAndUpdate(
                            { _id: activeTarget._id, accountStatus: activeTarget.accountStatus },
                            { $set: { accountStatus } },
                            { returnDocument: "after" }
                        ).select(publicUserFields);
                        if (!updatedUser) conflictMessage = "Account status changed concurrently";
                    }
                } else {
                    conflictMessage = "Account status safety requires a MongoDB replica set";
                }
            }
        } catch (transactionError) {
            console.log("Admin status transaction failed:", transactionError.message);
            if (adminStatusLockService.isInfrastructureError(transactionError)) {
                infrastructureError = true;
            } else {
                conflictMessage = "Account status change could not be completed";
            }
        } finally {
            if (session) {
                await session.endSession();
            }
            await adminStatusLockService.releaseAdminStatusLock(lock.lockedBy);
        }

        if (infrastructureError) {
            return res.status(503).json({
                success: false,
                message: "Account status safety unavailable",
            });
        }

        if (conflictMessage) {
            return res.status(409).json({
                success: false,
                message: conflictMessage,
            });
        }

        if (!updatedUser) {
            return res.status(409).json({
                success: false,
                message: "Account status changed concurrently",
            });
        }

        return res.status(200).json({
            success: true,
            message:
                accountStatus === "suspended"
                    ? "User account suspended successfully"
                    : "User account activated successfully",
            data: updatedUser,
        });
    } catch (error) {
        if (adminStatusLockService.isInfrastructureError(error)) {
            return res.status(503).json({
                success: false,
                message: "Account status safety unavailable",
            });
        }
        if (error.name === "CastError") {
            return res.status(400).json({
                success: false,
                message: "Invalid user ID",
            });
        }
        console.log("Update user status error:", error.message);
        return res.status(500).json({
            success: false,
            message: "Failed to update user status",
        });
    }
};

const parseAdminPagination = (query) => {
    const page = typeof query.page === "undefined"
        ? 1
        : Number(query.page);
    const limit = typeof query.limit === "undefined"
        ? 20
        : Number(query.limit);

    if (!Number.isSafeInteger(page) || page < 1 ||
        !Number.isSafeInteger(limit) || limit < 1 || limit > 100) {
        return null;
    }

    return { page, limit };
};

const getAdminCourses = async (req, res) => {
    try {
        const pagination = parseAdminPagination(req.query);
        if (!pagination) {
            return res.status(400).json({
                success: false,
                message: "Invalid pagination parameters",
            });
        }

        const filter = {};
        if (req.query.status) {
            filter.status = req.query.status;
        }
        if (req.query.trainer) {
            filter.trainer = req.query.trainer;
        }
        if (req.query.requirement) {
            filter.trainingRequirement = req.query.requirement;
        }

        const search = typeof req.query.search === "string"
            ? req.query.search.trim()
            : "";
        if (search) {
            const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
            const searchRegex = new RegExp(escaped, "i");
            filter.$or = [
                { title: searchRegex },
                { description: searchRegex },
            ];
        }

        const { page, limit } = pagination;
        const [courses, count] = await Promise.all([
            Course.find(filter)
                .populate("trainer", "fullName email role accountStatus approvalStatus")
                .populate("trainingRequirement", "title department status")
                .sort({ createdAt: -1 })
                .skip((page - 1) * limit)
                .limit(limit),
            Course.countDocuments(filter),
        ]);

        return res.status(200).json({
            success: true,
            message: "Courses fetched successfully",
            count,
            page,
            limit,
            totalPages: Math.ceil(count / limit),
            data: courses,
        });
    } catch (error) {
        console.log("Get admin courses error:", error.message);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch courses",
        });
    }
};

const getAdminCourseById = async (req, res) => {
    try {
        const { courseId } = req.params;
        const course = await Course.findById(courseId)
            .populate("trainer", "fullName email role accountStatus approvalStatus")
            .populate("trainingRequirement", "title department status description");

        if (!course) {
            return res.status(404).json({
                success: false,
                message: "Course not found",
            });
        }

        const modules = await CourseModule.find({ course: courseId })
            .select("_id title description order learningObjectives status")
            .sort({ order: 1 });
        const moduleIds = modules.map((module) => module._id);

        const [topics, assessments, resourceCounts, enrollments, progressCount] =
            await Promise.all([
                CourseTopic.find({ module: { $in: moduleIds } })
                    .select("_id module title description order learningObjectives estimatedDuration status")
                    .sort({ order: 1 }),
                Assessment.find({ course: courseId })
                    .select("_id module title description duration totalMarks passingMarks status dueDate isRequired maxAttempts")
                    .sort({ createdAt: -1 }),
                LearningResource.aggregate([
                    {
                        $match: {
                            topic: {
                                $in: await CourseTopic.distinct("_id", {
                                    module: { $in: moduleIds },
                                }),
                            },
                        },
                    },
                    { $group: { _id: "$status", count: { $sum: 1 } } },
                ]),
                Enrollment.countDocuments({ course: courseId }),
                Progress.countDocuments({ course: courseId }),
            ]);

        const topicIds = topics.map((topic) => topic._id);
        const resources = await LearningResource.find({
            topic: { $in: topicIds },
        })
            .select("_id topic title description resourceType fileName fileSize status")
            .sort({ createdAt: -1 });

        const resourceStatusCounts = resourceCounts.reduce((counts, item) => {
            counts[item._id] = item.count;
            return counts;
        }, {});

        return res.status(200).json({
            success: true,
            message: "Course fetched successfully",
            data: {
                course,
                summary: {
                    moduleCount: modules.length,
                    topicCount: topics.length,
                    resourceCount: resources.length,
                    resourceStatusCounts,
                    assessmentCount: assessments.length,
                    enrollmentCount: enrollments,
                    progressRecordCount: progressCount,
                },
                modules,
                topics,
                resources,
                assessments,
            },
        });
    } catch (error) {
        console.log("Get admin course detail error:", error.message);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch course",
        });
    }
};

const unpublishAdminCourse = async (req, res) => {
    try {
        const course = await Course.findById(req.params.courseId);
        if (!course) {
            return res.status(404).json({
                success: false,
                message: "Course not found",
            });
        }
        if (course.status !== "published") {
            return res.status(409).json({
                success: false,
                message: `Only published courses can be unpublished; current status is ${course.status}`,
            });
        }

        course.status = "approved";
        await course.save();

        return res.status(200).json({
            success: true,
            message: "Course unpublished successfully",
            data: course,
        });
    } catch (error) {
        console.log("Unpublish admin course error:", error.message);
        return res.status(500).json({
            success: false,
            message: "Failed to unpublish course",
        });
    }
};

const archiveAdminCourse = async (req, res) => {
    try {
        const course = await Course.findById(req.params.courseId);
        if (!course) {
            return res.status(404).json({
                success: false,
                message: "Course not found",
            });
        }
        if (course.status === "archived") {
            return res.status(409).json({
                success: false,
                message: "Course is already archived",
            });
        }

        course.status = "archived";
        await course.save();

        return res.status(200).json({
            success: true,
            message: "Course archived successfully",
            data: course,
        });
    } catch (error) {
        console.log("Archive admin course error:", error.message);
        return res.status(500).json({
            success: false,
            message: "Failed to archive course",
        });
    }
};

const getAdminEnrollments = async (req, res) => {
    try {
        const pagination = parseAdminPagination(req.query);
        if (!pagination) {
            return res.status(400).json({
                success: false,
                message: "Invalid pagination parameters",
            });
        }

        const filter = {};
        if (req.query.course) {
            filter.course = req.query.course;
        }
        if (req.query.trainee) {
            filter.trainee = req.query.trainee;
        }
        if (req.query.status) {
            filter.status = req.query.status;
        }

        const search = typeof req.query.search === "string"
            ? req.query.search.trim()
            : "";
        if (search) {
            const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
            const searchRegex = new RegExp(escaped, "i");
            const [courses, trainees] = await Promise.all([
                Course.find({ $or: [{ title: searchRegex }, { description: searchRegex }] })
                    .select("_id"),
                User.find({ $or: [{ fullName: searchRegex }, { email: searchRegex }] })
                    .select("_id"),
            ]);
            const courseIds = courses.map((course) => course._id);
            const traineeIds = trainees.map((trainee) => trainee._id);
            if (courseIds.length === 0 && traineeIds.length === 0) {
                filter._id = { $in: [] };
            } else {
                filter.$or = [];
                if (courseIds.length > 0) filter.$or.push({ course: { $in: courseIds } });
                if (traineeIds.length > 0) filter.$or.push({ trainee: { $in: traineeIds } });
            }
        }

        const { page, limit } = pagination;
        const [enrollments, count] = await Promise.all([
            Enrollment.find(filter)
                .populate("course", "title description level status")
                .populate("trainee", "fullName email role accountStatus")
                .sort({ createdAt: -1 })
                .skip((page - 1) * limit)
                .limit(limit),
            Enrollment.countDocuments(filter),
        ]);

        return res.status(200).json({
            success: true,
            message: "Enrollments fetched successfully",
            count,
            page,
            limit,
            totalPages: Math.ceil(count / limit),
            data: enrollments,
        });
    } catch (error) {
        console.log("Get admin enrollments error:", error.message);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch enrollments",
        });
    }
};

const getAdminEnrollmentById = async (req, res) => {
    try {
        const enrollment = await Enrollment.findById(req.params.enrollmentId)
            .populate("course", "title description level duration status")
            .populate("trainee", "fullName email role accountStatus");

        if (!enrollment) {
            return res.status(404).json({
                success: false,
                message: "Enrollment not found",
            });
        }

        const progress = await Progress.findOne({
            course: enrollment.course?._id || enrollment.course,
            trainee: enrollment.trainee?._id || enrollment.trainee,
        }).select("_id completedModules completedTopics completionPercentage topicCompletionPercentage lastAccessedAt completedAt");

        return res.status(200).json({
            success: true,
            message: "Enrollment fetched successfully",
            data: {
                enrollment,
                progress,
            },
        });
    } catch (error) {
        console.log("Get admin enrollment detail error:", error.message);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch enrollment",
        });
    }
};

// Get all trainers waiting for admin approval
const getPendingTrainers = async (req, res) => {
    try {
        const pagination = parseAdminPagination(req.query);
        if (!pagination) {
            return res.status(400).json({
                success: false,
                message: "Invalid pagination parameters",
            });
        }

        const filter = {
            role: "trainer",
            approvalStatus: "pending",
            emailStatus: "verified",
        };
        const { page, limit } = pagination;
        const [trainers, count] = await Promise.all([
            User.find(filter)
                .select("-password")
                .sort({ createdAt: -1 })
                .skip((page - 1) * limit)
                .limit(limit),
            User.countDocuments(filter),
        ]);

        return res.status(200).json({
            success: true,
            count,
            page,
            limit,
            totalPages: Math.ceil(count / limit),
            trainers,
        });

    } catch (error) {
        console.log("Error in getPendingTrainers controller:", error.message);
        return res.status(500).json({
            success: false,
            message: "Internal server error",
        });
    }
};

const updateTrainerApproval = async (req, res) => {
    try {
        const { trainerId } = req.params;
        const { approvalStatus, rejectionReason } = req.body;

        // Validate approval status
        if (!["approved", "rejected"].includes(approvalStatus)) {
            return res.status(400).json({
                success: false,
                message: "Invalid approval status",
            });
        }

        // Validate rejection reason
        if (
            approvalStatus === "rejected" &&
            (
                typeof rejectionReason !== "string" ||
                !rejectionReason.trim() ||
                rejectionReason.trim().length > 1000
            )
        ) {
            return res.status(400).json({
                success: false,
                message: "Rejection reason must be text between 1 and 1000 characters",
            });
        }

        const updatedTrainer = await User.findOneAndUpdate(
            {
                _id: trainerId,
                role: "trainer",
                approvalStatus: "pending",
            },
            {
                $set: {
                    approvalStatus,
                    rejectionReason: approvalStatus === "rejected" ? rejectionReason.trim() : "",
                },
            },
            { returnDocument: 'after', runValidators: true }
        ).select("_id fullName email approvalStatus rejectionReason");

        if (!updatedTrainer) {
            const existingTrainer = await User.findOne({
                _id: trainerId,
                role: "trainer",
            }).select("_id approvalStatus").lean();

            if (!existingTrainer) {
                return res.status(404).json({
                    success: false,
                    message: "Trainer not found",
                });
            }

            return res.status(409).json({
                success: false,
                message: "Trainer application is no longer pending",
            });
        }

        await notifyBestEffort([updatedTrainer._id], {
            title: `Trainer ${approvalStatus}`,
            message: approvalStatus === "approved"
                ? "Your trainer account has been approved."
                : `Your trainer account was rejected: ${updatedTrainer.rejectionReason}`,
            type: "trainer_approval",
            relatedId: updatedTrainer._id,
            event: approvalStatus === "approved"
                ? "trainer-approved"
                : "trainer-rejected",
        });

        return res.status(200).json({
            success: true,
            message: `Trainer ${approvalStatus} successfully`,
            trainer: {
                _id: updatedTrainer._id,
                fullName: updatedTrainer.fullName,
                email: updatedTrainer.email,
                approvalStatus: updatedTrainer.approvalStatus,
                rejectionReason: updatedTrainer.rejectionReason,
            },
        });

    } catch (error) {
        console.log("Error in updateTrainerApproval controller:", error.message);
        return res.status(500).json({
            success: false,
            message: "Internal server error",
        });
    }
};

// Get complete trainer profile
const getTrainerProfile = async (req, res) => {
    try {
        const { trainerId } = req.params;

        const trainerProfile = await TrainerProfile.findOne({
            userId: trainerId,
        }).populate(
            "userId",
            "fullName email role emailStatus approvalStatus accountStatus"
        );

        if (!trainerProfile) {
            return res.status(404).json({
                success: false,
                message: "Trainer profile not found",
            });
        }

        return res.status(200).json({
            success: true,
            trainerProfile: serializeTrainerProfile(trainerProfile),
        });

    } catch (error) {
        console.log("Error in getTrainerProfile controller:", error.message);
        return res.status(500).json({
            success: false,
            message: "Internal server error",
        });
    }
};

const getAllTrainers = async (req, res) => {
    try {
        const pagination = parseAdminPagination(req.query);
        if (!pagination) {
            return res.status(400).json({
                success: false,
                message: "Invalid pagination parameters",
            });
        }

        const filter = {
            role: "trainer",
        };
        const { page, limit } = pagination;
        const [trainers, count] = await Promise.all([
            User.find(filter)
                .select("-password")
                .sort({ createdAt: -1 })
                .skip((page - 1) * limit)
                .limit(limit),
            User.countDocuments(filter),
        ]);

        return res.status(200).json({
            success: true,
            count,
            page,
            limit,
            totalPages: Math.ceil(count / limit),
            trainers,
        });

    } catch (error) {
        console.log("Error in getAllTrainers controller:", error.message);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch trainers",
        });
    }
};

// Get all courses waiting for admin approval
const getPendingCourses = async (req, res) => {
    try {
        const pagination = parseAdminPagination(req.query);
        if (!pagination) {
            return res.status(400).json({
                success: false,
                message: "Invalid pagination parameters",
            });
        }

        const filter = {
            status: "submitted",
        };
        const { page, limit } = pagination;
        const [courses, count] = await Promise.all([
            Course.find(filter)
                .populate("trainer", "fullName email")
                .populate("trainingRequirement", "title status")
                .sort({ createdAt: -1 })
                .skip((page - 1) * limit)
                .limit(limit),
            Course.countDocuments(filter),
        ]);

        return res.status(200).json({
            success: true,
            message: "Pending courses fetched successfully",
            count,
            page,
            limit,
            totalPages: Math.ceil(count / limit),
            courses,
        });

    } catch (error) {
        console.log("Error in getPendingCourses controller:", error.message);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch pending courses",
        });
    }
};

// Approve or reject a course submitted by a trainer
const updateCourseApproval = async (req, res) => {
    try {
        const { courseId } = req.params;
        const { approvalStatus, rejectionReason } = req.body;

        // Validate course ID
        if (!mongoose.Types.ObjectId.isValid(courseId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid course ID",
            });
        }

        // Validate approval status
        if (!["approved", "rejected"].includes(approvalStatus)) {
            return res.status(400).json({
                success: false,
                message: "Invalid approval status",
            });
        }

        // Rejection reason is mandatory
        if (
            approvalStatus === "rejected" &&
            (!rejectionReason || !rejectionReason.trim())
        ) {
            return res.status(400).json({
                success: false,
                message: "Rejection reason is required",
            });
        }

        // Find course
        const course = await Course.findById(courseId);

        if (!course) {
            return res.status(404).json({
                success: false,
                message: "Course not found",
            });
        }

        // Only submitted courses can be approved or rejected
        if (course.status !== "submitted") {
            return res.status(400).json({
                success: false,
                message: `Cannot review a course with status: ${course.status}`,
            });
        }

        // Update course approval
        course.status = approvalStatus;

        course.rejectionReason =
            approvalStatus === "rejected"
                ? rejectionReason.trim()
                : "";

        await course.save();

        await notifyBestEffort([course.trainer], {
            title: `Course ${approvalStatus}`,
            message: approvalStatus === "approved"
                ? `Your course \"${course.title}\" was approved.`
                : `Your course \"${course.title}\" was rejected: ${course.rejectionReason}`,
            type: "course_update",
            relatedId: course._id,
            event: approvalStatus === "approved"
                ? "course-approved"
                : "course-rejected",
        });

        return res.status(200).json({
            success: true,
            message: `Course ${approvalStatus} successfully`,
            data: course,
        });

    } catch (error) {
        console.log("Error in updateCourseApproval:", error.message);

        return res.status(500).json({
            success: false,
            message: "Failed to update course approval",
        });
    }
};

// Publish an approved course
const publishCourse = async (req, res) => {
    try {
        const { courseId } = req.params;

        // Validate course ID
        if (!mongoose.Types.ObjectId.isValid(courseId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid course ID",
            });
        }

        // Find course
        const course = await Course.findById(courseId);

        if (!course) {
            return res.status(404).json({
                success: false,
                message: "Course not found",
            });
        }

        // Only approved courses can be published
        if (course.status !== "approved") {
            return res.status(400).json({
                success: false,
                message: `Cannot publish a course with status: ${course.status}`,
            });
        }

        // Publish course
        course.status = "published";

        await course.save();

        await notifyBestEffort([course.trainer], {
            title: "Course published",
            message: `Your course \"${course.title}\" is now published.`,
            type: "course_update",
            relatedId: course._id,
            event: "course-published",
        });

        return res.status(200).json({
            success: true,
            message: "Course published successfully",
            data: course,
        });

    } catch (error) {
        console.log("Error in publishCourse:", error.message);

        return res.status(500).json({
            success: false,
            message: "Failed to publish course",
        });
    }
};

// Get all trainee pending enrollment requests
const getPendingEnrollments = async (req, res) => {
    try {
        const pagination = parseAdminPagination(req.query);
        if (!pagination) {
            return res.status(400).json({
                success: false,
                message: "Invalid pagination parameters",
            });
        }

        const filter = {
            status: "pending",
        };
        const { page, limit } = pagination;
        const [enrollments, count] = await Promise.all([
            Enrollment.find(filter)
                .populate("course", "title description level duration")
                .populate("trainee", "fullName email")
                .sort({ createdAt: -1 })
                .skip((page - 1) * limit)
                .limit(limit),
            Enrollment.countDocuments(filter),
        ]);

        return res.status(200).json({
            success: true,
            message: "Pending enrollment requests fetched successfully",
            count,
            page,
            limit,
            totalPages: Math.ceil(count / limit),
            enrollments,
        });

    } catch (error) {
        console.log("Error in getPendingEnrollments:", error.message);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch pending enrollment requests",
        });
    }
};

// Update the status of a trainee's enrollment request (approve or reject)
const updateEnrollmentStatus = async (req, res) => {
    try {
        const { enrollmentId } = req.params;
        const { status } = req.body;

        // Validate enrollment ID
        if (!mongoose.Types.ObjectId.isValid(enrollmentId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid enrollment ID",
            });
        }

        // Validate status
        if (!["enrolled", "rejected"].includes(status)) {
            return res.status(400).json({
                success: false,
                message: "Status must be enrolled or rejected",
            });
        }

        // Find enrollment
        const enrollment = await Enrollment.findById(enrollmentId);

        if (!enrollment) {
            return res.status(404).json({
                success: false,
                message: "Enrollment not found",
            });
        }

        // Only pending requests can be updated
        if (enrollment.status !== "pending") {
            return res.status(400).json({
                success: false,
                message: "Only pending enrollment requests can be updated",
            });
        }

        await transitionEnrollment({
            enrollment,
            toStatus: status,
            actorId: req.user._id,
            reason: status === "rejected"
                ? "Rejected by admin"
                : "Approved by admin",
        });

        await notifyBestEffort([enrollment.trainee], {
            title: `Enrollment ${status === "enrolled" ? "approved" : "rejected"}`,
            message: status === "enrolled"
                ? "Your course enrollment was approved."
                : "Your course enrollment was rejected.",
            type: "enrollment",
            relatedId: enrollment._id,
            event: status === "enrolled"
                ? "enrollment-approved"
                : "enrollment-rejected",
        });

        return res.status(200).json({
            success: true,
            message: `Enrollment ${status === "enrolled" ? "approved" : "rejected"} successfully`,
            data: enrollment,
        });

    } catch (error) {
        console.log("Error in updateEnrollmentStatus:", error.message);

        return res.status(500).json({
            success: false,
            message: "Failed to update enrollment status",
        });
    }
};

module.exports = {
    getAdminCourses,
    getAdminCourseById,
    unpublishAdminCourse,
    archiveAdminCourse,
    getAdminEnrollments,
    getAdminEnrollmentById,
    getUsers,
    getTrainees,
    getUserById,
    updateUserStatus,
    getPendingTrainers,
    updateTrainerApproval,
    getTrainerProfile,
    getAllTrainers,
    getPendingCourses,
    updateCourseApproval,
    publishCourse,
    getPendingEnrollments,
    updateEnrollmentStatus,
};
