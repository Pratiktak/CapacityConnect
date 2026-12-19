const mongoose = require("mongoose");

const skillSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            trim: true,
        },
        normalizedName: {
            type: String,
            required: true,
            unique: true,
            index: true,
        },
        status: {
            type: String,
            enum: ["active", "inactive"],
            default: "active",
        },
    },
    { timestamps: true }
);

skillSchema.pre("validate", function () {
    if (typeof this.name === "string") {
        this.normalizedName = this.name.trim().toLowerCase();
    }
});

const Skill = mongoose.model("Skill", skillSchema);
module.exports = Skill;
