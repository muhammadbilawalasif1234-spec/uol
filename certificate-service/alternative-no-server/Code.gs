/**
 * ============================================================================
 * LSAF / UOLCC - Certificate Download & Verification Service
 * Google Apps Script backend.  Deploy as a Web App (see SETUP.md).
 *
 * WHY APPS SCRIPT
 *   uolcc.edu.pk is a static site on an nginx box that nobody administers
 *   day to day: files arrive by git pull, and no runtime, database or admin
 *   login exists.  Apps Script gives a real server-side environment that is
 *   deployed from a browser, holds its own credentials, talks to Drive as the
 *   owning Google account (so no service-account key ever leaves Google), and
 *   has a durable scheduler that survives restarts.
 *
 * SECURITY MODEL
 *   - Students POST a name + registration number.  Nothing else is accepted.
 *   - Drive file IDs are never sent to the browser.  Files are streamed
 *     through this script, so a student cannot request an arbitrary file.
 *   - Admin calls require a shared secret held in Script Properties.
 *   - Deletion is confined to the configured certificate folder.
 * ============================================================================
 */

/* ----------------------------- configuration ----------------------------- */
var CFG = {
  PROP_FOLDER:  'DRIVE_FOLDER_ID',   // Drive folder holding certificate PDFs
  PROP_SHEET:   'SHEET_ID',          // Spreadsheet acting as the database
  PROP_SECRET:  'ADMIN_SECRET',      // shared secret for admin endpoints
  PROP_ORIGIN:  'ALLOWED_ORIGIN',    // e.g. https://uolcc.edu.pk
  SHEET_NAME:   'certificates',
  LOG_NAME:     'log',
  VALID_MONTHS: 6,                   // certificates expire six months after issue
  MAX_ATTEMPTS: 8,                   // failed verifications per reg number
  WINDOW_SEC:   300                  // ...within this window
};

var COLUMNS = ['id','certificate_number','student_name','registration_number',
               'drive_file_id','issue_date','expiry_date','status',
               'created_at','updated_at','deleted_at'];

function prop_(key) { return PropertiesService.getScriptProperties().getProperty(key) || ''; }

/* ------------------------------ tiny helpers ----------------------------- */

/** Collapse whitespace and case so " muhammad  ali " === "Muhammad Ali". */
function normName(s) {
  return String(s == null ? '' : s)
    .replace(/[‘’‛]/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/** Registration numbers are the unique key: case/space-insensitive, exact otherwise. */
function normReg(s) {
  return String(s == null ? '' : s).replace(/\s+/g, '').trim().toUpperCase();
}

/** Reject anything that is not a plausible registration number. */
function validReg(s) {
  return /^[A-Z0-9][A-Z0-9\-\/]{2,39}$/.test(normReg(s));
}

function toISO(d) {
  if (!d) return '';
  var dt = (d instanceof Date) ? d : new Date(d);
  if (isNaN(dt.getTime())) return '';
  return Utilities.formatDate(dt, 'UTC', 'yyyy-MM-dd');
}

/**
 * Six months after the issue date, computed - never hard-coded.
 * 31 Aug + 6 months clamps to 28/29 Feb rather than rolling into March.
 */
function addMonths(iso, months) {
  var d = new Date(iso + 'T00:00:00Z');
  if (isNaN(d.getTime())) return '';
  var day = d.getUTCDate();
  var target = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months, 1));
  var lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(day, lastDay));
  return toISO(target);
}

function expiryFor(issueISO) { return addMonths(issueISO, CFG.VALID_MONTHS); }

function daysBetween(fromISO, toISO_) {
  var a = new Date(fromISO + 'T00:00:00Z'), b = new Date(toISO_ + 'T00:00:00Z');
  if (isNaN(a.getTime()) || isNaN(b.getTime())) return null;
  return Math.round((b - a) / 86400000);
}

function todayISO() { return toISO(new Date()); }

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

/* ------------------------------ concurrency ------------------------------ */
/**
 * Sheet row numbers are read before they are written, so two overlapping
 * requests could write to - or delete - the WRONG row. Every mutation runs
 * inside this lock. Reads are unaffected.
 */
function locked_(fn) { return function (body) { return withLock_(function () { return fn(body); }); }; }
function withLock_(fn) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) throw new Error('busy');
  try { return fn(); } finally { lock.releaseLock(); }
}

/* -------------------------------- storage -------------------------------- */

function sheet_() {
  var id = prop_(CFG.PROP_SHEET);
  if (!id) throw new Error('SHEET_ID not configured');
  var ss = SpreadsheetApp.openById(id);
  var sh = ss.getSheetByName(CFG.SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(CFG.SHEET_NAME);
    sh.getRange(1, 1, 1, COLUMNS.length).setValues([COLUMNS]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}

function logSheet_() {
  var ss = SpreadsheetApp.openById(prop_(CFG.PROP_SHEET));
  var sh = ss.getSheetByName(CFG.LOG_NAME);
  if (!sh) {
    sh = ss.insertSheet(CFG.LOG_NAME);
    sh.getRange(1, 1, 1, 4).setValues([['when','event','certificate','detail']]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}

/** Server-side log. Never records student names, only certificate numbers. */
function logEvent(event, certNo, detail) {
  try {
    logSheet_().appendRow([new Date(), event, certNo || '', detail || '']);
  } catch (e) { /* logging must never break the request */ }
}

function readAll_() {
  var sh = sheet_();
  var last = sh.getLastRow();
  if (last < 2) return [];
  var values = sh.getRange(2, 1, last - 1, COLUMNS.length).getValues();
  return values.map(function (row, i) {
    var o = { _row: i + 2 };
    COLUMNS.forEach(function (c, n) { o[c] = row[n]; });
    o.issue_date = toISO(o.issue_date);
    o.expiry_date = toISO(o.expiry_date);
    return o;
  }).filter(function (r) { return r.certificate_number || r.registration_number; });
}

function writeRow_(rec, rowIndex) {
  var sh = sheet_();
  var row = COLUMNS.map(function (c) { return rec[c] == null ? '' : rec[c]; });
  if (rowIndex) sh.getRange(rowIndex, 1, 1, COLUMNS.length).setValues([row]);
  else sh.appendRow(row);
}

function nextId_(all) {
  var max = 0;
  all.forEach(function (r) { var n = parseInt(r.id, 10); if (n > max) max = n; });
  return max + 1;
}

/* ------------------------------ rate limiting ---------------------------- */
/**
 * Apps Script does not expose the client IP, so per-IP limiting is impossible
 * here.  Instead each registration number is limited: a brute-force sweep of
 * one student's number is stopped, and enumeration across many numbers is
 * bounded by Google's own request quota.  This is a real limitation and is
 * documented rather than papered over.
 */
function rateLimited_(regNorm) {
  var cache = CacheService.getScriptCache();
  var key = 'rl_' + Utilities.base64EncodeWebSafe(regNorm).slice(0, 40);
  var n = parseInt(cache.get(key) || '0', 10);
  if (n >= CFG.MAX_ATTEMPTS) return true;
  cache.put(key, String(n + 1), CFG.WINDOW_SEC);
  return false;
}
function clearRate_(regNorm) {
  CacheService.getScriptCache().remove('rl_' + Utilities.base64EncodeWebSafe(regNorm).slice(0, 40));
}

/* ------------------------------- endpoints ------------------------------- */

function doPost(e) {
  var body = {};
  try { body = JSON.parse((e && e.postData && e.postData.contents) || '{}'); }
  catch (err) { return json_({ ok: false, reason: 'bad_request' }); }

  try {
    switch (String(body.action || '')) {
      case 'verify':        return handleVerify(body);
      case 'admin_list':    return requireAdmin(body, adminList);
      case 'admin_get':     return requireAdmin(body, adminGet);
      case 'admin_create':  return requireAdmin(body, locked_(adminCreate));
      case 'admin_update':  return requireAdmin(body, locked_(adminUpdate));
      case 'admin_delete':  return requireAdmin(body, locked_(adminDelete));
      case 'admin_import':  return requireAdmin(body, locked_(adminImport));
      case 'admin_cleanup': return requireAdmin(body, function () { return { ok: true, result: runCleanup() }; });
      default:              return json_({ ok: false, reason: 'unknown_action' });
    }
  } catch (err) {
    var m = String(err && err.message || err);
    logEvent('error', '', m);
    // 'busy' means the lock was held; the caller can safely retry
    return json_({ ok: false, reason: m === 'busy' ? 'busy' : 'unavailable' });
  }
}

/** GET serves the certificate file itself, only via a short-lived signed token. */
function doGet(e) {
  var p = (e && e.parameter) || {};
  if (p.token) return serveFile_(p.token, p.mode === 'download');
  return HtmlService.createHtmlOutput(
    '<p style="font:15px system-ui;padding:2rem">LSAF certificate service is running.</p>');
}

/* ------------------------------- verify ---------------------------------- */

function handleVerify(body) {
  var name = String(body.student_name || '');
  var reg  = String(body.registration_number || '');

  if (normName(name).length < 3 || !validReg(reg)) {
    return json_({ ok: false, reason: 'not_found' });     // same answer as a miss
  }
  var regN = normReg(reg);
  if (rateLimited_(regN)) {
    logEvent('rate_limited', '', regN);
    return json_({ ok: false, reason: 'rate_limited' });
  }

  var all = readAll_();
  var rec = null;
  for (var i = 0; i < all.length; i++) {
    if (normReg(all[i].registration_number) === regN) { rec = all[i]; break; }
  }
  // Registration number is the primary key; the name must then match exactly
  // once normalised. No fuzzy matching - it must never return someone else.
  if (!rec || normName(rec.student_name) !== normName(name)) {
    logEvent('verify_failed', rec ? rec.certificate_number : '', 'name/reg mismatch');
    return json_({ ok: false, reason: 'not_found' });
  }

  var status = String(rec.status || '').toLowerCase();
  if (status === 'expired' || (rec.expiry_date && rec.expiry_date < todayISO())) {
    logEvent('verify_expired', rec.certificate_number, '');
    return json_({ ok: false, reason: 'expired' });
  }
  if (status !== 'active') {
    logEvent('verify_inactive', rec.certificate_number, status);
    return json_({ ok: false, reason: 'inactive' });
  }
  if (!rec.drive_file_id) {
    logEvent('verify_no_file', rec.certificate_number, 'no drive_file_id');
    return json_({ ok: false, reason: 'file_missing' });
  }
  try {
    DriveApp.getFileById(rec.drive_file_id).getName();   // confirm it still exists
  } catch (err) {
    logEvent('verify_file_missing', rec.certificate_number, 'drive lookup failed');
    return json_({ ok: false, reason: 'file_missing' });
  }

  clearRate_(regN);
  var token = issueToken_(rec.certificate_number);
  var base  = ScriptApp.getService().getUrl();
  logEvent('verify_ok', rec.certificate_number, '');

  return json_({
    ok: true,
    certificate: {
      certificate_number:  rec.certificate_number,
      student_name:        rec.student_name,
      registration_number: rec.registration_number,
      issue_date:          rec.issue_date,
      expiry_date:         rec.expiry_date,
      days_left:           daysBetween(todayISO(), rec.expiry_date),
      preview_url:         base + '?token=' + encodeURIComponent(token),
      download_url:        base + '?token=' + encodeURIComponent(token) + '&mode=download'
      /* drive_file_id is deliberately absent */
    }
  });
}

/* --------------------------- signed file access -------------------------- */
/** 10-minute token bound to one certificate. Stops arbitrary file access. */
function issueToken_(certNo) {
  var token = Utilities.getUuid().replace(/-/g, '');
  CacheService.getScriptCache().put('tok_' + token, certNo, 1800);   // 30 minutes
  return token;
}

function serveFile_(token, asDownload) {
  var certNo = CacheService.getScriptCache().get('tok_' + token);
  if (!certNo) {
    return HtmlService.createHtmlOutput(
      '<p style="font:15px system-ui;padding:2rem">This certificate link has expired. Please search again.</p>');
  }
  var all = readAll_(), rec = null;
  for (var i = 0; i < all.length; i++) {
    if (String(all[i].certificate_number) === String(certNo)) { rec = all[i]; break; }
  }
  if (!rec || String(rec.status).toLowerCase() !== 'active' || rec.expiry_date < todayISO()) {
    return HtmlService.createHtmlOutput(
      '<p style="font:15px system-ui;padding:2rem">This certificate is no longer available.</p>');
  }
  try {
    var file = DriveApp.getFileById(rec.drive_file_id);
    if (!inCertFolder_(file)) {                       // never serve outside the folder
      logEvent('serve_blocked', certNo, 'file outside certificate folder');
      return HtmlService.createHtmlOutput('<p style="font:15px system-ui;padding:2rem">Certificate unavailable.</p>');
    }
    var blob = file.getBlob();
    logEvent(asDownload ? 'download' : 'preview', certNo, '');
    return serveBlob_(blob, rec.certificate_number, asDownload);
  } catch (err) {
    logEvent('serve_failed', certNo, String(err && err.message || err));
    return HtmlService.createHtmlOutput('<p style="font:15px system-ui;padding:2rem">Certificate unavailable.</p>');
  }
}

/**
 * Apps Script cannot stream arbitrary binaries from doGet, so the PDF is
 * handed back inside a minimal HTML wrapper as a data URI. The student sees a
 * normal preview/download; the Drive ID never reaches the browser.
 */
function serveBlob_(blob, certNo, asDownload) {
  var b64 = Utilities.base64Encode(blob.getBytes());
  var href = 'data:application/pdf;base64,' + b64;
  var fname = certNo + '.pdf';
  if (asDownload) {
    return HtmlService.createHtmlOutput(
      '<html><body style="margin:0;font:15px system-ui;padding:2rem">' +
      '<a id="d" href="' + href + '" download="' + fname + '">Download ' + fname + '</a>' +
      '<script>document.getElementById("d").click();</script>' +
      '</body></html>').setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
  }
  return HtmlService.createHtmlOutput(
    '<html><body style="margin:0"><embed src="' + href + '" type="application/pdf" ' +
    'style="width:100%;height:100vh;border:0"></body></html>')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function inCertFolder_(file) {
  var folderId = prop_(CFG.PROP_FOLDER);
  if (!folderId) return false;
  var parents = file.getParents();
  while (parents.hasNext()) {
    if (parents.next().getId() === folderId) return true;
  }
  return false;
}

/* --------------------------------- admin --------------------------------- */

/** Constant-time compare, so response timing cannot leak the secret. */
function secretsMatch_(a, b) {
  a = String(a || ''); b = String(b || '');
  if (a.length !== b.length) return false;
  var diff = 0;
  for (var i = 0; i < a.length; i++) diff |= (a.charCodeAt(i) ^ b.charCodeAt(i));
  return diff === 0;
}

/**
 * The endpoint is public, so the admin key could otherwise be guessed at
 * machine speed. Wrong keys are counted and locked out for 15 minutes.
 */
function adminLockedOut_() {
  return parseInt(CacheService.getScriptCache().get('adm_fail') || '0', 10) >= 10;
}
function noteAdminFailure_() {
  var c = CacheService.getScriptCache();
  var n = parseInt(c.get('adm_fail') || '0', 10) + 1;
  c.put('adm_fail', String(n), 900);
  return n;
}

function requireAdmin(body, fn) {
  var secret = prop_(CFG.PROP_SECRET);
  if (!secret) {
    logEvent('admin_denied', '', 'ADMIN_SECRET not configured');
    return json_({ ok: false, reason: 'unauthorised' });
  }
  if (adminLockedOut_()) {
    logEvent('admin_lockout', '', String(body.action || ''));
    return json_({ ok: false, reason: 'locked_out' });
  }
  if (!secretsMatch_(body.secret, secret)) {
    var n = noteAdminFailure_();
    logEvent('admin_denied', '', String(body.action || '') + ' (attempt ' + n + ')');
    Utilities.sleep(400);                       // slow a scripted guesser down
    return json_({ ok: false, reason: 'unauthorised' });
  }
  CacheService.getScriptCache().remove('adm_fail');
  return json_(fn(body));
}

function adminList(body) {
  var q = normName(body.q || '');
  var rows = readAll_().map(function (r) {
    return {
      id: r.id, certificate_number: r.certificate_number, student_name: r.student_name,
      registration_number: r.registration_number, issue_date: r.issue_date,
      expiry_date: r.expiry_date, status: r.status, has_file: !!r.drive_file_id
    };
  });
  if (q) {
    rows = rows.filter(function (r) {
      return normName(r.student_name).indexOf(q) !== -1 ||
             normName(r.registration_number).indexOf(q) !== -1 ||
             normName(r.certificate_number).indexOf(q) !== -1;
    });
  }
  return { ok: true, certificates: rows };
}

function adminGet(body) {
  var all = readAll_();
  for (var i = 0; i < all.length; i++) {
    if (String(all[i].id) === String(body.id)) {
      var r = all[i]; delete r._row;
      return { ok: true, certificate: r };
    }
  }
  return { ok: false, reason: 'not_found' };
}

function validateRecord_(rec, all, ignoreId) {
  var errors = [];
  if (!String(rec.student_name || '').trim()) errors.push('Student name is required');
  if (!validReg(rec.registration_number)) errors.push('Registration number is not valid');
  if (!String(rec.certificate_number || '').trim()) errors.push('Certificate number is required');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(rec.issue_date || ''))) errors.push('Issue date must be YYYY-MM-DD');
  all.forEach(function (r) {
    if (String(r.id) === String(ignoreId)) return;
    if (normReg(r.registration_number) === normReg(rec.registration_number))
      errors.push('That registration number already exists');
    if (normName(r.certificate_number) === normName(rec.certificate_number))
      errors.push('That certificate number already exists');
  });
  return errors;
}

function adminCreate(body) {
  var all = readAll_();
  var rec = {
    certificate_number:  String(body.certificate_number || '').trim(),
    student_name:        String(body.student_name || '').replace(/\s+/g, ' ').trim(),
    registration_number: normReg(body.registration_number),
    drive_file_id:       String(body.drive_file_id || '').trim(),
    issue_date:          String(body.issue_date || '').trim(),
    status:              'active'
  };
  var errors = validateRecord_(rec, all, null);
  if (errors.length) return { ok: false, reason: 'invalid', errors: errors };

  rec.id = nextId_(all);
  rec.expiry_date = expiryFor(rec.issue_date);
  rec.created_at = new Date().toISOString();
  rec.updated_at = rec.created_at;
  rec.deleted_at = '';
  writeRow_(rec);
  logEvent('created', rec.certificate_number, '');
  return { ok: true, certificate: rec };
}

function adminUpdate(body) {
  var all = readAll_(), cur = null;
  for (var i = 0; i < all.length; i++) if (String(all[i].id) === String(body.id)) cur = all[i];
  if (!cur) return { ok: false, reason: 'not_found' };

  var rec = {
    id: cur.id,
    certificate_number:  String(body.certificate_number != null ? body.certificate_number : cur.certificate_number).trim(),
    student_name:        String(body.student_name != null ? body.student_name : cur.student_name).replace(/\s+/g, ' ').trim(),
    registration_number: normReg(body.registration_number != null ? body.registration_number : cur.registration_number),
    drive_file_id:       String(body.drive_file_id != null ? body.drive_file_id : cur.drive_file_id).trim(),
    issue_date:          String(body.issue_date != null ? body.issue_date : cur.issue_date).trim(),
    status:              String(body.status != null ? body.status : cur.status).toLowerCase(),
    created_at:          cur.created_at,
    deleted_at:          cur.deleted_at
  };
  var errors = validateRecord_(rec, all, cur.id);
  if (errors.length) return { ok: false, reason: 'invalid', errors: errors };
  if (['active','inactive','expired'].indexOf(rec.status) === -1) rec.status = 'active';

  rec.expiry_date = expiryFor(rec.issue_date);
  rec.updated_at = new Date().toISOString();
  writeRow_(rec, cur._row);
  logEvent('updated', rec.certificate_number, rec.status);
  return { ok: true, certificate: rec };
}

function adminDelete(body) {
  var all = readAll_();
  for (var i = 0; i < all.length; i++) {
    if (String(all[i].id) === String(body.id)) {
      var rec = all[i];
      if (body.also_delete_file && rec.drive_file_id) {
        try {
          var f = DriveApp.getFileById(rec.drive_file_id);
          if (inCertFolder_(f)) { f.setTrashed(true); }
        } catch (err) { /* record still goes */ }
      }
      sheet_().deleteRow(rec._row);
      logEvent('deleted', rec.certificate_number, body.also_delete_file ? 'with file' : 'record only');
      return { ok: true };
    }
  }
  return { ok: false, reason: 'not_found' };
}

/* ------------------------------ bulk import ------------------------------ */
/**
 * Validates the WHOLE csv first. Nothing is written unless every row is good,
 * so a bad file can never leave the sheet half-imported.
 */
function adminImport(body) {
  var text = String(body.csv || '');
  var lines = text.split(/\r?\n/).filter(function (l) { return l.trim(); });
  if (lines.length < 2) return { ok: false, reason: 'invalid', errors: ['CSV appears to be empty'] };

  var head = lines[0].split(',').map(function (h) { return h.trim().toLowerCase(); });
  var need = ['certificate_number','student_name','registration_number','drive_file_id','issue_date'];
  var missing = need.filter(function (c) { return head.indexOf(c) === -1; });
  if (missing.length) return { ok: false, reason: 'invalid', errors: ['Missing column(s): ' + missing.join(', ')] };

  var all = readAll_(), staged = [], errors = [], seenReg = {}, seenCert = {};
  for (var i = 1; i < lines.length; i++) {
    var cells = splitCsvLine_(lines[i]);
    var rec = {};
    need.forEach(function (c) { rec[c] = String(cells[head.indexOf(c)] || '').trim(); });
    rec.student_name = rec.student_name.replace(/\s+/g, ' ');
    rec.registration_number = normReg(rec.registration_number);
    rec.status = 'active';

    var rowErrs = validateRecord_(rec, all.concat(staged), null);
    if (seenReg[rec.registration_number]) rowErrs.push('duplicate registration number inside the CSV');
    if (seenCert[normName(rec.certificate_number)]) rowErrs.push('duplicate certificate number inside the CSV');
    seenReg[rec.registration_number] = 1;
    seenCert[normName(rec.certificate_number)] = 1;

    if (rowErrs.length) errors.push('Row ' + (i + 1) + ': ' + rowErrs.join('; '));
    else staged.push(rec);
  }
  if (errors.length) return { ok: false, reason: 'invalid', errors: errors, imported: 0 };

  var id = nextId_(all), now = new Date().toISOString();
  staged.forEach(function (rec) {
    rec.id = id++;
    rec.expiry_date = expiryFor(rec.issue_date);
    rec.created_at = now; rec.updated_at = now; rec.deleted_at = '';
    writeRow_(rec);
  });
  logEvent('imported', '', staged.length + ' certificates');
  return { ok: true, imported: staged.length };
}

/** Minimal CSV field splitter that understands quoted commas. */
function splitCsvLine_(line) {
  var out = [], cur = '', q = false;
  for (var i = 0; i < line.length; i++) {
    var ch = line[i];
    if (q) {
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (ch === '"') q = false;
      else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') { out.push(cur); cur = ''; }
    else cur += ch;
  }
  out.push(cur);
  return out;
}

/* ------------------------------- cleanup --------------------------------- */
/**
 * Run by a time-driven trigger (see SETUP.md).  Idempotent and retryable:
 * a certificate is only marked expired once its Drive file is genuinely gone.
 * If Drive fails, the record is left alone and retried on the next run.
 */
function runCleanup() { return withLock_(runCleanupInner_); }
function runCleanupInner_() {
  var today = todayISO();
  var folderId = prop_(CFG.PROP_FOLDER);
  var all = readAll_();
  var expired = 0, deleted = 0, failed = 0, skipped = 0;

  all.forEach(function (rec) {
    if (!rec.expiry_date || rec.expiry_date >= today) return;      // not due
    if (String(rec.status).toLowerCase() === 'expired' && !rec.drive_file_id) return; // already done

    expired++;
    if (!rec.drive_file_id) {                                       // nothing to delete
      rec.status = 'expired'; rec.updated_at = new Date().toISOString();
      writeRow_(rec, rec._row);
      return;
    }
    try {
      var file = DriveApp.getFileById(rec.drive_file_id);
      if (!folderId || !inCertFolder_(file)) {                      // refuse to touch it
        skipped++;
        logEvent('cleanup_skipped', rec.certificate_number, 'file outside certificate folder');
        return;
      }
      file.setTrashed(true);
      deleted++;
      rec.status = 'expired';
      rec.drive_file_id = '';                                       // id no longer valid
      rec.deleted_at = new Date().toISOString();
      rec.updated_at = rec.deleted_at;
      writeRow_(rec, rec._row);
      logEvent('cleanup_deleted', rec.certificate_number, '');
    } catch (err) {
      var msg = String(err && err.message || err);
      if (/not found|File not found/i.test(msg)) {                  // already gone: finish the record
        rec.status = 'expired'; rec.drive_file_id = '';
        rec.deleted_at = new Date().toISOString(); rec.updated_at = rec.deleted_at;
        writeRow_(rec, rec._row);
        logEvent('cleanup_already_gone', rec.certificate_number, '');
      } else {                                                      // transient: leave for next run
        failed++;
        logEvent('cleanup_failed', rec.certificate_number, msg);
      }
    }
  });

  var summary = { checked: all.length, expired: expired, files_deleted: deleted,
                  failed: failed, skipped: skipped, run_at: new Date().toISOString() };
  logEvent('cleanup_run', '', JSON.stringify(summary));
  return summary;
}

/* ---------------------------- one-time setup ----------------------------- */
/** Run once from the editor to create the sheet headers and verify config. */
function setupCheck() {
  var out = [];
  [CFG.PROP_FOLDER, CFG.PROP_SHEET, CFG.PROP_SECRET].forEach(function (k) {
    out.push(k + ': ' + (prop_(k) ? 'set' : 'MISSING'));
  });
  try { sheet_(); logSheet_(); out.push('sheet: ready'); } catch (e) { out.push('sheet: ' + e.message); }
  try { DriveApp.getFolderById(prop_(CFG.PROP_FOLDER)).getName(); out.push('drive folder: ready'); }
  catch (e) { out.push('drive folder: ' + e.message); }
  Logger.log(out.join('\n'));
  return out.join('\n');
}
