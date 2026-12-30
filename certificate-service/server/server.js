'use strict';
/**
 * LSAF / UOLCC certificate service.
 *
 * Speaks exactly the JSON protocol the website already uses, so no frontend
 * change is needed - only the endpoint URL in the CMS.
 *
 *   POST /api/certificates          { action: 'verify' | 'admin_*' , ... }
 *   GET  /api/certificates/file?token=...&mode=download
 *   GET  /api/certificates/health
 *
 * Listens on 127.0.0.1 only; nginx proxies to it. It never serves the website.
 */
const http = require('http');
const crypto = require('crypto');
const db = require('./db');
const drive = require('./drive');
const C = require('./certificates');

const PORT = parseInt(process.env.CERT_PORT || '8787', 10);
const HOST = process.env.CERT_HOST || '127.0.0.1';
const FOLDER_ID = (process.env.GOOGLE_DRIVE_FOLDER_ID || '').trim();
const ADMIN_SECRET = process.env.CERT_ADMIN_SECRET || '';
const MAX_BODY = 512 * 1024;               // CSV imports are the largest input

/* ------------------------------- utilities ------------------------------- */

function send(res, status, obj, extraHeaders) {
  const body = JSON.stringify(obj);
  res.writeHead(status, Object.assign({
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer'
  }, extraHeaders || {}));
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY) { reject(new Error('too_large')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); }
      catch (e) { reject(new Error('bad_json')); }
    });
    req.on('error', reject);
  });
}

/** Constant-time comparison so response timing cannot reveal the secret. */
function secretsMatch(a, b) {
  const x = Buffer.from(String(a || ''));
  const y = Buffer.from(String(b || ''));
  if (x.length !== y.length) return false;
  return crypto.timingSafeEqual(x, y);
}

/* ------------------------------ rate limiting ---------------------------- */
/**
 * Behind nginx the real client address arrives in X-Forwarded-For, so unlike
 * the Apps Script version this genuinely limits per visitor.
 */
const hits = new Map();
function clientIp(req) {
  const fwd = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return fwd || req.socket.remoteAddress || 'unknown';
}
function rateLimited(key, limit, windowMs) {
  const now = Date.now();
  const rec = hits.get(key);
  if (!rec || now > rec.reset) { hits.set(key, { n: 1, reset: now + windowMs }); return false; }
  rec.n += 1;
  return rec.n > limit;
}
setInterval(() => {                                    // housekeeping only
  const now = Date.now();
  for (const [k, v] of hits) if (now > v.reset) hits.delete(k);
}, 60000).unref();

/* --------------------------- short-lived tokens -------------------------- */
const tokens = new Map();                              // token -> { cert, expires }
function issueToken(certificateNumber) {
  const t = crypto.randomBytes(24).toString('base64url');
  tokens.set(t, { cert: certificateNumber, expires: Date.now() + 30 * 60 * 1000 });
  return t;
}
function readToken(t) {
  const rec = tokens.get(t);
  if (!rec) return null;
  if (Date.now() > rec.expires) { tokens.delete(t); return null; }
  return rec.cert;
}
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of tokens) if (now > v.expires) tokens.delete(k);
}, 60000).unref();

/* --------------------------------- verify -------------------------------- */

async function handleVerify(body, req) {
  const ip = clientIp(req);
  if (rateLimited('v:' + ip, 20, 5 * 60 * 1000)) {
    db.log('rate_limited', '', 'ip throttled');
    return { ok: false, reason: 'rate_limited' };
  }

  const name = String(body.student_name || '');
  const reg = String(body.registration_number || '');
  if (C.normName(name).length < 3 || !C.validReg(reg)) {
    return { ok: false, reason: 'not_found' };         // identical to a real miss
  }
  if (rateLimited('r:' + C.normReg(reg), 10, 5 * 60 * 1000)) {
    return { ok: false, reason: 'rate_limited' };
  }

  const store = db.readAll();
  const rec = store.certificates.find(
    (r) => C.normReg(r.registration_number) === C.normReg(reg));

  // Registration number identifies the record; the name must then match exactly
  // once normalised. Nothing fuzzy - it must never return someone else's file.
  if (!rec || C.normName(rec.student_name) !== C.normName(name)) {
    db.log('verify_failed', rec ? rec.certificate_number : '', 'name or number did not match');
    return { ok: false, reason: 'not_found' };
  }
  if (String(rec.status).toLowerCase() === 'expired' || C.isExpired(rec)) {
    db.log('verify_expired', rec.certificate_number, '');
    return { ok: false, reason: 'expired' };
  }
  if (String(rec.status).toLowerCase() !== 'active') {
    db.log('verify_inactive', rec.certificate_number, String(rec.status));
    return { ok: false, reason: 'inactive' };
  }
  if (!rec.drive_file_id) {
    db.log('verify_no_file', rec.certificate_number, 'no drive_file_id on record');
    return { ok: false, reason: 'file_missing' };
  }

  let fileMime = '';
  try {
    const meta = await drive.getFile(rec.drive_file_id);
    if (!meta || meta.trashed ||
        !Array.isArray(meta.parents) || meta.parents.indexOf(FOLDER_ID) === -1) {
      db.log('verify_file_missing', rec.certificate_number, 'not present in certificate folder');
      return { ok: false, reason: 'file_missing' };
    }
    fileMime = meta.mimeType || '';
  } catch (e) {
    db.log('drive_error', rec.certificate_number, e.message);
    return { ok: false, reason: 'unavailable' };
  }

  const token = issueToken(rec.certificate_number);
  db.log('verify_ok', rec.certificate_number, '');
  return {
    ok: true,
    certificate: {
      certificate_number: rec.certificate_number,
      student_name: rec.student_name,
      registration_number: rec.registration_number,
      issue_date: rec.issue_date,
      expiry_date: rec.expiry_date,
      days_left: C.daysBetween(C.todayISO(), rec.expiry_date),
      file_type: fileMime,
      previewable: drive.canPreview(fileMime),
      preview_url: '/api/certificates/file?token=' + encodeURIComponent(token),
      download_url: '/api/certificates/file?token=' + encodeURIComponent(token) + '&mode=download'
      /* drive_file_id is deliberately never sent */
    }
  };
}

/* ------------------------------ file serving ----------------------------- */

async function serveFile(req, res, url) {
  const token = url.searchParams.get('token') || '';
  const certNo = readToken(token);
  if (!certNo) { send(res, 403, { ok: false, reason: 'link_expired' }); return; }

  const rec = db.readAll().certificates.find(
    (r) => String(r.certificate_number) === String(certNo));
  if (!rec || String(rec.status).toLowerCase() !== 'active' || C.isExpired(rec)) {
    send(res, 404, { ok: false, reason: 'unavailable' }); return;
  }
  try {
    // one metadata read serves both the folder check and the content type
    const meta = await drive.getFile(rec.drive_file_id);
    if (!meta || meta.trashed ||
        !Array.isArray(meta.parents) || meta.parents.indexOf(FOLDER_ID) === -1) {
      db.log('serve_blocked', certNo, 'file missing or outside the certificate folder');
      send(res, 404, { ok: false, reason: 'unavailable' }); return;
    }
    const buf = await drive.downloadFile(rec.drive_file_id);
    if (!buf) { send(res, 404, { ok: false, reason: 'unavailable' }); return; }

    const download = url.searchParams.get('mode') === 'download';
    const mime = meta.mimeType || 'application/octet-stream';
    const ext = drive.extensionFor(mime, meta.name);
    const safeName = String(certNo).replace(/[^A-Za-z0-9._-]/g, '') + '.' + ext;
    db.log(download ? 'download' : 'preview', certNo, mime);
    res.writeHead(200, {
      'Content-Type': mime,
      'Content-Length': buf.length,
      'Content-Disposition': (download ? 'attachment' : 'inline') + '; filename="' + safeName + '"',
      'Cache-Control': 'no-store, private',
      'X-Content-Type-Options': 'nosniff'
    });
    res.end(buf);
  } catch (e) {
    db.log('serve_failed', certNo, e.message);
    send(res, 502, { ok: false, reason: 'unavailable' });
  }
}

/* --------------------------------- admin --------------------------------- */

let adminFailures = { n: 0, until: 0 };

function adminAllowed(body, req) {
  if (!ADMIN_SECRET) return { ok: false, reason: 'unauthorised' };
  if (Date.now() < adminFailures.until) return { ok: false, reason: 'locked_out' };
  if (!secretsMatch(body.secret, ADMIN_SECRET)) {
    adminFailures.n += 1;
    if (adminFailures.n >= 10) {
      adminFailures = { n: 0, until: Date.now() + 15 * 60 * 1000 };
      db.log('admin_lockout', '', clientIp(req));
    }
    db.log('admin_denied', '', String(body.action || ''));
    return { ok: false, reason: 'unauthorised', delay: true };
  }
  adminFailures.n = 0;
  return { ok: true };
}

function publicView(r) {
  return {
    id: r.id, certificate_number: r.certificate_number, student_name: r.student_name,
    registration_number: r.registration_number, issue_date: r.issue_date,
    expiry_date: r.expiry_date, status: r.status, has_file: !!r.drive_file_id,
    deleted_at: r.deleted_at || ''
  };
}

async function handleAdmin(action, body) {
  switch (action) {
    case 'admin_list': {
      const q = C.normName(body.q || '');
      let rows = db.readAll().certificates.map(publicView);
      if (q) {
        rows = rows.filter((r) =>
          C.normName(r.student_name).includes(q) ||
          C.normName(r.registration_number).includes(q) ||
          C.normName(r.certificate_number).includes(q));
      }
      return { ok: true, certificates: rows };
    }
    case 'admin_get': {
      const rec = db.readAll().certificates.find((r) => String(r.id) === String(body.id));
      return rec ? { ok: true, certificate: rec } : { ok: false, reason: 'not_found' };
    }
    case 'admin_create':
      return db.transaction((store) => {
        const rec = {
          certificate_number: String(body.certificate_number || '').trim(),
          student_name: String(body.student_name || '').replace(/\s+/g, ' ').trim(),
          registration_number: C.normReg(body.registration_number),
          drive_file_id: String(body.drive_file_id || '').trim(),
          issue_date: String(body.issue_date || '').trim(),
          status: 'active'
        };
        const errors = C.validate(rec, store.certificates, null);
        if (errors.length) return { ok: false, reason: 'invalid', errors };
        rec.id = store.next_id++;
        rec.expiry_date = C.expiryFor(rec.issue_date);
        rec.created_at = new Date().toISOString();
        rec.updated_at = rec.created_at;
        rec.deleted_at = '';
        store.certificates.push(rec);
        db.log('created', rec.certificate_number, '');
        return { ok: true, certificate: rec };
      });
    case 'admin_update':
      return db.transaction((store) => {
        const i = store.certificates.findIndex((r) => String(r.id) === String(body.id));
        if (i === -1) return { ok: false, reason: 'not_found' };
        const cur = store.certificates[i];
        const rec = Object.assign({}, cur, {
          certificate_number: String(body.certificate_number != null ? body.certificate_number : cur.certificate_number).trim(),
          student_name: String(body.student_name != null ? body.student_name : cur.student_name).replace(/\s+/g, ' ').trim(),
          registration_number: C.normReg(body.registration_number != null ? body.registration_number : cur.registration_number),
          drive_file_id: String(body.drive_file_id != null ? body.drive_file_id : cur.drive_file_id).trim(),
          issue_date: String(body.issue_date != null ? body.issue_date : cur.issue_date).trim(),
          status: String(body.status != null ? body.status : cur.status).toLowerCase()
        });
        const errors = C.validate(rec, store.certificates, cur.id);
        if (errors.length) return { ok: false, reason: 'invalid', errors };
        if (!['active', 'inactive', 'expired'].includes(rec.status)) rec.status = 'active';
        rec.expiry_date = C.expiryFor(rec.issue_date);
        rec.updated_at = new Date().toISOString();
        store.certificates[i] = rec;
        db.log('updated', rec.certificate_number, rec.status);
        return { ok: true, certificate: rec };
      });
    case 'admin_delete': {
      const target = db.readAll().certificates.find((r) => String(r.id) === String(body.id));
      if (!target) return { ok: false, reason: 'not_found' };
      if (body.also_delete_file && target.drive_file_id) {
        try { await drive.trashFile(target.drive_file_id, FOLDER_ID); }
        catch (e) { db.log('delete_file_failed', target.certificate_number, e.message); }
      }
      return db.transaction((store) => {
        store.certificates = store.certificates.filter((r) => String(r.id) !== String(body.id));
        db.log('deleted', target.certificate_number, body.also_delete_file ? 'with file' : 'record only');
        return { ok: true };
      });
    }
    case 'admin_import':
      return db.transaction((store) => {
        const lines = String(body.csv || '').split(/\r?\n/).filter((l) => l.trim());
        if (lines.length < 2) return { ok: false, reason: 'invalid', errors: ['The CSV appears to be empty'] };
        const head = C.splitCsvLine(lines[0]).map((h) => h.trim().toLowerCase());
        const need = ['certificate_number', 'student_name', 'registration_number', 'drive_file_id', 'issue_date'];
        const missing = need.filter((c) => !head.includes(c));
        if (missing.length) return { ok: false, reason: 'invalid', errors: ['Missing column(s): ' + missing.join(', ')] };

        const staged = [], errors = [], seenReg = new Set(), seenCert = new Set();
        for (let i = 1; i < lines.length; i++) {
          const cells = C.splitCsvLine(lines[i]);
          const rec = {};
          need.forEach((c) => { rec[c] = String(cells[head.indexOf(c)] || '').trim(); });
          rec.student_name = rec.student_name.replace(/\s+/g, ' ');
          rec.registration_number = C.normReg(rec.registration_number);
          rec.status = 'active';
          const rowErrors = C.validate(rec, store.certificates.concat(staged), null);
          if (seenReg.has(rec.registration_number)) rowErrors.push('duplicate registration number inside the CSV');
          if (seenCert.has(C.normName(rec.certificate_number))) rowErrors.push('duplicate certificate number inside the CSV');
          seenReg.add(rec.registration_number);
          seenCert.add(C.normName(rec.certificate_number));
          if (rowErrors.length) errors.push('Row ' + (i + 1) + ': ' + rowErrors.join('; '));
          else staged.push(rec);
        }
        // All or nothing: a bad file never half-imports.
        if (errors.length) return { ok: false, reason: 'invalid', errors, imported: 0 };
        const now = new Date().toISOString();
        staged.forEach((rec) => {
          rec.id = store.next_id++;
          rec.expiry_date = C.expiryFor(rec.issue_date);
          rec.created_at = now; rec.updated_at = now; rec.deleted_at = '';
          store.certificates.push(rec);
        });
        db.log('imported', '', staged.length + ' certificates');
        return { ok: true, imported: staged.length };
      });
    case 'admin_cleanup': {
      const result = await require('./cleanup').run();
      return { ok: true, result };
    }
    case 'admin_drive_check': {
      try {
        const info = await drive.checkAccess(FOLDER_ID);
        return { ok: true, drive: info };
      } catch (e) {
        return { ok: false, reason: 'drive_error', message: e.message };
      }
    }
    default:
      return { ok: false, reason: 'unknown_action' };
  }
}

/* -------------------------------- routing -------------------------------- */

const server = http.createServer(async (req, res) => {
  let url;
  try { url = new URL(req.url, 'http://localhost'); }
  catch (e) { send(res, 400, { ok: false, reason: 'bad_request' }); return; }

  const p = url.pathname.replace(/\/+$/, '') || '/';

  if (req.method === 'GET' && p === '/api/certificates/health') {
    send(res, 200, {
      ok: true,
      folder_configured: !!FOLDER_ID,
      credentials_configured: !!(process.env.GOOGLE_SERVICE_ACCOUNT_JSON || process.env.GOOGLE_SERVICE_ACCOUNT_FILE),
      admin_configured: !!ADMIN_SECRET,
      certificates: db.readAll().certificates.length
    });
    return;
  }
  if (req.method === 'GET' && p === '/api/certificates/file') { await serveFile(req, res, url); return; }

  if (req.method === 'POST' && p === '/api/certificates') {
    let body;
    try { body = await readBody(req); }
    catch (e) { send(res, 400, { ok: false, reason: e.message === 'too_large' ? 'too_large' : 'bad_request' }); return; }

    const action = String(body.action || '');
    try {
      if (action === 'verify') { send(res, 200, await handleVerify(body, req)); return; }
      if (action.startsWith('admin_')) {
        const gate = adminAllowed(body, req);
        if (!gate.ok) {
          if (gate.delay) await new Promise((r) => setTimeout(r, 400));  // slow a guesser
          send(res, 401, { ok: false, reason: gate.reason });
          return;
        }
        send(res, 200, await handleAdmin(action, body));
        return;
      }
      send(res, 400, { ok: false, reason: 'unknown_action' });
    } catch (e) {
      db.log('error', '', e.message);
      send(res, 500, { ok: false, reason: 'unavailable' });   // never leak internals
    }
    return;
  }

  send(res, 404, { ok: false, reason: 'not_found' });
});

if (require.main === module) {
  if (!FOLDER_ID) console.error('WARNING: GOOGLE_DRIVE_FOLDER_ID is not set');
  if (!ADMIN_SECRET) console.error('WARNING: CERT_ADMIN_SECRET is not set - admin endpoints are disabled');
  server.listen(PORT, HOST, () => {
    console.log(`certificate service listening on http://${HOST}:${PORT}`);
  });
}

module.exports = { server, handleVerify, handleAdmin, issueToken, readToken };
