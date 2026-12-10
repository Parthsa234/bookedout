const crypto = require("node:crypto");

// Per-instance sliding window store (best-effort spam guard for serverless endpoints)
const ipWindows = new Map();

function getClientIp(req) {
  const xff = req.headers["x-forwarded-for"];
  if (typeof xff === "string" && xff.trim()) {
    return xff.split(",")[0].trim();
  }
  const realIp = req.headers["x-real-ip"];
  if (typeof realIp === "string" && realIp.trim()) {
    return realIp.trim();
  }
  return req.socket?.remoteAddress || "unknown";
}

function checkRateLimit(req, { limit = 20, windowMs = 10 * 60 * 1000 } = {}) {
  const ipHash = crypto.createHash("sha256").update(getClientIp(req)).digest("hex").slice(0, 16);
  const now = Date.now();
  const cutoff = now - windowMs;
  const recent = (ipWindows.get(ipHash) || []).filter((ts) => ts > cutoff);

  if (recent.length >= limit) {
    ipWindows.set(ipHash, recent);
    return { allowed: false, remaining: 0 };
  }

  recent.push(now);
  ipWindows.set(ipHash, recent);

  // Prevent unbounded map growth
  if (ipWindows.size > 2000) {
    const oldestKey = ipWindows.keys().next().value;
    if (oldestKey) ipWindows.delete(oldestKey);
  }

  return { allowed: true, remaining: Math.max(0, limit - recent.length) };
}

function isSameOriginRequest(req) {
  const hostHeader = String(req.headers["x-forwarded-host"] || req.headers.host || "").toLowerCase().replace(/:\d+$/, "");
  const originOrReferer = req.headers.origin || req.headers.referer || "";
  if (!originOrReferer) return true; // Non-browser / direct server test calls without Origin header

  try {
    const parsedHost = new URL(originOrReferer).hostname.toLowerCase();
    if (!parsedHost) return false;
    if (parsedHost === hostHeader) return true;
    const extraAllowed = String(process.env.ALLOWED_ORIGINS || "")
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    return extraAllowed.includes(parsedHost);
  } catch {
    return false;
  }
}

function cleanString(value, maxLen = 200) {
  if (value === null || value === undefined) return "";
  return String(value)
    .replace(/[\x00-\x1F\x7F]+/g, " ")
    .trim()
    .slice(0, maxLen);
}

module.exports = {
  checkRateLimit,
  isSameOriginRequest,
  cleanString,
};
