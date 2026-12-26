const multer = require("multer");
const path = require("node:path");
const zlib = require("node:zlib");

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

const configuredFileSize = (environmentName, fallbackMb = 50) => {
    const value = Number(process.env[environmentName]);
    return Number.isFinite(value) && value > 0
        ? Math.floor(value * 1024 * 1024)
        : fallbackMb * 1024 * 1024;
};

const FILE_SIZE_LIMITS_MB = Object.freeze({
    image: 10,
    document: 50,
    video: 50,
});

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

const readUInt32LE = (buffer, offset) => buffer.readUInt32LE(offset);

const findEndOfCentralDirectory = (buffer) => {
    const signature = Buffer.from([0x50, 0x4b, 0x05, 0x06]);
    const start = Math.max(0, buffer.length - 0xffff - 22);
    for (let offset = buffer.length - 22; offset >= start; offset -= 1) {
        if (buffer.subarray(offset, offset + 4).equals(signature)) return offset;
    }
    return -1;
};

const readZipEntries = (buffer) => {
    if (!Buffer.isBuffer(buffer) || buffer.length < 22) return null;
    const endOffset = findEndOfCentralDirectory(buffer);
    if (endOffset < 0) return null;

    const entryCount = buffer.readUInt16LE(endOffset + 10);
    const centralDirectorySize = readUInt32LE(buffer, endOffset + 12);
    const centralDirectoryOffset = readUInt32LE(buffer, endOffset + 16);
    if (entryCount === 0xffff || centralDirectorySize === 0xffffffff || centralDirectoryOffset === 0xffffffff) return null;
    if (centralDirectoryOffset + centralDirectorySize > buffer.length) return null;

    const entries = new Map();
    let offset = centralDirectoryOffset;
    for (let index = 0; index < entryCount; index += 1) {
        if (offset + 46 > buffer.length || readUInt32LE(buffer, offset) !== 0x02014b50) return null;
        const flags = buffer.readUInt16LE(offset + 8);
        const compression = buffer.readUInt16LE(offset + 10);
        const compressedSize = readUInt32LE(buffer, offset + 20);
        const uncompressedSize = readUInt32LE(buffer, offset + 24);
        const nameLength = buffer.readUInt16LE(offset + 28);
        const extraLength = buffer.readUInt16LE(offset + 30);
        const commentLength = buffer.readUInt16LE(offset + 32);
        const localHeaderOffset = readUInt32LE(buffer, offset + 42);
        const nameStart = offset + 46;
        const entryEnd = nameStart + nameLength + extraLength + commentLength;
        if (entryEnd > buffer.length || localHeaderOffset + 30 > buffer.length) return null;

        const encoding = flags & 0x0800 ? "utf8" : "latin1";
        const name = buffer.subarray(nameStart, nameStart + nameLength).toString(encoding);
        entries.set(name, { compression, compressedSize, uncompressedSize, localHeaderOffset });
        offset = entryEnd;
    }
    return entries;
};

const readZipEntry = (buffer, entry) => {
    if (!entry || readUInt32LE(buffer, entry.localHeaderOffset) !== 0x04034b50) return null;
    const headerOffset = entry.localHeaderOffset;
    const nameLength = buffer.readUInt16LE(headerOffset + 26);
    const extraLength = buffer.readUInt16LE(headerOffset + 28);
    const dataStart = headerOffset + 30 + nameLength + extraLength;
    const dataEnd = dataStart + entry.compressedSize;
    if (dataEnd > buffer.length) return null;

    const compressed = buffer.subarray(dataStart, dataEnd);
    try {
        const content = entry.compression === 0
            ? compressed
            : entry.compression === 8
                ? zlib.inflateRawSync(compressed)
                : null;
        if (!content || content.length !== entry.uncompressedSize) return null;
        return content;
    } catch (error) {
        return null;
    }
};

const hasOfficePackageStructure = (buffer, kind) => {
    const entries = readZipEntries(buffer);
    if (!entries || !entries.has("[Content_Types].xml") || !entries.has("_rels/.rels")) return false;

    const rootRelationships = readZipEntry(buffer, entries.get("_rels/.rels"))?.toString("utf8") || "";
    const contentTypes = readZipEntry(buffer, entries.get("[Content_Types].xml"))?.toString("utf8") || "";
    const package = kind === "word"
        ? {
            document: "word/document.xml",
            relationships: "word/_rels/document.xml.rels",
            relationshipTarget: "word/document.xml",
            contentType: "wordprocessingml.document.main+xml",
        }
        : {
            document: "ppt/presentation.xml",
            relationships: "ppt/_rels/presentation.xml.rels",
            relationshipTarget: "ppt/presentation.xml",
            contentType: "presentationml.presentation.main+xml",
        };

    if (!entries.has(package.document) || !entries.has(package.relationships)) return false;
    const documentXml = readZipEntry(buffer, entries.get(package.document))?.toString("utf8") || "";
    const relationshipsXml = readZipEntry(buffer, entries.get(package.relationships))?.toString("utf8") || "";
    return documentXml.includes("<") &&
        relationshipsXml.includes("Relationship") &&
        relationshipsXml.includes("Target") &&
        rootRelationships.includes(package.relationshipTarget) &&
        contentTypes.includes(package.contentType);
};

const hasPdfStructure = (buffer) => {
    if (!/^%PDF-1\.[0-7](?:\r?\n|\r)/.test(buffer.subarray(0, 16).toString("ascii"))) return false;
    const tail = buffer.subarray(Math.max(0, buffer.length - 2048)).toString("ascii");
    return buffer.length >= 32 &&
        tail.includes("startxref") &&
        tail.includes("%%EOF") &&
        buffer.toString("ascii").includes("endobj");
};

const hasJpegStructure = (buffer) => {
    if (buffer.length < 12 || buffer[0] !== 0xff || buffer[1] !== 0xd8 || buffer.at(-2) !== 0xff || buffer.at(-1) !== 0xd9) return false;
    let offset = 2;
    let hasFrame = false;
    while (offset < buffer.length - 2) {
        if (buffer[offset] !== 0xff) return false;
        while (buffer[offset] === 0xff) offset += 1;
        const marker = buffer[offset++];
        if (marker === 0xd9) break;
        if (marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd7)) continue;
        if (offset + 2 > buffer.length) return false;
        const segmentLength = buffer.readUInt16BE(offset);
        if (segmentLength < 2 || offset + segmentLength > buffer.length) return false;
        if (marker >= 0xc0 && marker <= 0xc3) hasFrame = true;
        if (marker === 0xda) return hasFrame;
        offset += segmentLength;
    }
    return hasFrame;
};

const readIsoBoxes = (buffer) => {
    const boxes = [];
    let offset = 0;
    while (offset + 8 <= buffer.length) {
        const size = buffer.readUInt32BE(offset);
        const type = buffer.subarray(offset + 4, offset + 8).toString("ascii");
        if (size === 0 || size < 8 || offset + size > buffer.length) return null;
        if (size === 1 || type.length !== 4) return null;
        boxes.push(type);
        offset += size;
    }
    return offset === buffer.length ? boxes : null;
};

const hasIsoBmffStructure = (buffer, kind) => {
    if (buffer.length < 24 || buffer.subarray(4, 8).toString("ascii") !== "ftyp") return false;
    const majorBrand = buffer.subarray(8, 12).toString("ascii");
    const boxes = readIsoBoxes(buffer);
    if (!boxes || boxes[0] !== "ftyp" || (!boxes.includes("moov") && !boxes.includes("mdat"))) return false;
    if (kind === "mov") return majorBrand === "qt  ";
    return majorBrand !== "qt  " && ["isom", "iso2", "iso5", "mp41", "mp42", "avc1", "M4V ", "3gp4"].includes(majorBrand);
};

const hasMpegStructure = (buffer) => {
    if (buffer.length < 12) return false;
    for (let offset = 0; offset <= buffer.length - 8; offset += 1) {
        if (buffer[offset] === 0x00 && buffer[offset + 1] === 0x00 && buffer[offset + 2] === 0x01 && buffer[offset + 3] === 0xb3) {
            const width = (buffer[offset + 4] << 4) | (buffer[offset + 5] >> 4);
            const height = ((buffer[offset + 5] & 0x0f) << 8) | buffer[offset + 6];
            return width > 0 && height > 0;
        }
    }
    return false;
};

const detectFileMimeType = (buffer) => {
    if (!Buffer.isBuffer(buffer) || buffer.length === 0) return null;

    if (hasPdfStructure(buffer)) return "application/pdf";
    if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
        return "image/png";
    }
    if (hasJpegStructure(buffer)) {
        return "image/jpeg";
    }
    if (buffer.subarray(0, 8).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]))) {
        // Legacy DOC and PPT share the OLE container signature. The declared
        // MIME type and extension still distinguish the supported subtype.
        return "application/x-ole-office";
    }
    if (hasOfficePackageStructure(buffer, "word")) return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    if (hasOfficePackageStructure(buffer, "ppt")) return "application/vnd.openxmlformats-officedocument.presentationml.presentation";
    if (hasIsoBmffStructure(buffer, "mov")) return "video/quicktime";
    if (hasIsoBmffStructure(buffer, "mp4")) return "video/mp4";
    if (hasMpegStructure(buffer)) return "video/mpeg";

    return null;
};

const validateFileContent = (file, allowedMimeTypes) => {
    if (!file || !Buffer.isBuffer(file.buffer) || file.buffer.length === 0) {
        return "Uploaded file is empty or unreadable";
    }

    const detectedMimeType = detectFileMimeType(file.buffer);
    if (!detectedMimeType) return "File signature could not be verified";

    const detectedMatchesDeclared = detectedMimeType === file.mimetype ||
        (detectedMimeType === "application/x-ole-office" &&
            ["application/msword", "application/vnd.ms-powerpoint"].includes(file.mimetype));
    if (!detectedMatchesDeclared || !allowedMimeTypes.includes(file.mimetype)) {
        return "File content does not match the declared MIME type";
    }

    return null;
};

const fileSizeLimit = (file, environmentName) => {
    const declaredLimit = configuredFileSize(environmentName);
    const category = file?.mimetype?.startsWith("image/")
        ? "image"
        : file?.mimetype?.startsWith("video/")
            ? "video"
            : "document";
    const specificEnvironmentName = `${category.toUpperCase()}_UPLOAD_MAX_FILE_SIZE_MB`;
    return Math.min(declaredLimit, configuredFileSize(specificEnvironmentName, FILE_SIZE_LIMITS_MB[category]));
};

const validateUploadedFile = (allowedMimeTypes, environmentName) => (req, res, next) => {
    if (!req.file) return next();

    const metadataError = validateFile(req.file, allowedMimeTypes);
    const contentError = metadataError || validateFileContent(req.file, allowedMimeTypes);
    if (contentError) {
        return res.status(400).json({ success: false, message: contentError });
    }
    if (Number(req.file.size) > fileSizeLimit(req.file, environmentName)) {
        return res.status(413).json({
            success: false,
            message: "File size exceeds the configured limit for this file type",
        });
    }

    return next();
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

const imageMimeTypes = ["image/jpeg", "image/png"];

const documentUpload = multer({
    storage: documentStorage,
    fileFilter: fileFilterFor(documentMimeTypes),
    limits: {
        fileSize: configuredFileSize("DOCUMENT_UPLOAD_MAX_FILE_SIZE_MB"),
    },
});

const profileImageUpload = multer({
    storage: multer.memoryStorage(),
    fileFilter: fileFilterFor(imageMimeTypes),
    limits: { fileSize: 2 * 1024 * 1024 },
});

module.exports = upload;
module.exports.documentUpload = documentUpload;
module.exports.MIME_EXTENSION_ALLOWLIST = MIME_EXTENSION_ALLOWLIST;
module.exports.validateFile = validateFile;
module.exports.validateFileContent = validateFileContent;
module.exports.detectFileMimeType = detectFileMimeType;
module.exports.fileSizeLimit = fileSizeLimit;
module.exports.validateUploadedFile = validateUploadedFile;
module.exports.FILE_SIZE_LIMITS_MB = FILE_SIZE_LIMITS_MB;
module.exports.allowedUploadMimeTypes = allowedUploadMimeTypes;
module.exports.documentMimeTypes = documentMimeTypes;
module.exports.imageMimeTypes = imageMimeTypes;
module.exports.profileImageUpload = profileImageUpload;
module.exports.configuredFileSize = configuredFileSize;
module.exports.isFileWithinLimit = isFileWithinLimit;
