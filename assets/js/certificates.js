/* ============================================================
   LSAF - Certificate verification (student side)

   Talks only to the LSAF certificate service. The browser never
   touches Google Drive, never sees a Drive file ID, and cannot ask
   for an arbitrary file: it sends a name + registration number and
   the service decides what, if anything, comes back.

   The service URL is public by design (an endpoint, not a credential).
   No Google keys, tokens or secrets live in this file.
   ============================================================ */
(function () {
  "use strict";

  var form = document.getElementById("certForm");
  if (!form) return;

  var out = document.getElementById("certResult");
  var btn = document.getElementById("certBtn");
  var nameEl = document.getElementById("certName");
  var regEl = document.getElementById("certReg");
  var ENDPOINT = "";
  var lastQuery = null;   // {name, reg, at} - used to refresh an aged download link

  fetch("/data/site.json?t=" + Date.now(), { cache: "no-store" })
    .then(function (r) { return r.ok ? r.json() : null; })
    .catch(function () { return null; })
    .then(function (d) {
      ENDPOINT = (d && d.certificates && d.certificates.endpoint) || "";
      if (!ENDPOINT) {
        show("notice", "Certificate service not connected",
          "The certificate service has not been set up yet. Please contact the LSAF office.");
        btn.disabled = true;
      }
    });

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function tidy(s) { return String(s || "").replace(/\s+/g, " ").trim(); }

  function fieldError(el, msg) {
    var slot = document.querySelector('.cert-field__err[data-for="' + el.id + '"]');
    if (slot) slot.textContent = msg || "";
    el.classList.toggle("is-invalid", !!msg);
    el.setAttribute("aria-invalid", msg ? "true" : "false");
  }

  function show(kind, title, body, extra) {
    out.innerHTML =
      '<div class="cert-card cert-card--' + kind + '" role="' + (kind === "found" ? "region" : "alert") + '">' +
      '<h2 class="cert-card__title">' + esc(title) + '</h2>' +
      (body ? '<p class="cert-card__text">' + esc(body) + '</p>' : '') +
      (extra || '') + '</div>';
    if (out.scrollIntoView) out.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  function fmtDate(iso) {
    if (!iso) return "-";
    var d = new Date(iso);
    if (isNaN(d.getTime())) return iso;
    return d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  }

  function renderFound(c) {
    var rows = [
      ["Certificate number", c.certificate_number],
      ["Student name", c.student_name],
      ["Registration number", c.registration_number],
      ["Issue date", fmtDate(c.issue_date)],
      ["Valid until", fmtDate(c.expiry_date)]
    ].map(function (r) {
      return '<div class="cert-meta__row"><dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1] || "-") + '</dd></div>';
    }).join("");

    // Certificates may be scans (JPG/PNG) or PDFs. An <img> shows a scan
    // properly; an <iframe> is right for a PDF. Anything else gets no preview
    // rather than an empty grey box.
    var preview = '';
    if (c.preview_url && c.previewable !== false) {
      var isImage = /^image\//.test(String(c.file_type || ''));
      preview = '<div class="cert-preview' + (isImage ? ' cert-preview--img' : '') + '">' +
        (isImage
          ? '<img alt="Certificate ' + esc(c.certificate_number) + '" loading="lazy" src="' + esc(c.preview_url) + '">'
          : '<iframe loading="lazy" src="' + esc(c.preview_url) +
            '" title="Certificate preview for ' + esc(c.certificate_number) + '"></iframe>') +
        '</div>';
    }

    var expiring = (c.days_left != null && c.days_left <= 30)
      ? '<span class="cert-expiring">Expires in ' + esc(c.days_left) + ' day' + (c.days_left === 1 ? '' : 's') + '</span>'
      : '';

    var actions = '<div class="cert-actions">' +
      '<a class="btn btn--primary" download href="' + esc(c.download_url) + '" id="certDl" rel="noopener">Download Certificate</a>' +
      expiring + '</div>';

    show("found", "Certificate verified", "", '<dl class="cert-meta">' + rows + '</dl>' + preview + actions);

    // Access links last 30 minutes. If the student lingers longer, quietly
    // fetch a fresh one on click instead of showing an expired page.
    var dl = document.getElementById("certDl");
    if (dl) {
      dl.addEventListener("click", function (ev) {
        if (!lastQuery || Date.now() - lastQuery.at < 25 * 60 * 1000) return;
        ev.preventDefault();
        dl.textContent = "Preparing...";
        request(lastQuery.name, lastQuery.reg).then(function (res) {
          dl.textContent = "Download Certificate";
          if (res && res.ok && res.certificate) {
            lastQuery.at = Date.now();
            dl.setAttribute("href", res.certificate.download_url); dl.click();
          } else {
            show("notice", "This link has expired", "Please search again.");
          }
        });
      });
    }
  }

  var NOT_FOUND = "Certificate not found. Please check your name and registration number and try again.";

  function request(name, reg) {
    return fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action: "verify", student_name: name, registration_number: reg })
    }).then(function (r) { return r.json().catch(function () { return null; }); });
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    fieldError(nameEl, ""); fieldError(regEl, "");

    var name = tidy(nameEl.value), reg = tidy(regEl.value), bad = false;
    if (name.length < 3) { fieldError(nameEl, "Please enter your full name."); bad = true; }
    if (!reg) { fieldError(regEl, "Please enter your registration number."); bad = true; }
    else if (!/^[A-Za-z0-9][A-Za-z0-9\-\/ ]{2,39}$/.test(reg)) {
      fieldError(regEl, "That does not look like a registration number."); bad = true;
    }
    if (bad) { (nameEl.classList.contains("is-invalid") ? nameEl : regEl).focus(); return; }
    if (!ENDPOINT) return;

    btn.disabled = true; btn.textContent = "Searching...";
    out.innerHTML = '<div class="cert-card cert-card--busy">Checking our records...</div>';

    request(name, reg)
      .then(function (res) {
        if (res && res.ok) lastQuery = { name: name, reg: reg, at: Date.now() };
        if (!res) { show("error", "Something went wrong", "Please try again in a moment."); return; }
        if (res.ok && res.certificate) { renderFound(res.certificate); return; }
        switch (res.reason) {
          case "expired":
            show("notice", "This certificate has expired",
              "Certificates remain available for six months from the date of issue. Please contact the LSAF office if you need a copy."); break;
          case "inactive":
            show("notice", "This certificate is not available", "Please contact the LSAF office for assistance."); break;
          case "file_missing":
            show("notice", "Certificate file unavailable",
              "Your record exists but the file could not be retrieved. Please contact the LSAF office."); break;
          case "rate_limited":
            show("notice", "Too many attempts", "Please wait a minute before trying again."); break;
          case "busy":
            show("notice", "The service is busy", "Please try again in a few seconds."); break;
          case "unavailable":
            show("error", "Service temporarily unavailable", "Please try again in a few minutes."); break;
          default:
            show("notfound", "Certificate not found", NOT_FOUND);
        }
      })
      .catch(function () {
        show("error", "Could not reach the certificate service",
          "Please check your internet connection and try again.");
      })
      .then(function () { btn.disabled = false; btn.textContent = "Search Certificate"; });
  });

  [nameEl, regEl].forEach(function (el) {
    el.addEventListener("input", function () { fieldError(el, ""); });
  });
})();
