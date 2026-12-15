const crypto = require("node:crypto");
const { readJsonBody, sendJson, isHttpsRequest } = require("./_lib/http");
const { checkRateLimit, isSameOriginRequest, cleanString } = require("./_lib/rate-limit");
const {
  ALLOWED_BUSINESS_TYPES,
  ALLOWED_MONTHLY_APPOINTMENT_TIERS,
  ALLOWED_PRIMARY_GOALS,
  evaluateLeadQualification,
} = require("./_lib/qualification-rules");
const {
  findRecentDuplicateLead,
  insertLead,
} = require("./_lib/supabase");
const {
  createBookingSessionToken,
  buildSessionCookie,
  clearSessionCookie,
} = require("./_lib/session");

function normalizeWebsiteUrl(rawUrl) {
  const cleaned = cleanString(rawUrl, 300);
  if (!cleaned) return { valid: true, value: null };

  const withProtocol = /^https?:\/\//i.test(cleaned) ? cleaned : `https://${cleaned}`;
  try {
    const parsed = new URL(withProtocol);
    if (!["http:", "https:"].includes(parsed.protocol) || !parsed.hostname.includes(".")) {
      return { valid: false, value: null };
    }
    return { valid: true, value: parsed.toString().slice(0, 300) };
  } catch {
    return { valid: false, value: null };
  }
}

function validatePhone(rawPhone) {
  const cleaned = cleanString(rawPhone, 40);
  const digits = cleaned.replace(/\D/g, "");
  if (digits.length < 8 || digits.length > 15) return false;
  return /^[+\d\s().-]+$/.test(cleaned);
}

function sanitizeAttribution(rawAttr) {
  if (!rawAttr || typeof rawAttr !== "object") return {};
  const allowedKeys = [
    "utm_source",
    "utm_medium",
    "utm_campaign",
    "utm_term",
    "utm_content",
    "gclid",
    "fbclid",
    "msclkid",
    "li_fat_id",
    "landing_page",
    "referrer",
  ];
  const out = {};
  for (const key of allowedKeys) {
    if (rawAttr[key]) {
      out[key] = cleanString(rawAttr[key], 400);
    }
  }
  return out;
}

function createSubmissionHash(lead) {
  return crypto
    .createHash("sha256")
    .update(
      JSON.stringify([
        lead.email.toLowerCase(),
        lead.phone.replace(/\D/g, ""),
        lead.business_name.toLowerCase(),
        lead.business_type,
        lead.service_area.toLowerCase(),
        lead.monthly_appointments,
        [...lead.primary_goals].sort(),
      ])
    )
    .digest("hex");
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return sendJson(res, 405, { ok: false, error: "method_not_allowed" });
  }

  if (!isSameOriginRequest(req)) {
    return sendJson(res, 403, { ok: false, error: "forbidden_origin" });
  }

  const rl = checkRateLimit(req, { limit: 20, windowMs: 10 * 60 * 1000 });
  if (!rl.allowed) {
    return sendJson(res, 429, {
      ok: false,
      error: "rate_limited",
      message: "Too many submissions from your connection. Please wait a few minutes and try again.",
    });
  }

  let body;
  try {
    body = await readJsonBody(req, 32768);
  } catch (err) {
    const code = err && err.code === "PAYLOAD_TOO_LARGE" ? 413 : 400;
    return sendJson(res, code, { ok: false, error: "invalid_json" });
  }

  // Honeypot trap: bots that fill hidden trap fields get a silent 200 without storing or creating a booking session.
  if (cleanString(body.hp_website || body.company_fax || "", 100) !== "") {
    return sendJson(res, 200, {
      ok: true,
      qualificationStatus: "not_qualified",
      message: "Thank you for your submission.",
    });
  }

  const fullName = cleanString(body.full_name, 120);
  const email = cleanString(body.email, 160).toLowerCase();
  const phone = cleanString(body.phone, 40);
  const businessName = cleanString(body.business_name, 160);
  const websiteCheck = normalizeWebsiteUrl(body.website_url);
  const businessType = cleanString(body.business_type, 80);
  const serviceArea = cleanString(body.service_area, 120);
  const monthlyAppointments = cleanString(body.monthly_appointments, 40);
  // Goal question is multi-select. Accept primary_goals (array) and, for older
  // clients, a single primary_goal string.
  const rawGoals = Array.isArray(body.primary_goals)
    ? body.primary_goals
    : body.primary_goal
      ? [body.primary_goal]
      : [];
  const primaryGoals = [...new Set(rawGoals.slice(0, 10).map((g) => cleanString(g, 120)).filter(Boolean))];

  const invalidFields = {};
  if (fullName.length < 2) invalidFields.full_name = "Please enter your full name.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) invalidFields.email = "Please enter a valid business email.";
  if (!validatePhone(phone)) invalidFields.phone = "Please enter a valid phone number.";
  if (businessName.length < 2) invalidFields.business_name = "Please enter your business name.";
  if (!websiteCheck.valid) invalidFields.website_url = "Please enter a valid website URL (or leave it blank).";
  if (!ALLOWED_BUSINESS_TYPES.includes(businessType)) invalidFields.business_type = "Please select your home service business type.";
  if (serviceArea.length < 2) invalidFields.service_area = "Please select or enter your service area.";
  if (!ALLOWED_MONTHLY_APPOINTMENT_TIERS.includes(monthlyAppointments)) invalidFields.monthly_appointments = "Please select your current monthly jobs or appointments.";
  if (primaryGoals.length === 0 || !primaryGoals.every((g) => ALLOWED_PRIMARY_GOALS.includes(g))) {
    invalidFields.primary_goals = "Please select at least one business goal.";
  }

  if (Object.keys(invalidFields).length > 0) {
    return sendJson(res, 422, {
      ok: false,
      error: "validation_failed",
      fields: invalidFields,
      message: "Please check the highlighted fields and try again.",
    });
  }

  const leadInput = {
    full_name: fullName,
    email,
    phone,
    business_name: businessName,
    website_url: websiteCheck.value,
    business_type: businessType,
    service_area: serviceArea,
    monthly_appointments: monthlyAppointments,
    // Keep ALLOWED_PRIMARY_GOALS order so the stored text is stable.
    primary_goals: ALLOWED_PRIMARY_GOALS.filter((g) => primaryGoals.includes(g)),
    primary_goal: ALLOWED_PRIMARY_GOALS.filter((g) => primaryGoals.includes(g)).join("; "),
    attribution: sanitizeAttribution(body.attribution),
  };

  const qualification = evaluateLeadQualification(leadInput);
  const submissionHash = createSubmissionHash(leadInput);
  const https = isHttpsRequest(req);

  try {
    const existing = await findRecentDuplicateLead(email, submissionHash, 30);
    if (existing) {
      const existingQualified = existing.qualification_status === "qualified";
      if (existingQualified) {
        const token = createBookingSessionToken(existing.id, "qualified");
        return sendJson(
          res,
          200,
          {
            ok: true,
            duplicate: true,
            leadId: existing.id,
            qualificationStatus: "qualified",
            qualificationReason: existing.qualification_reason || qualification.qualification_reason,
            rulesApprovalStatus: qualification.rulesApprovalStatus,
            redirectUrl: "/book",
          },
          { "Set-Cookie": buildSessionCookie(token, https) }
        );
      }

      return sendJson(
        res,
        200,
        {
          ok: true,
          duplicate: true,
          leadId: existing.id,
          qualificationStatus: "not_qualified",
          qualificationReason: existing.qualification_reason || qualification.qualification_reason,
          rulesApprovalStatus: qualification.rulesApprovalStatus,
          message:
            "Thank you for sharing your details. Based on your current answers, our offer may not be suitable for your business right now.",
        },
        { "Set-Cookie": clearSessionCookie(https) }
      );
    }

    const inserted = await insertLead({
      ...leadInput,
      qualification_status: qualification.qualification_status,
      qualification_reason: qualification.qualification_reason,
      status: qualification.qualified ? "qualified" : "not_qualified",
      source: "bookedout-landing",
      submission_hash: submissionHash,
    });

    if (qualification.qualified) {
      const token = createBookingSessionToken(inserted.id, "qualified");
      return sendJson(
        res,
        200,
        {
          ok: true,
          duplicate: false,
          leadId: inserted.id,
          qualificationStatus: "qualified",
          qualificationReason: qualification.qualification_reason,
          rulesApprovalStatus: qualification.rulesApprovalStatus,
          redirectUrl: "/book",
        },
        { "Set-Cookie": buildSessionCookie(token, https) }
      );
    }

    return sendJson(
      res,
      200,
      {
        ok: true,
        duplicate: false,
        leadId: inserted.id,
        qualificationStatus: "not_qualified",
        qualificationReason: qualification.qualification_reason,
        rulesApprovalStatus: qualification.rulesApprovalStatus,
        message:
          "Thank you for sharing your details. Based on your current answers, our current offer may not be suitable for your business right now.",
      },
      { "Set-Cookie": clearSessionCookie(https) }
    );
  } catch (err) {
    console.error("[api/lead] Failed to process lead:", err?.code || err?.message);
    const status = err?.code === "SUPABASE_NOT_CONFIGURED" ? 503 : 502;
    return sendJson(res, status, {
      ok: false,
      error: "database_error",
      message: "We couldn't save your details right now. Please try again in a moment.",
    });
  }
};
