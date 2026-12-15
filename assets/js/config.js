/* =====================================================================
   BOOKEDOUT — SITE CONFIG (public, safe for the browser)
   Everything here ships to visitors. NEVER put Supabase keys, webhook
   secrets, or private tokens in this file.
   ===================================================================== */
window.SPARQ_CONFIG = {
  SHOW_PLACEHOLDERS: false,

  /* VSL */
  VSL_EMBED_URL: "", // VSL section is removed from the page until a video is ready
  VSL_TITLE: "Watch: how we turn ad spend into booked jobs for Australian home services",
  VSL_LENGTH: "",

  /* Official Cal.com embed configuration */
  CAL_LINK: "shrinishkarsh/free-home-services-growth-strategy-call",
  CAL_NAMESPACE: "free-home-services-growth-strategy-call",
  CAL_ORIGIN: "https://app.cal.com",
  CAL_EMBED_SRC: "https://app.cal.com/embed/embed.js",
  CAL_EVENT_NAME: "Free Home Services Growth Strategy Call",

  /* Server-side Vercel API endpoints */
  LEAD_ENDPOINT: "/api/lead",
  BOOK_SESSION_ENDPOINT: "/api/book-session",
  BOOKING_STATUS_ENDPOINT: "/api/booking-status",

  /* Analytics IDs (leave empty until verified production IDs are provided) */
  GA4_ID: "",
  GTM_ID: "",
  META_PIXEL_ID: "1511644267735697",

  /* Visitor-facing contact details */
  CONTACT_EMAIL: "",
  CONTACT_PHONE: "",

  /* Qualification form step options (Australian Home Services) */
  BUSINESS_TYPES: [
    "Plumbing",
    "HVAC / Air Conditioning",
    "Roofing",
    "Electrical",
    "Cleaning",
    "Landscaping",
    "Pest Control",
    "Other Home Services"
  ],

  SERVICE_AREAS: [
    "Sydney",
    "Melbourne",
    "Brisbane",
    "Perth",
    "Adelaide",
    "Canberra",
    "Gold Coast",
    "Other"
  ],

  MONTHLY_APPOINTMENT_OPTIONS: [
    "0–10",
    "10–30",
    "30–50",
    "50–100",
    "100+"
  ],

  PRIMARY_GOAL_OPTIONS: [
    "Generate more qualified enquiries",
    "Get more booked jobs",
    "Build a consistent flow of new customers",
    "Automate lead follow-ups",
    "Improve conversion from enquiries to customers"
  ]
};
