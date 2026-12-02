# Deploying the Sparq Labs landing page to Hostinger

Static HTML/CSS/JS plus one PHP file (`api/lead.php`). No build step, no Node on the server.
Works on any Hostinger plan with PHP 7.4+ (8.x recommended) and Apache/LiteSpeed (`.htaccess` support).

> Do not change DNS, nameservers or the production site until Peter/Nishkarsh have approved the domain.
> No domain has been approved yet. Don't buy or point one based on this guide alone.

## 1. Before you upload: fill in the config

| File | What to set | Who supplies it |
|---|---|---|
| `assets/js/config.js` | `CAL_LINK` (e.g. `sparqlabs/strategy-call`) | Whoever owns the Cal.com account |
| | `VSL_EMBED_URL`, `VSL_LENGTH` | Approved VSL |
| | `GA4_ID` / `GTM_ID` / `META_PIXEL_ID` | Marketing (real IDs only) |
| | `CONTACT_EMAIL`, `CONTACT_PHONE` | Peter / Nishkarsh |
| | `QUALIFIERS[2]` text, then set `approved: true` | Stakeholder sign-off |
| `index.html` | Peter's card (`.peer`, search "Peter"): fill in and remove `ph-only` | Peter |
| | Case studies: fill the "Before" / "The challenge" rows and evidence images, then remove `ph-only` | Team |
| | Reviews section (`#reviews`): add verified reviews only, then remove `ph-only` | Team |
| `assets/js/config.js` | **`SHOW_PLACEHOLDERS: false`** (hides every PENDING item) | Set this last, before launch |
| `api/config.php` (create from `api/config.example.php`) | `crm_webhook_url`, optional `crm_webhook_secret`, `backup_file`, `allowed_origins` | Ops (server only) |

`config.js` is public. Never put keys or webhook URLs in it. Secrets go only in `api/config.php`, which is git-ignored and blocked from the web by `api/.htaccess`.

## 2. Upload

1. hPanel → **Websites → Manage → File Manager** (or FTP/SFTP with the account's credentials).
2. Open `public_html/` (or the subdomain's folder if you're using one for staging).
3. Upload **these** paths, keeping the folder structure:
   ```
   .htaccess
   index.html
   thank-you.html
   assets/            (css, js, fonts, img)
   api/lead.php
   api/.htaccess
   api/config.php     (the one you created; never commit it)
   ```
   Don't upload `README.md`, `DEPLOY.md`, `IMPLEMENTATION_NOTES.md`, `.git/` or `api/config.example.php` (`.htaccess` blocks the docs anyway).
4. hPanel → **Advanced → PHP Configuration**: choose PHP 8.2+ and check that the `curl` extension is enabled (it is by default).
5. hPanel → **Security → SSL**: install/activate the free SSL. The root `.htaccess` forces HTTPS, so do this **before** uploading `.htaccess`, or the site will redirect to a non-working HTTPS URL.

### Option: deploy from Git
hPanel → **Advanced → Git** can pull this repository into `public_html`. You still need to create `api/config.php` by hand in File Manager afterwards, because it is never in Git.

## 3. Connect Cal.com (the live calendar)

1. **Add Peter as a booking host.** In Cal.com → **Teams**, create (or open) the Sparq Labs team and invite Peter. Then create the strategy-call event as a **team event type** with Nishkarsh and Peter as hosts:
   - **Round Robin** (recommended): visitors see the combined availability of both hosts and each booking goes to whoever is free (shared availability).
   - **Collective**: only shows times when *both* are free and invites both to every call.
   Both hosts must connect their own calendar in Cal.com so busy times are respected.
2. Event type → **Advanced**:
   - Booking questions: keep *Name* and *Email*; add a *Phone* question (identifier `attendeePhoneNumber`) if you want it prefilled; keep *Additional notes* (we prefill it with the three qualification answers, including the monthly ad budget, + lead ID).
   - If you use **Requires confirmation**, the confirmation page will correctly say "awaiting confirmation" instead of "confirmed".
   - **Redirect on booking** → `https://<your-domain>/thank-you.html` and tick **Forward parameters**. The embedded calendar already sends visitors to the confirmation page when Cal.com fires its booking event; this setting makes the "open in a new tab" fallback land there too, instead of Cal.com's default page that lists the raw form responses. The confirmation page shows only the date, time and name, never the raw answers.
3. Put the team link (`team/<team-slug>/<event-slug>`) into `CAL_LINK` in `assets/js/config.js`.
4. Recommended, for a server-side record of every booking: Cal.com → Settings → Developer → **Webhooks** → add your CRM webhook for `BOOKING_CREATED`, `BOOKING_RESCHEDULED` and `BOOKING_CANCELLED`. The booking's `metadata.lead_id` matches the `lead_id` the site sent with the form, so the CRM can join booking ↔ lead. This is more reliable than the browser event alone (ad-blockers, closed tabs).

## 4. Connect the CRM

`api/lead.php` POSTs JSON to `crm_webhook_url` twice per successful visitor:

- `event: "lead"`, sent when the qualification form is completed (before the calendar)
- `event: "booking"`, sent when Cal.com confirms the booking in the browser (includes `booking.uid/start/end/status`)

Both carry the same `lead_id`, contact details, `business_type`, `business_name`, `country`, `city`, `qualifiers[]` (question + answer), `attribution` (UTMs, gclid/fbclid, landing page, referrer) and `timezone`.
In GoHighLevel, Zapier or Make: create an inbound/catch webhook, paste its URL into `api/config.php`, then map the fields. Upsert contacts on **email** and store `lead_id` in a custom field.

If `crm_webhook_secret` is set, each request has `X-Sparq-Signature: sha256=<HMAC-SHA256 of body>`.

Duplicates: the same email submitting the same answers within 30 minutes is not re-sent; changed answers are re-sent with the **same** `lead_id` and `updated_answers: true`.

### Optional: Supabase as well
```sql
create table public.leads (
  id bigint generated always as identity primary key,
  created_at timestamptz default now(),
  lead_id text not null, event text not null,
  email text, name text, phone text, business_type text, country text,
  payload jsonb not null
);
alter table public.leads enable row level security;  -- no public policies: only the service key writes
create index on public.leads (lead_id);
```
Then set `supabase_url`, `supabase_key` (service role, server only) in `api/config.php`.

### Strongly recommended until the CRM is verified
Set `backup_file` to a path **outside** `public_html` (e.g. `/home/u123456789/sparq-leads.jsonl`). Every submission is appended there as a JSON line, so no lead is lost if the webhook fails.

## 5. Post-deploy checks (do all of these on the live URL)

1. Submit the form with a test email → the CRM receives `event: lead`.
2. The live Cal.com calendar appears with your real availability, and name/email are prefilled.
3. Book a real slot → you're redirected to `/thank-you.html` showing the correct date/time in your timezone → the CRM receives `event: booking` → the Cal.com booking shows the qualification answers in its notes and `lead_id` in its metadata.
4. Repeat with `?utm_source=test&utm_campaign=deploy` and confirm the UTMs reach the CRM.
5. In GA4 DebugView / Meta Events Manager confirm: `cta_click`, `form_start`, `form_step`, `lead_submitted` (Meta `Lead`), `calendar_view`, `booking_complete` (Meta `Schedule`), `confirmation_view`.
6. Cancel the test booking in Cal.com.
7. Visit `https://<domain>/api/config.php` → must be **403**. Visit `/api/lead.php` in a browser → must be **405**.
8. Run PageSpeed Insights on mobile.

## 6. Domain (requires approval)

The VSL lives on `getsparq.ai`, so that appears to be an existing Sparq Labs domain, but I could not access Spaceship to confirm which domains exist or are approved. No DNS was changed.

Domain discovery/configuration through the Spaceship API should only be done by someone with the approved credentials, and only after a domain is approved. Keep the key in a password manager or server environment, never in this repo or in `config.js`. Once a domain is approved:
- point it at Hostinger (A record to the hPanel IP, or Hostinger nameservers),
- add `<link rel="canonical">` and make `og:image` absolute in `index.html`,
- add the domain to Cal.com's allowed embed domains if your plan restricts embedding,
- add it to `allowed_origins` in `api/config.php` if you use more than one hostname (e.g. `www` and the apex).
