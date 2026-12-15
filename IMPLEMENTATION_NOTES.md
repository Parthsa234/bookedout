# Sparq Labs landing page: implementation notes

## Approach (per stakeholder direction)
The **original page structure is kept exactly**: top bar → nav → hero + VSL → stats → tools → who we help → services tabs → how it works → offer → case studies → founder → reviews → why us → fit → form → FAQ → final CTA → footer.
Only the colours, the copy and the booking flow changed.

**Colours:** the reference page (vsl.getsparq.ai) couldn't be loaded from the build environment. The Sparq Labs brand palette was used instead (ink `#0B1220`, blue `#2E77FC`, teal `#24BBBB`, amber `#F5B83D` CTA). All colours live in the `:root` block at the top of `index.html`'s CSS. Send the reference page's hex codes to match it exactly.

## Feedback → changes
| # | Feedback | What changed |
|---|---|---|
| 1 | 10 meetings is a baseline, not a cap | Offer ladder reworked: Build → Month 1: **10+ qualified meetings (baseline target)** → Month 2+: Scale ("No fixed ceiling"). The old "5/month, then 10/month" copy and the "4 businesses a month" scarcity line are gone. A "not a guarantee" note sits under the CTA. FAQ updated. |
| 2 | No US/Australia | Removed from the hero pills, trust line, ICP cards, fit list, final CTA, footer and meta description. Country selection is kept in the form. |
| 3 | Industries | Med spas first, then HVAC, plumbing, cleaning and roofing. Each ICP card has 3 industry pains with fixes. Services tabs are written per industry. |
| 4 | More than ads | The hero states the four pillars. Services cards 01–04 are marked **Core**: Performance marketing, Lead generation & capture, Automated follow-up, Appointment setting. The footer lists the same four. |
| 5 | Case studies | Same 3 cards ($35k MRR, First 100, $100k webinars), expanded with Before / Goal / Challenge / What we did / Result rows plus an evidence slot. Missing data shows as **PENDING**. Nothing was invented. |
| 6 | Peter | A placeholder card in the founder section, pending his verified credentials and photo. |
| 7 | Booking | 3-step form (business → **3 qualification questions** → contact), then the live Cal.com calendar, then `/thank-you.html`. Confirmation only happens on Cal.com's booking event. Leads go to the CRM through `/api/lead.php`, and visitors only ever see friendly messages. |
| 8 | Pricing | No pricing, no budget question. "Budget" was removed from the old consultation-form copy. |
| 9 | Design | The new colour system, clearer headings, Core service highlighting and a cleaner hero trust line. The fake review marquee was removed. |
| 10 | Hosting | Static files + PHP for Hostinger (`DEPLOY.md`). Vercel is not needed. |

Fabricated content removed: the 14 sample reviews and the fake avatar "faces" with five stars. The Reviews section stays in the structure but is hidden until real reviews are added.

## Still needed from Peter / Nishkarsh
1. Peter's verified credentials, role, surname and photo.
2. The VSL embed URL (it is probably on vsl.getsparq.ai). Put it in `VSL_EMBED_URL`.
3. The Cal.com event link (`CAL_LINK`).
4. The CRM webhook URL (in `api/config.php`).
5. Case-study before/challenge details and anonymised dashboard screenshots. Sign-off that the $35k / $100k / 100-customer figures are verified.
6. Real client reviews, with permission.
7. Approval or a replacement for qualifier #3 (a draft). Q1 and Q2 come from the original form.
8. Analytics IDs and a contact email.
9. The approved domain (Spaceship was not accessible from here) and a privacy policy.
10. The reference page's colours, if the brand palette used here doesn't match it.

## QA (local PHP + Playwright)
40/40 checks pass, with no console errors. They cover: section order matches the original; no US/AU, pricing, caps or fake reviews; the 4 pillars are present; validation; exactly 3 qualification questions; the lead payload; the Cal.com prefill and metadata (against a stub); a redirect only after the booking event; the confirmation states; the CRM-down message; and mobile/tablet layout.
**Not tested:** a live Cal.com booking (Cal.com is blocked from the build environment), real CRM delivery, and the live Hostinger host.

## Update 3 (white/blue, team, photos)
- **Theme:** white and blue (navy bands for How it works, Why us, the final CTA and the footer). Corners are 4–8px; rounded shapes are kept only for buttons' soft edges, avatars and progress pills. Colours are in `:root` at the top of `index.html`.
- **Team:** Nishkarsh and **Peter N.** side by side with photos. Peter's card says only what was supplied: "Performance Marketer, with extensive experience in growth". A PENDING note asks for his specific results.
- **Industry photos:** hotlinked from Unsplash (`images.unsplash.com`). They couldn't be previewed from the build sandbox, so check that both show the right subject, or replace them with your own or Pexels images in `assets/img/`. If one fails to load, the panel falls back to a blue gradient.
- **Case-study charts:** illustrative trend lines that end at each case study's stated result. They're labelled "Illustrative trend" and are **not** real dashboards. Replace them with real anonymised screenshots when available.
- **Reviews:** the previous site's 12 sample reviews (locations removed) run in the floating marquee **only in placeholder mode**, under a red "SAMPLE: not real clients" label. They hide automatically when `SHOW_PLACEHOLDERS` is `false`. Do not publish them as real reviews; fake reviews breach the FTC rule on consumer reviews (16 CFR 465) and Meta's ad policies.

## Update 4
- Removed the PENDING "Before" / "The challenge" rows from the case studies and the PENDING note on Peter's card. Writing them ourselves would mean inventing client facts, so each case shows only what is known: goal, what we did, result. Add those rows back in `index.html` if the real details are supplied.
- Case Studies and the booking section now use navy backgrounds (dark/light rhythm).
- The nav bar uses frosted glass (`backdrop-filter`).
- The booking form panel is wider, with larger fields, options and buttons.

## Update 6 (stakeholder feedback)
- **No US/Australia** in the hero or page copy. The country dropdown in the form is kept, with **Other** as the last option.
- **Offer:** reworded around *consistent booked appointments and qualified business opportunities*. The "10+ meetings" baseline and every other fixed number are gone (offer ladder, Why us, FAQ). "Meetings" is now "booked appointments" everywhere, including the confirmation page.
- **Pricing:** none on the page. The client's programme price was removed from the EdTech case study. A FAQ says pricing is covered on the call.
- **Qualification:** Q3 is now "How much can you invest in ads each month?" (Under $500 / $500–1,000 / $1,000–3,000 / $3,000+). The live Cal.com calendar shows after the three questions.
- **Peter as a host:** a Cal.com configuration change (team event, Round Robin or Collective). See DEPLOY.md §3. `CAL_LINK` must be set to the team link.
- **Confirmation:** `thank-you.html` was redesigned in the white/blue brand. It now also accepts Cal.com's "redirect on booking" parameters. It never shows raw form answers, and its broken `/#book` link was fixed to `/#apply`.
- **Case studies:** moved from just after the offer to just before the booking form. They're retitled "Results from other industries", with an explicit "these are not med spa or home service results" line and an industry label on each card (Healthcare training, led by Peter / EdTech UK / Online education webinars). The hero stats strip that repeated these numbers was replaced with the four service pillars.
- **Removed fabricated material:** the sample-review marquee (it was visible on the live site because `SHOW_PLACEHOLDERS` was `true`), the "illustrative trend" charts and the fake booking notifications (now labelled "Example"). `SHOW_PLACEHOLDERS` is now `false`, so developer PENDING boxes don't show to visitors.
- **LTV $300,000 → $30,000:** no LTV example exists anywhere in this repository or its history, so nothing could be changed here. If it appears in the VSL, ad creative or the Cal.com event description, fix it there.
- **Vercel note:** Vercel doesn't execute `api/lead.php`. With `CAL_LINK` set, the form still continues to the calendar, and the answers travel in the Cal.com booking notes and metadata. Without `CAL_LINK`, visitors see a "couldn't send your details" message.

## Update 7 (multi-select goals, Meta Pixel, CRO redesign)
- **Goal question is multi-select.** "What are your biggest business goals right now?" uses checkboxes ("Select all that apply", with a live "N selected" count). `/api/lead` accepts `primary_goals: [...]` (and still accepts the old single `primary_goal`). Each value must be one of the allowed options, and at least one is required.
- **Database.** Run `supabase/migrations/002_multi_select_goals.sql` once in the Supabase SQL Editor for the project Vercel uses (`SUPABASE_URL`). It adds `primary_goals text[]` (GIN-indexed), backfills old rows and reloads the API schema. `primary_goal` is kept and now holds every choice joined with `"; "`, so existing exports keep working. Until the migration runs, leads still save, just without the `primary_goals` column (the server logs a warning).
  - Example query: `select full_name, primary_goals from bookedout_leads where primary_goals @> array['Automate lead follow-ups'];`
- **Qualification rules.** `excludedGoals` now disqualifies a lead only when every selected goal is excluded.
- **Meta Pixel** `1511644267735697` is set in `assets/js/config.js` (`META_PIXEL_ID`). `analytics.js` loads it on index, /book and /thank-you: PageView on every page, `Lead` on a qualified form submit, `Schedule` on a confirmed booking. A `<noscript>` fallback is on each page. Don't also paste Meta's snippet into the HTML, or every event fires twice.
- **VSL removed.** The video placeholder is gone. When a video is ready, add a section back and set `VSL_EMBED_URL`.
- **Redesign.**
  - The hero states who it's for, the outcome, how and one action inside the first screen. It has an animated "one enquiry, start to finish" illustration, labelled as an illustration.
  - A new "real problem" section cites HBR 2011 on lead response time.
  - Section order: hero → tools → problem → who → how it works → services → offer → team → why → track record → fit → form → FAQ → final CTA.
  - Palette: navy brand, blue accents, and amber reserved for actions only. Tokens are in `:root`.
  - The FAQ is static HTML so crawlers can read it, and there is ProfessionalService JSON-LD.
  - `property-services.webp` is 142 KB, replacing the 1 MB JPG.
