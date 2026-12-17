/* Allana Wellness: navigation, reveals, gentle parallax, FAQ, workshop prefill. No storage, no cookies, no network. */
(function () {
  "use strict";
  var doc = document.documentElement;
  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* Header state on scroll */
  var header = document.querySelector(".site-header");
  function onScrollHeader() {
    if (header) header.classList.toggle("is-scrolled", window.scrollY > 24);
  }
  onScrollHeader();
  window.addEventListener("scroll", onScrollHeader, { passive: true });

  /* Mobile menu: Escape closes, focus is trapped while open and returned on close */
  var toggle = document.querySelector(".menu-toggle");
  var panel = document.getElementById("mobile-menu");
  var lastFocus = null;
  function focusables() {
    return panel ? Array.prototype.slice.call(panel.querySelectorAll("a[href], button:not([disabled])")) : [];
  }
  function openMenu() {
    if (!panel || !toggle) return;
    lastFocus = document.activeElement;
    panel.hidden = false;
    toggle.setAttribute("aria-expanded", "true");
    document.body.classList.add("menu-open");
    var f = focusables();
    if (f.length) f[0].focus();
  }
  function closeMenu(restore) {
    if (!panel || !toggle || panel.hidden) return;
    panel.hidden = true;
    toggle.setAttribute("aria-expanded", "false");
    document.body.classList.remove("menu-open");
    if (restore !== false) (lastFocus && lastFocus.focus ? lastFocus : toggle).focus();
  }
  if (toggle && panel) {
    toggle.addEventListener("click", function () {
      if (panel.hidden) openMenu(); else closeMenu();
    });
    panel.addEventListener("click", function (e) {
      var t = e.target;
      if (t.closest && t.closest(".menu-close")) { closeMenu(); return; }
      if (t.closest && t.closest("a[href]")) closeMenu(false);
    });
    document.addEventListener("keydown", function (e) {
      if (panel.hidden) return;
      if (e.key === "Escape") { e.preventDefault(); closeMenu(); return; }
      if (e.key === "Tab") {
        var f = focusables();
        if (!f.length) return;
        var first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });
    window.addEventListener("resize", function () {
      if (window.innerWidth >= 1024) closeMenu(false);
    });
  }

  /* Scroll reveals */
  var reveals = Array.prototype.slice.call(document.querySelectorAll("[data-reveal]"));
  if (reduceMotion || !("IntersectionObserver" in window)) {
    reveals.forEach(function (el) { el.classList.add("is-in"); });
  } else {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) { entry.target.classList.add("is-in"); io.unobserve(entry.target); }
      });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
    reveals.forEach(function (el) { io.observe(el); });
  }

  /* Gentle hero parallax (decorative layers only, off for reduced motion) */
  var layers = Array.prototype.slice.call(document.querySelectorAll(".hero-art .layer"));
  if (!reduceMotion && layers.length) {
    var ticking = false;
    var update = function () {
      var y = window.scrollY;
      if (y < window.innerHeight * 1.2) {
        layers.forEach(function (layer) {
          var depth = parseFloat(layer.getAttribute("data-depth") || "0");
          layer.style.transform = "translate3d(0," + (y * depth).toFixed(1) + "px,0)";
        });
      }
      ticking = false;
    };
    window.addEventListener("scroll", function () {
      if (!ticking) { ticking = true; window.requestAnimationFrame(update); }
    }, { passive: true });
  }

  /* FAQ accordion: buttons with aria-expanded; answers are visible without JS */
  Array.prototype.slice.call(document.querySelectorAll(".faq-q")).forEach(function (btn) {
    var answer = document.getElementById(btn.getAttribute("aria-controls"));
    if (!answer) return;
    btn.setAttribute("aria-expanded", "false");
    answer.hidden = true;
    btn.addEventListener("click", function () {
      var open = btn.getAttribute("aria-expanded") === "true";
      btn.setAttribute("aria-expanded", open ? "false" : "true");
      answer.hidden = open;
    });
  });

  /* Workshop "Register Interest" buttons prefill the enquiry form */
  var select = document.getElementById("f-workshop");
  Array.prototype.slice.call(document.querySelectorAll("[data-workshop]")).forEach(function (link) {
    link.addEventListener("click", function (e) {
      if (!select) return;
      var value = link.getAttribute("data-workshop");
      var hasOption = Array.prototype.some.call(select.options, function (o) { return o.value === value; });
      if (!hasOption) return;
      e.preventDefault();
      select.value = value;
      var section = document.getElementById("enquire");
      if (section) section.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
      var name = document.getElementById("f-name");
      window.setTimeout(function () { if (name) name.focus({ preventScroll: true }); }, reduceMotion ? 0 : 450);
      if (history.replaceState) history.replaceState(null, "", "#enquire");
    });
  });

  doc.classList.add("js-ready");
})();
