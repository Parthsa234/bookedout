const crypto = require("node:crypto");

const SESSION_COOKIE_NAME = "bookedout_book_session";
const SESSION_TTL_SECONDS = 2 * 60 * 60; // 2 hours

function getSessionSecret() {
  const explicit = process.env.BOOKING_SESSION_SECRET || "";
  if (explicit) return explicit;

  const fallbackSeed =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SECRET_KEY ||
    "";

  if (!fallbackSeed) return "";
  return crypto
    .createHmac("sha256", "bookedout-session-derivation-v1")
    .update(fallbackSeed)
    .digest("hex");
}

function base64UrlEncode(input) {
  return Buffer.from(input)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function base64UrlDecode(input) {
  const padded = input.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (input.length % 4)) % 4);
  return Buffer.from(padded, "base64").toString("utf8");
}

function signPayload(encodedPayload, secret) {
  return base64UrlEncode(
    crypto.createHmac("sha256", secret).update(encodedPayload).digest()
  );
}

function createBookingSessionToken(leadId, qualificationStatus, ttlSeconds = SESSION_TTL_SECONDS) {
  const secret = getSessionSecret();
  if (!secret) {
    throw new Error("Session signing secret is not configured");
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const payload = {
    lid: leadId,
    qs: qualificationStatus,
    iat: nowSec,
    exp: nowSec + ttlSeconds,
    nonce: crypto.randomBytes(8).toString("hex"),
  };

  const encoded = base64UrlEncode(JSON.stringify(payload));
  const signature = signPayload(encoded, secret);
  return `${encoded}.${signature}`;
}

function verifyBookingSessionToken(token) {
  if (!token || typeof token !== "string") {
    return { valid: false, reason: "missing_token" };
  }

  const secret = getSessionSecret();
  if (!secret) {
    return { valid: false, reason: "server_not_configured" };
  }

  const parts = token.split(".");
  if (parts.length !== 2) {
    return { valid: false, reason: "malformed_token" };
  }

  const [encoded, providedSig] = parts;
  const expectedSig = signPayload(encoded, secret);

  const a = Buffer.from(providedSig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { valid: false, reason: "invalid_signature" };
  }

  let payload;
  try {
    payload = JSON.parse(base64UrlDecode(encoded));
  } catch {
    return { valid: false, reason: "invalid_payload" };
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (!payload || typeof payload.lid !== "string" || typeof payload.exp !== "number") {
    return { valid: false, reason: "incomplete_payload" };
  }
  if (payload.exp <= nowSec) {
    return { valid: false, reason: "expired_token" };
  }

  return {
    valid: true,
    leadId: payload.lid,
    qualificationStatus: payload.qs,
    exp: payload.exp,
  };
}

function buildSessionCookie(token, isHttps = true) {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${SESSION_TTL_SECONDS}`,
  ];
  if (isHttps) parts.push("Secure");
  return parts.join("; ");
}

function clearSessionCookie(isHttps = true) {
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    "Max-Age=0",
  ];
  if (isHttps) parts.push("Secure");
  return parts.join("; ");
}

module.exports = {
  SESSION_COOKIE_NAME,
  SESSION_TTL_SECONDS,
  getSessionSecret,
  createBookingSessionToken,
  verifyBookingSessionToken,
  buildSessionCookie,
  clearSessionCookie,
};
