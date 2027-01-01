const crypto = require("node:crypto");

const providerConfigs = () => ({
    google: {
        clientId: process.env.GOOGLE_CLIENT_ID,
        clientSecret: process.env.GOOGLE_CLIENT_SECRET,
        callbackUrl: process.env.GOOGLE_CALLBACK_URL,
        authorizeUrl: "https://accounts.google.com/o/oauth2/v2/auth",
        tokenUrl: "https://oauth2.googleapis.com/token",
        userUrl: "https://openidconnect.googleapis.com/v1/userinfo",
    },
    github: {
        clientId: process.env.GITHUB_CLIENT_ID,
        clientSecret: process.env.GITHUB_CLIENT_SECRET,
        callbackUrl: process.env.GITHUB_CALLBACK_URL,
        authorizeUrl: "https://github.com/login/oauth/authorize",
        tokenUrl: "https://github.com/login/oauth/access_token",
        userUrl: "https://api.github.com/user",
        emailsUrl: "https://api.github.com/user/emails",
    },
});

const requireProviderConfig = (provider) => {
    const config = providerConfigs()[provider];
    if (!config?.clientId || !config?.clientSecret || !config?.callbackUrl) {
        throw new Error("OAuth provider configuration is incomplete");
    }
    try {
        const callbackUrl = new URL(config.callbackUrl);
        if (!["http:", "https:"].includes(callbackUrl.protocol)) {
            throw new Error("OAuth callback URL must use http or https");
        }
    } catch {
        throw new Error("OAuth callback URL is invalid");
    }
    return config;
};

const createPkce = () => {
    const verifier = crypto.randomBytes(48).toString("base64url");
    const challenge = crypto.createHash("sha256").update(verifier).digest("base64url");
    return { verifier, challenge };
};

const createState = () => crypto.randomBytes(32).toString("base64url");

const buildAuthorizationUrl = (provider, state, challenge) => {
    const config = requireProviderConfig(provider);
    const params = new URLSearchParams({
        client_id: config.clientId,
        redirect_uri: config.callbackUrl,
        response_type: "code",
        state,
        code_challenge: challenge,
        code_challenge_method: "S256",
    });
    if (provider === "google") {
        params.set("scope", "openid email profile");
        params.set("prompt", "select_account");
        params.set("access_type", "online");
    } else {
        params.set("scope", "user:email");
        params.set("allow_signup", "true");
    }
    return `${config.authorizeUrl}?${params.toString()}`;
};

const fetchJson = async (url, options) => {
    const response = await fetch(url, options);
    const body = await response.json().catch(() => ({}));
    if (!response.ok || body.error) {
        throw new Error(body.error_description || body.error || "Provider request failed");
    }
    return body;
};

const exchangeCode = async (provider, code, verifier) => {
    const config = requireProviderConfig(provider);
    const body = new URLSearchParams({
        client_id: config.clientId,
        client_secret: config.clientSecret,
        code,
        redirect_uri: config.callbackUrl,
        grant_type: "authorization_code",
        code_verifier: verifier,
    });
    const headers = {
        Accept: "application/json",
        "Content-Type": "application/x-www-form-urlencoded",
    };
    const result = await fetchJson(config.tokenUrl, {
        method: "POST",
        headers,
        body,
    });
    if (!result.access_token) throw new Error("Provider access token missing");
    return result.access_token;
};

const parseGoogleProfile = (profile) => ({
    providerId: String(profile.sub || ""),
    email: String(profile.email || "").trim().toLowerCase(),
    emailVerified: profile.email_verified === true,
    fullName: String(profile.name || profile.given_name || "").trim(),
});

const parseGitHubProfile = async (accessToken) => {
    const config = requireProviderConfig("github");
    const headers = {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${accessToken}`,
        "User-Agent": "CapacityConnect",
    };
    const profile = await fetchJson(config.userUrl, { headers });
    let email = String(profile.email || "").trim().toLowerCase();
    let emailVerified = false;
    if (!email) {
        const emails = await fetchJson(config.emailsUrl, { headers });
        const verified = emails.find((item) => item?.verified && item?.primary) ||
            emails.find((item) => item?.verified);
        email = String(verified?.email || "").trim().toLowerCase();
        emailVerified = Boolean(verified);
    } else {
        const emails = await fetchJson(config.emailsUrl, { headers });
        emailVerified = emails.some((item) =>
            item?.verified && String(item.email || "").trim().toLowerCase() === email
        );
    }
    return {
        providerId: String(profile.id || ""),
        email,
        emailVerified,
        fullName: String(profile.name || profile.login || "").trim(),
    };
};

const getProviderProfile = async (provider, accessToken) => {
    if (provider === "google") {
        const config = requireProviderConfig("google");
        const profile = await fetchJson(config.userUrl, {
            headers: { Authorization: `Bearer ${accessToken}` },
        });
        return parseGoogleProfile(profile);
    }
    return parseGitHubProfile(accessToken);
};

module.exports = {
    requireProviderConfig,
    createPkce,
    createState,
    buildAuthorizationUrl,
    exchangeCode,
    parseGoogleProfile,
    parseGitHubProfile,
    getProviderProfile,
};
