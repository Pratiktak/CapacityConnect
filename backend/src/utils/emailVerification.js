const crypto = require("node:crypto");

// Generate a secure random verification token
const generateEmailVerificationToken = () => {
    const verificationToken = crypto.randomBytes(32).toString("hex");

    // Hash the token before storing it in MongoDB
    const hashedToken = crypto
        .createHash("sha256")
        .update(verificationToken)
        .digest("hex");

    return {
        verificationToken,
        hashedToken,
    };
};

module.exports = generateEmailVerificationToken;
