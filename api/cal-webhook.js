const crypto = require("node:crypto");
const { readRawBody, sendJson } = require("./_lib/http");
const {
  getLeadById,
  findLeadByCalBookingUid,
  findLatestQualifiedLeadByEmail,
  updateLeadById,
} = require("./_lib/supabase");

function verifyCalSignature(rawBodyBuffer, signatureHeader, secret) {
  if (!signatureHeader || typeof signatureHeader !== "string" || !secret) {
    return false;
  }
  const provided = signatureHeader.trim().replace(/^sha256=/i, "").toLowerCase();
  const expected = crypto
    .createHmac("sha256", secret)
    .update(rawBodyBuffer)
    .digest("hex")
    .toLowerCase();

  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function normalizeTriggerEvent(rawEvent) {
  const normalized = String(rawEvent || "").trim().toUpperCase().replace(/\./g, "_");
  if (normalized === "BOOKING_CREATED") return "BOOKING_CREATED";
  if (normalized === "BOOKING_CANCELLED") return "BOOKING_CANCELLED";
  if (normalized === "BOOKING_RESCHEDULED") return "BOOKING_RESCHEDULED";
  return normalized;
}

function extractLeadId(payload) {
  if (!payload || typeof payload !== "object") return null;
  const fromMeta = payload.metadata && payload.metadata.lead_id;
  if (typeof fromMeta === "string" && fromMeta.trim()) return fromMeta.trim();

  const fromResp = payload.responses && payload.responses.lead_id;
  if (typeof fromResp === "string" && fromResp.trim()) return fromResp.trim();
  if (fromResp && typeof fromResp.value === "string" && fromResp.value.trim()) {
    return fromResp.value.trim();
  }
  return null;
}

function extractAttendeeEmail(payload) {
  if (!payload || !Array.isArray(payload.attendees)) return null;
  for (const att of payload.attendees) {
    if (att && typeof att.email === "string" && att.email.includes("@")) {
      return att.email.trim().toLowerCase();
    }
  }
  return null;
}

async function resolveLead(payload) {
  const leadId = extractLeadId(payload);
  if (leadId) {
    const byId = await getLeadById(leadId);
    if (byId) return byId;
  }

  if (payload.rescheduleUid) {
    const byReschedule = await findLeadByCalBookingUid(String(payload.rescheduleUid));
    if (byReschedule) return byReschedule;
  }

  if (payload.uid) {
    const byUid = await findLeadByCalBookingUid(String(payload.uid));
    if (byUid) return byUid;
  }

  const attendeeEmail = extractAttendeeEmail(payload);
  if (attendeeEmail) {
    const byEmail = await findLatestQualifiedLeadByEmail(attendeeEmail);
    if (byEmail) return byEmail;
  }

  return null;
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return sendJson(res, 405, { ok: false, error: "method_not_allowed" });
  }

  const webhookSecret = process.env.CAL_WEBHOOK_SECRET || "";
  if (!webhookSecret) {
    console.error("[api/cal-webhook] CAL_WEBHOOK_SECRET is not configured");
    return sendJson(res, 503, { ok: false, error: "webhook_not_configured" });
  }

  let rawBody;
  try {
    rawBody = await readRawBody(req, 131072);
  } catch (err) {
    const code = err && err.code === "PAYLOAD_TOO_LARGE" ? 413 : 400;
    return sendJson(res, code, { ok: false, error: "invalid_body" });
  }

  const sigHeader = req.headers["x-cal-signature-256"];
  if (!verifyCalSignature(rawBody, sigHeader, webhookSecret)) {
    return sendJson(res, 401, { ok: false, error: "invalid_signature" });
  }

  let event;
  try {
    event = JSON.parse(rawBody.toString("utf8"));
  } catch {
    return sendJson(res, 400, { ok: false, error: "invalid_json" });
  }

  const triggerEvent = normalizeTriggerEvent(event?.triggerEvent || event?.event);
  const payload = event?.payload;

  if (!triggerEvent || !payload || typeof payload !== "object") {
    return sendJson(res, 422, { ok: false, error: "invalid_webhook_payload" });
  }

  if (!["BOOKING_CREATED", "BOOKING_CANCELLED", "BOOKING_RESCHEDULED"].includes(triggerEvent)) {
    return sendJson(res, 200, { ok: true, ignored: triggerEvent });
  }

  const bookingUid = typeof payload.uid === "string" ? payload.uid.trim() : "";
  const bookingStart = typeof payload.startTime === "string" ? payload.startTime : null;
  const bookingEnd = typeof payload.endTime === "string" ? payload.endTime : null;

  if (!bookingUid) {
    return sendJson(res, 422, { ok: false, error: "missing_booking_uid" });
  }

  try {
    const lead = await resolveLead(payload);
    if (!lead) {
      return sendJson(res, 200, { ok: true, matched: false, reason: "lead_not_found" });
    }

    if (triggerEvent === "BOOKING_CREATED") {
      if (
        lead.status === "booked" &&
        lead.cal_booking_uid === bookingUid &&
        (!bookingStart || new Date(lead.cal_booking_start || 0).getTime() === new Date(bookingStart).getTime())
      ) {
        return sendJson(res, 200, { ok: true, idempotent: true, leadId: lead.id });
      }

      await updateLeadById(lead.id, {
        cal_booking_uid: bookingUid,
        cal_booking_start: bookingStart,
        cal_booking_end: bookingEnd,
        cal_booking_status: String(payload.status || "ACCEPTED").toUpperCase(),
        status: "booked",
      });

      return sendJson(res, 200, { ok: true, updated: "booked", leadId: lead.id });
    }

    if (triggerEvent === "BOOKING_RESCHEDULED") {
      if (
        lead.status === "booked" &&
        lead.cal_booking_uid === bookingUid &&
        (!bookingStart || new Date(lead.cal_booking_start || 0).getTime() === new Date(bookingStart).getTime())
      ) {
        return sendJson(res, 200, { ok: true, idempotent: true, leadId: lead.id });
      }

      await updateLeadById(lead.id, {
        cal_booking_uid: bookingUid,
        cal_booking_start: bookingStart,
        cal_booking_end: bookingEnd,
        cal_booking_status: "RESCHEDULED",
        status: "booked",
      });

      return sendJson(res, 200, { ok: true, updated: "rescheduled", leadId: lead.id });
    }

    if (triggerEvent === "BOOKING_CANCELLED") {
      // Ignore cancellation webhook for an older booking UID after a reschedule already updated the lead
      if (lead.cal_booking_uid && lead.cal_booking_uid !== bookingUid) {
        return sendJson(res, 200, { ok: true, ignored: "stale_booking_uid", leadId: lead.id });
      }
      if (lead.status === "cancelled") {
        return sendJson(res, 200, { ok: true, idempotent: true, leadId: lead.id });
      }

      await updateLeadById(lead.id, {
        cal_booking_status: "CANCELLED",
        status: "cancelled",
      });

      return sendJson(res, 200, { ok: true, updated: "cancelled", leadId: lead.id });
    }
  } catch (err) {
    console.error("[api/cal-webhook] Processing failed:", err?.code || err?.message);
    return sendJson(res, 502, { ok: false, error: "webhook_processing_failed" });
  }
};
