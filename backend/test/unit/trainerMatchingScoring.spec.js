const {
    calculateCertificationMatch,
    calculateSkillMatch,
    calculateQualificationMatch,
    calculateTrainerMatch,
    calculateWeightedScore,
    getMatchCategory,
    getTrainerMatches,
} = require("../../src/services/trainerMatching.service.js");
const TrainingRequirement =
    require("../../src/models/traningRequirement.model.js");
const TrainerProfile =
    require("../../src/models/trainerProfile.model.js");
const TrainerMatch =
    require("../../src/models/trainerMatch.model.js");
const {
    DEFAULT_SCORING_WEIGHTS,
    mergeScoringWeights,
} = require("../../src/utils/scoringWeights.js");

const currentDate = new Date("2026-06-01T00:00:00.000Z");
const weights = { ...DEFAULT_SCORING_WEIGHTS };

const verifiedDocuments = [
    { _id: "skill-proof", verificationStatus: "verified", expiryDate: "2030-01-01" },
    { _id: "qualification-proof", verificationStatus: "verified" },
    { _id: "certificate-proof", verificationStatus: "verified", expiryDate: "2030-01-01" },
];

const fullyQualifiedProfile = () => ({
    skills: [{
        name: "Safety",
        skill: "safety-skill",
        competency: "safety-competency",
        proficiency: "expert",
        document: "skill-proof",
    }],
    qualifications: [{
        degree: "Safety Diploma",
        document: "qualification-proof",
    }],
    certificates: [{
        title: "First Aid",
        document: "certificate-proof",
        expiryDate: "2030-01-01",
    }],
    documents: verifiedDocuments,
    industryExperience: 5,
    teachingExperience: 4,
});

const requirement = (overrides = {}) => ({
    requiredSkills: [{
        name: "Safety",
        skill: "safety-skill",
        competency: "safety-competency",
        minimumProficiency: "advanced",
        isMandatory: false,
    }],
    requiredQualifications: ["Safety Diploma"],
    requiredCertifications: ["First Aid"],
    minimumCompetencyLevel: {
        level: "intermediate",
        isMandatory: false,
    },
    minimumIndustryExperience: 3,
    minimumIndustryExperienceMandatory: false,
    minimumTeachingExperience: 2,
    minimumTeachingExperienceMandatory: false,
    mandatoryQualifications: [],
    mandatoryCertifications: [],
    scoringWeights: weights,
    ...overrides,
});

describe("trainer matching scoring", () => {
    test("scores a fully verified match at 100 and returns a weighted breakdown", () => {
        const result = calculateTrainerMatch(
            requirement({
                minimumCompetencyLevel: { level: "advanced", isMandatory: true },
                minimumIndustryExperienceMandatory: true,
                minimumTeachingExperienceMandatory: true,
                mandatoryQualifications: ["Safety Diploma"],
                mandatoryCertifications: ["First Aid"],
                requiredSkills: [{
                    name: "Safety",
                    skill: "safety-skill",
                    competency: "safety-competency",
                    minimumProficiency: "advanced",
                    isMandatory: true,
                }],
            }),
            fullyQualifiedProfile(),
            currentDate
        );

        expect(result.totalScore).toBe(100);
        expect(result.isEligible).toBe(true);
        expect(result.category).toBe("Strong Match");
        expect(result.mandatoryConditions.failed).toEqual([]);
        expect(result.scoreBreakdown).toEqual({
            competencyMatch: { matchPercentage: 100, weight: 35, earnedScore: 35 },
            requiredSkills: { matchPercentage: 100, weight: 20, earnedScore: 20 },
            qualification: { matchPercentage: 100, weight: 10, earnedScore: 10 },
            industryExperience: { matchPercentage: 100, weight: 20, earnedScore: 20 },
            teachingExperience: { matchPercentage: 100, weight: 10, earnedScore: 10 },
            certification: { matchPercentage: 100, weight: 5, earnedScore: 5 },
        });
    });

    test("scores a partial competency and self-declared skill as Partial Match", () => {
        const profile = fullyQualifiedProfile();
        profile.skills[0].proficiency = "intermediate";
        delete profile.skills[0].document;

        const result = calculateTrainerMatch(
            requirement({
                requiredSkills: [{
                    name: "Safety",
                    skill: "safety-skill",
                    competency: "safety-competency",
                    minimumProficiency: "expert",
                    isMandatory: false,
                }],
            }),
            profile,
            currentDate
        );

        expect(result.matchResults.competencyMatchPercentage).toBe(50);
        expect(result.matchResults.requiredSkillsMatchPercentage).toBe(50);
        expect(result.totalScore).toBe(72.5);
        expect(result.category).toBe("Partial Match");
        expect(result.isEligible).toBe(true);
    });

    test("marks a missing mandatory skill ineligible and returns No Match below 50", () => {
        const result = calculateTrainerMatch(
            requirement({
                requiredSkills: [{
                    name: "Missing skill",
                    minimumProficiency: "advanced",
                    isMandatory: true,
                }],
                requiredQualifications: [],
                requiredCertifications: [],
                minimumIndustryExperience: 0,
                minimumTeachingExperience: 0,
            }),
            {
                skills: [],
                qualifications: [],
                certificates: [],
                documents: [],
                industryExperience: 0,
                teachingExperience: 0,
            },
            currentDate
        );

        expect(result.totalScore).toBe(45);
        expect(result.isEligible).toBe(false);
        expect(result.category).toBe("No Match");
        expect(result.mandatoryConditions.failed).toContain(
            "Required skill: Missing skill: skill not found in trainer profile"
        );
    });

    test("caps a high numerical score at Partial Match when a mandatory condition fails", () => {
        const result = calculateTrainerMatch(
            requirement({
                requiredSkills: [],
                requiredQualifications: [],
                requiredCertifications: [],
                minimumIndustryExperience: 5,
                minimumIndustryExperienceMandatory: true,
                minimumTeachingExperience: 0,
                minimumTeachingExperienceMandatory: false,
            }),
            {
                skills: [],
                qualifications: [],
                certificates: [],
                documents: [],
                industryExperience: 4,
                teachingExperience: 0,
            },
            currentDate
        );

        expect(result.totalScore).toBe(96);
        expect(result.isEligible).toBe(false);
        expect(result.category).toBe("Partial Match");
        expect(result.mandatoryConditions.failed).toEqual([
            "Minimum industry experience: 5 years: trainer has 4 years",
        ]);
    });

    test.each([
        ["verified", 100, null],
        ["pending", 50, null],
        ["rejected", 0, null],
        ["verified", 0, "2020-01-01"],
    ])(
        "applies %s/expired document evidence credit consistently to skills, qualifications and certifications",
        (verificationStatus, expectedCredit, expiryDate) => {
            const documents = [{
                _id: "proof",
                verificationStatus,
                ...(expiryDate ? { expiryDate } : {}),
            }];
            const skillResult = calculateSkillMatch(
                [{
                    name: "Safety",
                    minimumProficiency: "advanced",
                    isMandatory: false,
                }],
                [{ name: "Safety", proficiency: "expert", document: "proof" }],
                documents,
                "beginner",
                currentDate
            );
            const qualificationResult = calculateQualificationMatch(
                ["Safety Diploma"],
                [{ degree: "Safety Diploma", document: "proof" }],
                documents,
                currentDate
            );
            const certificationResult = calculateCertificationMatch(
                ["First Aid"],
                [{ title: "First Aid", document: "proof" }],
                documents,
                currentDate
            );

            expect(skillResult.requiredSkillsMatchPercentage).toBe(expectedCredit);
            expect(qualificationResult.matchPercentage).toBe(expectedCredit);
            expect(certificationResult.matchPercentage).toBe(expectedCredit);
        }
    );

    test("never counts a certificate expired on the certificate record", () => {
        const result = calculateCertificationMatch(
            ["First Aid"],
            [{
                title: "First Aid",
                document: "certificate-proof",
                expiryDate: "2020-01-01",
            }],
            verifiedDocuments,
            currentDate
        );

        expect(result.matchPercentage).toBe(0);
        expect(result.missingCertifications[0].reason).toBe("Evidence has expired");
    });

    test("validates default, partial-update and total scoring weights", () => {
        expect(mergeScoringWeights(undefined, {})).toEqual({
            competencyMatch: 35,
            requiredSkills: 20,
            qualification: 10,
            industryExperience: 20,
            teachingExperience: 10,
            certification: 5,
        });
        expect(mergeScoringWeights(weights, {
            competencyMatch: 30,
            industryExperience: 25,
        }).competencyMatch).toBe(30);
        expect(() => mergeScoringWeights(weights, {
            competencyMatch: 30,
        })).toThrow("Scoring weights must total exactly 100");
        expect(() => calculateWeightedScore(
            { ...weights, invalidWeight: 1 },
            {
                competencyMatchPercentage: 100,
                requiredSkillsMatchPercentage: 100,
                qualificationMatchPercentage: 100,
                industryExperienceMatchPercentage: 100,
                teachingExperienceMatchPercentage: 100,
                certificationMatchPercentage: 100,
            }
        )).toThrow("Invalid scoring weight: invalidWeight");
    });

    test("category boundaries are exact at 50 and 75", () => {
        expect(getMatchCategory(49.99, true)).toBe("No Match");
        expect(getMatchCategory(50, true)).toBe("Partial Match");
        expect(getMatchCategory(74.99, true)).toBe("Partial Match");
        expect(getMatchCategory(75, true)).toBe("Strong Match");
        expect(getMatchCategory(75, false)).toBe("Partial Match");
    });

    test("mandatory qualification failures make a trainer ineligible", () => {
        const result = calculateTrainerMatch(
            requirement({
                requiredSkills: [],
                requiredQualifications: [],
                minimumIndustryExperience: 0,
                minimumTeachingExperience: 0,
                requiredCertifications: [],
                mandatoryQualifications: ["Safety Diploma"],
            }),
            {
                skills: [],
                qualifications: [],
                certificates: [],
                documents: [],
                industryExperience: 0,
                teachingExperience: 0,
            },
            currentDate
        );

        expect(result.isEligible).toBe(false);
        expect(result.category).toBe("Partial Match");
        expect(result.mandatoryFailures.some((failure) =>
            failure.startsWith("Qualification: Safety Diploma")
        )).toBe(true);
    });

    test("mandatory certification failures make a trainer ineligible", () => {
        const result = calculateTrainerMatch(
            requirement({
                requiredSkills: [],
                requiredQualifications: [],
                minimumIndustryExperience: 0,
                minimumTeachingExperience: 0,
                requiredCertifications: [],
                mandatoryCertifications: ["First Aid"],
            }),
            {
                skills: [],
                qualifications: [],
                certificates: [],
                documents: [],
                industryExperience: 0,
                teachingExperience: 0,
            },
            currentDate
        );

        expect(result.isEligible).toBe(false);
        expect(result.category).toBe("Partial Match");
        expect(result.mandatoryFailures.some((failure) =>
            failure.startsWith("Certification: First Aid")
        )).toBe(true);
    });

    test("matches skills by Skill or Competency ObjectId before name fallback", () => {
        const skillId = "64a000000000000000000001";
        const competencyId = "64a000000000000000000002";
        const skillMatched = calculateSkillMatch(
            [{
                name: "Different required name",
                skill: skillId,
                minimumProficiency: "beginner",
                isMandatory: false,
            }],
            [{
                name: "Another trainer name",
                skill: { toString: () => skillId },
                proficiency: "advanced",
            }],
            [],
            "beginner",
            currentDate
        );
        const competencyMatched = calculateSkillMatch(
            [{
                name: "Different required name",
                competency: competencyId,
                minimumProficiency: "beginner",
                isMandatory: false,
            }],
            [{
                name: "Another trainer name",
                competency: { toString: () => competencyId },
                proficiency: "advanced",
            }],
            [],
            "beginner",
            currentDate
        );

        expect(skillMatched.matchedSkills).toHaveLength(1);
        expect(skillMatched.missingSkills).toHaveLength(0);
        expect(competencyMatched.matchedSkills).toHaveLength(1);
        expect(competencyMatched.missingSkills).toHaveLength(0);
    });

    test.each(["shortlisted", "selected", "rejected"])(
        "recalculation omits status so existing %s status is preserved",
        async (existingStatus) => {
            const originalFindById = TrainingRequirement.findById;
            const originalTrainerFind = TrainerProfile.find;
            const originalBulkWrite = TrainerMatch.bulkWrite;
            let bulkWriteOperations = null;
            let savedStatus = existingStatus;

            TrainingRequirement.findById = async () => ({
                _id: "64a000000000000000000010",
                title: "Safety requirement",
                status: "open",
                requiredSkills: [],
                requiredQualifications: [],
                requiredCertifications: [],
                minimumIndustryExperience: 0,
                minimumTeachingExperience: 0,
                scoringWeights: weights,
            });
            TrainerProfile.find = () => ({
                populate: async () => [{
                    userId: {
                        _id: "64a000000000000000000011",
                        fullName: "Trainer",
                        email: "trainer@example.test",
                    },
                    skills: [],
                    qualifications: [],
                    certificates: [],
                    documents: [],
                    industryExperience: 0,
                    teachingExperience: 0,
                }],
            });
            TrainerMatch.bulkWrite = async (operations) => {
                bulkWriteOperations = operations;
                if (!operations[0].updateOne.update.$set.status) {
                    savedStatus = existingStatus;
                }
            };

            try {
                await getTrainerMatches("64a000000000000000000010");
                expect(bulkWriteOperations).toHaveLength(1);
                expect(bulkWriteOperations[0].updateOne.update.$set)
                    .not.toHaveProperty("status");
                expect(bulkWriteOperations[0].updateOne.filter).toEqual({
                    trainingRequirement: "64a000000000000000000010",
                    trainer: "64a000000000000000000011",
                });
                expect(savedStatus).toBe(existingStatus);
            } finally {
                TrainingRequirement.findById = originalFindById;
                TrainerProfile.find = originalTrainerFind;
                TrainerMatch.bulkWrite = originalBulkWrite;
            }
        }
    );
});
