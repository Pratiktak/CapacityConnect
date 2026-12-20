const ALLOWED_ERROR_NAMES = new Set([
    "Error",
    "CloudinaryError",
    "CloudinaryUploadError",
    "ApiError",
    "TimeoutError",
    "NetworkError",
    "UploadError",
]);

const ALLOWED_OPERATIONS = new Set([
    "upload",
    "certificate-upload",
    "credential-upload",
    "credential-replacement",
    "learning-resource-upload",
    "cleanup",
]);

const safeName = (value) =>
    typeof value === "string" && ALLOWED_ERROR_NAMES.has(value)
        ? value
        : "UnknownError";

const safeHttpStatus = (value) => {
    const status = Number(value);
    return Number.isInteger(status) && status >= 100 && status <= 599
        ? String(status)
        : "unknown";
};

const safeCode = (value) => {
    if (typeof value !== "string" || !/^[A-Za-z0-9_-]{1,40}$/.test(value)) {
        return "unknown";
    }
    return value;
};

const safeOperation = (value) =>
    typeof value === "string" && ALLOWED_OPERATIONS.has(value)
        ? value
        : "unknown";

const summarizeCloudinaryError = (error, operation) => {
    const providerError = error?.providerError || error || {};
    return `CloudinaryError name=${safeName(providerError.name)} ` +
        `http=${safeHttpStatus(providerError.http_code)} ` +
        `code=${safeCode(providerError.code)} op=${safeOperation(operation)}`;
};

module.exports = {
    summarizeCloudinaryError,
};
