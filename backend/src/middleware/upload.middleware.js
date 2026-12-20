const multer = require("multer");
const path = require("node:path");

const MIME_EXTENSION_ALLOWLIST = Object.freeze({
    "application/pdf": [".pdf"],
    "application/vnd.ms-powerpoint": [".ppt"],
    "application/vnd.openxmlformats-officedocument.presentationml.presentation": [".pptx"],
    "application/msword": [".doc"],
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": [".docx"],
    "video/mp4": [".mp4"],
    "video/mpeg": [".mpeg", ".mpg"],
    "video/quicktime": [".mov"],
    "image/jpeg": [".jpg", ".jpeg"],
    "image/png": [".png"],
});

const configuredFileSize = (environmentName) => {
    const value = Number(process.env[environmentName]);
    return Number.isFinite(value) && value > 0
        ? Math.floor(value * 1024 * 1024)
        : 50 * 1024 * 1024;
};

const isFileWithinLimit = (fileSize, environmentName) =>
    Number(fileSize) <= configuredFileSize(environmentName);

const validateFile = (file, allowedMimeTypes) => {
    if (!allowedMimeTypes.includes(file.mimetype) || !MIME_EXTENSION_ALLOWLIST[file.mimetype]) {
        return "Unsupported file type";
    }

    const extension = path.extname(file.originalname || "").toLowerCase();
    if (!MIME_EXTENSION_ALLOWLIST[file.mimetype].includes(extension)) {
        return "File extension does not match the uploaded MIME type";
    }

    return null;
};

const fileFilterFor = (allowedMimeTypes) => (req, file, cb) => {
    const error = validateFile(file, allowedMimeTypes);
    return error ? cb(new Error(error)) : cb(null, true);
};

const allowedUploadMimeTypes = [
    "application/pdf",
    "application/vnd.ms-powerpoint",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "video/mp4",
    "video/mpeg",
    "video/quicktime",
];

const storage = multer.memoryStorage();

const fileFilter = fileFilterFor(allowedUploadMimeTypes);

const upload = multer({
    storage,
    fileFilter,
    limits: { fileSize: configuredFileSize("UPLOAD_MAX_FILE_SIZE_MB") },
});

const documentStorage = multer.memoryStorage();
const documentMimeTypes = [
    "application/pdf",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "image/jpeg",
    "image/png",
];

const documentUpload = multer({
    storage: documentStorage,
    fileFilter: fileFilterFor(documentMimeTypes),
    limits: {
        fileSize: configuredFileSize("DOCUMENT_UPLOAD_MAX_FILE_SIZE_MB"),
    },
});

module.exports = upload;
module.exports.documentUpload = documentUpload;
module.exports.MIME_EXTENSION_ALLOWLIST = MIME_EXTENSION_ALLOWLIST;
module.exports.validateFile = validateFile;
module.exports.configuredFileSize = configuredFileSize;
module.exports.isFileWithinLimit = isFileWithinLimit;
