const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");

const requiredFiles = [
  "index.html",
  "book.html",
  "thank-you.html",
  "vercel.json",
  "assets/js/config.js",
  "assets/js/booking.js",
  "assets/js/analytics.js",
  "api/lead.js",
  "api/book-session.js",
  "api/booking-status.js",
  "api/cal-webhook.js",
  "api/_lib/qualification-rules.js",
  "api/_lib/supabase.js",
  "api/_lib/session.js",
  "api/_lib/rate-limit.js",
  "api/_lib/http.js",
  "supabase/migrations/001_bookedout_leads.sql",
  "supabase/migrations/002_multi_select_goals.sql",
];

for (const rel of requiredFiles) {
  const full = path.join(root, rel);
  if (!fs.existsSync(full)) {
    console.error(`Missing required file: ${rel}`);
    process.exit(1);
  }
}

const jsFiles = [
  "assets/js/config.js",
  "assets/js/booking.js",
  "assets/js/analytics.js",
  "api/lead.js",
  "api/book-session.js",
  "api/booking-status.js",
  "api/cal-webhook.js",
  "api/_lib/qualification-rules.js",
  "api/_lib/supabase.js",
  "api/_lib/session.js",
  "api/_lib/rate-limit.js",
  "api/_lib/http.js",
];

for (const rel of jsFiles) {
  execFileSync(process.execPath, ["--check", path.join(root, rel)], { stdio: "inherit" });
}

// Verify no Supabase server secrets or service role keys appear in browser-facing files
const publicFiles = [
  "index.html",
  "book.html",
  "thank-you.html",
  "assets/js/config.js",
  "assets/js/booking.js",
  "assets/js/analytics.js",
];
for (const rel of publicFiles) {
  const content = fs.readFileSync(path.join(root, rel), "utf8");
  if (/SUPABASE_SERVICE_ROLE_KEY|SUPABASE_SECRET_KEY|CAL_WEBHOOK_SECRET|BOOKING_SESSION_SECRET|service_role/i.test(content)) {
    console.error(`Security check failed: sensitive server identifier found in public file ${rel}`);
    process.exit(1);
  }
}

console.log(`Build verification passed (${requiredFiles.length} files, ${jsFiles.length} JS syntax checks).`);
