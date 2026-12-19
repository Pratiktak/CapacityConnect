const Skill = require("../models/skill.model.js");
const Competency = require("../models/competency.model.js");
const TrainerProfile = require("../models/trainerProfile.model.js");
const TraineeProfile = require("../models/traineeProfile.model.js");
const TrainingRequirement = require("../models/traningRequirement.model.js");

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

const parsePagination = (query) => {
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

const createMasterCrud = (Model, modelName) => {
    const create = async (req, res) => {
        const name = req.body.name.trim();
        const normalizedName = name.toLowerCase();
        const existing = await Model.findOne({ normalizedName });

        if (existing) {
            return res.status(409).json({
                success: false,
                message: `${modelName} already exists`,
            });
        }

        const item = await Model.create({
            name,
            status: req.body.status || "active",
        });

        return res.status(201).json({
            success: true,
            message: `${modelName} created successfully`,
            data: item,
        });
    };

    const list = async (req, res) => {
        const search = typeof req.query.search === "string"
            ? req.query.search.trim()
            : "";
        const pagination = parsePagination(req.query);
        if (!pagination) {
            return res.status(400).json({
                success: false,
                message: "Invalid pagination parameters",
            });
        }
        const { page, limit } = pagination;
        const filter = {};

        if (search) {
            const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
            filter.normalizedName = new RegExp(escaped.toLowerCase(), "i");
        }
        if (req.query.status) {
            filter.status = req.query.status;
        }

        const [items, total] = await Promise.all([
            Model.find(filter)
                .sort({ name: 1 })
                .skip((page - 1) * limit)
                .limit(limit),
            Model.countDocuments(filter),
        ]);

        return res.status(200).json({
            success: true,
            message: `${modelName}s fetched successfully`,
            count: total,
            page,
            limit,
            totalPages: Math.ceil(total / limit),
            data: items,
        });
    };

    const getById = async (req, res) => {
        const id = req.params.competencyId || req.params.skillId || req.params.id;
        const item = await Model.findById(id);
        if (!item) {
            return res.status(404).json({
                success: false,
                message: `${modelName} not found`,
            });
        }
        return res.status(200).json({
            success: true,
            message: `${modelName} fetched successfully`,
            data: item,
        });
    };

    const update = async (req, res) => {
        const id = req.params.competencyId || req.params.skillId || req.params.id;
        const item = await Model.findById(id);
        if (!item) {
            return res.status(404).json({
                success: false,
                message: `${modelName} not found`,
            });
        }

        if (Object.prototype.hasOwnProperty.call(req.body, "name")) {
            item.name = req.body.name.trim();
        }
        if (Object.prototype.hasOwnProperty.call(req.body, "status")) {
            item.status = req.body.status;
        }

        await item.save();
        return res.status(200).json({
            success: true,
            message: `${modelName} updated successfully`,
            data: item,
        });
    };

    const remove = async (req, res) => {
        const itemId = req.params.competencyId || req.params.skillId || req.params.id;
        const item = await Model.findById(itemId);
        if (!item) {
            return res.status(404).json({
                success: false,
                message: `${modelName} not found`,
            });
        }

        const [trainerRef, traineeRef, requirementRef] = await Promise.all([
            TrainerProfile.exists({
                $or: [
                    { "skills.skill": item._id },
                    { "skills.competency": item._id },
                ],
            }),
            TraineeProfile.exists({
                $or: [
                    { "skills.skill": item._id },
                    { "skills.competency": item._id },
                ],
            }),
            TrainingRequirement.exists({
                $or: [
                    { "requiredSkills.skill": item._id },
                    { "requiredSkills.competency": item._id },
                ],
            }),
        ]);

        if (trainerRef || traineeRef || requirementRef) {
            return res.status(409).json({
                success: false,
                message: `${modelName} is referenced by profiles or requirements`,
            });
        }

        await Model.deleteOne({ _id: item._id });
        return res.status(200).json({
            success: true,
            message: `${modelName} deleted successfully`,
        });
    };

    return { create, list, getById, update, remove };
};

const competencyCrud = createMasterCrud(Competency, "Competency");
const skillCrud = createMasterCrud(Skill, "Skill");

module.exports = {
    createCompetency: competencyCrud.create,
    getCompetencies: competencyCrud.list,
    getCompetencyById: competencyCrud.getById,
    updateCompetency: competencyCrud.update,
    deleteCompetency: competencyCrud.remove,
    createSkill: skillCrud.create,
    getSkills: skillCrud.list,
    getSkillById: skillCrud.getById,
    updateSkill: skillCrud.update,
    deleteSkill: skillCrud.remove,
    parsePagination,
};
