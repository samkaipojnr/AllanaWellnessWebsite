/* Allana Wellness: accessible enquiry form validation and (once configured) submission. */
(function () {
  "use strict";
  var form = document.getElementById("enquiry-form");
  if (!form) return;
  var cfg = window.AW_CONFIG || {};
  var summary = document.getElementById("error-summary");
  var summaryList = summary ? summary.querySelector("ul") : null;
  var status = document.getElementById("form-status");
  var submitBtn = form.querySelector("[type=submit]");

  form.setAttribute("novalidate", "");

  var rules = [
    { id: "f-name", test: function (el) { return el.value.trim().length >= 2; }, msg: "Please enter your name." },
    { id: "f-email", test: function (el) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(el.value.trim()); }, msg: "Please enter a valid email address, like name@example.com." },
    { id: "f-phone", test: function (el) { var v = el.value.trim(); return v === "" || /^[0-9+()\s-]{7,20}$/.test(v); }, msg: "Please enter a valid phone number, or leave it blank." },
    { id: "f-workshop", test: function (el) { return el.value !== ""; }, msg: "Please choose a workshop or general interest." },
    { id: "f-consent", test: function (el) { return el.checked; }, msg: "Please tick the box to agree to the Privacy Policy and Terms so we can reply." }
  ];

  function setError(el, msg) {
    var err = document.getElementById(el.id + "-error");
    if (msg) { el.setAttribute("aria-invalid", "true"); if (err) err.textContent = msg; }
    else { el.removeAttribute("aria-invalid"); if (err) err.textContent = ""; }
  }

  function validateField(rule) {
    var el = document.getElementById(rule.id);
    if (!el) return true;
    var ok = rule.test(el);
    setError(el, ok ? "" : rule.msg);
    return ok;
  }

  rules.forEach(function (rule) {
    var el = document.getElementById(rule.id);
    if (!el) return;
    var evt = (el.type === "checkbox" || el.tagName === "SELECT") ? "change" : "blur";
    el.addEventListener(evt, function () {
      if (el.getAttribute("aria-invalid") === "true" || evt === "change") validateField(rule);
    });
  });

  function setStatus(text, kind) {
    if (!status) return;
    status.className = "form-status" + (kind ? " is-" + kind : "");
    status.textContent = text;
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    setStatus("", "");
    var failed = [];
    rules.forEach(function (rule) { if (!validateField(rule)) failed.push(rule); });

    if (failed.length) {
      if (summary && summaryList) {
        summaryList.innerHTML = "";
        failed.forEach(function (rule) {
          var li = document.createElement("li");
          var a = document.createElement("a");
          a.href = "#" + rule.id;
          a.textContent = rule.msg;
          a.addEventListener("click", function (ev) { ev.preventDefault(); var t = document.getElementById(rule.id); if (t) t.focus(); });
          li.appendChild(a);
          summaryList.appendChild(li);
        });
        summary.hidden = false;
        summary.focus();
      } else {
        var first = document.getElementById(failed[0].id);
        if (first) first.focus();
      }
      return;
    }
    if (summary) summary.hidden = true;

    var endpoint = String(cfg.formEndpoint || "");
    if (!endpoint || endpoint.indexOf("[") !== -1) {
      setStatus("Thank you. This form is not connected yet, so nothing has been sent. Allana Wellness is setting up enquiries; please check back soon.", "info");
      return;
    }

    var data = new FormData(form);
    if (submitBtn) { submitBtn.disabled = true; submitBtn.setAttribute("aria-busy", "true"); }
    setStatus("Sending your enquiry…", "info");
    fetch(endpoint, { method: "POST", body: data, headers: { Accept: "application/json" } })
      .then(function (res) {
        if (!res.ok) throw new Error("Request failed");
        form.reset();
        setStatus("Thank you, your enquiry has been sent. We will be in touch soon.", "success");
      })
      .catch(function () {
        setStatus("Sorry, something went wrong and your enquiry was not sent. Please try again, or email " + (cfg.contactEmail || "us") + ".", "error");
      })
      .then(function () {
        if (submitBtn) { submitBtn.disabled = false; submitBtn.removeAttribute("aria-busy"); }
      });
  });
})();
