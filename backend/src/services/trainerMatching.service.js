const TrainerProfile = require("../models/trainerProfile.model.js");
const TrainingRequirement = require("../models/traningRequirement.model.js");
const TrainerMatch = require("../models/trainerMatch.model.js");
const User = require("../models/user.model.js");
const ApiError = require("../utils/ApiError.js");
const {
    DEFAULT_SCORING_WEIGHTS,
    mergeScoringWeights,
} = require("../utils/scoringWeights.js");

// Proficiency levels and their numerical values
const proficiencyLevels = {
    beginner: 1,
    intermediate: 2,
    advanced: 3,
    expert: 4,
};

// Compare trainer proficiency with required proficiency
const hasRequiredProficiency = (trainerLevel, requiredLevel) => {
    const trainerValue = proficiencyLevels[trainerLevel];
    const requiredValue = proficiencyLevels[requiredLevel];

    // Return false if either proficiency level is invalid
    if (!trainerValue || !requiredValue) {
        return false;
    }

    return trainerValue >= requiredValue;
};

const isExpired = (expiryDate, currentDate) => {
    if (!expiryDate) {
        return false;
    }

    const expiry = new Date(expiryDate);
    return !Number.isFinite(expiry.getTime()) || expiry < currentDate;
};

const sameReference = (left, right) =>
    Boolean(left && right && left.toString() === right.toString());

const getEvidence = (documentId, trainerDocuments, currentDate, ownExpiryDate) => {
    if (isExpired(ownExpiryDate, currentDate)) {
        return { percentage: 0, reason: "Evidence has expired" };
    }
    if (!documentId) {
        return { percentage: 50, reason: "Self-declared evidence" };
    }

    const document = trainerDocuments.find((item) =>
        sameReference(item._id, documentId)
    );
    if (!document) {
        return { percentage: 0, reason: "Linked document not found" };
    }
    if (document.verificationStatus === "rejected") {
        return { percentage: 0, reason: "Evidence was rejected" };
    }
    if (isExpired(document.expiryDate, currentDate)) {
        return { percentage: 0, reason: "Evidence has expired" };
    }
    if (document.verificationStatus === "verified") {
        return { percentage: 100, reason: "Evidence verified by admin" };
    }

    return { percentage: 50, reason: "Evidence is unverified" };
};

const findTrainerSkill = (requiredSkill, trainerSkills) =>
    trainerSkills.find((skill) =>
        sameReference(requiredSkill.skill, skill.skill)
    ) || trainerSkills.find((skill) =>
        sameReference(requiredSkill.competency, skill.competency)
    ) || trainerSkills.find((skill) =>
        typeof skill.name === "string" &&
        typeof requiredSkill.name === "string" &&
        skill.name.trim().toLowerCase() === requiredSkill.name.trim().toLowerCase()
    );

const getRequiredLevel = (skillLevel, minimumCompetencyLevel) => {
    const skillValue = proficiencyLevels[skillLevel] || proficiencyLevels.intermediate;
    const competencyValue = proficiencyLevels[minimumCompetencyLevel] || 1;
    const requiredValue = Math.max(skillValue, competencyValue);
    return Object.keys(proficiencyLevels).find(
        (level) => proficiencyLevels[level] === requiredValue
    );
};

// Calculate trainer skill matching
const calculateSkillMatch = (
    requiredSkills,
    trainerSkills,
    trainerDocuments = [],
    minimumCompetencyLevel = "beginner",
    currentDate = new Date()
) => {
    const matchedSkills = [];
    const missingSkills = [];
    const proficiencyGaps = [];
    const mandatoryFailures = [];
    const mandatoryChecks = [];
    const competencyLevelScores = [];
    const competencyLevelResults = [];
    let evidenceTotal = 0;

    for (const requiredSkill of requiredSkills) {
        const trainerSkill = findTrainerSkill(requiredSkill, trainerSkills);

        if (!trainerSkill) {
            missingSkills.push({
                name: requiredSkill.name,
                reason: "Skill not found in trainer profile",
                isMandatory: requiredSkill.isMandatory,
            });

            if (requiredSkill.isMandatory) {
                mandatoryFailures.push(requiredSkill.name);
                mandatoryChecks.push({
                    condition: `Required skill: ${requiredSkill.name}`,
                    passed: false,
                    reason: "skill not found in trainer profile",
                });
            }
            competencyLevelResults.push({
                name: requiredSkill.name,
                trainerProficiency: null,
                meetsMinimumCompetencyLevel: false,
            });

            continue;
        }

        const requiredLevel = getRequiredLevel(requiredSkill.minimumProficiency, "beginner");
        const competencyRequiredLevel = getRequiredLevel(
            requiredSkill.minimumProficiency,
            minimumCompetencyLevel
        );
        const trainerLevelValue = proficiencyLevels[trainerSkill.proficiency] || 0;
        const requiredLevelValue = proficiencyLevels[requiredLevel];
        const competencyRequiredValue = proficiencyLevels[competencyRequiredLevel];
        const proficiencyMet = trainerLevelValue >= requiredLevelValue;
        const competencyPercentage = trainerLevelValue
            ? Math.min((trainerLevelValue / competencyRequiredValue) * 100, 100)
            : 0;
        const meetsMinimumCompetencyLevel = hasRequiredProficiency(
            trainerSkill.proficiency,
            minimumCompetencyLevel
        );
        const evidence = getEvidence(
            trainerSkill.document,
            trainerDocuments,
            currentDate
        );
        evidenceTotal += evidence.percentage;
        competencyLevelScores.push(competencyPercentage);
        competencyLevelResults.push({
            name: requiredSkill.name,
            trainerProficiency: trainerSkill.proficiency,
            requiredMinimumLevel: competencyRequiredLevel,
            meetsMinimumCompetencyLevel,
        });

        matchedSkills.push({
            name: requiredSkill.name,
            trainerProficiency: trainerSkill.proficiency,
            requiredProficiency: requiredLevel,
            competencyRequiredLevel,
            isMandatory: requiredSkill.isMandatory,
            proficiencyMet,
            competencyMatchPercentage: Number(competencyPercentage.toFixed(2)),
            evidencePercentage: evidence.percentage,
            evidenceReason: evidence.reason,
        });

        if (!proficiencyMet) {
            proficiencyGaps.push({
                name: requiredSkill.name,
                trainerProficiency: trainerSkill.proficiency,
                requiredProficiency: requiredLevel,
                isMandatory: requiredSkill.isMandatory,
            });

            if (requiredSkill.isMandatory) {
                mandatoryFailures.push(requiredSkill.name);
            }
        }
        if (requiredSkill.isMandatory && evidence.percentage === 0) {
            mandatoryFailures.push(
                `${requiredSkill.name}: ${evidence.reason.toLowerCase()}`
            );
        }
        if (requiredSkill.isMandatory) {
            mandatoryChecks.push({
                condition: `Required skill: ${requiredSkill.name}`,
                passed: proficiencyMet && evidence.percentage > 0,
                reason: !proficiencyMet
                    ? `proficiency is below ${requiredLevel}`
                    : evidence.reason,
            });
        }
    }

    const totalSkills = requiredSkills.length;
    const requiredSkillsMatchPercentage =
        totalSkills === 0
            ? 100
            : evidenceTotal / totalSkills;
    const competencyMatchPercentage =
        totalSkills === 0
            ? 100
            : competencyLevelScores.reduce((sum, score) => sum + score, 0) / totalSkills;

    return {
        matchedSkills,
        missingSkills,
        proficiencyGaps,
        mandatoryFailures,
        mandatoryChecks,
        competencyLevelScores: competencyLevelScores.map((score) =>
            Number(score.toFixed(2))
        ),
        competencyLevelResults,
        requiredSkillsMatchPercentage: Number(
            requiredSkillsMatchPercentage.toFixed(2)
        ),
        competencyMatchPercentage: Number(
            competencyMatchPercentage.toFixed(2)
        ),
    };
};

// Calculate trainer qualification matching
const calculateQualificationMatch = (
    requiredQualifications,
    trainerQualifications,
    trainerDocuments = [],
    currentDate = new Date()
) => {
    const matchedQualifications = [];
    const missingQualifications = [];
    const evidenceResults = [];

    for (const requiredQualification of requiredQualifications) {
        const matchingQualifications = trainerQualifications.filter((qualification) =>
            typeof qualification.degree === "string" &&
            qualification.degree.trim().toLowerCase() ===
            requiredQualification.trim().toLowerCase()
        );
        const scoredQualifications = matchingQualifications.map((qualification) => ({
            qualification,
            evidence: getEvidence(
                qualification.document,
                trainerDocuments,
                currentDate
            ),
        }));
        scoredQualifications.sort(
            (left, right) => right.evidence.percentage - left.evidence.percentage
        );
        const bestMatch = scoredQualifications[0];

        if (bestMatch && bestMatch.evidence.percentage > 0) {
            matchedQualifications.push({
                required: requiredQualification,
                degree: bestMatch.qualification.degree,
                institution: bestMatch.qualification.institution,
                evidencePercentage: bestMatch.evidence.percentage,
                evidenceReason: bestMatch.evidence.reason,
            });
            evidenceResults.push({
                required: requiredQualification,
                evidencePercentage: bestMatch.evidence.percentage,
                evidenceReason: bestMatch.evidence.reason,
            });
        } else {
            missingQualifications.push(requiredQualification);
            evidenceResults.push({
                required: requiredQualification,
                evidencePercentage: 0,
                evidenceReason: bestMatch
                    ? bestMatch.evidence.reason
                    : "Qualification not found",
            });
        }
    }

    const totalQualifications = requiredQualifications.length;
    const matchPercentage = totalQualifications === 0
        ? 100
        : evidenceResults.reduce(
            (sum, result) => sum + result.evidencePercentage,
            0
        ) / totalQualifications;

    return {
        matchedQualifications,
        missingQualifications,
        evidenceResults,
        matchPercentage: Number(matchPercentage.toFixed(2)),
    };
};

// Calculate trainer experience matching
const calculateExperienceMatch = (requiredExperience, trainerExperience) => {
    // No minimum experience required
    if (requiredExperience === 0) {
        return {
            required: 0,
            actual: trainerExperience,
            matchPercentage: 100,
            isEligible: true,
        };
    }

    // Calculate experience matching percentage
    const matchPercentage = Math.min(
        (trainerExperience / requiredExperience) * 100,
        100
    );

    return {
        required: requiredExperience,
        actual: trainerExperience,
        matchPercentage: Number(matchPercentage.toFixed(2)),
        isEligible: trainerExperience >= requiredExperience,
    };
};

// Calculate trainer certification matching
const calculateCertificationMatch = (
    requiredCertifications,
    trainerCertificates,
    trainerDocuments = [],
    currentDate = new Date()
) => {
    const matchedCertifications = [];
    const missingCertifications = [];
    const evidenceResults = [];

    for (const requiredCertification of requiredCertifications) {
        const matchingCertificates = trainerCertificates.filter((certificate) =>
            typeof certificate.title === "string" &&
            certificate.title.trim().toLowerCase() ===
            requiredCertification.trim().toLowerCase()
        );
        const scoredCertificates = matchingCertificates.map((certificate) => ({
            certificate,
            evidence: getEvidence(
                certificate.document,
                trainerDocuments,
                currentDate,
                certificate.expiryDate
            ),
        }));
        scoredCertificates.sort(
            (left, right) => right.evidence.percentage - left.evidence.percentage
        );
        const bestMatch = scoredCertificates[0];

        if (bestMatch && bestMatch.evidence.percentage > 0) {
            matchedCertifications.push({
                title: requiredCertification,
                issuingOrganization: bestMatch.certificate.issuingOrganization,
                isVerified: bestMatch.evidence.percentage === 100,
                evidencePercentage: bestMatch.evidence.percentage,
                evidenceReason: bestMatch.evidence.reason,
                expiryDate: bestMatch.certificate.expiryDate || null,
            });
            evidenceResults.push({
                title: requiredCertification,
                evidencePercentage: bestMatch.evidence.percentage,
                evidenceReason: bestMatch.evidence.reason,
            });
        } else {
            missingCertifications.push({
                title: requiredCertification,
                reason: bestMatch
                    ? bestMatch.evidence.reason
                    : "Certificate not found",
            });
            evidenceResults.push({
                title: requiredCertification,
                evidencePercentage: 0,
                evidenceReason: bestMatch
                    ? bestMatch.evidence.reason
                    : "Certificate not found",
            });
        }
    }

    const totalCertifications = requiredCertifications.length;
    const matchPercentage = totalCertifications === 0
        ? 100
        : evidenceResults.reduce(
            (sum, result) => sum + result.evidencePercentage,
            0
        ) / totalCertifications;

    return {
        matchedCertifications,
        missingCertifications,
        evidenceResults,
        matchPercentage: Number(matchPercentage.toFixed(2)),
    };
};

// Calculate weighted score based on scoring weights and match results
const calculateWeightedScore = (scoringWeights, matchResults) => {
    const weights = mergeScoringWeights(
        DEFAULT_SCORING_WEIGHTS,
        scoringWeights || {}
    );
    const categories = [
        {
            key: "competencyMatch",
            percentage: matchResults.competencyMatchPercentage,
        },
        {
            key: "requiredSkills",
            percentage: matchResults.requiredSkillsMatchPercentage,
        },
        {
            key: "qualification",
            percentage: matchResults.qualificationMatchPercentage,
        },
        {
            key: "industryExperience",
            percentage: matchResults.industryExperienceMatchPercentage,
        },
        {
            key: "teachingExperience",
            percentage: matchResults.teachingExperienceMatchPercentage,
        },
        {
            key: "certification",
            percentage: matchResults.certificationMatchPercentage,
        },
    ];

    const scoreBreakdown = {};
    let totalScore = 0;

    for (const category of categories) {
        const weight = weights[category.key];

        const earnedScore = (category.percentage / 100) * weight;

        scoreBreakdown[category.key] = {
            matchPercentage: category.percentage,
            weight,
            earnedScore: Number(earnedScore.toFixed(2)),
        };

        totalScore += earnedScore;
    }

    return {
        totalScore: Number(totalScore.toFixed(2)),
        scoreBreakdown,
    };
};

const mergeUniqueNames = (...nameLists) => {
    const unique = new Map();
    for (const name of nameLists.flat()) {
        if (typeof name === "string" && name.trim()) {
            const trimmed = name.trim();
            unique.set(trimmed.toLowerCase(), trimmed);
        }
    }
    return [...unique.values()];
};

const getMatchCategory = (score, isEligible) => {
    if (!isEligible) {
        return score >= 50 ? "Partial Match" : "No Match";
    }
    if (score >= 75) {
        return "Strong Match";
    }
    return score >= 50 ? "Partial Match" : "No Match";
};

const calculateTrainerMatch = (
    requirement,
    trainerProfile,
    currentDate = new Date()
) => {
    const competencyLevel = requirement.minimumCompetencyLevel?.level || "beginner";
    const skillResults = calculateSkillMatch(
        requirement.requiredSkills || [],
        trainerProfile.skills || [],
        trainerProfile.documents || [],
        competencyLevel,
        currentDate
    );

    const mandatoryQualifications = requirement.mandatoryQualifications || [];
    const requiredQualifications = mergeUniqueNames(
        requirement.requiredQualifications || [],
        mandatoryQualifications
    );
    const qualificationResults = calculateQualificationMatch(
        requiredQualifications,
        trainerProfile.qualifications || [],
        trainerProfile.documents || [],
        currentDate
    );

    const industryExperienceResults = calculateExperienceMatch(
        requirement.minimumIndustryExperience || 0,
        trainerProfile.industryExperience || 0
    );

    const teachingExperienceResults = calculateExperienceMatch(
        requirement.minimumTeachingExperience || 0,
        trainerProfile.teachingExperience || 0
    );

    const mandatoryCertifications = requirement.mandatoryCertifications || [];
    const requiredCertifications = mergeUniqueNames(
        requirement.requiredCertifications || [],
        mandatoryCertifications
    );
    const certificationResults = calculateCertificationMatch(
        requiredCertifications,
        trainerProfile.certificates || [],
        trainerProfile.documents || [],
        currentDate
    );

    const matchResults = {
        competencyMatchPercentage:
            skillResults.competencyMatchPercentage,

        requiredSkillsMatchPercentage:
            skillResults.requiredSkillsMatchPercentage,

        qualificationMatchPercentage:
            qualificationResults.matchPercentage,

        industryExperienceMatchPercentage:
            industryExperienceResults.matchPercentage,

        teachingExperienceMatchPercentage:
            teachingExperienceResults.matchPercentage,

        certificationMatchPercentage:
            certificationResults.matchPercentage,
    };

    const scoringResults = calculateWeightedScore(
        requirement.scoringWeights,
        matchResults
    );

    const mandatoryConditions = {
        passed: [],
        failed: [],
    };
    const recordMandatoryCondition = (condition, passed, reason = "") => {
        const description = passed || !reason
            ? condition
            : `${condition}: ${reason}`;
        (passed ? mandatoryConditions.passed : mandatoryConditions.failed)
            .push(description);
    };

    for (const check of skillResults.mandatoryChecks) {
        recordMandatoryCondition(check.condition, check.passed, check.reason);
    }

    const minimumCompetency = requirement.minimumCompetencyLevel || {};
    if (minimumCompetency.isMandatory) {
        const competencyLevelPassed = skillResults.competencyLevelResults.length > 0 &&
            skillResults.competencyLevelResults.every(
                (result) => result.meetsMinimumCompetencyLevel
            );
        recordMandatoryCondition(
            `Minimum competency level: ${minimumCompetency.level || "beginner"}`,
            competencyLevelPassed,
            competencyLevelPassed
                ? ""
                : "one or more required competencies are below the minimum level"
        );
    }

    if (requirement.minimumIndustryExperienceMandatory) {
        recordMandatoryCondition(
            `Minimum industry experience: ${requirement.minimumIndustryExperience || 0} years`,
            industryExperienceResults.isEligible,
            `trainer has ${industryExperienceResults.actual} years`
        );
    }
    if (requirement.minimumTeachingExperienceMandatory) {
        recordMandatoryCondition(
            `Minimum teaching experience: ${requirement.minimumTeachingExperience || 0} years`,
            teachingExperienceResults.isEligible,
            `trainer has ${teachingExperienceResults.actual} years`
        );
    }

    for (const name of mandatoryQualifications) {
        const evidence = qualificationResults.evidenceResults.find(
            (result) => result.required.toLowerCase() === name.trim().toLowerCase()
        );
        recordMandatoryCondition(
            `Qualification: ${name}`,
            Boolean(evidence && evidence.evidencePercentage > 0),
            evidence?.evidenceReason || "qualification not found"
        );
    }
    for (const name of mandatoryCertifications) {
        const evidence = certificationResults.evidenceResults.find(
            (result) => result.title.toLowerCase() === name.trim().toLowerCase()
        );
        recordMandatoryCondition(
            `Certification: ${name}`,
            Boolean(evidence && evidence.evidencePercentage > 0),
            evidence?.evidenceReason || "certification not found"
        );
    }

    const mandatoryFailures = [...new Set(mandatoryConditions.failed)];
    const isEligible = mandatoryFailures.length === 0;
    const category = getMatchCategory(scoringResults.totalScore, isEligible);

    return {
        totalScore: scoringResults.totalScore,
        isEligible,
        status: isEligible ? "eligible" : "ineligible",
        category,
        mandatoryFailures,
        mandatoryConditions,
        scoreBreakdown: scoringResults.scoreBreakdown,
        matchResults,
        details: {
            skills: skillResults,
            qualifications: qualificationResults,
            industryExperience: industryExperienceResults,
            teachingExperience: teachingExperienceResults,
            certifications: certificationResults,
        },
    };
};

// helper to prepare matching data for MongoDB
const prepareTrainerMatchData = (requirementId, trainerId, matchResults) => {
    const {
        category,
        details,
        mandatoryFailures,
        scoreBreakdown,
    } = matchResults;

    const matchedSkills = details.skills.matchedSkills.map(
        (skill) => skill.name
    );

    const matchReasons = [];

    if (matchedSkills.length > 0) {
        matchReasons.push(
            `Matched skills: ${matchedSkills.join(", ")}`
        );
    }

    if (details.skills.missingSkills.length > 0) {
        matchReasons.push(
            `Missing skills: ${details.skills.missingSkills
                .map((skill) => skill.name)
                .join(", ")}`
        );
    }

    if (details.skills.proficiencyGaps.length > 0) {
        matchReasons.push(
            `Proficiency gaps: ${details.skills.proficiencyGaps
                .map((skill) => skill.name)
                .join(", ")}`
        );
    }
    if (details.qualifications.missingQualifications.length > 0) {
        matchReasons.push(
            `Missing or unsupported qualifications: ${details.qualifications.missingQualifications.join(", ")}`
        );
    }
    if (details.certifications.missingCertifications.length > 0) {
        matchReasons.push(
            `Missing, unverified, rejected, or expired certifications: ${details.certifications.missingCertifications
                .map((certificate) => `${certificate.title} (${certificate.reason})`)
                .join(", ")}`
        );
    }
    const evidenceNotes = [
        ...details.skills.matchedSkills
            .filter((skill) => skill.evidencePercentage < 100)
            .map((skill) =>
                `${skill.name}: ${skill.evidencePercentage}% (${skill.evidenceReason})`
            ),
        ...details.qualifications.evidenceResults
            .filter((result) => result.evidencePercentage < 100)
            .map((result) =>
                `${result.required}: ${result.evidencePercentage}% (${result.evidenceReason})`
            ),
        ...details.certifications.evidenceResults
            .filter((result) => result.evidencePercentage < 100)
            .map((result) =>
                `${result.title}: ${result.evidencePercentage}% (${result.evidenceReason})`
            ),
    ];
    if (evidenceNotes.length > 0) {
        matchReasons.push(`Evidence notes: ${evidenceNotes.join("; ")}`);
    }
    if (mandatoryFailures.length > 0) {
        matchReasons.push(
            `Mandatory conditions failed: ${mandatoryFailures.join("; ")}`
        );
    } else {
        matchReasons.push("All mandatory conditions passed");
    }
    matchReasons.push(
        `Match score: ${matchResults.totalScore.toFixed(2)} (${category})`
    );
    const criterionLabels = {
        competencyMatch: "Competency level",
        requiredSkills: "Skills evidence",
        qualification: "Qualification evidence",
        industryExperience: "Industry experience",
        teachingExperience: "Teaching experience",
        certification: "Certification evidence",
    };
    for (const [criterion, score] of Object.entries(scoreBreakdown)) {
        matchReasons.push(
            `${criterionLabels[criterion]}: ${score.matchPercentage}% match, ${score.earnedScore}/${score.weight} weighted points`
        );
    }

    return {
        trainingRequirement: requirementId,
        trainer: trainerId,

        matchScore: matchResults.totalScore,
        isEligible: matchResults.isEligible,
        category,
        mandatoryFailures,
        mandatoryConditions: {
            passed: matchResults.mandatoryConditions.passed,
            failed: matchResults.mandatoryConditions.failed,
        },

        scoreBreakdown,

        matchedSkills,

        missingSkills: details.skills.missingSkills,

        proficiencyGaps: details.skills.proficiencyGaps,

        missingQualifications: details.qualifications.missingQualifications,

        missingCertifications: details.certifications.missingCertifications,

        experienceDetails: {
            industry: details.industryExperience,
            teaching: details.teachingExperience,
        },

        matchReasons,

        evaluatedAt: new Date(),
    };
};

const findWithSession = (query, session) =>
    session ? query.session(session) : query;

// Recalculate one trainer against the current requirement and account state.
// This is intentionally built on calculateTrainerMatch so selection never has
// a second, divergent evidence-scoring implementation.
const calculateCurrentTrainerMatch = async ({
    requirement,
    requirementId,
    trainerId,
    session,
}) => {
    const currentRequirement = requirement || await findWithSession(
        TrainingRequirement.findById(requirementId),
        session
    );

    if (!currentRequirement) return null;

    const [trainer, trainerProfile] = await Promise.all([
        findWithSession(
            User.findById(trainerId).select(
                "fullName email role emailStatus approvalStatus accountStatus"
            ),
            session
        ),
        findWithSession(
            TrainerProfile.findOne({ userId: trainerId }),
            session
        ),
    ]);

    const profileForMatching = trainerProfile || {
        skills: [],
        qualifications: [],
        certificates: [],
        documents: [],
        industryExperience: 0,
        teachingExperience: 0,
    };
    const matchResults = calculateTrainerMatch(
        currentRequirement,
        profileForMatching,
        new Date()
    );
    const accountFailures = [];

    if (!trainer || trainer.role !== "trainer") {
        accountFailures.push("Trainer account is not a trainer account");
    }
    if (!trainer || trainer.emailStatus !== "verified") {
        accountFailures.push("Trainer email is not verified");
    }
    if (!trainer || trainer.approvalStatus !== "approved") {
        accountFailures.push("Trainer approval is not approved");
    }
    if (!trainer || trainer.accountStatus !== "active") {
        accountFailures.push("Trainer account is not active");
    }
    if (!trainerProfile) {
        accountFailures.push("Trainer profile not found");
    }

    const mandatoryFailures = [
        ...new Set([...matchResults.mandatoryFailures, ...accountFailures]),
    ];
    const isEligible = matchResults.isEligible && mandatoryFailures.length === 0;
    const refreshedResults = {
        ...matchResults,
        isEligible,
        status: isEligible ? "eligible" : "ineligible",
        category: getMatchCategory(matchResults.totalScore, isEligible),
        mandatoryFailures,
        mandatoryConditions: {
            passed: matchResults.mandatoryConditions.passed,
            failed: mandatoryFailures,
        },
    };
    const matchData = prepareTrainerMatchData(
        currentRequirement._id,
        trainerId,
        refreshedResults
    );

    return {
        requirement: currentRequirement,
        trainer,
        trainerProfile,
        matchResults: refreshedResults,
        matchData,
    };
};

const getTrainerMatches = async (requirementId, { allowAssigned = false } = {}) => {
    const requirement = await TrainingRequirement.findById(requirementId);

    if (!requirement) {
        throw new ApiError(404, "Training requirement not found");
    }
    if (!allowAssigned && ["assigned", "closed"].includes(requirement.status)) {
        throw new ApiError(
            409,
            "Cannot calculate matches for an assigned or closed requirement"
        );
    }

    // 2. Find trainer profiles and populate their user details
    const trainerProfiles = await TrainerProfile.find().populate({
        path: "userId",
        match: {
            role: "trainer",
            emailStatus: "verified",
            approvalStatus: "approved",
            accountStatus: "active",
        },
        select: "fullName email role emailStatus approvalStatus accountStatus",
    });

    // 3. Remove profiles whose users don't meet the conditions
    const approvedTrainers = trainerProfiles.filter(
        (profile) => profile.userId !== null
    );

    // 4. Calculate matching scores for each trainer
    const trainerMatches = approvedTrainers.map((profile) => {
        const matchResults = calculateTrainerMatch(requirement, profile);

        return {
            trainerId: profile.userId._id,
            fullName: profile.userId.fullName,
            email: profile.userId.email,
            ...matchResults,
        };
    });

    // 5. Sort eligible trainers first, then by highest score
    trainerMatches.sort((a, b) => {
        if (a.isEligible !== b.isEligible) {
            return a.isEligible ? -1 : 1;
        }

        return b.totalScore - a.totalScore;
    });


    // Save or update trainer matching results in MongoDB
    const operations = trainerMatches.map((trainer) => {
        const matchData = prepareTrainerMatchData(
            requirement._id,
            trainer.trainerId,
            trainer
        );

        return {
            updateOne: {
                filter: {
                    trainingRequirement: requirement._id,
                    trainer: trainer.trainerId,
                },

                update: {
                    // Keep the admin's shortlist/selection decision untouched.
                    $set: matchData,
                },

                upsert: true,
            },
        };
    });

    if (operations.length > 0) {
        await TrainerMatch.bulkWrite(operations);
    }

    return {
        requirementId: requirement._id,
        requirementTitle: requirement.title,
        assignedTrainer: requirement.assignedTrainer,
        totalTrainers: trainerMatches.length,
        eligibleTrainers: trainerMatches.filter(
            (trainer) => trainer.isEligible
        ).length,
        trainers: trainerMatches,
    };
};

module.exports = {
    calculateSkillMatch,
    calculateQualificationMatch,
    calculateExperienceMatch,
    calculateCertificationMatch,
    calculateWeightedScore,
    calculateTrainerMatch,
    getMatchCategory,
    prepareTrainerMatchData,
    calculateCurrentTrainerMatch,
    getTrainerMatches
};
