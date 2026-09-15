const crypto = require("crypto");

const SESSION_DURATION_MS = 7 * 24 * 60 * 60 * 1000;
const FALLBACK_SECRET = "cleandoc-development-session-secret";

let warnedAboutSecret = false;

function getSessionSecret() {
  if (process.env.SESSION_SECRET) {
    return process.env.SESSION_SECRET;
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error("SESSION_SECRET must be configured in production.");
  }

  if (!warnedAboutSecret) {
    console.warn("SESSION_SECRET is not set. Using a development-only secret.");
    warnedAboutSecret = true;
  }

  return FALLBACK_SECRET;
}

function toBase64Url(value) {
  return Buffer.from(value).toString("base64url");
}

function signPayload(payloadText) {
  return crypto
    .createHmac("sha256", getSessionSecret())
    .update(payloadText)
    .digest("base64url");
}

function timingSafeMatch(left, right) {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);

  if (leftBuffer.length !== rightBuffer.length) {
    return false;
  }

  return crypto.timingSafeEqual(leftBuffer, rightBuffer);
}

function createSessionToken(user) {
  const payload = {
    userId: String(user._id || user.id),
    email: String(user.email || ""),
    exp: Date.now() + SESSION_DURATION_MS
  };

  const payloadText = JSON.stringify(payload);
  const encodedPayload = toBase64Url(payloadText);
  const signature = signPayload(payloadText);

  return `${encodedPayload}.${signature}`;
}

function verifySessionToken(token) {
  const rawToken = typeof token === "string" ? token.trim() : "";
  const [encodedPayload, signature] = rawToken.split(".");

  if (!encodedPayload || !signature) {
    return null;
  }

  let payloadText = "";

  try {
    payloadText = Buffer.from(encodedPayload, "base64url").toString("utf8");
  } catch (error) {
    return null;
  }

  const expectedSignature = signPayload(payloadText);

  if (!timingSafeMatch(signature, expectedSignature)) {
    return null;
  }

  try {
    const payload = JSON.parse(payloadText);

    if (!payload.userId || !payload.exp || Date.now() > Number(payload.exp)) {
      return null;
    }

    return payload;
  } catch (error) {
    return null;
  }
}

module.exports = {
  createSessionToken,
  verifySessionToken
};
