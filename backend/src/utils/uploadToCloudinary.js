
const cloudinary = require("../config/cloudinary.js");
const { randomUUID } = require("node:crypto");
const path = require("node:path");

const sanitizeFileName = (fileName) => {
    const baseName = path.basename(fileName || "file")
        .replace(/\.[^/.]+$/, "")
        .replace(/[^a-zA-Z0-9_-]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 80);

    return baseName || "file";
};

const uploadFile = (
    fileBuffer,
    resourceType,
    originalFileName,
    folder = "capacity-connect/resources"
) => {
    return new Promise((resolve, reject) => {
        const cloudinaryResourceType =
            resourceType === "video" ? "video" : "raw";
        const sanitizedName = sanitizeFileName(originalFileName);
        const publicIdBase = `${randomUUID()}-${sanitizedName}`;
        const publicId = folder === "capacity-connect/certificates"
            ? `${publicIdBase}.pdf`
            : publicIdBase;

        const options = {
            resource_type: cloudinaryResourceType,
            folder,
            public_id: publicId,
            unique_filename: true,
            overwrite: false,
            context: `original_filename=${(originalFileName || "file").replace(/[=|]/g, "-")}`,
        };

        const stream = cloudinary.uploader.upload_stream(
            options,
            (error, result) => {
                if (error) {
                    console.error("Cloudinary error details:", error);
                    return reject(error);
                }

                resolve(result);
            }
        );

        stream.end(fileBuffer);
    });
};

module.exports = { uploadFile };
