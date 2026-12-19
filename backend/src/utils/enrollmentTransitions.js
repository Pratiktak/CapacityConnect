const allowedEnrollmentTransitions = Object.freeze({
    pending: ["enrolled", "rejected", "cancelled", "pending"],
    enrolled: ["completed", "cancelled"],
    completed: ["enrolled"],
    rejected: ["pending"],
    cancelled: ["pending"],
    approved: ["enrolled"],
});

const canTransitionEnrollment = (fromStatus, toStatus) =>
    Boolean(allowedEnrollmentTransitions[fromStatus]?.includes(toStatus));

const transitionEnrollment = async ({
    enrollment,
    toStatus,
    actorId = null,
    reason = "",
}) => {
    if (!canTransitionEnrollment(enrollment.status, toStatus)) {
        const error = new Error(
            `Enrollment transition from ${enrollment.status} to ${toStatus} is not allowed`
        );
        error.statusCode = 400;
        throw error;
    }

    if (enrollment.status !== toStatus) {
        enrollment.history = enrollment.history || [];
        enrollment.history.push({
            from: enrollment.status,
            to: toStatus,
            changedAt: new Date(),
            changedBy: actorId,
            reason,
        });
    }

    enrollment.status = toStatus;
    await enrollment.save();
    return enrollment;
};

module.exports = {
    allowedEnrollmentTransitions,
    canTransitionEnrollment,
    transitionEnrollment,
};
