'use strict';
/**
 * Google Drive access using a service account.
 *
 * No SDK, no npm install: the JWT is signed with Node's built-in crypto and the
 * Drive REST API is called with the built-in fetch. That keeps deployment to
 * "copy files, set two variables, start the service".
 *
 * The private key is read from the environment at start-up and never written to
 * disk, never logged, and never sent anywhere except Google's token endpoint.
 */
const crypto = require('crypto');

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const SCOPE = 'https://www.googleapis.com/auth/drive';

let cachedToken = null;      // { value, expiresAt }
let creds = null;

function loadCredentials() {
  if (creds) return creds;
  const raw = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  const file = process.env.GOOGLE_SERVICE_ACCOUNT_FILE;
  let text = '';

  if (raw && raw.trim()) {
    text = raw.trim();
    // Allow the whole JSON to be supplied base64-encoded, which avoids newline
    // mangling when the value is pasted into a systemd unit or secret store.
    if (!text.startsWith('{')) {
      try { text = Buffer.from(text, 'base64').toString('utf8'); } catch (_) { /* fall through */ }
    }
  } else if (file && file.trim()) {
    text = require('fs').readFileSync(file.trim(), 'utf8');
  } else {
    throw new Error('No Google credentials: set GOOGLE_SERVICE_ACCOUNT_JSON or GOOGLE_SERVICE_ACCOUNT_FILE');
  }

  let parsed;
  try { parsed = JSON.parse(text); }
  catch (e) { throw new Error('Google credentials are not valid JSON'); }

  if (!parsed.client_email || !parsed.private_key) {
    throw new Error('Google credentials are missing client_email or private_key');
  }
  // Escaped newlines survive most secret stores; real ones are needed to sign.
  parsed.private_key = String(parsed.private_key).replace(/\\n/g, '\n');
  creds = parsed;
  return creds;
}

function b64url(buf) {
  return Buffer.from(buf).toString('base64')
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Exchange a self-signed JWT for an access token, cached until shortly before expiry. */
async function getAccessToken() {
  if (cachedToken && Date.now() < cachedToken.expiresAt - 60000) return cachedToken.value;

  const c = loadCredentials();
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = b64url(JSON.stringify({
    iss: c.client_email, scope: SCOPE, aud: TOKEN_URL, iat: now, exp: now + 3600
  }));
  const signature = b64url(
    crypto.createSign('RSA-SHA256').update(`${header}.${claim}`).sign(c.private_key)
  );
  const assertion = `${header}.${claim}.${signature}`;

  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion
    })
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    // Never echo the assertion or key material into logs.
    throw new Error(`Google token request failed (${res.status}): ${detail.slice(0, 200)}`);
  }
  const json = await res.json();
  cachedToken = { value: json.access_token, expiresAt: Date.now() + (json.expires_in || 3600) * 1000 };
  return cachedToken.value;
}

async function driveFetch(path, opts = {}) {
  const token = await getAccessToken();
  const headers = Object.assign({ Authorization: `Bearer ${token}` }, opts.headers || {});
  return fetch(`https://www.googleapis.com/drive/v3${path}`, Object.assign({}, opts, { headers }));
}

/** Metadata plus the parent list, so the caller can confirm the folder. */
async function getFile(fileId) {
  const res = await driveFetch(
    `/files/${encodeURIComponent(fileId)}?fields=id,name,mimeType,size,parents,trashed&supportsAllDrives=true`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Drive metadata failed (${res.status})`);
  return res.json();
}

/** True only when the file really sits inside the configured certificate folder. */
async function isInFolder(fileId, folderId) {
  if (!folderId) return false;
  const meta = await getFile(fileId);
  if (!meta || meta.trashed) return false;
  return Array.isArray(meta.parents) && meta.parents.indexOf(folderId) !== -1;
}

/** Raw PDF bytes. Only ever called after the folder check has passed. */
async function downloadFile(fileId) {
  const res = await driveFetch(`/files/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Drive download failed (${res.status})`);
  return Buffer.from(await res.arrayBuffer());
}

/**
 * Certificates are not always PDFs - scans are often JPG or PNG. Serving a
 * JPEG labelled application/pdf gives the student a broken file, so the real
 * type and extension travel with the bytes.
 */
const EXT_BY_MIME = {
  'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png',
  'image/webp': 'webp', 'image/gif': 'gif', 'image/heic': 'heic', 'image/tiff': 'tiff'
};
function extensionFor(mimeType, name) {
  const byMime = EXT_BY_MIME[String(mimeType || '').toLowerCase()];
  if (byMime) return byMime;
  const m = String(name || '').match(/\.([A-Za-z0-9]{1,5})$/);
  return m ? m[1].toLowerCase() : 'bin';
}
/** True for types a browser can display inline; anything else is downloaded. */
function canPreview(mimeType) {
  const t = String(mimeType || '').toLowerCase();
  return t === 'application/pdf' || t.startsWith('image/');
}

/**
 * Move a file to the Drive bin. Trashing rather than purging means a mistake is
 * recoverable for 30 days. Returns 'deleted', 'already_gone', or throws so the
 * caller can retry later.
 */
async function trashFile(fileId, folderId) {
  const meta = await getFile(fileId);
  if (!meta || meta.trashed) return 'already_gone';
  if (!Array.isArray(meta.parents) || meta.parents.indexOf(folderId) === -1) {
    return 'outside_folder';                       // refuse: never touch other files
  }
  const res = await driveFetch(`/files/${encodeURIComponent(fileId)}?supportsAllDrives=true`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ trashed: true })
  });
  if (res.status === 404) return 'already_gone';
  if (!res.ok) throw new Error(`Drive trash failed (${res.status})`);
  return 'deleted';
}

/** Used by the connectivity self-test. Confirms auth AND folder access. */
async function checkAccess(folderId) {
  const res = await driveFetch(
    `/files/${encodeURIComponent(folderId)}?fields=id,name,mimeType&supportsAllDrives=true`);
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`Cannot read folder ${folderId} (${res.status}): ${detail.slice(0, 200)}`);
  }
  const folder = await res.json();
  const list = await driveFetch(
    `/files?q=${encodeURIComponent(`'${folderId}' in parents and trashed=false`)}` +
    `&fields=files(id,name)&pageSize=5&supportsAllDrives=true&includeItemsFromAllDrives=true`);
  const files = list.ok ? (await list.json()).files || [] : [];
  return { folder_name: folder.name, sample_file_count: files.length };
}

module.exports = { getAccessToken, getFile, isInFolder, downloadFile, trashFile, checkAccess, loadCredentials, extensionFor, canPreview };
