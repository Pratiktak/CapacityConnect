const TrainerProfile = require("../models/trainerProfile.model.js");
const TrainingRequirement = require("../models/traningRequirement.model.js");
const TrainerMatch = require("../models/trainerMatch.model.js");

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

// Calculate trainer skill matching
const calculateSkillMatch = (requiredSkills, trainerSkills) => {
    const matchedSkills = [];
    const missingSkills = [];
    const proficiencyGaps = [];
    const mandatoryFailures = [];

    for (const requiredSkill of requiredSkills) {
        const trainerSkill = trainerSkills.find((skill) =>
            skill.name.trim().toLowerCase() ===
            requiredSkill.name.trim().toLowerCase()
        );

        // Check whether the trainer has this skill at all
        if (!trainerSkill) {
            missingSkills.push({
                name: requiredSkill.name,
                reason: "Skill not found in trainer profile",
                isMandatory: requiredSkill.isMandatory,
            });

            if (requiredSkill.isMandatory) {
                mandatoryFailures.push(requiredSkill.name);
            }

            continue;
        }

        // Check whether the trainer has the required proficiency
        const proficiencyMet = hasRequiredProficiency(
            trainerSkill.proficiency,
            requiredSkill.minimumProficiency
        );

        // Skill exists, so count it as a matched skill
        matchedSkills.push({
            name: requiredSkill.name,
            trainerProficiency: trainerSkill.proficiency,
            requiredProficiency: requiredSkill.minimumProficiency,
            isMandatory: requiredSkill.isMandatory,
            proficiencyMet,
        });

        // Skill exists, but proficiency is insufficient
        if (!proficiencyMet) {
            proficiencyGaps.push({
                name: requiredSkill.name,
                trainerProficiency: trainerSkill.proficiency,
                requiredProficiency: requiredSkill.minimumProficiency,
                isMandatory: requiredSkill.isMandatory,
            });

            if (requiredSkill.isMandatory) {
                mandatoryFailures.push(requiredSkill.name);
            }
        }
    }

    const totalSkills = requiredSkills.length;

    // Measures whether the trainer possesses the required skills
    const requiredSkillsMatchPercentage =
        totalSkills === 0
            ? 100
            : (matchedSkills.length / totalSkills) * 100;

    // Measures whether the trainer meets the required proficiency
    const competencyMatchPercentage =
        totalSkills === 0
            ? 100
            : ((matchedSkills.length - proficiencyGaps.length) / totalSkills) * 100;

    return {
        matchedSkills,
        missingSkills,
        proficiencyGaps,
        mandatoryFailures,
        requiredSkillsMatchPercentage: Number(
            requiredSkillsMatchPercentage.toFixed(2)
        ),
        competencyMatchPercentage: Number(
            competencyMatchPercentage.toFixed(2)
        ),
    };
};

// Calculate trainer qualification matching
const calculateQualificationMatch = (requiredQualifications, trainerQualifications) => {
    const matchedQualifications = [];
    const missingQualifications = [];

    for (const requiredQualification of requiredQualifications) {
        // Find matching qualification (case-insensitive)
        const trainerQualification = trainerQualifications.find((qualification) =>
            qualification.degree.trim().toLowerCase() ===
            requiredQualification.trim().toLowerCase()
        );

        if (trainerQualification) {
            matchedQualifications.push({
                required: requiredQualification,
                degree: trainerQualification.degree,
                institution: trainerQualification.institution,
            });
        } else {
            missingQualifications.push(requiredQualification);
        }
    }

    const totalQualifications = requiredQualifications.length;

    // No qualification requirement means no penalty
    const matchPercentage =
        totalQualifications === 0
            ? 100
            : (matchedQualifications.length / totalQualifications) * 100;

    return {
        matchedQualifications,
        missingQualifications,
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
const calculateCertificationMatch = (requiredCertifications, trainerCertificates) => {
    const matchedCertifications = [];
    const missingCertifications = [];

    const currentDate = new Date();

    for (const requiredCertification of requiredCertifications) {
        // Find certificates with matching titles
        const matchingCertificates = trainerCertificates.filter((certificate) =>
            certificate.title.trim().toLowerCase() === requiredCertification.trim().toLowerCase()
        );

        // Find a verified and non-expired certificate
        const validCertificate = matchingCertificates.find((certificate) => {
            const isVerified = certificate.isVerified === true;

            const isNotExpired =
                !certificate.expiryDate ||
                new Date(certificate.expiryDate) >= currentDate;

            return isVerified && isNotExpired;
        }
        );

        if (validCertificate) {
            matchedCertifications.push({
                title: requiredCertification,
                issuingOrganization:
                    validCertificate.issuingOrganization,
                isVerified: true,
                expiryDate: validCertificate.expiryDate || null,
            });

        } else {
            let reason = "Certificate not found";

            if (matchingCertificates.length > 0) {
                const verifiedCertificate = matchingCertificates.find(
                    (certificate) => certificate.isVerified === true
                );

                if (!verifiedCertificate) {
                    reason = "Certificate is not verified";
                } else {
                    reason = "Certificate has expired";
                }
            }

            missingCertifications.push({
                title: requiredCertification,
                reason,
            });
        }
    }

    const totalCertifications = requiredCertifications.length;

    const matchPercentage =
        totalCertifications === 0
            ? 100
            : (matchedCertifications.length / totalCertifications) * 100;

    return {
        matchedCertifications,
        missingCertifications,
        matchPercentage: Number(matchPercentage.toFixed(2)),
    };
};

// Calculate weighted score based on scoring weights and match results
const calculateWeightedScore = (scoringWeights, matchResults) => {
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
        const weight = scoringWeights[category.key] || 0;

        // Convert the match percentage into weighted points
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

const calculateTrainerMatch = (requirement, trainerProfile) => {
    // 1. Calculate skill and competency matching
    const skillResults = calculateSkillMatch(
        requirement.requiredSkills || [],
        trainerProfile.skills || []
    );

    // 2. Calculate qualification matching
    const qualificationResults = calculateQualificationMatch(
        requirement.requiredQualifications || [],
        trainerProfile.qualifications || []
    );

    // 3. Calculate industry experience matching
    const industryExperienceResults = calculateExperienceMatch(
        requirement.minimumIndustryExperience || 0,
        trainerProfile.industryExperience || 0
    );

    // 4. Calculate teaching experience matching
    const teachingExperienceResults = calculateExperienceMatch(
        requirement.minimumTeachingExperience || 0,
        trainerProfile.teachingExperience || 0
    );

    // 5. Calculate certification matching
    const certificationResults = calculateCertificationMatch(
        requirement.requiredCertifications || [],
        trainerProfile.certificates || []
    );

    // 6. Prepare all matching percentages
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

    // 7. Calculate final weighted score
    const scoringResults = calculateWeightedScore(
        requirement.scoringWeights,
        matchResults
    );

    // 8. Check mandatory skill failures
    const isEligible = skillResults.mandatoryFailures.length === 0;

    return {
        totalScore: scoringResults.totalScore,
        isEligible,
        status: isEligible ? "eligible" : "ineligible",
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
    const { details, scoreBreakdown } = matchResults;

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

    return {
        trainingRequirement: requirementId,
        trainer: trainerId,

        matchScore: matchResults.totalScore,
        isEligible: matchResults.isEligible,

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

const getTrainerMatches = async (requirementId) => {
    // 1. Find the training requirement
    const requirement = await TrainingRequirement.findById(requirementId);

    if (!requirement) {
        throw new Error("Training requirement not found");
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
    getTrainerMatches
};
