'use strict';
/**
 * Connectivity self-test. Run this on the server after configuring the
 * environment - it proves the credential works and the folder is reachable
 * before any student ever uses the page.
 *
 *   node check-drive.js
 */
const drive = require('./drive');
const FOLDER_ID = (process.env.GOOGLE_DRIVE_FOLDER_ID || '').trim();

(async () => {
  const problems = [];
  if (!FOLDER_ID) problems.push('GOOGLE_DRIVE_FOLDER_ID is not set');
  if (!process.env.GOOGLE_SERVICE_ACCOUNT_JSON && !process.env.GOOGLE_SERVICE_ACCOUNT_FILE) {
    problems.push('Neither GOOGLE_SERVICE_ACCOUNT_JSON nor GOOGLE_SERVICE_ACCOUNT_FILE is set');
  }
  if (problems.length) { problems.forEach((p) => console.error('FAIL  ' + p)); process.exit(1); }

  try {
    const creds = drive.loadCredentials();
    console.log('ok    credentials parsed  (service account: ' + creds.client_email + ')');
  } catch (e) { console.error('FAIL  ' + e.message); process.exit(1); }

  try {
    await drive.getAccessToken();
    console.log('ok    Google accepted the credential');
  } catch (e) {
    console.error('FAIL  could not get an access token: ' + e.message);
    console.error('      check the system clock, and that the Drive API is enabled');
    process.exit(1);
  }

  try {
    const info = await drive.checkAccess(FOLDER_ID);
    console.log('ok    folder reachable: "' + info.folder_name + '"');
    console.log('ok    files visible in the folder: ' + info.sample_file_count);
    console.log('\nGoogle Drive is correctly configured.');
  } catch (e) {
    console.error('FAIL  ' + e.message);
    console.error('      share the folder with the service account as Editor');
    process.exit(1);
  }
})();
