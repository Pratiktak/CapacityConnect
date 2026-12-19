const path = require("node:path");

const sanitizeFileName = (fileName) => {
    const baseName = path.basename(fileName || "file")
        .replace(/\.[^/.]+$/, "")
        .replace(/[^a-zA-Z0-9_-]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 80);

    return baseName || "file";
};

module.exports = sanitizeFileName;
