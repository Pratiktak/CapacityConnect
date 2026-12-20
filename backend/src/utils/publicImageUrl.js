const isSafePublicImageUrl = (value) => {
    if (typeof value !== "string" || value.length === 0 || value.length > 2048) {
        return false;
    }
    if (/[<>]/.test(value) || /(?:<|%3c|&lt;)\s*script\b/i.test(value)) {
        return false;
    }
    try {
        const parsed = new URL(value);
        return ["http:", "https:"].includes(parsed.protocol) &&
            !parsed.username && !parsed.password;
    } catch {
        return false;
    }
};

module.exports = { isSafePublicImageUrl };
