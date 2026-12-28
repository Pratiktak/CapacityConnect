const mongoose = require("mongoose");

const achievementSchema = new mongoose.Schema(
    {
        title: { type: String, required: true, trim: true, maxlength: 200 },
        description: { type: String, required: true, trim: true, maxlength: 2000 },
        imageUrl: { type: String, default: null, trim: true, maxlength: 2048 },
        publicId: { type: String, default: null, trim: true, select: false },
        status: {
            type: String,
            enum: ["draft", "published", "archived"],
            default: "draft",
        },
        createdBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },
    },
    { timestamps: true }
);

const Achievement = mongoose.model("Achievement", achievementSchema);
module.exports = Achievement;
