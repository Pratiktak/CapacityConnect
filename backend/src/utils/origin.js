const parseClientOrigins = (value) => String(value || "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

const isTrustedOrigin = (origin, clientUrl = process.env.CLIENT_URL) =>
    Boolean(origin) && parseClientOrigins(clientUrl).includes(origin);

const createCorsOrigin = (clientUrl) => {
    const allowedOrigins = parseClientOrigins(clientUrl);
    return (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin)) {
            return callback(null, true);
        }
        return callback(null, false);
    };
};

module.exports = { parseClientOrigins, isTrustedOrigin, createCorsOrigin };
