const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");

const root = path.resolve(__dirname, "..");

const leadHandler = require("../api/lead");
const bookSessionHandler = require("../api/book-session");
const bookingStatusHandler = require("../api/booking-status");
const calWebhookHandler = require("../api/cal-webhook");
const { evaluateLeadQualification } = require("../api/_lib/qualification-rules");
const { createBookingSessionToken, verifyBookingSessionToken } = require("../api/_lib/session");

function startMockSupabase() {
  const rows = [];
  let failInsert = false;
  let rejectColumn = null;

  const server = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const bodyStr = Buffer.concat(chunks).toString("utf8");
    const u = new URL(req.url, "http://127.0.0.1");

    if (String(req.headers.apikey || "").startsWith("sb_") && req.headers.authorization) {
      res.statusCode = 401;
      return res.end(JSON.stringify({ message: "sb_secret_ key must not be sent as Bearer JWT" }));
    }

    if (!u.pathname.startsWith("/rest/v1/bookedout_leads")) {
      res.statusCode = 404;
      return res.end(JSON.stringify({ error: "not_found" }));
    }

    if (req.method === "POST") {
      if (failInsert) {
        res.statusCode = 500;
        return res.end(JSON.stringify({ message: "Simulated DB failure" }));
      }
      const payload = JSON.parse(bodyStr);
      if (rejectColumn && rejectColumn in payload) {
        res.statusCode = 400;
        return res.end(JSON.stringify({ code: "PGRST204", message: `Could not find the '${rejectColumn}' column of 'bookedout_leads' in the schema cache` }));
      }
      const row = {
        id: crypto.randomUUID(),
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        cal_booking_uid: null,
        cal_booking_start: null,
        cal_booking_end: null,
        cal_booking_status: null,
        ...payload,
      };
      rows.push(row);
      res.statusCode = 201;
      res.setHeader("Content-Type", "application/json");
      return res.end(JSON.stringify([row]));
    }

    if (req.method === "GET") {
      let filtered = [...rows];
      for (const [k, v] of u.searchParams.entries()) {
        if (k === "select" || k === "order" || k === "limit") continue;
        if (v.startsWith("eq.")) {
          const val = v.slice(3);
          filtered = filtered.filter((r) => String(r[k]) === val);
        } else if (v.startsWith("ilike.")) {
          const val = v.slice(6).toLowerCase();
          filtered = filtered.filter((r) => String(r[k] || "").toLowerCase() === val);
        } else if (v.startsWith("gte.")) {
          const val = new Date(v.slice(4)).getTime();
          filtered = filtered.filter((r) => new Date(r[k]).getTime() >= val);
        }
      }
      if (u.searchParams.get("order") === "created_at.desc") {
        filtered.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
      }
      const limit = Number(u.searchParams.get("limit") || 0);
      if (limit > 0) filtered = filtered.slice(0, limit);
      res.statusCode = 200;
      res.setHeader("Content-Type", "application/json");
      return res.end(JSON.stringify(filtered));
    }

    if (req.method === "PATCH") {
      const patch = JSON.parse(bodyStr);
      const idFilter = u.searchParams.get("id");
      const targetId = idFilter && idFilter.startsWith("eq.") ? idFilter.slice(3) : "";
      const updated = [];
      for (const row of rows) {
        if (row.id === targetId) {
          Object.assign(row, patch, { updated_at: new Date().toISOString() });
          updated.push(row);
        }
      }
      res.statusCode = 200;
      res.setHeader("Content-Type", "application/json");
      return res.end(JSON.stringify(updated));
    }

    res.statusCode = 405;
    res.end();
  });

  return {
    rows,
    setFailInsert(v) { failInsert = v; },
    setRejectColumn(v) { rejectColumn = v; },
    listen: () => new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(server.address().port))),
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

function startAppServer() {
  const mime = {
    ".html": "text/html; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".webp": "image/webp",
    ".svg": "image/svg+xml",
    ".woff2": "font/woff2",
  };

  const server = http.createServer(async (req, res) => {
    const u = new URL(req.url, "http://127.0.0.1");
    if (u.pathname === "/api/lead") return leadHandler(req, res);
    if (u.pathname === "/api/book-session") return bookSessionHandler(req, res);
    if (u.pathname === "/api/booking-status") return bookingStatusHandler(req, res);
    if (u.pathname === "/api/cal-webhook") return calWebhookHandler(req, res);

    let filePath = u.pathname;
    if (filePath === "/") filePath = "/index.html";
    else if (filePath === "/book") filePath = "/book.html";
    else if (filePath === "/thank-you") filePath = "/thank-you.html";

    const fullPath = path.join(root, filePath.replace(/^\/+/, ""));
    if (!fullPath.startsWith(root) || !fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
      res.statusCode = 404;
      return res.end(fs.readFileSync(path.join(root, "404.html")));
    }

    const ext = path.extname(fullPath);
    res.setHeader("Content-Type", mime[ext] || "application/octet-stream");
    res.end(fs.readFileSync(fullPath));
  });

  return {
    listen: () => new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(server.address().port))),
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

function signWebhook(bodyString, secret) {
  return crypto.createHmac("sha256", secret).update(bodyString).digest("hex");
}

async function run() {
  const mockDb = startMockSupabase();
  const dbPort = await mockDb.listen();
  const appServer = startAppServer();
  const appPort = await appServer.listen();

  process.env.SUPABASE_URL = `http://127.0.0.1:${dbPort}`;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  process.env.SUPABASE_SECRET_KEY = "sb_secret_test_service_role_key";
  process.env.BOOKING_SESSION_SECRET = "test-booking-session-secret";
  process.env.CAL_WEBHOOK_SECRET = "test-cal-webhook-secret";
  delete process.env.QUALIFICATION_RULES_JSON;

  const baseUrl = `http://127.0.0.1:${appPort}`;
  let passed = 0;
  const check = (name) => { passed++; console.log(`PASS: ${name}`); };

  try {
    // 1. Qualification rules module tests
    const qDefault = evaluateLeadQualification({
      business_type: "Plumbing",
      service_area: "Sydney",
      monthly_appointments: "10–30",
      primary_goal: "Get more booked jobs",
    });
    assert.equal(qDefault.qualified, true);
    assert.equal(qDefault.rulesApprovalStatus, "pending_business_approval");
    check("1. Qualification rules default state (pending_business_approval)");

    const qCustomDisqualify = evaluateLeadQualification(
      {
        business_type: "Plumbing",
        service_area: "Sydney",
        monthly_appointments: "0–10",
        primary_goal: "Get more booked jobs",
      },
      { rulesApprovalStatus: "approved", excludedMonthlyTiers: ["0–10"] }
    );
    assert.equal(qCustomDisqualify.qualified, false);
    assert.equal(qCustomDisqualify.qualification_status, "not_qualified");
    check("2. Configurable qualification rules support exclusions without code rewrites");

    // 2. Validation test (422 on invalid fields)
    const badRes = await fetch(`${baseUrl}/api/lead`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ full_name: "A", email: "bad", phone: "123", business_type: "MedSpa" }),
    });
    assert.equal(badRes.status, 422);
    const badJson = await badRes.json();
    assert.equal(badJson.ok, false);
    assert.ok(badJson.fields.email && badJson.fields.business_type);
    check("3. Server-side validation rejects invalid inputs and removed industries");

    // 3. Database failure test
    mockDb.setFailInsert(true);
    const validLeadPayload = {
      business_type: "Plumbing",
      service_area: "Sydney",
      monthly_appointments: "10–30",
      primary_goal: "Get more booked jobs",
      full_name: "Sam Taylor",
      email: "sam@taylorplumbing.com.au",
      phone: "+61 412 345 678",
      business_name: "Taylor Plumbing Pty Ltd",
      website_url: "taylorplumbing.com.au",
    };
    const dbFailRes = await fetch(`${baseUrl}/api/lead`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(validLeadPayload),
    });
    assert.equal(dbFailRes.status, 502);
    assert.equal(dbFailRes.headers.get("set-cookie"), null);
    mockDb.setFailInsert(false);
    check("4. Database failure returns error without setting booking session");

    // 4. Qualified lead submission + session cookie
    const okRes = await fetch(`${baseUrl}/api/lead`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(validLeadPayload),
    });
    assert.equal(okRes.status, 200);
    const okJson = await okRes.json();
    assert.equal(okJson.ok, true);
    assert.equal(okJson.qualificationStatus, "qualified");
    assert.equal(okJson.redirectUrl, "/book");
    const cookieHeader = okRes.headers.get("set-cookie");
    assert.ok(cookieHeader && cookieHeader.includes("bookedout_book_session="));
    assert.ok(cookieHeader.includes("HttpOnly"));
    const sessionCookie = cookieHeader.split(";")[0];
    assert.equal(mockDb.rows.length, 1);
    assert.equal(mockDb.rows[0].website_url, "https://taylorplumbing.com.au/");
    check("5. Qualified lead stored in Supabase with HttpOnly session cookie");

    // 5. Duplicate submission prevention
    const dupRes = await fetch(`${baseUrl}/api/lead`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(validLeadPayload),
    });
    const dupJson = await dupRes.json();
    assert.equal(dupJson.duplicate, true);
    assert.equal(dupJson.leadId, okJson.leadId);
    assert.equal(mockDb.rows.length, 1);
    check("6. Duplicate submission prevented safely within dedupe window");

    // 6. Session validation on /api/book-session
    const unauthBook = await fetch(`${baseUrl}/api/book-session`);
    assert.equal(unauthBook.status, 401);

    const tamperedToken = createBookingSessionToken(okJson.leadId, "qualified") + "tamper";
    const tamperedBook = await fetch(`${baseUrl}/api/book-session`, {
      headers: { Cookie: `bookedout_book_session=${tamperedToken}` },
    });
    assert.equal(tamperedBook.status, 401);

    const validBook = await fetch(`${baseUrl}/api/book-session`, {
      headers: { Cookie: sessionCookie },
    });
    assert.equal(validBook.status, 200);
    const bookJson = await validBook.json();
    assert.equal(bookJson.valid, true);
    assert.equal(bookJson.prefill.email, "sam@taylorplumbing.com.au");
    check("7. Booking session validation enforces HMAC signature & DB state");

    // 7. State A before booking (lead_submitted)
    const statusBeforeRes = await fetch(`${baseUrl}/api/booking-status`, {
      headers: { Cookie: sessionCookie },
    });
    const statusBefore = await statusBeforeRes.json();
    assert.equal(statusBefore.state, "lead_submitted");
    assert.equal(statusBefore.canBook, true);
    check("8. Thank-you status accurately shows State A (lead_submitted) before booking");

    // 8. Not-qualified path (via configurable QUALIFICATION_RULES_JSON)
    process.env.QUALIFICATION_RULES_JSON = JSON.stringify({
      rulesApprovalStatus: "approved",
      excludedMonthlyTiers: ["0–10"],
    });
    const nqRes = await fetch(`${baseUrl}/api/lead`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...validLeadPayload,
        email: "small@roofing.com.au",
        monthly_appointments: "0–10",
      }),
    });
    const nqJson = await nqRes.json();
    assert.equal(nqRes.status, 200);
    assert.equal(nqJson.qualificationStatus, "not_qualified");
    assert.equal(nqJson.redirectUrl, undefined);
    const nqRow = mockDb.rows.find((r) => r.id === nqJson.leadId);
    assert.equal(nqRow.qualification_status, "not_qualified");
    delete process.env.QUALIFICATION_RULES_JSON;
    check("9. Not-qualified lead saved as not_qualified with no booking access");

    // 9. Cal.com webhook signature rejection & booking synchronization
    const createdBody = JSON.stringify({
      triggerEvent: "BOOKING_CREATED",
      payload: {
        uid: "cal_uid_100",
        startTime: "2026-12-15T04:00:00.000Z",
        endTime: "2026-12-15T04:30:00.000Z",
        status: "ACCEPTED",
        metadata: { lead_id: okJson.leadId },
      },
    });

    const badSigRes = await fetch(`${baseUrl}/api/cal-webhook`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Cal-Signature-256": "deadbeef" },
      body: createdBody,
    });
    assert.equal(badSigRes.status, 401);

    const goodSigRes = await fetch(`${baseUrl}/api/cal-webhook`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Cal-Signature-256": signWebhook(createdBody, process.env.CAL_WEBHOOK_SECRET),
      },
      body: createdBody,
    });
    assert.equal(goodSigRes.status, 200);
    assert.equal(mockDb.rows[0].status, "booked");
    assert.equal(mockDb.rows[0].cal_booking_uid, "cal_uid_100");

    // Idempotent replay
    const replayRes = await fetch(`${baseUrl}/api/cal-webhook`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Cal-Signature-256": signWebhook(createdBody, process.env.CAL_WEBHOOK_SECRET),
      },
      body: createdBody,
    });
    const replayJson = await replayRes.json();
    assert.equal(replayJson.idempotent, true);
    check("10. Cal.com webhook verifies HMAC signature, syncs booking, and is idempotent");

    // 10. State B after webhook (meeting_confirmed)
    const statusAfterRes = await fetch(`${baseUrl}/api/booking-status`, {
      headers: { Cookie: sessionCookie },
    });
    const statusAfter = await statusAfterRes.json();
    assert.equal(statusAfter.state, "meeting_confirmed");
    assert.equal(statusAfter.booking.uid, "cal_uid_100");
    check("11. Thank-you status shows State B (meeting_confirmed) after webhook");

    // 11. Reschedule + stale cancel guard + real cancel
    const reschedBody = JSON.stringify({
      triggerEvent: "BOOKING_RESCHEDULED",
      payload: {
        uid: "cal_uid_200",
        rescheduleUid: "cal_uid_100",
        startTime: "2026-12-16T05:00:00.000Z",
        endTime: "2026-12-16T05:30:00.000Z",
        status: "ACCEPTED",
      },
    });
    await fetch(`${baseUrl}/api/cal-webhook`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Cal-Signature-256": signWebhook(reschedBody, process.env.CAL_WEBHOOK_SECRET),
      },
      body: reschedBody,
    });
    assert.equal(mockDb.rows[0].cal_booking_uid, "cal_uid_200");
    assert.equal(mockDb.rows[0].status, "booked");

    const staleCancelBody = JSON.stringify({
      triggerEvent: "BOOKING_CANCELLED",
      payload: { uid: "cal_uid_100", metadata: { lead_id: okJson.leadId } },
    });
    const staleRes = await fetch(`${baseUrl}/api/cal-webhook`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Cal-Signature-256": signWebhook(staleCancelBody, process.env.CAL_WEBHOOK_SECRET),
      },
      body: staleCancelBody,
    });
    const staleJson = await staleRes.json();
    assert.equal(staleJson.ignored, "stale_booking_uid");
    assert.equal(mockDb.rows[0].status, "booked");

    const realCancelBody = JSON.stringify({
      triggerEvent: "BOOKING_CANCELLED",
      payload: { uid: "cal_uid_200" },
    });
    await fetch(`${baseUrl}/api/cal-webhook`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Cal-Signature-256": signWebhook(realCancelBody, process.env.CAL_WEBHOOK_SECRET),
      },
      body: realCancelBody,
    });
    assert.equal(mockDb.rows[0].status, "cancelled");
    check("12. Webhook handles reschedules, stale cancellations, and active cancellations");

    // 12. Expired token check
    const expiredToken = createBookingSessionToken(okJson.leadId, "qualified", -10);
    assert.equal(verifyBookingSessionToken(expiredToken).valid, false);
    check("13. Expired booking session token is rejected");

    // 13. Multi-select business goals
    delete process.env.QUALIFICATION_RULES_JSON;
    const multiPayload = {
      ...validLeadPayload,
      email: "alex@brightcleaning.com.au",
      business_name: "Bright Cleaning Co",
      business_type: "Cleaning",
      primary_goal: undefined,
      primary_goals: ["Automate lead follow-ups", "Get more booked jobs"],
    };
    const multiRes = await fetch(`${baseUrl}/api/lead`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(multiPayload),
    });
    assert.equal(multiRes.status, 200);
    const multiRow = mockDb.rows.find((r) => r.email === "alex@brightcleaning.com.au");
    assert.deepEqual(multiRow.primary_goals, ["Get more booked jobs", "Automate lead follow-ups"]);
    assert.equal(multiRow.primary_goal, "Get more booked jobs; Automate lead follow-ups");
    check("14. Multi-select goals stored as primary_goals[] plus joined primary_goal text");

    const badGoalRes = await fetch(`${baseUrl}/api/lead`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...multiPayload, email: "x@y.com.au", primary_goals: ["Get more booked jobs", "Hack the planet"] }),
    });
    assert.equal(badGoalRes.status, 422);
    assert.ok((await badGoalRes.json()).fields.primary_goals);
    const noGoalRes = await fetch(`${baseUrl}/api/lead`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...multiPayload, email: "x@y.com.au", primary_goals: [] }),
    });
    assert.equal(noGoalRes.status, 422);
    check("15. Unknown or empty goal selections are rejected");

    mockDb.setRejectColumn("primary_goals");
    const legacyRes = await fetch(`${baseUrl}/api/lead`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...multiPayload, email: "legacy@db.com.au" }),
    });
    mockDb.setRejectColumn(null);
    assert.equal(legacyRes.status, 200);
    const legacyRow = mockDb.rows.find((r) => r.email === "legacy@db.com.au");
    assert.equal(legacyRow.primary_goals, undefined);
    assert.equal(legacyRow.primary_goal, "Get more booked jobs; Automate lead follow-ups");
    check("16. Lead still saves if migration 002 (primary_goals column) hasn't been run");

    const goalRules = { rulesApprovalStatus: "approved", excludedGoals: ["Automate lead follow-ups"] };
    const base = { business_type: "Plumbing", service_area: "Sydney", monthly_appointments: "10–30" };
    assert.equal(evaluateLeadQualification({ ...base, primary_goals: ["Automate lead follow-ups"] }, goalRules).qualified, false);
    assert.equal(evaluateLeadQualification({ ...base, primary_goals: ["Automate lead follow-ups", "Get more booked jobs"] }, goalRules).qualified, true);
    check("17. excludedGoals only disqualifies when every selected goal is excluded");

    console.log(`\nAll ${passed} integration checks passed.`);
  } finally {
    await appServer.close();
    await mockDb.close();
  }
}

run().catch((err) => {
  console.error("Test failed:", err);
  process.exit(1);
});
