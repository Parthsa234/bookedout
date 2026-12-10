const { sendJson, parseCookies } = require("../lib/http");
const { SESSION_COOKIE_NAME, verifyBookingSessionToken } = require("../lib/session");
const { getLeadById } = require("../lib/supabase");

module.exports = async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return sendJson(res, 405, { valid: false, error: "method_not_allowed" });
  }

  const cookies = parseCookies(req);
  const token = cookies[SESSION_COOKIE_NAME];
  const session = verifyBookingSessionToken(token);

  if (!session.valid) {
    return sendJson(res, 401, {
      valid: false,
      error: session.reason || "unauthorized",
    });
  }

  try {
    const lead = await getLeadById(session.leadId);
    if (!lead || lead.qualification_status !== "qualified") {
      return sendJson(res, 403, {
        valid: false,
        error: "not_qualified_or_missing",
      });
    }

    return sendJson(res, 200, {
      valid: true,
      leadId: lead.id,
      qualificationStatus: lead.qualification_status,
      status: lead.status,
      prefill: {
        fullName: lead.full_name || "",
        email: lead.email || "",
        phone: lead.phone || "",
      },
      booking: lead.cal_booking_uid
        ? {
            uid: lead.cal_booking_uid,
            startTime: lead.cal_booking_start || null,
            endTime: lead.cal_booking_end || null,
            status: lead.cal_booking_status || null,
          }
        : null,
    });
  } catch (err) {
    console.error("[api/book-session] Error validating session:", err?.code || err?.message);
    return sendJson(res, 503, {
      valid: false,
      error: "session_verification_unavailable",
    });
  }
};
