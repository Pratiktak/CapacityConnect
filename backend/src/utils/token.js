const jwt = require("jsonwebtoken");
const crypto = require("node:crypto");

const configuredSecure = () => {
  if (process.env.COOKIE_SECURE === "true") return true;
  if (process.env.COOKIE_SECURE === "false") return false;
  return process.env.NODE_ENV === "production";
};

const configuredSameSite = () => {
  const sameSite = String(process.env.COOKIE_SAME_SITE || "strict").toLowerCase();
  if (!["strict", "lax", "none"].includes(sameSite)) {
    throw new Error("COOKIE_SAME_SITE must be strict, lax, or none");
  }
  return sameSite;
};

const validateCookieConfiguration = () => {
  const secure = configuredSecure();
  const sameSite = configuredSameSite();
  if (sameSite === "none" && !secure) {
    throw new Error("COOKIE_SAME_SITE=None requires COOKIE_SECURE=true");
  }
  return { secure, sameSite };
};

const cookieSecurityOptions = () => ({
  ...validateCookieConfiguration(),
});

const csrfSecret = () => {
  if (!process.env.JWT_SECRET) {
    throw new Error("JWT_SECRET is required for CSRF token signing");
  }
  return process.env.JWT_SECRET;
};

const createCsrfToken = (ttlMs = 60 * 60 * 1000) => {
  const payload = Buffer.from(JSON.stringify({
    nonce: crypto.randomBytes(32).toString("hex"),
    expiresAt: Date.now() + ttlMs,
  })).toString("base64url");
  const signature = crypto.createHmac("sha256", csrfSecret()).update(payload).digest("base64url");
  return `${payload}.${signature}`;
};

const verifyCsrfToken = (token) => {
  try {
    if (typeof token !== "string") return false;
    const [payload, suppliedSignature] = token.split(".");
    if (!payload || !suppliedSignature) return false;
    const expectedSignature = crypto.createHmac("sha256", csrfSecret()).update(payload).digest("base64url");
    const supplied = Buffer.from(suppliedSignature);
    const expected = Buffer.from(expectedSignature);
    if (supplied.length !== expected.length || !crypto.timingSafeEqual(supplied, expected)) return false;
    const decoded = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    return Number.isFinite(decoded.expiresAt) && decoded.expiresAt > Date.now();
  } catch (error) {
    return false;
  }
};

// Generate JWT token
const generateToken = (userId, res, tokenVersion = 0, sessionId) => {
  const expiresIn = process.env.JWT_EXPIRES_IN || "7d";

  const token = jwt.sign({ userId, tokenVersion, ...(sessionId ? { sessionId } : {}) }, process.env.JWT_SECRET, {
    expiresIn,
  });

  // Convert JWT duration into milliseconds for cookie expiration
  const unit = expiresIn.slice(-1);
  const value = Number(expiresIn.slice(0, -1));

  const timeMultipliers = {
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000,
  };

  const maxAge = timeMultipliers[unit]
    ? value * timeMultipliers[unit]
    : 7 * 24 * 60 * 60 * 1000;

  res.cookie("token", token, {
    maxAge,
    httpOnly: true, // this token not accessable by js
    // it is http only this prevents an attack called xss(cross-site scripting attacks)
    ...cookieSecurityOptions(),
    path: "/",
  });

  return token;
}

// Verify JWT token
const verifyToken = (token) => {
  return jwt.verify(token, process.env.JWT_SECRET);
};

const hashToken = (token) => crypto.createHash("sha256").update(token).digest("hex");

module.exports = {
  generateToken,
  verifyToken,
  hashToken,
  cookieSecurityOptions,
  validateCookieConfiguration,
  createCsrfToken,
  verifyCsrfToken,
};
