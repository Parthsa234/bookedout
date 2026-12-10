const { sendJson, parseCookies } = require("./_lib/http");
const { SESSION_COOKIE_NAME, verifyBookingSessionToken } = require("./_lib/session");
const { getLeadById } = require("./_lib/supabase");

module.exports = async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return sendJson(res, 405, { ok: false, error: "method_not_allowed" });
  }

  const cookies = parseCookies(req);
  const token = cookies[SESSION_COOKIE_NAME];
  const session = verifyBookingSessionToken(token);

  if (!session.valid) {
    return sendJson(res, 200, {
      ok: true,
      hasSession: false,
      state: "no_session",
    });
  }

  try {
    const lead = await getLeadById(session.leadId);
    if (!lead) {
      return sendJson(res, 200, {
        ok: true,
        hasSession: false,
        state: "no_session",
      });
    }

    const firstName = String(lead.full_name || "").trim().split(/\s+/)[0] || "";
    const isBooked = lead.status === "booked" && Boolean(lead.cal_booking_uid);
    const isCancelled = lead.status === "cancelled";

    let state = "lead_submitted";
    if (isBooked) state = "meeting_confirmed";
    else if (isCancelled) state = "cancelled";
    else if (lead.qualification_status === "not_qualified") state = "not_qualified";

    return sendJson(res, 200, {
      ok: true,
      hasSession: true,
      state,
      firstName,
      qualificationStatus: lead.qualification_status,
      canBook: lead.qualification_status === "qualified" && !isBooked,
      booking: isBooked
        ? {
            uid: lead.cal_booking_uid,
            startTime: lead.cal_booking_start || null,
            endTime: lead.cal_booking_end || null,
            status: lead.cal_booking_status || "ACCEPTED",
          }
        : null,
    });
  } catch (err) {
    console.error("[api/booking-status] Failed:", err?.code || err?.message);
    return sendJson(res, 503, {
      ok: false,
      error: "status_unavailable",
    });
  }
};
