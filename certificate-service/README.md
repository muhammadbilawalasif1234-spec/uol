# Certificate service

Two implementations are present. **`server/` is the live one.**

| Folder | What it is |
|---|---|
| `server/` | **In use.** Node.js service on the UOLCC server, authenticating to Google Drive with the service account. Deployed per `../CERTIFICATE_DEPLOYMENT.md`. |
| `deploy/` | systemd units, timer and the nginx snippet for `server/`. |
| `alternative-no-server/` | A Google Apps Script version, kept only as a fallback for a future where no server administrator is available. **Not deployed. Ignore it unless the server route is abandoned.** |

Nothing in this folder is served over the web — nginx denies `/certificate-service/`.
