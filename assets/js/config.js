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
  SHOW_PLACEHOLDERS: true,

  /* VSL: the existing page had no video connected. Paste the approved
     YouTube / Vimeo / Wistia EMBED url (e.g. https://player.vimeo.com/video/123?autoplay=1).
     Loaded only when a visitor clicks play (keeps the page fast). */
  VSL_EMBED_URL: "",
  VSL_TITLE: "Watch: how we turn ads into booked appointments",
  VSL_LENGTH: "",                       // e.g. "4 min"

  /* Booking: Cal.com event link ("username/event-slug" or "team/x/event").
     The calendar shown after the qualification form is the live Cal.com
     calendar for this link. Leave empty until the event type exists. */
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

  /* Qualification questions (step 2 of the form). Q1 and Q2 are carried
     over from the existing live form. Q3 is a DRAFT awaiting stakeholder
     approval (approved:false) — edit text/options here, then set approved:true.
     No pricing or budget questions, by instruction. */
  QUALIFIERS: [
    { id: "q_volume", approved: true,
      label: "How many new appointments or jobs do you book per month right now?",
      options: ["0–10", "11–30", "31–60", "60+"] },
    { id: "q_priority", approved: true,
      label: "What do you need most?",
      options: ["More qualified leads and appointments", "Faster follow-up so leads don't go cold", "Both", "Not sure yet — I'd like advice"] },
    { id: "q_capacity", approved: false,
      label: "Could your team take on more appointments in the next 30 days?",
      options: ["Yes, straight away", "Yes, with a little notice", "Not right now"] }
  ],

  /* Countries offered in the form. The page itself makes no geographic
     restriction; paid acquisition starts in Australia, cold email in the US. */
  COUNTRIES: ["Australia", "United States", "United Kingdom", "Canada", "New Zealand", "Ireland", "Other"]
};
