const jwt = require("jsonwebtoken");

const configuredSecure = () => {
  if (process.env.COOKIE_SECURE === "true") return true;
  if (process.env.COOKIE_SECURE === "false") return false;
  return process.env.NODE_ENV === "production";
};

const cookieSecurityOptions = () => ({
  secure: configuredSecure(),
  sameSite: process.env.COOKIE_SAME_SITE || "strict",
});

// Generate JWT token
const generateToken = (userId, res, tokenVersion = 0) => {
  const expiresIn = process.env.JWT_EXPIRES_IN || "7d";

  const token = jwt.sign({ userId, tokenVersion }, process.env.JWT_SECRET, {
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

module.exports = {
  generateToken,
  verifyToken,
  cookieSecurityOptions,
};
