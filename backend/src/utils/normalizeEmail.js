const normalizeEmail = (email) => {
    if (typeof email !== "string") {
        return email;
    }

    let normalized = email.trim().toLowerCase();
    const [localPart, domain] = normalized.split("@");

    if (!localPart || !domain) {
        return normalized;
    }

    if (domain === "gmail.com" || domain === "googlemail.com") {
        return `${localPart.replace(/\./g, "").replace(/\+.*$/, "")}@gmail.com`;
    }

    return normalized;
};

module.exports = normalizeEmail;
