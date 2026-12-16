/* Sparq Labs — analytics + attribution (shared by every page)
   - Loads GA4 / GTM / Meta Pixel only when an ID is set in config.js.
   - track(name, data) pushes to dataLayer and to gtag / fbq when present,
     so vendor snippets pasted manually into <head> keep working too.
   - Captures UTM + click IDs on landing and keeps them for the whole
     form → booking → confirmation journey. */
(function () {
  "use strict";
  var C = window.SPARQ_CONFIG || {};
  var w = window, d = document;
  w.dataLayer = w.dataLayer || [];

  function load(src) { var s = d.createElement("script"); s.async = true; s.src = src; d.head.appendChild(s); }

  if (C.GTM_ID) {
    w.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
    load("https://www.googletagmanager.com/gtm.js?id=" + encodeURIComponent(C.GTM_ID));
  }
  if (C.GA4_ID) {
    load("https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(C.GA4_ID));
    w.gtag = w.gtag || function () { w.dataLayer.push(arguments); };
    w.gtag("js", new Date());
    w.gtag("config", C.GA4_ID);
  }
  if (C.META_PIXEL_ID && !w.fbq) {
    var n = w.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); };
    if (!w._fbq) w._fbq = n; n.push = n; n.loaded = true; n.version = "2.0"; n.queue = [];
    load("https://connect.facebook.net/en_US/fbevents.js");
    w.fbq("init", C.META_PIXEL_ID);
    w.fbq("track", "PageView");
  }

  /* Standard Meta events for the key funnel steps; everything else is custom. */
  var META_STD = { lead_submitted: "Lead", booking_complete: "Schedule", calendar_view: "ViewContent" };

  function track(name, data, opts) {
    data = data || {};
    opts = opts || {};
    try { w.dataLayer.push(Object.assign({ event: name }, data)); } catch (e) {}
    try { if (typeof w.gtag === "function") w.gtag("event", name, data); } catch (e) {}
    try {
      if (typeof w.fbq === "function") {
        var meta = opts.eventID ? { eventID: String(opts.eventID) } : undefined;
        if (META_STD[name]) w.fbq("track", META_STD[name], data, meta);
        else w.fbq("trackCustom", name, data);
      }
    } catch (e) {}
  }

  /* ---------- attribution ---------- */
  var KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "gclid", "fbclid", "msclkid", "li_fat_id"];
  var STORE = "sparq_attr";
  function readStore() {
    try { return JSON.parse(sessionStorage.getItem(STORE) || localStorage.getItem(STORE) || "null"); } catch (e) { return null; }
  }
  function writeStore(v) {
    var s = JSON.stringify(v);
    try { sessionStorage.setItem(STORE, s); } catch (e) {}
    try { localStorage.setItem(STORE, s); } catch (e) {}
  }
  var attr = readStore() || {};
  try {
    var q = new URLSearchParams(location.search), fresh = {}, any = false;
    KEYS.forEach(function (k) { var v = q.get(k); if (v) { fresh[k] = v.slice(0, 200); any = true; } });
    if (any) {
      // last non-direct touch wins for UTMs; keep first landing for reference
      attr = Object.assign({}, attr, fresh, { landing_page: attr.landing_page || location.href.slice(0, 500) });
    }
    if (!attr.landing_page) attr.landing_page = location.href.slice(0, 500);
    if (!attr.referrer && d.referrer && d.referrer.indexOf(location.host) === -1) attr.referrer = d.referrer.slice(0, 300);
    writeStore(attr);
  } catch (e) {}

  /* Keep UTMs on internal page links (e.g. to /thank-you.html) */
  function withAttr(url) {
    try {
      var u = new URL(url, location.href);
      KEYS.forEach(function (k) { if (attr[k] && !u.searchParams.has(k)) u.searchParams.set(k, attr[k]); });
      return u.pathname + u.search + u.hash;
    } catch (e) { return url; }
  }

  w.Sparq = { config: C, track: track, attribution: function () { return Object.assign({}, attr); }, withAttr: withAttr, ATTR_KEYS: KEYS };
})();
