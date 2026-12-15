/* BookedOut — 3-step qualification form -> /api/lead (Supabase + server qualification) -> /book */
(function () {
  "use strict";

  var S = window.Sparq || {
    config: window.SPARQ_CONFIG || {},
    track: function () {},
    attribution: function () { return {}; },
    withAttr: function (u) { return u; }
  };
  var C = S.config || {};
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var esc = function (s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  };
  var ss = {
    get: function (k) { try { return JSON.parse(sessionStorage.getItem(k)); } catch (e) { return null; } },
    set: function (k, v) { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  };

  var form = $("#qform");
  if (!form) return;

  var STORAGE_KEY = "bookedout_lead";
  var steps = $$(".fs", form);
  var step = 0;
  var started = false;
  var submitting = false;
  var nextBtn = $("#next");
  var backBtn = $("#back");
  var msg = $("#form-msg");
  var notQualBox = $("#not-qualified-box");
  var NEXT_LABELS = ["Continue", "Continue", "Check Eligibility & Book"];

  var BUSINESS_TYPES = C.BUSINESS_TYPES || [
    "Plumbing",
    "HVAC / Air Conditioning",
    "Roofing",
    "Electrical",
    "Cleaning",
    "Landscaping",
    "Pest Control",
    "Other Home Services"
  ];
  var SERVICE_AREAS = C.SERVICE_AREAS || [
    "Sydney",
    "Melbourne",
    "Brisbane",
    "Perth",
    "Adelaide",
    "Canberra",
    "Gold Coast",
    "Other"
  ];
  var MONTHLY_OPTIONS = C.MONTHLY_APPOINTMENT_OPTIONS || ["0–10", "10–30", "30–50", "50–100", "100+"];
  var GOAL_OPTIONS = C.PRIMARY_GOAL_OPTIONS || [
    "Generate more qualified enquiries",
    "Get more booked jobs",
    "Build a consistent flow of new customers",
    "Automate lead follow-ups",
    "Improve conversion from enquiries to customers"
  ];

  function renderChoices(containerId, name, options, twoCol, multi) {
    var el = $("#" + containerId);
    if (!el) return;
    el.innerHTML =
      '<div class="choices' + (twoCol ? " two" : "") + (multi ? " multi" : "") + '">' +
      options.map(function (opt, idx) {
        return '<label class="choice' + (multi ? " check" : "") + '">' +
          '<input type="' + (multi ? "checkbox" : "radio") + '" name="' + esc(name) + '" value="' + esc(opt) + '"' + (!multi && idx === 0 ? " required" : "") + ">" +
          "<span>" + esc(opt) + "</span></label>";
      }).join("") +
      "</div>";
  }

  renderChoices("q-business-type", "business_type", BUSINESS_TYPES, true);
  renderChoices("q-service-area", "service_area_choice", SERVICE_AREAS, true);
  renderChoices("q-monthly-appointments", "monthly_appointments", MONTHLY_OPTIONS, true);
  renderChoices("q-primary-goal", "primary_goals", GOAL_OPTIONS, false, true);

  var customAreaWrap = $("#wrap-service-area-custom");
  var customAreaInput = $("#f-service-area-custom");

  function syncCustomAreaVisibility() {
    var checked = form.querySelector('input[name="service_area_choice"]:checked');
    var isOther = checked && checked.value === "Other";
    if (customAreaWrap) customAreaWrap.hidden = !isOther;
    if (customAreaInput) {
      customAreaInput.required = !!isOther;
      if (!isOther) {
        setErr(customAreaWrap, "");
      }
    }
  }

  /* ---------- Restore saved state ---------- */
  var saved = ss.get(STORAGE_KEY) || {};
  if (saved.fields) {
    Object.keys(saved.fields).forEach(function (k) {
      var els = form.elements[k];
      if (!els) return;
      var savedVal = saved.fields[k];
      var group = $$('input[name="' + k + '"]', form);
      if (group.length && (group[0].type === "radio" || group[0].type === "checkbox")) {
        group.forEach(function (r) {
          r.checked = Array.isArray(savedVal) ? savedVal.indexOf(r.value) !== -1 : r.value === savedVal;
        });
      } else if (els.tagName) {
        els.value = saved.fields[k];
      }
    });
  }
  syncCustomAreaVisibility();

  function preselect(val) {
    if (!val) return;
    var matched = $$('input[name="business_type"]', form).find(function (r) {
      return r.value.toLowerCase() === String(val).toLowerCase();
    });
    if (matched) {
      matched.checked = true;
      persist();
    }
  }
  window.SparqBooking = { preselect: preselect };

  /* ---------- Step Navigation ---------- */
  function journey(n) {
    ["j1", "j2", "j3"].forEach(function (id, i) {
      var el = $("#" + id);
      if (!el) return;
      el.classList.toggle("on", i === n);
      el.classList.toggle("done", i < n);
    });
  }

  function show() {
    steps.forEach(function (s, i) { s.hidden = i !== step; });
    $("#pgT").textContent = "Step " + (step + 1) + " of " + steps.length;
    $("#pgI").style.width = ((step + 1) / steps.length * 100) + "%";
    backBtn.hidden = step === 0;
    nextBtn.innerHTML = NEXT_LABELS[step] + ' <span class="ar" aria-hidden="true">→</span>';
    msg.hidden = true;
  }

  function focusStep() {
    var f = steps[step].querySelector("input:not([type=radio]),select,input[type=radio]");
    if (f) f.focus({ preventScroll: true });
    var panel = $("#panel");
    if (panel) {
      var top = panel.getBoundingClientRect().top;
      if (top < 0 || top > innerHeight * 0.6) {
        panel.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }
  }

  function setErr(wrap, m) {
    if (!wrap) return;
    var e = wrap.querySelector(".err");
    if (e) e.textContent = m;
    wrap.classList.toggle("bad", !!m);
    $$("input,select", wrap).forEach(function (i) {
      i.setAttribute("aria-invalid", m ? "true" : "false");
    });
  }

  function validateWebsiteUrl(v) {
    if (!v) return true;
    var withProto = /^https?:\/\//i.test(v) ? v : "https://" + v;
    try {
      var u = new URL(withProto);
      return (u.protocol === "http:" || u.protocol === "https:") && u.hostname.indexOf(".") !== -1;
    } catch (e) {
      return false;
    }
  }

  function validate() {
    var ok = true;
    var firstBad = null;

    $$(".f", steps[step]).forEach(function (w) {
      if (w.hidden) {
        setErr(w, "");
        return;
      }
      var m = "";
      if (w.classList.contains("qgroup")) {
        if (!w.querySelector("input:checked")) {
          m = w.querySelector("input[type=checkbox]")
            ? "Please select at least one goal to continue."
            : "Please select an option to continue.";
        }
      } else {
        var f = w.querySelector("input,select");
        var v = (f.value || "").trim();
        if (f.required && !v) {
          m = "This field is required.";
        } else if (f.name === "full_name" && v.length < 2) {
          m = "Please enter your full name.";
        } else if (f.name === "business_name" && v.length < 2) {
          m = "Please enter your business name.";
        } else if (f.type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) {
          m = "Please enter a valid business email address.";
        } else if (f.type === "tel") {
          var digits = v.replace(/\D/g, "");
          if (digits.length < 8 || digits.length > 15 || !/^[+\d\s().-]+$/.test(v)) {
            m = "Please enter a valid Australian or international phone number.";
          }
        } else if (f.name === "website_url" && v && !validateWebsiteUrl(v)) {
          m = "Please enter a valid website URL (e.g. yourbusiness.com.au) or leave it blank.";
        } else if (f.name === "service_area_custom" && f.required && v.length < 2) {
          m = "Please enter your Australian city, region, or service area.";
        }
      }
      setErr(w, m);
      if (m) {
        ok = false;
        if (!firstBad) firstBad = w.querySelector("input,select");
      }
    });

    if (firstBad) firstBad.focus();
    return ok;
  }

  form.addEventListener("input", function (e) {
    if (!started) {
      started = true;
      S.track("form_start", { first_field: e.target.name });
    }
    var w = e.target.closest(".f");
    if (w && w.classList.contains("bad")) setErr(w, "");
    persist();
  });

  form.addEventListener("change", function (e) {
    if (e.target.name === "service_area_choice") {
      syncCustomAreaVisibility();
      if (e.target.value === "Other" && customAreaInput) {
        customAreaInput.focus({ preventScroll: true });
      }
    }
    var w = e.target.closest(".f");
    if (w && w.classList.contains("bad")) setErr(w, "");
    if (e.target.name === "primary_goals") updateGoalCount();
    persist();
  });

  var goalCount = $("#goal-count");
  function updateGoalCount() {
    if (!goalCount) return;
    var n = $$('input[name="primary_goals"]:checked', form).length;
    goalCount.textContent = n ? n + " selected" : "";
  }

  function collect() {
    var fd = new FormData(form);
    var f = {};
    fd.forEach(function (v, k) {
      if (k === "hp_website") return;
      v = String(v).trim();
      if (k === "primary_goals") {
        (f[k] = f[k] || []).push(v);
      } else {
        f[k] = v;
      }
    });
    return f;
  }

  function resolveServiceArea(f) {
    if (f.service_area_choice === "Other") {
      return f.service_area_custom || "";
    }
    return f.service_area_choice || "";
  }

  function persist(extra) {
    var f = collect();
    ss.set(STORAGE_KEY, Object.assign({ fields: f }, extra || {}));
  }

  backBtn.addEventListener("click", function () {
    if (step > 0) {
      step--;
      show();
      focusStep();
    }
  });

  function showMsg(html) {
    msg.innerHTML = html;
    msg.hidden = false;
  }

  function showNotQualified(reasonMessage) {
    form.hidden = true;
    if (notQualBox) {
      var textEl = $("#nq-message");
      if (textEl) {
        textEl.textContent =
          reasonMessage ||
          "Thank you for sharing your business details. Based on your current answers, our current offer may not be the right fit for your business right now.";
      }
      notQualBox.hidden = false;
      notQualBox.focus({ preventScroll: true });
    }
    journey(1);
    S.track("lead_not_qualified", {});
  }

  var editAnswersBtn = $("#nq-edit-btn");
  if (editAnswersBtn) {
    editAnswersBtn.addEventListener("click", function () {
      if (notQualBox) notQualBox.hidden = true;
      form.hidden = false;
      step = 0;
      show();
      journey(0);
      focusStep();
    });
  }

  function buildPayload() {
    var f = collect();
    return {
      business_type: f.business_type || "",
      service_area: resolveServiceArea(f),
      monthly_appointments: f.monthly_appointments || "",
      primary_goals: f.primary_goals || [],
      full_name: f.full_name || "",
      email: f.email || "",
      phone: f.phone || "",
      business_name: f.business_name || "",
      website_url: f.website_url || "",
      hp_website: (form.elements.hp_website || {}).value || "",
      attribution: S.attribution(),
      page: location.href.split("#")[0].slice(0, 500),
      timezone: (Intl.DateTimeFormat().resolvedOptions().timeZone || "")
    };
  }

  function postLead(body) {
    var endpoint = C.LEAD_ENDPOINT || "/api/lead";
    var ctrl = window.AbortController ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 15000) : null;

    return fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Accept": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify(body),
      signal: ctrl ? ctrl.signal : undefined
    }).then(function (r) {
      if (timer) clearTimeout(timer);
      return r.json().catch(function () { return {}; }).then(function (json) {
        if (!r.ok || !json.ok) {
          var err = new Error(json.message || "Request failed");
          err.status = r.status;
          err.body = json;
          throw err;
        }
        return json;
      });
    });
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    if (submitting) return;
    msg.hidden = true;

    if (!validate()) return;

    if (step < steps.length - 1) {
      step++;
      show();
      focusStep();
      persist();
      S.track("form_step", { step: step + 1 });
      return;
    }

    submitting = true;
    nextBtn.disabled = true;
    backBtn.disabled = true;
    nextBtn.textContent = "Evaluating & saving…";
    persist();

    var payload = buildPayload();
    postLead(payload)
      .then(function (res) {
        persist({
          lead_id: res.leadId,
          qualification_status: res.qualificationStatus,
          submitted_at: Date.now()
        });

        if (res.qualificationStatus === "qualified") {
          S.track("lead_submitted", {
            qualification_status: "qualified",
            business_type: payload.business_type,
            service_area: payload.service_area,
            duplicate: !!res.duplicate
          });
          journey(1);
          location.href = S.withAttr(res.redirectUrl || "/book");
          return;
        }

        showNotQualified(res.message);
      })
      .catch(function (err) {
        var body = (err && err.body) || {};
        if (err && err.status === 422 && body.fields) {
          showMsg(esc(body.message || "Please check your details and try again."));
        } else {
          var contact = C.CONTACT_EMAIL
            ? ' Or contact us at <a href="mailto:' + esc(C.CONTACT_EMAIL) + '">' + esc(C.CONTACT_EMAIL) + "</a>."
            : "";
          showMsg(
            esc(body.message || "We couldn't save your application right now. Your answers are preserved—please click retry.") +
            contact
          );
        }
        S.track("lead_submit_error", { status: (err && err.status) || 0 });
      })
      .then(function () {
        submitting = false;
        nextBtn.disabled = false;
        backBtn.disabled = false;
        nextBtn.innerHTML = NEXT_LABELS[step] + ' <span class="ar" aria-hidden="true">→</span>';
      });
  });

  show();
  journey(0);
  updateGoalCount();
})();
