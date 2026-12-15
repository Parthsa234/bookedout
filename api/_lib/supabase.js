/**
 * Server-side Supabase PostgREST client for public.bookedout_leads.
 * Uses only server-side environment variables (never exposed to browser JS).
 */

const TABLE_NAME = "bookedout_leads";

function getSupabaseConfig() {
  const url = (
    process.env.SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    ""
  ).replace(/\/+$/, "");

  const serviceKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SECRET_KEY ||
    "";

  if (!url || !serviceKey) {
    return null;
  }
  return { url, serviceKey };
}

function buildHeaders(serviceKey, extra = {}) {
  const headers = {
    "Content-Type": "application/json",
    apikey: serviceKey,
    ...extra,
  };
  // Legacy JWT service_role keys (eyJ...) require Authorization: Bearer;
  // modern sb_secret_* keys must NOT be sent as Bearer JWTs in Authorization.
  if (!serviceKey.startsWith("sb_")) {
    headers.Authorization = `Bearer ${serviceKey}`;
  }
  return headers;
}

async function supabaseFetch(path, options = {}) {
  const cfg = getSupabaseConfig();
  if (!cfg) {
    const err = new Error("Supabase environment variables are not configured");
    err.code = "SUPABASE_NOT_CONFIGURED";
    throw err;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs || 8000);

  try {
    const response = await fetch(`${cfg.url}/rest/v1/${path}`, {
      method: options.method || "GET",
      headers: buildHeaders(cfg.serviceKey, options.headers || {}),
      body: options.body ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    });

    const text = await response.text();
    let data = null;
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        data = text;
      }
    }

    if (!response.ok) {
      const err = new Error(`Supabase request failed with status ${response.status}`);
      err.code = "SUPABASE_HTTP_ERROR";
      err.status = response.status;
      err.details = data;
      throw err;
    }

    return data;
  } finally {
    clearTimeout(timeout);
  }
}

async function findRecentDuplicateLead(email, submissionHash, windowMinutes = 30) {
  const sinceIso = new Date(Date.now() - windowMinutes * 60 * 1000).toISOString();
  const q =
    `${TABLE_NAME}?select=id,qualification_status,qualification_reason,status,cal_booking_uid,cal_booking_start,created_at` +
    `&email=ilike.${encodeURIComponent(email.toLowerCase())}` +
    `&submission_hash=eq.${encodeURIComponent(submissionHash)}` +
    `&created_at=gte.${encodeURIComponent(sinceIso)}` +
    `&order=created_at.desc&limit=1`;

  const rows = await supabaseFetch(q);
  return Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
}

function isMissingColumnError(err) {
  // PostgREST returns PGRST204 when a column in the payload doesn't exist yet
  // (e.g. migration 002 hasn't been run).
  const d = err && err.details;
  return !!(err && err.status === 400 && d && (d.code === "PGRST204" || /column/i.test(String(d.message || ""))));
}

async function insertLead(record) {
  let rows;
  try {
    rows = await supabaseFetch(`${TABLE_NAME}?select=*`, {
      method: "POST",
      headers: { Prefer: "return=representation" },
      body: record,
    });
  } catch (err) {
    if (!("primary_goals" in record) || !isMissingColumnError(err)) throw err;
    // Fallback until supabase/migrations/002 is applied: primary_goal still
    // holds every selected goal as "; "-separated text.
    console.warn("[supabase] primary_goals column missing; run migration 002. Saving without it.");
    const { primary_goals, ...legacy } = record;
    rows = await supabaseFetch(`${TABLE_NAME}?select=*`, {
      method: "POST",
      headers: { Prefer: "return=representation" },
      body: legacy,
    });
  }
  if (!Array.isArray(rows) || rows.length === 0) {
    throw new Error("Supabase insert returned no record");
  }
  return rows[0];
}

async function getLeadById(leadId) {
  if (!leadId || !/^[0-9a-f-]{36}$/i.test(leadId)) return null;
  const rows = await supabaseFetch(
    `${TABLE_NAME}?select=id,full_name,email,phone,business_name,business_type,service_area,qualification_status,qualification_reason,status,cal_booking_uid,cal_booking_start,cal_booking_end,cal_booking_status,created_at&id=eq.${encodeURIComponent(leadId)}&limit=1`
  );
  return Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
}

async function findLeadByCalBookingUid(bookingUid) {
  if (!bookingUid) return null;
  const rows = await supabaseFetch(
    `${TABLE_NAME}?select=*&cal_booking_uid=eq.${encodeURIComponent(bookingUid)}&limit=1`
  );
  return Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
}

async function findLatestQualifiedLeadByEmail(email) {
  if (!email) return null;
  const rows = await supabaseFetch(
    `${TABLE_NAME}?select=*&email=ilike.${encodeURIComponent(email.trim().toLowerCase())}&qualification_status=eq.qualified&order=created_at.desc&limit=1`
  );
  return Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
}

async function updateLeadById(leadId, patch) {
  const rows = await supabaseFetch(
    `${TABLE_NAME}?id=eq.${encodeURIComponent(leadId)}&select=*`,
    {
      method: "PATCH",
      headers: { Prefer: "return=representation" },
      body: patch,
    }
  );
  return Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
}

module.exports = {
  TABLE_NAME,
  getSupabaseConfig,
  findRecentDuplicateLead,
  insertLead,
  getLeadById,
  findLeadByCalBookingUid,
  findLatestQualifiedLeadByEmail,
  updateLeadById,
};
