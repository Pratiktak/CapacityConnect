const multer = require("multer");

const allowedMimeTypes = [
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

const fileFilter = (req, file, cb) => {
    if (allowedMimeTypes.includes(file.mimetype)) {
        return cb(null, true);
    }

    return cb(new Error("Unsupported file type"));
};

const upload = multer({
    storage,
    fileFilter,
    limits: {
        fileSize: 50 * 1024 * 1024, // 50 MB maximum
    },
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
    fileFilter: (req, file, cb) => {
        if (documentMimeTypes.includes(file.mimetype)) {
            return cb(null, true);
        }
        return cb(new Error("Unsupported file type"));
    },
    limits: {
        fileSize: 50 * 1024 * 1024,
    },
});

module.exports = upload;
module.exports.documentUpload = documentUpload;