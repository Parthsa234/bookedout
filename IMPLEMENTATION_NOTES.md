# Sparq Labs landing page: implementation report

## 1. Problems found in the existing page (`index (1).html`, removed; it's still in Git history)

**Brand and positioning**
- Branded **BookedOut** with a teal/coral palette and Manrope. The Sparq Labs brand kit (ink `#0B1220`, paper `#F4F1EA`, blue `#2E77FC`, teal `#24BBBB`, amber `#F5B83D`; Space Grotesk / Poppins / JetBrains Mono; the S-mark logo) wasn't used anywhere.
- "US and Australia" appeared in the hero pills, trust line, ICP cards, fit list, final CTA, footer and meta description.
- The offer ladder promised **"5 a month in months 1–2, 10 a month from month 3"**, which turns the internal target into a ceiling and a near-guarantee. The FAQ repeated it.
- "Only 4 new businesses a month" scarcity in the top bar, offer and founder copy, with no source.
- The positioning was an "appointment automation agency" (reminders, deposits, contracts), not an outcome-driven performance marketing and lead-gen system.

**Credibility**
- **14 fabricated Google-style reviews** with names, cities and star ratings, labelled only by small "sample" text. These would have been a serious liability once ads ran.
- Fake avatar-initial "faces" plus five stars as a trust signal.
- Case studies had only goal / what we did / result, with no evidence.
- No Peter anywhere.

**Conversion and integrations**
- `VSL_EMBED_URL`, `FORM_ENDPOINT`, `CALENDAR_URL` were all empty. **No integration was live**: no CRM, no calendar, no analytics (just a "paste pixel here" comment). Clicking the VSL showed visitors a developer message.
- The form "submitted" with no endpoint and showed "Demo mode" text to visitors.
- There was no calendar step. After the form, the plan was an optional link.
- The consultation-form service copy mentioned collecting **budget**.

**Technical**
- One 139 KB file with two base64 JPEGs inline (uncacheable). The filename `index (1).html` contained a space and parentheses, so it would never be served as the homepage.
- Google Fonts were loaded from a third party, there was no OG image, and no `.htaccess`.

## 2. Sections modified
Nav · Hero (copy, layout, VSL) · Who we help → Industries · Process → Working together · Case studies · Founder → Team · Fit · Apply form → Booking · FAQ · Final CTA · Footer.

## 3. New sections
- **The system**: an interactive 6-stage workflow (Attract → Capture → Automate → Qualify → Book → Grow) with a dashboard-style console that changes per stage (campaign cards, lead card, follow-up timeline, qualification checklist, calendar slot, pipeline board). It auto-advances while visible, is clickable and keyboard-accessible, and respects reduced motion. It is labelled "Illustrative interface · not client data".
- **Pipeline leaks** strip (ads without a system / slow follow-up / no booking path), which states the problem.
- **Proof bar** in the hero, using the three verified Sparq proof points.
- **Confirmation page** (`thank-you.html`).

Removed: the fake reviews marquee, the "Why BookedOut" grid (its useful claims moved into the assurance chips), the 8-card services tab grid (folded into the industry cards as "What we build"), the offer ladder, and the scarcity top bar.

## 4. Messaging changes
- H1: **"Build a predictable pipeline of qualified appointments."** The subhead names who it's for, what we do (paid acquisition + capture + automated follow-up) and the outcome (booked consultations and jobs).
- Single primary CTA everywhere: **"Book a Strategy Call"**. The only secondary CTA is "See how it works", which scrolls to the system section and serves a distinct purpose.
- No geography, pricing, meeting caps or guarantees. The meeting expectation is now: *"we agree a clear first-month target with you, then scale to your capacity"*. The internal 10+ baseline is **not** published (see open questions).
- Proof uses the approved proof-point file wording. Legl and Push Operations are **not named**, per its usage rules, because this audience is med spa and home services.

## 5. Conversion flow
`Landing → 3-step qualification form → live Cal.com calendar → /thank-you.html`

- **Form**: step 1 covers business type, name, country (AU/US/UK/CA/NZ/IE/Other), city. Step 2 has the 3 qualifiers. Step 3 covers name, work email, phone. Inline validation, an `aria-invalid` and focus on the first error, a honeypot, and answers persisted in `sessionStorage`. Industry CTAs preselect the business type, and so does `?industry=medspa`.
- **Lead**: on submit it POSTs to `/api/lead.php`, retrying once on network/5xx. A `lead_id` (UUID) is generated client-side, and the server returns the existing id for duplicates.
- **Calendar**: the official Cal.com inline embed, loaded only at this step. It is prefilled with name, email, phone, notes containing every qualification answer plus the `lead_id`, `metadata[lead_id]` and UTMs. If the CRM is down, the visitor still gets the calendar, the booking itself carries all the answers, and the lead is re-sent with the booking event. If Cal fails to load (`linkFailed` or a 20 s timeout), the visitor gets a link to the same live booking page. **No slots are hardcoded and no fake calendar is shown.** With no `CAL_LINK` set, the visitor is told the team will contact them.
- **Confirmation**: the redirect happens **only** on Cal.com's `bookingSuccessfulV2` (or legacy `bookingSuccessful`). The page shows the meeting, date and time in the visitor's timezone, next steps and contact details. `PENDING` bookings say "awaiting confirmation". A direct visit with no booking says "Looking for your booking?" and never claims success.
- **Tracking** (dataLayer + gtag + fbq): `cta_click`, `form_start`, `form_step`, `lead_submitted` (Meta Lead), `lead_sync_failed`, `calendar_view`, `calendar_load_failed`, `booking_complete` (Meta Schedule), `confirmation_view`, `vsl_play`, `system_step_view`, `case_study_open`. UTMs and click IDs are captured on landing and carried into the lead, the Cal booking and the confirmation URL.

## 6. Integrations preserved or modified
- **Preserved**: the `track()` contract (still fires into `fbq`/`gtag` if snippets are pasted into `<head>`), the `data-cta` tracking, industry preselect, and the founder photos (extracted and optimised).
- **Added**: Cal.com embed, the `/api/lead.php` CRM relay (webhook + optional Supabase + optional JSONL backup), GA4/GTM/Meta loaders driven by config.
- Nothing was connected before, so no working integration was removed.

## 7. Outstanding items needed from Peter / Nishkarsh
1. **Peter**: surname, role, verified credentials, approved photo.
2. **VSL**: the approved video embed URL and its length.
3. **Cal.com**: event type link. Also confirm the call length (copy says 20 min, from the old page).
4. **CRM**: which CRM, and its inbound webhook URL.
5. **Qualifier #3** ("Could your team take on more appointments in the next 30 days?") is a draft. Approve or replace it. Q1 and Q2 came from the old form.
6. **Case studies**: challenge, strategy and "what worked" for each, plus anonymised dashboard screenshots. Confirm the `$35k+ MRR`, `$100k+ webinars` and `100 customers` claims (old-site copy, not in the approved proof-point file). **Med spa or home-service case studies are the biggest gap.** All current proof is SaaS/B2B.
7. **Testimonials**: real, permissioned ones only. The section was removed rather than kept with fakes.
8. **Analytics IDs**: GA4 / GTM / Meta Pixel.
9. **Contact email/phone** for the confirmation page and footer.
10. **Domain** approval, plus a **privacy policy** URL (needed for Meta lead ads and for collecting phone numbers for SMS).
11. Decide whether the old **"trial before you commit"** offer and the **10+ meetings first-month target** should appear on the page. Both were removed pending a decision.

## 8. QA results (local: PHP 8.3 built-in server + Playwright Chromium)
37/37 automated checks passed, with no console errors, no failed requests and no 4xx/5xx responses. Covered:
- no US/AU, BookedOut or pricing copy; one `h1`; all images have alt text; every CTA → `#book`; every anchor resolves
- stepper interaction; industry preselect; validation on all 3 steps (empty, bad email, short phone, unanswered qualifiers)
- lead payload includes UTMs + 3 qualifiers + country; with no calendar, the honest fallback state shows
- with a Cal **stub**: correct `calLink`, prefill, `lead_id` metadata, UTMs and notes; no redirect before the booking event; booking event reaches the endpoint with the same `lead_id`; redirect keeps UTMs; confirmed, pending and direct-visit states on the confirmation page
- CRM-down path shows a friendly message, with no raw errors
- 390 px mobile and 820 px tablet: no horizontal scroll, tap targets ≥ 44 px, sticky CTA appears after the hero
- endpoint (curl): valid → 200, duplicate → same id and not re-stored, invalid → 422, cross-origin → 403, GET → 405, honeypot silently dropped, CRM failure falls back to backup file

**Not tested, and still required before launch:**
- a **real Cal.com booking**. `app.cal.com` is blocked from the build sandbox, so the embed was verified against a stub of its documented API, not the live service
- a **real CRM** delivery
- real analytics receipt
- Hostinger `.htaccess` behaviour
- PageSpeed on the live host

## 9. Hostinger deployment
See `DEPLOY.md`.

## 10. Blockers for production launch
1. `CAL_LINK` is unset, so there's no live booking. Visitors would only leave details.
2. `api/config.php` with a CRM webhook (or at least `backup_file`) is not configured, so leads have nowhere to go (the endpoint returns 503).
3. The domain isn't approved and SSL isn't set up.
4. `SHOW_PLACEHOLDERS` must be switched to `false` after the content above arrives.
5. There's no VSL, so the hero shows a founder intro card instead.
6. A privacy policy is required before running paid traffic that collects phone numbers.
