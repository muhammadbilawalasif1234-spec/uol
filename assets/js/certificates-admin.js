/* ============================================================
   LSAF - Certificate management (staff)

   The admin key is typed at unlock time and kept only in
   sessionStorage for the tab's lifetime. It is never written into
   this file, never stored on disk, and never sent anywhere except
   the certificate service.
   ============================================================ */
(function () {
  "use strict";
  var gate = document.getElementById("cadmGate");
  if (!gate) return;
  var app = document.getElementById("cadmApp"),
      msg = document.getElementById("cadmMsg"),
      table = document.getElementById("cadmTable"),
      search = document.getElementById("cadmSearch");
  var ENDPOINT = "", KEY = sessionStorage.getItem("lsafCertKey") || "";

  fetch("/data/site.json?t=" + Date.now(), { cache: "no-store" })
    .then(function (r) { return r.ok ? r.json() : null; })
    .catch(function () { return null; })
    .then(function (d) {
      ENDPOINT = (d && d.certificates && d.certificates.endpoint) || "";
      if (!ENDPOINT) note("Certificate service is not connected yet. Add its URL in the CMS under Site Settings.", true);
      else if (KEY) unlock();
    });

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function note(t, bad) {
    msg.innerHTML = '<div class="cadm-msg' + (bad ? " cadm-msg--err" : "") + '">' + esc(t) + "</div>";
  }
  function call(action, extra) {
    var body = { action: action, secret: KEY };
    if (extra) { for (var k in extra) if (Object.prototype.hasOwnProperty.call(extra, k)) body[k] = extra[k]; }
    return fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(body)
    }).then(function (r) { return r.json(); });
  }

  document.getElementById("cadmLogin").addEventListener("submit", function (e) {
    e.preventDefault();
    KEY = document.getElementById("cadmKey").value.trim();
    if (!KEY) return;
    call("admin_list").then(function (r) {
      if (r && r.ok) { sessionStorage.setItem("lsafCertKey", KEY); unlock(r); }
      else { note("That admin key was not accepted.", true); KEY = ""; }
    }).catch(function () { note("Could not reach the certificate service.", true); });
  });

  function unlock(pre) {
    gate.hidden = true; app.hidden = false;
    if (pre) render(pre.certificates); else refresh();
  }
  function refresh() {
    call("admin_list", { q: search.value.trim() }).then(function (r) {
      if (!r || !r.ok) { note("Could not load certificates.", true); return; }
      render(r.certificates);
    });
  }

  function render(rows) {
    if (!rows.length) { table.innerHTML = '<p style="color:var(--muted)">No certificates yet.</p>'; return; }
    table.innerHTML =
      '<table class="cadm-table"><thead><tr>' +
      "<th>Certificate</th><th>Student</th><th>Registration</th><th>Issued</th><th>Expires</th><th>Status</th><th>File</th><th></th>" +
      "</tr></thead><tbody>" +
      rows.map(function (c) {
        var st = String(c.status || "").toLowerCase();
        return "<tr>" +
          "<td>" + esc(c.certificate_number) + "</td>" +
          "<td>" + esc(c.student_name) + "</td>" +
          "<td>" + esc(c.registration_number) + "</td>" +
          "<td>" + esc(c.issue_date) + "</td>" +
          "<td>" + esc(c.expiry_date) + "</td>" +
          '<td><span class="cadm-pill cadm-pill--' + esc(st) + '">' + esc(st) + "</span></td>" +
          "<td>" + (c.has_file ? "yes" : "&mdash;") + "</td>" +
          '<td><button class="cadm-link" data-edit="' + esc(c.id) + '">Edit</button> ' +
          '<button class="cadm-link cadm-link--danger" data-del="' + esc(c.id) + '">Delete</button></td>' +
          '</tr>';
      }).join("") + "</tbody></table>";
  }

  function formHtml(c) {
    c = c || {};
    return '<form class="cadm-form" id="cadmForm">' +
      '<label>Student name<input name="student_name" required value="' + esc(c.student_name || "") + '"></label>' +
      '<label>Registration number<input name="registration_number" required value="' + esc(c.registration_number || "") + '"></label>' +
      '<label>Certificate number<input name="certificate_number" required value="' + esc(c.certificate_number || "") + '"></label>' +
      '<label>Google Drive file ID<input name="drive_file_id" value="' + esc(c.drive_file_id || "") + '"></label>' +
      '<label>Issue date<input name="issue_date" placeholder="YYYY-MM-DD" required type="date" value="' + esc(c.issue_date || "") + '"></label>' +
      '<label>Status<select name="status">' +
        ["active", "inactive", "expired"].map(function (s) {
          return '<option' + (String(c.status).toLowerCase() === s ? " selected" : "") + ">" + s + "</option>";
        }).join("") + "</select></label>" +
      '<p class="cadm-wide" style="margin:0;color:var(--muted);font-size:.85rem">Expiry is calculated automatically as six months after the issue date.</p>' +
      '<div class="cadm-actions cadm-wide"><button class="btn btn--primary" type="submit">Save</button>' +
      '<button class="btn btn--outline-dark" type="button" id="cadmCancel">Cancel</button></div></form>';
  }

  function openForm(c) {
    table.innerHTML = formHtml(c);
    document.getElementById("cadmCancel").onclick = refresh;
    document.getElementById("cadmForm").onsubmit = function (e) {
      e.preventDefault();
      var fd = new FormData(e.target), payload = {};
      fd.forEach(function (v, k) { payload[k] = String(v).trim(); });
      if (c && c.id) payload.id = c.id;
      call(c && c.id ? "admin_update" : "admin_create", payload).then(function (r) {
        if (r && r.ok) { note("Saved."); refresh(); }
        else note((r && r.errors ? r.errors.join(" · ") : "Could not save."), true);
      });
    };
  }

  document.getElementById("cadmNew").onclick = function () { openForm(null); };
  search.addEventListener("input", function () { clearTimeout(search._t); search._t = setTimeout(refresh, 250); });

  table.addEventListener("click", function (e) {
    var ed = e.target.getAttribute && e.target.getAttribute("data-edit");
    var dl = e.target.getAttribute && e.target.getAttribute("data-del");
    if (ed) { call("admin_get", { id: ed }).then(function (r) { if (r && r.ok) openForm(r.certificate); }); }
    if (dl) {
      if (!confirm("Delete this certificate record? Tick OK, then choose whether the PDF is also removed from Drive.")) return;
      var alsoFile = confirm("Also move the PDF to the Drive bin?\n\nOK = delete record AND file\nCancel = delete record only");
      call("admin_delete", { id: dl, also_delete_file: alsoFile }).then(function (r) {
        if (r && r.ok) { note("Deleted."); refresh(); } else note("Could not delete.", true);
      });
    }
  });

  document.getElementById("cadmCsv").onclick = function () {
    table.innerHTML =
      '<form class="cadm-form" id="cadmCsvForm">' +
      '<label class="cadm-wide">Paste CSV<textarea name="csv" rows="10" placeholder="certificate_number,student_name,registration_number,drive_file_id,issue_date"></textarea></label>' +
      '<div class="cadm-actions cadm-wide"><button class="btn btn--primary" type="submit">Validate &amp; import</button>' +
      '<button class="btn btn--outline-dark" type="button" id="cadmCancel">Cancel</button></div></form>' +
      '<p style="color:var(--muted);font-size:.86rem">Nothing is imported unless every row is valid. Expiry dates are calculated for you.</p>';
    document.getElementById("cadmCancel").onclick = refresh;
    document.getElementById("cadmCsvForm").onsubmit = function (e) {
      e.preventDefault();
      call("admin_import", { csv: new FormData(e.target).get("csv") }).then(function (r) {
        if (r && r.ok) { note("Imported " + r.imported + " certificate(s)."); refresh(); }
        else note((r && r.errors ? r.errors.slice(0, 6).join(" · ") : "Import failed."), true);
      });
    };
  };

  document.getElementById("cadmClean").onclick = function () {
    if (!confirm("Run the expiry cleanup now? Expired certificate PDFs will be removed from Drive.")) return;
    call("admin_cleanup").then(function (r) {
      if (r && r.ok) {
        var s = r.result || {};
        note("Cleanup finished. Expired: " + s.expired + ", files deleted: " + s.files_deleted +
             ", failed: " + s.failed + ", skipped: " + s.skipped + ".");
        refresh();
      } else note("Cleanup could not run.", true);
    });
  };
})();
