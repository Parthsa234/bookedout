/* Sparq Labs — qualification form → Cal.com live calendar → confirmation page
   Rules this file follows:
   - A booking is only treated as booked when Cal.com fires bookingSuccessfulV2
     (or the legacy bookingSuccessful). Nothing else redirects to /thank-you.html.
   - Lead data goes to our own /api/lead.php (CRM secrets stay server-side).
   - The same lead_id is sent to the CRM, written into Cal.com booking metadata,
     and sent again with the booking event, so the booking can be matched to the lead.
   - Visitors never see raw server/CRM responses. */
(function () {
  "use strict";
  var S = window.Sparq || { config: window.SPARQ_CONFIG || {}, track: function () {}, attribution: function () { return {}; }, withAttr: function (u) { return u; } };
  var C = S.config;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var ss = { get: function (k) { try { return JSON.parse(sessionStorage.getItem(k)); } catch (e) { return null; } },
             set: function (k, v) { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };

  var form = $("#qform");
  if (!form) return;

  var slowTimer = null;
  var steps = $$(".fs", form), step = 0, started = false, submitting = false, leadSynced = false, booked = false, calLoaded = false;
  var nextBtn = $("#next"), backBtn = $("#back"), msg = $("#form-msg");
  var NEXT_LABELS = ["Continue", "Continue", "See available times"];

  function uuid() {
    try { if (crypto.randomUUID) return crypto.randomUUID(); } catch (e) {}
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function (c) { var r = Math.random() * 16 | 0; return (c === "x" ? r : (r & 3 | 8)).toString(16); });
  }
  var saved = ss.get("sparq_lead") || {};
  var leadId = saved.lead_id || uuid();

  /* ---------- build dynamic fields ---------- */
  var ctry = $("#f-country");
  (C.COUNTRIES || ["Australia", "United States", "Other"]).forEach(function (c) { var o = document.createElement("option"); o.textContent = c; o.value = c; ctry.appendChild(o); });

  var QUALS = (C.QUALIFIERS || []).slice(0, 3);
  $("#quals").innerHTML = QUALS.map(function (q, qi) {
    var two = q.options.length === 4 && q.options.every(function (o) { return o.length < 14; });
    return '<div class="f qgroup" role="radiogroup" aria-labelledby="ql-' + qi + '" data-name="' + esc(q.id) + '">' +
      '<div class="qlabel" id="ql-' + qi + '">' + (qi + 1) + ". " + esc(q.label) +
      (!q.approved && C.SHOW_PLACEHOLDERS ? ' <span class="todo">DRAFT — awaiting approval</span>' : "") + "</div>" +
      '<div class="choices' + (two ? " two" : "") + '">' +
      q.options.map(function (o, oi) {
        return '<label class="choice" style="margin:0;font-weight:400"><input type="radio" name="' + esc(q.id) + '" value="' + esc(o) + '"' + (oi === 0 ? " required" : "") + "><span>" + esc(o) + "</span></label>";
      }).join("") + '</div><div class="err" aria-live="polite"></div></div>';
  }).join("");

  /* ---------- restore + preselect ---------- */
  if (saved.fields) {
    Object.keys(saved.fields).forEach(function (k) {
      var els = form.elements[k]; if (!els) return;
      if (els.length && els[0] && els[0].type === "radio") { $$('input[name="' + k + '"]', form).forEach(function (r) { r.checked = r.value === saved.fields[k]; }); }
      else if (els.tagName) els.value = saved.fields[k];
    });
  }
  function preselect(ind) {
    var sel = $("#f-type");
    if (ind === "medspa") sel.value = "medspa";
    else if (ind === "home" && (!sel.value || sel.value === "medspa")) { sel.value = ""; sel.focus({ preventScroll: true }); }
    else if (sel.querySelector('option[value="' + ind + '"]')) sel.value = ind;
  }
  try { var qi = new URLSearchParams(location.search).get("industry"); if (qi) preselect(qi); } catch (e) {}
  window.SparqBooking = { preselect: preselect };

  /* ---------- step UI ---------- */
  function show() {
    steps.forEach(function (s, i) { s.hidden = i !== step; });
    $("#pgT").textContent = "Step " + (step + 1) + " of 3";
    $("#pgI").style.width = ((step + 1) / 3 * 100) + "%";
    backBtn.hidden = step === 0;
    nextBtn.innerHTML = NEXT_LABELS[step] + ' <span class="ar" aria-hidden="true">→</span>';
    msg.hidden = true;
  }
  function focusStep() {
    var f = steps[step].querySelector("input:not([type=radio]),select,input[type=radio]");
    if (f) f.focus({ preventScroll: true });
    var top = $("#panel").getBoundingClientRect().top;
    if (top < 0 || top > innerHeight * 0.6) $("#panel").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function setErr(wrap, m) {
    var e = wrap.querySelector(".err"); if (e) e.textContent = m;
    wrap.classList.toggle("bad", !!m);
    $$("input,select", wrap).forEach(function (i) { i.setAttribute("aria-invalid", m ? "true" : "false"); });
  }
  function validate() {
    var ok = true, firstBad = null;
    $$(".f", steps[step]).forEach(function (w) {
      var m = "";
      if (w.classList.contains("qgroup")) {
        if (!w.querySelector("input:checked")) m = "Please choose an option";
      } else {
        var f = w.querySelector("input,select"), v = (f.value || "").trim();
        if (f.required && !v) m = "This field is required";
        else if (f.type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) m = "Please enter a valid email address";
        else if (f.type === "tel" && v.replace(/\D/g, "").length < 7) m = "Please enter a valid phone number, including country code";
        else if (f.name === "name" && v.length < 2) m = "Please enter your name";
      }
      setErr(w, m);
      if (m) { ok = false; if (!firstBad) firstBad = w.querySelector("input,select"); }
    });
    if (firstBad) firstBad.focus();
    return ok;
  }
  form.addEventListener("input", function (e) {
    if (!started) { started = true; S.track("form_start", { first_field: e.target.name }); }
    var w = e.target.closest(".f"); if (w && w.classList.contains("bad")) setErr(w, "");
  });
  form.addEventListener("change", function (e) { var w = e.target.closest(".f"); if (w && w.classList.contains("bad")) setErr(w, ""); });

  function collect() {
    var fd = new FormData(form), f = {};
    fd.forEach(function (v, k) { if (k !== "website") f[k] = String(v).trim(); });
    return f;
  }
  function persist(extra) {
    var f = collect();
    ss.set("sparq_lead", Object.assign({ lead_id: leadId, fields: f, name: f.name, email: f.email }, extra || {}));
  }

  backBtn.addEventListener("click", function () { if (step > 0) { step--; show(); focusStep(); } });

  /* ---------- lead payload + send ---------- */
  function payload(type, extra) {
    var f = collect();
    return Object.assign({
      type: type,
      lead_id: leadId,
      business_type: f.business_type, business_name: f.business_name, country: f.country, city: f.city,
      name: f.name, email: f.email, phone: f.phone,
      qualifiers: QUALS.map(function (q) { return { id: q.id, question: q.label, answer: f[q.id] || "", approved: !!q.approved }; }),
      attribution: S.attribution(),
      page: location.href.split("#")[0].slice(0, 500),
      timezone: (Intl.DateTimeFormat().resolvedOptions().timeZone || ""),
      submitted_at: new Date().toISOString(),
      website: (form.elements.website || {}).value || ""
    }, extra || {});
  }
  function post(body, opts) {
    if (!C.LEAD_ENDPOINT) return Promise.reject(new Error("no-endpoint"));
    var ctrl = window.AbortController ? new AbortController() : null;
    var t = ctrl ? setTimeout(function () { ctrl.abort(); }, (opts && opts.timeout) || 12000) : null;
    return fetch(C.LEAD_ENDPOINT, {
      method: "POST", headers: { "Content-Type": "application/json", "Accept": "application/json" },
      body: JSON.stringify(body), keepalive: !!(opts && opts.keepalive), credentials: "same-origin", signal: ctrl ? ctrl.signal : undefined
    }).then(function (r) {
      if (t) clearTimeout(t);
      return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok || !j.ok) { var e = new Error("bad-status"); e.status = r.status; e.body = j; throw e; } return j; });
    });
  }
  function postWithRetry(body) {
    return post(body).catch(function (e) {
      if (e.status && e.status < 500 && e.status !== 429) throw e; // validation errors: don't retry
      return new Promise(function (r) { setTimeout(r, 1200); }).then(function () { return post(body); });
    });
  }

  function contactLine() {
    if (C.CONTACT_EMAIL) return ' You can also email us at <a href="mailto:' + esc(C.CONTACT_EMAIL) + '">' + esc(C.CONTACT_EMAIL) + "</a>.";
    return "";
  }
  function showMsg(html) { msg.innerHTML = html; msg.hidden = false; }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    if (submitting) return;
    msg.hidden = true;
    if (!validate()) return;
    if (step < 2) {
      step++; show(); focusStep(); persist();
      S.track("form_step", { step: step + 1 });
      return;
    }
    submitting = true; nextBtn.disabled = true; nextBtn.textContent = "Checking availability…";
    persist();
    postWithRetry(payload("lead")).then(function (j) {
      if (j.lead_id && /^[\w-]{8,64}$/.test(j.lead_id)) leadId = j.lead_id; // server may return the existing id for a duplicate
      leadSynced = true; persist({ lead_synced: true });
      S.track("lead_submitted", { business_type: collect().business_type, country: collect().country, duplicate: !!j.duplicate });
      toCalendar();
    }).catch(function (err) {
      var status = err && err.status;
      if (status === 422) {
        showMsg("Some details look incomplete. Please check your answers and try again.");
      } else if (C.CAL_LINK) {
        // CRM is unreachable, but don't block the visitor: the booking itself carries every answer
        // (Cal.com notes + metadata) and we retry the lead sync together with the booking event.
        S.track("lead_sync_failed", { status: status || 0 });
        toCalendar();
      } else {
        showMsg("We couldn't send your details just now. Please check your connection and try again." + contactLine());
      }
    }).then(function () { submitting = false; nextBtn.disabled = false; nextBtn.innerHTML = NEXT_LABELS[step] + ' <span class="ar" aria-hidden="true">→</span>'; });
  });

  /* ---------- calendar ---------- */
  function journey(n) {
    ["j1", "j2", "j3"].forEach(function (id, i) { var el = $("#" + id); el.classList.toggle("on", i === n); el.classList.toggle("done", i < n); });
  }
  function calMsg(html) { var m = $("#cal-msg"); m.innerHTML = html; m.hidden = false; }

  function toCalendar() {
    form.hidden = true; $("#calstep").hidden = false; journey(1);
    $("#cal-title").focus({ preventScroll: true });
    $("#panel").scrollIntoView({ behavior: "smooth", block: "start" });
    S.track("calendar_view", { has_calendar: !!C.CAL_LINK });
    if (!C.CAL_LINK) {
      $("#cal-loading").hidden = true; $("#cal-inline").hidden = true;
      $("#cal-title").textContent = "Thanks — we've got your details";
      calMsg("Online booking isn't available right now, so our team will contact you shortly to arrange a time for your strategy call." + contactLine());
      if (C.SHOW_PLACEHOLDERS) calMsg($("#cal-msg").innerHTML + '<br><span class="todo">PENDING — set CAL_LINK in assets/js/config.js to show the live calendar</span>');
      return;
    }
    loadCal();
  }

  function notesText(f) {
    var lines = ["Business: " + (f.business_name || "") + " (" + (f.business_type || "") + ")", "Location: " + [f.city, f.country].filter(Boolean).join(", ")];
    QUALS.forEach(function (q) { lines.push(q.label + " " + (f[q.id] || "-")); });
    lines.push("Lead ID: " + leadId);
    return lines.join("\n").slice(0, 1000);
  }

  function bookingUrl(f) {
    var u = new URL(C.CAL_ORIGIN.replace(/\/$/, "") + "/" + C.CAL_LINK.replace(/^\//, ""));
    u.searchParams.set("name", f.name || ""); u.searchParams.set("email", f.email || "");
    u.searchParams.set("notes", notesText(f)); u.searchParams.set("metadata[lead_id]", leadId);
    return u.toString();
  }
  function fallback(reason) {
    if (booked) return;
    $("#cal-loading").hidden = true;
    S.track("calendar_load_failed", { reason: reason });
    calMsg("The calendar is taking longer than usual to load. <a href=\"" + esc(bookingUrl(collect())) + "\" target=\"_blank\" rel=\"noopener\">Open the booking page in a new tab</a> to pick your time." + contactLine());
  }

  function loadCal() {
    var f = collect();
    $("#cal-loading").hidden = false; $("#cal-msg").hidden = true;
    var el = $("#cal-inline"); el.innerHTML = ""; el.hidden = false;
    /* Official Cal.com embed loader (namespaced) */
    (function (C2, A, L) { var p = function (a, ar) { a.q.push(ar); }; var d = C2.document; C2.Cal = C2.Cal || function () { var cal = C2.Cal; var ar = arguments; if (!cal.loaded) { cal.ns = {}; cal.q = cal.q || []; d.head.appendChild(d.createElement("script")).src = A; cal.loaded = true; } if (ar[0] === L) { var api = function () { p(api, arguments); }; var namespace = ar[1]; api.q = api.q || []; if (typeof namespace === "string") { cal.ns[namespace] = cal.ns[namespace] || api; p(cal.ns[namespace], ar); p(cal, ["initNamespace", namespace]); } else p(cal, ar); return; } p(cal, ar); }; })(window, C.CAL_EMBED_SRC, "init");

    var NS = "sparq";
    if (!calLoaded) {
      Cal("init", NS, { origin: C.CAL_ORIGIN });
      Cal.ns[NS]("ui", { theme: "light", hideEventTypeDetails: false, layout: "month_view", cssVarsPerTheme: { light: { "cal-brand": "#1B5BD8" } } });
      Cal.ns[NS]("on", { action: "linkReady", callback: function () { clearTimeout(slowTimer); $("#cal-loading").hidden = true; } });
      Cal.ns[NS]("on", { action: "linkFailed", callback: function (e) { clearTimeout(slowTimer); fallback("linkFailed:" + ((e.detail && e.detail.data && e.detail.data.code) || "")); } });
      Cal.ns[NS]("on", { action: "bookingSuccessfulV2", callback: function (e) { onBooked(e.detail && e.detail.data, "v2"); } });
      Cal.ns[NS]("on", { action: "bookingSuccessful", callback: function (e) {
        var d = e.detail && e.detail.data || {}, b = d.booking || {};
        onBooked({ uid: b.uid, title: b.title || (d.eventType && d.eventType.title), startTime: b.startTime || d.date, endTime: b.endTime, status: b.status || (d.confirmed ? "ACCEPTED" : "PENDING") }, "v1");
      } });
      calLoaded = true;
    }
    var cfg = { layout: "month_view", name: f.name || "", email: f.email || "", notes: notesText(f), "metadata[lead_id]": leadId };
    if (f.phone) cfg.attendeePhoneNumber = f.phone;
    var a = S.attribution();
    ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content"].forEach(function (k) { if (a[k]) cfg[k] = a[k]; });
    Cal.ns[NS]("inline", { elementOrSelector: "#cal-inline", calLink: C.CAL_LINK, config: cfg });
    clearTimeout(slowTimer);
    slowTimer = setTimeout(function () { fallback("timeout"); }, 20000);
  }

  function onBooked(data, ver) {
    if (booked || !data) return;
    booked = true; journey(2);
    var f = collect();
    var booking = {
      uid: data.uid || "", title: data.title || "", startTime: data.startTime || "", endTime: data.endTime || "",
      status: String(data.status || "").toUpperCase(), videoCallUrl: data.videoCallUrl || "",
      name: f.name, email: f.email, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "", at: Date.now()
    };
    ss.set("sparq_booking", booking);
    S.track("booking_complete", { status: booking.status, business_type: f.business_type, event_version: ver });
    $("#cal-msg").hidden = true;
    calMsg("Booking received. Taking you to your confirmation…");
    var body = payload("booking", { booking: { uid: booking.uid, start: booking.startTime, end: booking.endTime, status: booking.status, title: booking.title }, lead_synced: leadSynced });
    var go = function () { location.href = S.withAttr("/thank-you.html"); };
    var t = setTimeout(go, 2500);
    post(body, { keepalive: true, timeout: 2400 }).catch(function () {}).then(function () { clearTimeout(t); go(); });
  }

  $("#edit-answers").addEventListener("click", function () {
    if (booked) return;
    $("#calstep").hidden = true; form.hidden = false; step = 0; show(); journey(0); focusStep();
  });

  show();
})();
