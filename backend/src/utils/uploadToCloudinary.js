
const cloudinary = require("../config/cloudinary.js");

const uploadFile = (
    fileBuffer,
    resourceType,
    originalFileName,
    folder = "capacity-connect/resources"
) => {
    return new Promise((resolve, reject) => {
        const cloudinaryResourceType =
            resourceType === "video" ? "video" : "raw";

        const options = {
            resource_type: cloudinaryResourceType,
            folder,
        };

        if (cloudinaryResourceType === "raw" && originalFileName) {
            options.public_id = originalFileName;
        }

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
