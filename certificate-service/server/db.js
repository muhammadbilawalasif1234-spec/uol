'use strict';
/**
 * Certificate store.
 *
 * A single JSON file written atomically (write to a temp file, then rename).
 * No database server to install, nothing for the administrator to provision,
 * and a rename is atomic on POSIX, so a crash mid-write cannot corrupt the
 * data. All writes are serialised through one promise chain, so two requests
 * can never interleave and lose each other's changes.
 */
const fs = require('fs');
const path = require('path');

const DATA_DIR = process.env.CERT_DATA_DIR || path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'certificates.json');
const LOG_FILE = path.join(DATA_DIR, 'audit.log');

let queue = Promise.resolve();

function ensureDir() {
  fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
}

function readAll() {
  ensureDir();
  if (!fs.existsSync(DB_FILE)) return { next_id: 1, certificates: [] };
  try {
    const parsed = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
    if (!Array.isArray(parsed.certificates)) return { next_id: 1, certificates: [] };
    return parsed;
  } catch (e) {
    // Never silently start from empty: that would look like mass data loss.
    throw new Error('Certificate database is unreadable: ' + e.message);
  }
}

function writeAll(db) {
  ensureDir();
  const tmp = DB_FILE + '.' + process.pid + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db, null, 1), { mode: 0o600 });
  fs.renameSync(tmp, DB_FILE);          // atomic
}

/** Every mutation goes through here, one at a time. */
function transaction(fn) {
  const run = queue.then(() => {
    const db = readAll();
    const result = fn(db);
    writeAll(db);
    return result;
  });
  queue = run.catch(() => {});          // a failure must not stall the queue
  return run;
}

function log(event, certificateNumber, detail) {
  try {
    ensureDir();
    fs.appendFileSync(LOG_FILE,
      JSON.stringify({
        at: new Date().toISOString(),
        event,
        certificate: certificateNumber || '',
        detail: detail || ''
      }) + '\n', { mode: 0o600 });
  } catch (e) { /* logging must never break a request */ }
}

module.exports = { readAll, transaction, log, DATA_DIR, DB_FILE, LOG_FILE };
