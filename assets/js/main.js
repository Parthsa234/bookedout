/* Sparq Labs — page UI (no dependencies) */
(function () {
  "use strict";
  var S = window.Sparq || { config: window.SPARQ_CONFIG || {}, track: function () {} };
  var C = S.config;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  var PH = !!C.SHOW_PLACEHOLDERS;
  if (PH) document.body.classList.add("show-ph");
  var tick = '<span class="tick"><svg aria-hidden="true"><use href="#i-check"/></svg></span>';
  var todo = function (t) { return PH ? '<span class="todo">PENDING — ' + esc(t) + "</span>" : ""; };

  var yr = $("#yr"); if (yr) yr.textContent = new Date().getFullYear();

  /* footer contact */
  var fc = $("#foot-contact");
  if (fc) {
    var bits = [];
    if (C.CONTACT_EMAIL) bits.push('<a style="display:inline" href="mailto:' + esc(C.CONTACT_EMAIL) + '">' + esc(C.CONTACT_EMAIL) + "</a>");
    if (C.CONTACT_PHONE) bits.push('<a style="display:inline" href="tel:' + esc(C.CONTACT_PHONE.replace(/[^\d+]/g, "")) + '">' + esc(C.CONTACT_PHONE) + "</a>");
    fc.innerHTML = bits.length ? bits.join(" · ") : todo("contact email/phone");
  }

  /* ---------- case studies (reusable cards from config.CASES) ---------- */
  var cases = $("#cases");
  if (cases && Array.isArray(C.CASES)) {
    var ROWS = [["background", "Background"], ["challenge", "The challenge"], ["strategy", "What we implemented"], ["worked", "What worked"], ["results", "Results"]];
    cases.innerHTML = C.CASES.map(function (c, i) {
      var rows = ROWS.map(function (r) {
        var v = c[r[0]];
        if (!v && !PH) return "";
        return '<div class="cs-row"><b>' + r[1] + "</b>" + (v ? esc(v) : todo("needs input from the team")) + "</div>";
      }).join("");
      var ev = c.evidence
        ? '<div class="evidence real"><img src="' + esc(c.evidence) + '" alt="' + esc(c.evidenceAlt || ("Anonymised results evidence: " + c.sector)) + '" loading="lazy"></div>'
        : (PH ? '<div class="evidence">PENDING — anonymised dashboard / results screenshot</div>' : "");
      var src = PH && c.source ? ' <span class="todo" style="color:#5C677D;background:#F4F1EA;border-color:#C9C2B3">' + esc(c.source) + "</span>" : "";
      return '<article class="case rv" style="transition-delay:' + (i % 3) * 80 + 'ms">' +
        '<div class="case-top"><div class="sector">' + esc(c.sector) + src + '</div><div class="metric">' + esc(c.metric) + '</div><p class="metric-l">' + esc(c.metricLabel) + "</p></div>" +
        ev + '<details><summary>Read the breakdown</summary><div class="cs-body">' + rows + "</div></details></article>";
    }).join("");
    $$("#cases details").forEach(function (d, i) {
      d.addEventListener("toggle", function () { if (d.open) S.track("case_study_open", { index: i, sector: C.CASES[i].sector }); });
    });
  }

  /* ---------- team ---------- */
  var tg = $("#team-grid");
  if (tg && Array.isArray(C.TEAM)) {
    var members = C.TEAM.filter(function (m) { return PH || !m.pending; });
    tg.classList.toggle("solo", members.length === 1);
    tg.style.setProperty("--cols", Math.min(members.length, 2));
    tg.innerHTML = members.map(function (m) {
      var ph = m.photo
        ? '<div class="ph"><picture>' + (m.photoFallback ? '<source srcset="' + esc(m.photo) + '" type="image/webp">' : "") +
          '<img src="' + esc(m.photoFallback || m.photo) + '" alt="' + esc(m.name) + ", " + esc(m.role) + '" width="560" height="700" loading="lazy"></picture></div>'
        : '<div class="ph empty">PENDING<br>approved photo</div>';
      var pts = (m.points || []).map(function (p) { return "<li>" + tick + esc(p) + "</li>"; }).join("");
      if (!pts && m.todo) pts = "<li>" + todo(m.todo) + "</li>";
      var q = m.quote ? "<blockquote>" + esc(m.quote) + "</blockquote>" : "";
      var solo = members.length === 1;
      return '<article class="member rv">' + ph + "<div>" + (solo ? q : "") + "<h3>" + esc(m.name) + '</h3><div class="role">' + esc(m.role) + "</div><ul>" + pts + "</ul>" + (solo ? "" : q) + "</div></article>";
    }).join("");
  }

  /* ---------- reveal on scroll ---------- */
  if ("IntersectionObserver" in window && !reduce) {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } });
    }, { threshold: 0.12, rootMargin: "0px 0px -40px 0px" });
    $$(".rv").forEach(function (el) { io.observe(el); });
  } else { $$(".rv").forEach(function (el) { el.classList.add("in"); }); }

  /* ---------- count-up ---------- */
  if ("IntersectionObserver" in window && !reduce) {
    var cio = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return; cio.unobserve(e.target);
        var el = e.target, to = +el.dataset.count, t0 = performance.now();
        (function f(t) { var p = Math.min((t - t0) / 1400, 1); el.textContent = Math.round(to * (1 - Math.pow(1 - p, 3))); if (p < 1) requestAnimationFrame(f); })(t0);
      });
    }, { threshold: 0.6 });
    $$("[data-count]").forEach(function (el) { cio.observe(el); });
  }

  /* ---------- nav + progress ---------- */
  var prog = $("#prog"), nav = $("#nav"), ticking = false;
  function onScroll() {
    var h = document.documentElement, max = h.scrollHeight - h.clientHeight;
    if (prog) prog.style.transform = "scaleX(" + (max > 0 ? h.scrollTop / max : 0) + ")";
    if (nav) nav.classList.toggle("sc", h.scrollTop > 8);
    ticking = false;
  }
  addEventListener("scroll", function () { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
  onScroll();

  /* ---------- system stepper ---------- */
  var steps = $$(".step"), stages = $$(".stage"), bar = $("#steps-bar"), cur = -1, timer = null, userTook = false, inView = false;
  function go(i) {
    if (i === cur) return; cur = i;
    steps.forEach(function (s, k) {
      s.setAttribute("aria-current", k === i ? "true" : "false");
      s.classList.toggle("done", k < i);
    });
    stages.forEach(function (s, k) { s.classList.toggle("on", k === i); });
    if (bar && steps[i]) {
      var first = steps[0].getBoundingClientRect(), me = steps[i].getBoundingClientRect();
      bar.style.height = Math.max(0, me.top - first.top) + "px";
    }
  }
  function auto() {
    clearInterval(timer);
    if (reduce || userTook) return;
    timer = setInterval(function () { if (inView && !document.hidden) go((cur + 1) % steps.length); }, 4200);
  }
  steps.forEach(function (s, i) {
    $("button", s).addEventListener("click", function () { userTook = true; clearInterval(timer); go(i); S.track("system_step_view", { step: i + 1 }); });
  });
  if (steps.length) {
    go(0);
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (es) { inView = es[0].isIntersecting; }, { threshold: 0.35 }).observe($("#system"));
    }
    auto();
    addEventListener("resize", function () { var c = cur; cur = -1; go(c); });
  }

  /* ---------- VSL (click-to-load facade) ---------- */
  var vsl = $("#vsl");
  if (vsl) {
    if (C.VSL_TITLE) $("#vsl-title").textContent = C.VSL_TITLE;
    if (C.VSL_LENGTH) $("#vsl-len").textContent = " · " + C.VSL_LENGTH;
    if (!C.VSL_EMBED_URL && !PH) {
      // No approved video yet: present the panel as an intro card, not a dead play button.
      $(".play", vsl).hidden = true;
      vsl.setAttribute("aria-label", "Meet Nishkarsh Agarwal, founder of Sparq Labs. Book a strategy call.");
      $("#vsl-title").textContent = "Meet the founder: Nishkarsh Agarwal";
    }
    vsl.addEventListener("click", function () {
      S.track("vsl_play", {});
      if (C.VSL_EMBED_URL) {
        var f = document.createElement("iframe");
        f.src = C.VSL_EMBED_URL; f.title = C.VSL_TITLE || "Video"; f.allow = "autoplay; fullscreen; picture-in-picture"; f.allowFullscreen = true;
        vsl.innerHTML = ""; vsl.appendChild(f); vsl.style.cursor = "default";
      } else {
        location.hash = "#book";
      }
    });
  }

  /* ---------- CTA tracking + industry preselect ---------- */
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("a[data-cta]");
    if (!a) return;
    S.track("cta_click", { location: a.dataset.cta, text: a.textContent.trim().slice(0, 60) });
    if (a.dataset.ind && window.SparqBooking) window.SparqBooking.preselect(a.dataset.ind);
  });

  /* ---------- sticky mobile CTA ---------- */
  var sticky = $("#sticky");
  if (sticky && "IntersectionObserver" in window) {
    var vis = { hero: true, book: false };
    var sio = new IntersectionObserver(function (es) {
      es.forEach(function (e) { vis[e.target.id === "book" ? "book" : "hero"] = e.isIntersecting; });
      sticky.classList.toggle("show", !vis.hero && !vis.book);
    });
    sio.observe($(".hero")); sio.observe($("#book"));
  }
})();
