
const cloudinary = require("../config/cloudinary.js");
const { randomUUID } = require("node:crypto");
const path = require("node:path");
const sanitizeFileName = require("./sanitizeFileName.js");
const { summarizeCloudinaryError } = require("./cloudinaryErrorSummary.js");

const wrapCloudinaryUploadError = (providerError, operation = "upload") => {
    const error = new Error("Cloudinary upload failed");
    error.name = "CloudinaryUploadError";
    error.providerError = providerError;
    error.cloudinaryOperation = operation;
    const providerStatus = Number(providerError?.http_code);
    error.statusCode = providerStatus >= 400 && providerStatus < 500
        ? providerStatus
        : 502;
    return error;
};

const generateAuthenticatedPublicId = (originalFileName) => {
    const sanitizedName = sanitizeFileName(originalFileName);
    return `${randomUUID()}-${sanitizedName}`;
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
                    console.error(summarizeCloudinaryError(error, "upload"));
                    return reject(wrapCloudinaryUploadError(error, "upload"));
                }

                resolve(result);
            }
        );

        stream.end(fileBuffer);
    });
};

const uploadAuthenticatedFile = (
    fileBuffer,
    originalFileName,
    mimeType,
    publicId,
    folder = "capacity-connect/trainer-documents"
) => {
    return new Promise((resolve, reject) => {
        const isImage = typeof mimeType === "string" &&
            mimeType.startsWith("image/");
        const cloudinaryResourceType = isImage ? "image" : "raw";
        const sanitizedName = sanitizeFileName(originalFileName);
        const resolvedPublicId = publicId ||
            `${randomUUID()}-${sanitizedName}`;

        const options = {
            resource_type: cloudinaryResourceType,
            type: "authenticated",
            folder,
            public_id: resolvedPublicId,
            unique_filename: true,
            overwrite: false,
            context: `original_filename=${(originalFileName || "file").replace(/[=|]/g, "-")}`,
        };

        const stream = cloudinary.uploader.upload_stream(
            options,
            (error, result) => {
                if (error) {
                    console.error(summarizeCloudinaryError(error, "upload"));
                    return reject(wrapCloudinaryUploadError(error, "upload"));
                }
                resolve(result);
            }
        );

        stream.end(fileBuffer);
    });
};

const uploadPublicImage = (
    fileBuffer,
    originalFileName,
    publicId,
    folder = "capacity-connect/profile-images"
) => {
    return new Promise((resolve, reject) => {
        const sanitizedName = sanitizeFileName(originalFileName);
        const resolvedPublicId = publicId || `${randomUUID()}-${sanitizedName}`;
        const stream = cloudinary.uploader.upload_stream(
            {
                resource_type: "image",
                type: "upload",
                folder,
                public_id: resolvedPublicId,
                unique_filename: true,
                overwrite: false,
            },
            (error, result) => {
                if (error) {
                    console.error(summarizeCloudinaryError(error, "profile-image-upload"));
                    return reject(wrapCloudinaryUploadError(error, "profile-image-upload"));
                }
                resolve(result);
            }
        );
        stream.end(fileBuffer);
    });
};

const getAuthenticatedDocumentUrl = ({
    publicId,
    originalName,
    resourceType = "raw",
}) => {
    const extension = path.extname(originalName || "").replace(".", "").toLowerCase();
    const format = extension || (resourceType === "image" ? "jpg" : "pdf");

    return cloudinary.utils.private_download_url(publicId, format, {
        resource_type: resourceType,
        type: "authenticated",
        expires_at: Math.floor(Date.now() / 1000) + 300,
        attachment: false,
    });
};

const deleteAuthenticatedFile = ({
    publicId,
    resourceType = "raw",
}) => cloudinary.uploader.destroy(publicId, {
    resource_type: resourceType,
    type: "authenticated",
    invalidate: true,
});

const deleteLearningResourceFile = ({
    publicId,
    resourceType = "raw",
}) => cloudinary.uploader.destroy(publicId, {
    resource_type: resourceType,
    invalidate: true,
});

module.exports = {
    uploadFile,
    uploadAuthenticatedFile,
    uploadPublicImage,
    getAuthenticatedDocumentUrl,
    deleteAuthenticatedFile,
    deleteLearningResourceFile,
    generateAuthenticatedPublicId,
    isCloudinaryUploadError: (error) => error?.name === "CloudinaryUploadError",
    getCloudinaryProviderError: (error) => error?.providerError,
};
