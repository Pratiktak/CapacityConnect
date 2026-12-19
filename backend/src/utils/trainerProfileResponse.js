const toPlainObject = (value) => {
    if (value && typeof value.toObject === "function") {
        return value.toObject();
    }
    return value || {};
};

const pick = (value, fields) => {
    const source = toPlainObject(value);
    return Object.fromEntries(
        fields
            .filter((field) => Object.prototype.hasOwnProperty.call(source, field))
            .map((field) => [field, source[field]])
    );
};

const mapItems = (items, fields) =>
    Array.isArray(items) ? items.map((item) => pick(item, fields)) : [];

const serializeTrainerDocument = (document) =>
    pick(document, [
        "_id",
        "title",
        "documentType",
        "issuingOrganization",
        "issueDate",
        "expiryDate",
        "publicId",
        "version",
        "originalName",
        "mimeType",
        "fileSize",
        "resourceType",
        "format",
        "verificationStatus",
        "verificationRemarks",
        "verifiedAt",
        "verifiedBy",
        "uploadedAt",
    ]);

const serializeTrainerProfile = (profile) => {
    const source = toPlainObject(profile);
    const user = source.userId;
    const populatedUser = user && typeof user === "object" && user.fullName
        ? pick(user, [
            "_id",
            "fullName",
            "email",
            "role",
            "emailStatus",
            "approvalStatus",
            "accountStatus",
            "profileImage",
        ])
        : user;

    return {
        ...pick(source, [
            "_id",
            "phone",
            "bio",
            "industryExperience",
            "teachingExperience",
            "createdAt",
            "updatedAt",
        ]),
        userId: populatedUser,
        qualifications: mapItems(source.qualifications, [
            "_id",
            "degree",
            "institution",
            "specialization",
            "passingYear",
            "document",
        ]),
        experience: mapItems(source.experience, [
            "_id",
            "title",
            "organization",
            "role",
            "startDate",
            "endDate",
            "description",
        ]),
        skills: mapItems(source.skills, [
            "_id",
            "name",
            "proficiency",
            "skill",
            "competency",
            "document",
        ]),
        certificates: mapItems(source.certificates, [
            "_id",
            "title",
            "issuingOrganization",
            "issueDate",
            "expiryDate",
            "document",
        ]),
        documents: Array.isArray(source.documents)
            ? source.documents.map(serializeTrainerDocument)
            : [],
    };
};

module.exports = {
    serializeTrainerDocument,
    serializeTrainerProfile,
};
