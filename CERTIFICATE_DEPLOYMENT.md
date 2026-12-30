# Certificate system — server deployment

> **Quick fix (Nov 2026) — run this first.** After pulling the latest repo:
>
> ```bash
> sudo bash /var/www/uolcc.edu.pk/certificate-service/deploy/fix-server.sh /path/to/NEW-key.json
> ```
>
> It removes any key file from the web root, moves the `/api/certificates`
> proxy out of `sitting.uolcc.edu.pk` into the uolcc.edu.pk server block
> (rolls back automatically if `nginx -t` fails), rebuilds the env file,
> restarts the service and checks `/api/certificates/health`. It prints the
> new staff-page password — send it to Ali privately. Leave off the key path
> to keep the current key and only rotate the password.
>
> The old key `…53595088a40a` was exposed in the repo. Use the **new** key Ali
> sends you, then `shred -u` it.

**For the person who manages the server.** Everything is already in the
repository except the Google credential, which must never be committed.

Expect about 20 minutes.

---

## What this adds

The website is static HTML served by nginx from `/var/www/uolcc.edu.pk`, updated
by `git pull`. That does not change.

This adds one small Node.js service, listening on **127.0.0.1:8787** only, which
nginx proxies at **`/api/certificates`**. It verifies students against a
certificate database and streams the PDF from Google Drive. Students never touch
Drive, and Drive file IDs never reach the browser.

* **No npm install.** It uses only Node's standard library — no dependencies to
  audit, break, or keep updated.
* **No database server.** Records live in one JSON file written atomically.
* **Website is untouched** apart from two new pages.

---

## 1. Requirements

```bash
node --version      # needs v18 or newer (for built-in fetch)
```

If Node is missing on Ubuntu:

```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs
```

---

## 2. Pull the code

```bash
cd /var/www/uolcc.edu.pk
git pull
ls certificate-service/server/          # server.js, cleanup.js, drive.js, db.js
```

**No build step. No `npm install`.**

---

## 3. Create the data directory

Records must live outside the web root so they can never be served as a file.

```bash
sudo mkdir -p /var/lib/uolcc-certificates
sudo chown www-data:www-data /var/lib/uolcc-certificates
sudo chmod 700 /var/lib/uolcc-certificates
```

---

## 4. Provide the secrets

### Quickest route — one command

Ali will send you the service-account JSON key **privately** (password manager or
encrypted message, never GitHub or email). Then:

```bash
cd /var/www/uolcc.edu.pk/certificate-service/deploy
sudo bash make-env.sh /path/to/uolcc-certificate-system-XXXX.json
```

That writes `/etc/uolcc-certificates.env` with the key base64-encoded, generates
the staff-page password, creates the data directory with the right ownership,
and prints the password for you to send back to Ali. It then tells you to shred
the key file.

Skip to step 5 once it succeeds. The manual route below is only if you prefer to
do it by hand.

### Manual route

Ali will send you the service-account JSON key **out of band** — by password
manager, encrypted message, or Google Cloud console download. **It must not go
through GitHub.**

Create the secrets file, readable only by root:

```bash
sudo touch /etc/uolcc-certificates.env
sudo chmod 600 /etc/uolcc-certificates.env
sudo nano /etc/uolcc-certificates.env
```

Paste this, filling in the two blanks:

```ini
GOOGLE_DRIVE_FOLDER_ID=1ygyxGpLoHla8WiZjhLGXfJVZ6yOLLMLC
GOOGLE_SERVICE_ACCOUNT_JSON=
CERT_ADMIN_SECRET=
CERT_DATA_DIR=/var/lib/uolcc-certificates
CERT_PORT=8787
CERT_HOST=127.0.0.1
```

**`GOOGLE_SERVICE_ACCOUNT_JSON`** — the whole key file on ONE line. The private
key contains newlines, which break systemd's parser, so encode it first:

```bash
base64 -w0 /path/to/downloaded-key.json
```

Paste that single base64 string as the value. The service detects base64 and
decodes it. (Plain one-line JSON also works if you prefer — the service accepts
both.)

Then **delete the downloaded key file**:

```bash
shred -u /path/to/downloaded-key.json
```

**`CERT_ADMIN_SECRET`** — the password for the staff page. Generate one:

```bash
openssl rand -base64 32
```

Send it to Ali securely. He needs it to add certificates.

---

## 5. Test Google connectivity *before* going live

```bash
cd /var/www/uolcc.edu.pk/certificate-service/server
sudo -u www-data --preserve-env bash -c 'set -a; . /etc/uolcc-certificates.env; set +a; node check-drive.js'
```

Expected:

```
ok    credentials parsed  (service account: uolcc-certificate-server@...)
ok    Google accepted the credential
ok    folder reachable: "UOLCC Certificates"
ok    files visible in the folder: 0
Google Drive is correctly configured.
```

If it fails:

| Message | Cause |
|---|---|
| `credentials are not valid JSON` | base64 got truncated — re-copy the whole string |
| `could not get an access token` | server clock is wrong (`timedatectl`), or Drive API not enabled |
| `Cannot read folder ... (404)` | the folder is not shared with the service account |

**Do not continue until this passes.**

---

## 6. Install the service

```bash
cd /var/www/uolcc.edu.pk/certificate-service/deploy
sudo cp uolcc-certificates.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now uolcc-certificates
sudo systemctl status uolcc-certificates      # should be active (running)
curl -s localhost:8787/api/certificates/health
```

Health should report `"ok":true` with folder, credentials and admin all
`true`.

---

## 7. Connect nginx

Open the existing server block for `uolcc.edu.pk` and paste in the contents of
`certificate-service/deploy/nginx-certificates.conf` — two `location` blocks.
Nothing else changes.

```bash
sudo nginx -t && sudo systemctl reload nginx
curl -s https://uolcc.edu.pk/api/certificates/health
```

The second block (`deny all` on `/certificate-service/`) matters: without it the
service source and data directory would be downloadable over the web.

---

## 8. Schedule the six-month cleanup

```bash
cd /var/www/uolcc.edu.pk/certificate-service/deploy
sudo cp uolcc-certificates-cleanup.service /etc/systemd/system/
sudo cp uolcc-certificates-cleanup.timer   /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now uolcc-certificates-cleanup.timer
systemctl list-timers uolcc-certificates-cleanup.timer
```

Runs nightly at 02:30. `Persistent=true` means a run missed while the server was
off happens at next boot, so an outage cannot leave expired certificates sitting
in Drive.

Prefer cron? This line is equivalent:

```cron
30 2 * * * cd /var/www/uolcc.edu.pk/certificate-service/server && set -a && . /etc/uolcc-certificates.env && set +a && /usr/bin/node cleanup.js >> /var/log/uolcc-cleanup.log 2>&1
```

Test it once by hand:

```bash
sudo systemctl start uolcc-certificates-cleanup
journalctl -u uolcc-certificates-cleanup -n 20
```

---

## 9. Database migration

**None.** The store creates itself on first write. There is no existing data to
migrate and nothing is dropped or altered.

---

## 10. After each future `git pull`

```bash
cd /var/www/uolcc.edu.pk && git pull
sudo systemctl restart uolcc-certificates
```

Static pages need no restart; only the service does.

---

## Troubleshooting

```bash
journalctl -u uolcc-certificates -n 50 --no-pager    # service log
tail -20 /var/lib/uolcc-certificates/audit.log       # who searched, what was served
curl -s localhost:8787/api/certificates/health       # configuration state
```

The audit log records certificate numbers and events, never student names or
credentials.

---

## Key rotation

A service-account key is a password that never expires. Rotate it if it has ever
been sent through chat, email, or any channel not built for secrets — and as
routine hygiene once a year.

In the Google Cloud console: **IAM & Admin → Service Accounts →
`uolcc-certificate-server` → Keys → Add key** (creates a new one), rerun
`make-env.sh` with the new file, `sudo systemctl restart uolcc-certificates`,
then **delete the old key** from the same screen. Nothing else changes — the
folder, the records and the website are untouched.

---

# WHAT THE SERVER ADMINISTRATOR NEEDS FROM ME

Two things, sent securely — **never through GitHub, email or chat**:

1. **The Google service-account JSON key file**
   Project `UOLCC Certificate System`, service account
   `uolcc-certificate-server@uolcc-certificate-system.iam.gserviceaccount.com`

2. **Nothing else.** The folder ID is already in this document and is not secret.

The administrator generates `CERT_ADMIN_SECRET` themselves and sends it back to
me, so the staff-page password never travels with the key.

### The variables the administrator sets on the server

| Variable | Value |
|---|---|
| `GOOGLE_DRIVE_FOLDER_ID` | `1ygyxGpLoHla8WiZjhLGXfJVZ6yOLLMLC` |
| `GOOGLE_SERVICE_ACCOUNT_JSON` | the key file, base64-encoded on one line |
| `CERT_ADMIN_SECRET` | generated with `openssl rand -base64 32` |
| `CERT_DATA_DIR` | `/var/lib/uolcc-certificates` |
| `CERT_PORT` / `CERT_HOST` | `8787` / `127.0.0.1` (leave as they are) |

All five live in `/etc/uolcc-certificates.env`, `chmod 600`, owned by root.
**No source file needs editing.**
