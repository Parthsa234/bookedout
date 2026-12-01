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
  VSL_TITLE: "Watch: how the Sparq Labs appointment system works",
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
  COUNTRIES: ["Australia", "United States", "United Kingdom", "Canada", "New Zealand", "Ireland", "Other"],

  /* Team. Peter's details were not supplied — fill these in. With
     SHOW_PLACEHOLDERS false, a member with pending:true is hidden. */
  TEAM: [
    { name: "Nishkarsh Agarwal", role: "Founder, Sparq Labs",
      photo: "/assets/img/nishkarsh.webp", photoFallback: "/assets/img/nishkarsh.jpg",
      points: [
        "Funnels and marketing automation behind $35k+ MRR for a healthcare training business",
        "Acquired the first 100 customers for a UK edtech start-up",
        "Webinar funnels that generated $100k+",
        "Grew a community to 1,170+ members"
      ],
      quote: "Most businesses don't need more clicks. They need qualified conversations on the calendar, and a system that follows up so their team doesn't have to." },
    { name: "Peter", role: "ROLE — PENDING", pending: true, photo: "",
      points: [], todo: "Peter's verified credentials, role, surname and an approved photo are needed here." }
  ],

  /* Case studies. Fields left null are rendered as PENDING (or hidden when
     SHOW_PLACEHOLDERS is false). Add a new object to add a new card.
     source: where the claim came from — keep this honest. */
  CASES: [
    { sector: "Funded B2B SaaS · San Francisco", metric: "102", metricLabel: "qualified meetings booked in one month",
      background: "A funded SaaS company that needed a reliable flow of qualified sales conversations.",
      challenge: null, strategy: null, worked: null,
      results: "102 qualified meetings booked in a single month.",
      evidence: null, source: "Approved proof point (internal, verified)" },
    { sector: "Legal operations SaaS · UK", metric: "10–20", metricLabel: "meetings booked per day",
      background: "A UK legal-operations software company selling to legal teams.",
      challenge: null, strategy: null, worked: null,
      results: "Sparq Labs is booking 10–20 meetings per day for the team.",
      evidence: null, source: "Approved proof point (internal, verified)" },
    { sector: "Service business", metric: "6×", metricLabel: "growth in 3 years",
      background: "A service business. We used these same systems to help it grow.",
      challenge: null, strategy: null, worked: null,
      results: "6× growth in 3 years.",
      evidence: null, source: "Approved proof point (softened version)" },
    { sector: "Healthcare training", metric: "$35k+", metricLabel: "monthly recurring revenue",
      background: "A growing healthcare training business that needed its full digital marketing strategy managed.",
      challenge: null,
      strategy: "Built funnels and marketing automations for appointment booking and pipeline opportunities.",
      worked: null,
      results: "$35k+ in monthly recurring revenue.",
      evidence: null, source: "Existing site copy — needs sign-off" },
    { sector: "Edtech start-up · UK", metric: "100", metricLabel: "first customers acquired",
      background: "A career-training programme priced at $500–$1,500 that needed its first customers.",
      challenge: null,
      strategy: "Ran acquisition, and built and scaled the programme's community.",
      worked: null,
      results: "First 100 customers, and the community grown to 1,170+ members.",
      evidence: null, source: "Existing site copy — needs sign-off" },
    { sector: "Webinar funnels", metric: "$100k+", metricLabel: "generated through webinars",
      background: "Turning cold audiences into paying customers through live webinars.",
      challenge: null,
      strategy: "Launched and ran webinar funnels over five years.",
      worked: null,
      results: "$100k+ generated in total.",
      evidence: null, source: "Existing site copy — needs sign-off" }
  ]
};
