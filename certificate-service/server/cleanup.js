'use strict';
/**
 * Six-month expiry cleanup.
 *
 * Run by cron (see CERTIFICATE_DEPLOYMENT.md), not by a timer inside the web
 * process, so it keeps working across restarts and cannot be lost if the
 * service is reloaded.
 *
 * Safe, idempotent and retryable:
 *   - only touches files inside the configured certificate folder
 *   - a record is marked deleted ONLY once Drive confirms the file is gone
 *   - a Drive outage leaves the record untouched, to be retried next run
 *   - running it twice does nothing the second time
 *   - the database record is kept for audit; only the PDF is removed
 */
const db = require('./db');
const drive = require('./drive');
const C = require('./certificates');

const FOLDER_ID = (process.env.GOOGLE_DRIVE_FOLDER_ID || '').trim();

async function run() {
  const today = C.todayISO();
  const store = db.readAll();
  const due = store.certificates.filter(
    (r) => r.expiry_date && r.expiry_date < today &&
           !(String(r.status).toLowerCase() === 'expired' && !r.drive_file_id));

  const summary = {
    run_at: new Date().toISOString(),
    checked: store.certificates.length,
    due: due.length,
    files_deleted: 0,
    already_gone: 0,
    failed: 0,
    skipped_outside_folder: 0
  };

  for (const rec of due) {
    // No file to remove: just close the record out.
    if (!rec.drive_file_id) {
      await mark(rec.id, { status: 'expired' });
      continue;
    }
    if (!FOLDER_ID) {
      summary.failed++;
      db.log('cleanup_failed', rec.certificate_number, 'GOOGLE_DRIVE_FOLDER_ID is not set');
      continue;
    }
    try {
      const outcome = await drive.trashFile(rec.drive_file_id, FOLDER_ID);
      if (outcome === 'outside_folder') {
        summary.skipped_outside_folder++;
        db.log('cleanup_skipped', rec.certificate_number, 'file is not in the certificate folder');
        continue;                                  // never touch someone else's file
      }
      if (outcome === 'deleted') summary.files_deleted++;
      else summary.already_gone++;
      await mark(rec.id, {
        status: 'expired',
        drive_file_id: '',                         // the id is no longer meaningful
        deleted_at: new Date().toISOString()
      });
      db.log(outcome === 'deleted' ? 'cleanup_deleted' : 'cleanup_already_gone', rec.certificate_number, '');
    } catch (e) {
      // Transient Drive failure: leave the record exactly as it was and retry
      // on the next run. Marking it deleted here would be a lie.
      summary.failed++;
      db.log('cleanup_failed', rec.certificate_number, e.message);
    }
  }

  db.log('cleanup_run', '', JSON.stringify(summary));
  return summary;
}

function mark(id, patch) {
  return db.transaction((store) => {
    const i = store.certificates.findIndex((r) => String(r.id) === String(id));
    if (i === -1) return null;
    Object.assign(store.certificates[i], patch, { updated_at: new Date().toISOString() });
    return store.certificates[i];
  });
}

if (require.main === module) {
  run()
    .then((s) => { console.log(JSON.stringify(s, null, 1)); process.exit(0); })
    .catch((e) => { console.error('cleanup failed:', e.message); process.exit(1); });
}

module.exports = { run };
