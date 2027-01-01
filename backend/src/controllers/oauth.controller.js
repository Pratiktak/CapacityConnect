const crypto = require("node:crypto");
const mongoose = require("mongoose");

const User = require("../models/user.model.js");
const TrainerProfile = require("../models/trainerProfile.model.js");
const TraineeProfile = require("../models/traineeProfile.model.js");
const AuthSession = require("../models/authSession.model.js");
const normalizeEmail = require("../utils/normalizeEmail.js");
const { generateToken, cookieSecurityOptions } = require("../utils/token.js");
const {
    requireProviderConfig,
    createPkce,
    createState,
    buildAuthorizationUrl,
    exchangeCode,
    getProviderProfile,
} = require("../services/oauth.service.js");

const stateCookie = "capacity_oauth_state";
const verifierCookie = "capacity_oauth_verifier";
const providerCookie = "capacity_oauth_provider";
const roleCookie = "capacity_oauth_role";

const oauthCookieOptions = () => ({
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 10 * 60 * 1000,
    ...cookieSecurityOptions(),
    sameSite: "lax",
});

const clearOAuthCookies = (res) => {
    [stateCookie, verifierCookie, providerCookie, roleCookie].forEach((name) => {
        res.cookie(name, "", {
            httpOnly: true,
            sameSite: "lax",
            path: "/",
            maxAge: 0,
            ...cookieSecurityOptions(),
        });
    });
};

const redirectFrontend = (res, params) => {
    const clientUrl = process.env.CLIENT_URL;
    if (!clientUrl) return res.status(500).json({ success: false, message: "CLIENT_URL is not configured" });
    const url = new URL("/oauth/callback", clientUrl);
    Object.entries(params).forEach(([key, value]) => url.searchParams.set(key, value));
    return res.redirect(url.toString());
};

const startOAuth = (provider) => (req, res) => {
    try {
        requireProviderConfig(provider);
        const role = req.query.role || "";
        if (role && !["trainee", "trainer"].includes(role)) {
            return redirectFrontend(res, { error: "invalid_role", provider });
        }
        const state = createState();
        const { verifier, challenge } = createPkce();
        const options = oauthCookieOptions();
        res.cookie(stateCookie, state, options);
        res.cookie(verifierCookie, verifier, options);
        res.cookie(providerCookie, provider, options);
        res.cookie(roleCookie, role, options);
        return res.redirect(buildAuthorizationUrl(provider, state, challenge));
    } catch (error) {
        return redirectFrontend(res, { error: "missing_config", provider });
    }
};

const createAuthenticatedSession = async (user, res) => {
    const sessionId = crypto.randomBytes(32).toString("hex");
    const expiresIn = process.env.JWT_EXPIRES_IN || "7d";
    const match = /^([0-9]+)([smhd])$/.exec(expiresIn);
    const multipliers = { s: 1000, m: 60 * 1000, h: 60 * 60 * 1000, d: 24 * 60 * 60 * 1000 };
    const lifetime = match ? Number(match[1]) * multipliers[match[2]] : 7 * 24 * 60 * 60 * 1000;
    await AuthSession.create({
        sessionId,
        user: user._id,
        expiresAt: new Date(Date.now() + lifetime),
    });
    generateToken(user._id, res, user.tokenVersion || 0, sessionId);
};

const handleOAuthCallback = (provider) => async (req, res) => {
    const { code, state, error } = req.query;
    clearOAuthCookies(res);
    if (error) return redirectFrontend(res, { error: error === "access_denied" ? "oauth_cancelled" : "provider_error", provider });
    if (!code || !state || state !== req.cookies?.[stateCookie]) {
        return redirectFrontend(res, { error: "invalid_state", provider });
    }
    const verifier = req.cookies?.[verifierCookie];
    const providerCookieValue = req.cookies?.[providerCookie];
    const role = req.cookies?.[roleCookie] || "";
    if (!verifier || providerCookieValue !== provider) {
        return redirectFrontend(res, { error: "invalid_state", provider });
    }

    try {
        const accessToken = await exchangeCode(provider, code, verifier);
        const profile = await getProviderProfile(provider, accessToken);
        if (!profile.providerId) throw new Error("Provider identity missing");
        if (!profile.email || !profile.emailVerified) {
            return redirectFrontend(res, { error: "unverified_email", provider });
        }
        const email = normalizeEmail(profile.email);
        let user = await User.findOne({
            oauthProviders: {
                $elemMatch: { provider, providerId: profile.providerId },
            },
        }).select("+tokenVersion");

        if (!user) {
            user = await User.findOne({ email }).select("+tokenVersion");
            if (user) {
                if (user.emailStatus !== "verified") {
                    return redirectFrontend(res, { error: "account_email_unverified", provider });
                }
                user.oauthProviders.push({
                    provider,
                    providerId: profile.providerId,
                    email,
                    linkedAt: new Date(),
                });
                await user.save();
            }
        }

        if (!user) {
            if (!role) return redirectFrontend(res, { error: "role_required", provider });
            if (!["trainee", "trainer"].includes(role)) {
                return redirectFrontend(res, { error: "invalid_role", provider });
            }
            user = await User.create({
                fullName: profile.fullName || email.split("@")[0],
                email,
                role,
                emailStatus: "verified",
                approvalStatus: role === "trainer" ? "pending" : "approved",
                accountStatus: "active",
                oauthProviders: [{
                    provider,
                    providerId: profile.providerId,
                    email,
                    linkedAt: new Date(),
                }],
            });
            if (role === "trainer") {
                await TrainerProfile.create({ userId: user._id });
            } else {
                await TraineeProfile.create({ userId: user._id });
            }
        }

        if (user.accountStatus !== "active") {
            return redirectFrontend(res, { error: "account_suspended", provider });
        }
        if (user.emailStatus !== "verified") {
            user.emailStatus = "verified";
            await user.save();
        }
        await createAuthenticatedSession(user, res);
        return redirectFrontend(res, { success: "1", provider });
    } catch (error) {
        if (error?.code === 11000) {
            return redirectFrontend(res, { error: "duplicate_identity", provider });
        }
        console.error("OAuth callback failed:", error);
        return redirectFrontend(res, { error: "provider_error", provider });
    }
};

module.exports = {
    startGoogleOAuth: startOAuth("google"),
    googleOAuthCallback: handleOAuthCallback("google"),
    startGitHubOAuth: startOAuth("github"),
    githubOAuthCallback: handleOAuthCallback("github"),
};
