/* =====================================================================
   SPARQ LABS — SITE CONFIG (public, safe for the browser)
   Everything here ships to visitors. NEVER put API keys, CRM tokens or
   webhook secrets in this file — those go in /api/config.php (server only).
   Empty values are intentional: they are waiting on Peter / Nishkarsh.
   ===================================================================== */
window.SPARQ_CONFIG = {
  /* While true, missing assets render as red dashed "PENDING" boxes so the
     team can see what is outstanding. Set to false before launch: pending
     items are then hidden from visitors instead of shown. */
  SHOW_PLACEHOLDERS: false,

  /* VSL: the existing page had no video connected. Paste the approved
     YouTube / Vimeo / Wistia EMBED url (e.g. https://player.vimeo.com/video/123?autoplay=1).
     Loaded only when a visitor clicks play (keeps the page fast). */
  VSL_EMBED_URL: "",
  VSL_TITLE: "Watch: how we turn ads into booked appointments",
  VSL_LENGTH: "",                       // e.g. "4 min"

  /* Booking: Cal.com event link ("username/event-slug" or "team/<team>/<event>").
     The calendar shown after the three qualification questions is the live
     Cal.com calendar for this link. To book with BOTH Nishkarsh and Peter,
     create a Cal.com TEAM event with both as hosts (Round Robin to share
     availability, or Collective to require both) and put the team link here,
     e.g. "team/sparq-labs/strategy-call". See DEPLOY.md section 3. */
  CAL_LINK: "",
  CAL_ORIGIN: "https://app.cal.com",
  CAL_EMBED_SRC: "https://app.cal.com/embed/embed.js",

  /* Lead capture: same-origin PHP endpoint on Hostinger. It forwards to the
     CRM webhook configured server-side in /api/config.php. */
  LEAD_ENDPOINT: "/api/lead.php",

  /* Analytics — leave empty until real IDs are supplied. Nothing is loaded
     for an empty ID. If you prefer to paste vendor snippets into <head>
     directly, leave these empty: track() still fires into fbq/gtag/dataLayer. */
  GA4_ID: "",                           // "G-XXXXXXXXXX"
  GTM_ID: "",                           // "GTM-XXXXXXX"
  META_PIXEL_ID: "",                    // "1234567890"

  /* Visitor-facing contact details (confirmation page + error fallbacks). */
  CONTACT_EMAIL: "",                    // e.g. "hello@<approved-domain>"
  CONTACT_PHONE: "",

  /* The three qualification questions (step 2 of the form). Q1 and Q2 are
     carried over from the existing live form. Q3 is the monthly ad-budget
     question requested by stakeholders. No Sparq Labs pricing is shown. */
  QUALIFIERS: [
    { id: "q_volume", approved: true,
      label: "How many new appointments or jobs do you book per month right now?",
      options: ["0–10", "11–30", "31–60", "60+"] },
    { id: "q_priority", approved: true,
      label: "What do you need most?",
      options: ["More qualified leads and appointments", "Faster follow-up so leads don't go cold", "Both", "Not sure yet — I'd like advice"] },
    { id: "q_ad_budget", approved: true,
      label: "How much can you invest in ads each month?",
      options: ["Under $500", "$500–1,000", "$1,000–3,000", "$3,000+"] }
  ],

  /* Countries offered in the form's dropdown. "Other" must stay last. */
  COUNTRIES: ["Australia", "United States", "United Kingdom", "Canada", "New Zealand", "Ireland", "Other"]
};
