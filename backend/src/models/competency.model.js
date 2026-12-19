const mongoose = require("mongoose");

const competencySchema = new mongoose.Schema(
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

competencySchema.pre("validate", function () {
    if (typeof this.name === "string") {
        this.normalizedName = this.name.trim().toLowerCase();
    }
});

const Competency = mongoose.model("Competency", competencySchema);
module.exports = Competency;
