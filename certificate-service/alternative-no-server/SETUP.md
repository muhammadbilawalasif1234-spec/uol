> **Note — this document describes the Apps Script fallback, which is NOT what
> is deployed.** The live system is the Node service in `server/`, set up by the
> server administrator using `../CERTIFICATE_DEPLOYMENT.md`. Keep this only in
> case the server route is ever abandoned.

# Certificate Download & Verification — setup

Everything here is done in a **web browser**. Nothing is installed on your server,
and no command line is needed.

---

## 0. Why it is built this way

Your website is static HTML served by nginx, with content in JSON files and no
backend, no database and no admin login. Files reach the server by `git pull`,
and nobody administers that machine day to day.

A certificate system needs somewhere to run code, store records, hold Google
credentials and run a scheduled job. Since none of that exists on your server and
nobody can install it, the service runs on **Google Apps Script** instead:

* it is deployed from a browser, so you can do it yourself
* it talks to Drive as *your Google account* — no service-account key file to leak
* it has a real scheduler that survives restarts (not a JavaScript timer)
* it costs nothing

Your website is untouched apart from two new pages.

---

## 1. Create the Drive folder

1. Go to <https://drive.google.com>
2. **New → New folder**, name it exactly **`UOLCC Certificates`**
3. Open the folder. The address bar reads:
   `https://drive.google.com/drive/folders/1AbC...XyZ`
4. Copy the part after `/folders/` — that is your **DRIVE_FOLDER_ID**

Keep this folder **private**. Students never open Drive; the service reads files
on their behalf.

---

## 2. Create the database spreadsheet

1. Go to <https://sheets.google.com> → blank spreadsheet
2. Name it **`UOLCC Certificates DB`**
3. From the address bar `https://docs.google.com/spreadsheets/d/1XyZ.../edit`,
   copy the part between `/d/` and `/edit` — that is your **SHEET_ID**

You do not need to add any columns. The service creates them on first run.

---

## 3. Create the service

1. Go to <https://script.google.com> → **New project**
2. Name it **`UOLCC Certificate Service`**
3. Delete the sample code, paste in the whole of **`Code.gs`**, and save

### Add your settings (these are the "environment variables")

**Project Settings** (gear icon) → **Script Properties** → add four:

| Property | Value |
|---|---|
| `DRIVE_FOLDER_ID` | the folder ID from step 1 |
| `SHEET_ID` | the sheet ID from step 2 |
| `ADMIN_SECRET` | a long random password you invent — this unlocks the staff page |
| `ALLOWED_ORIGIN` | `https://uolcc.edu.pk` (recorded for reference; Apps Script cannot read the calling origin, so it is not enforced) |

For `ADMIN_SECRET` use something like `Uolcc-Cert-2026-7Kq9RtWm2Zx4` — at least 20
characters. **Never put this in the website files.** Staff type it once and the
browser remembers it for that session only.

### Check it

Run the `setupCheck` function once (Run ▸ `setupCheck`). Google asks for
permission the first time — this is normal, it is your own script asking to use
your own Drive and Sheets. Approve it. The log should print `set` / `ready` for
every line.

---

## 4. Publish it

1. **Deploy → New deployment → Web app**
2. Description: `v1`
3. **Execute as: Me**
4. **Who has access: Anyone**
5. **Deploy**, then copy the **Web app URL**
   (`https://script.google.com/macros/s/AKfy.../exec`)

*"Anyone" sounds alarming but is correct.* It means anyone may **ask** — the
script still refuses unless the name and registration number match a real record,
and admin actions require your secret.

---

## 5. Connect the website

In your CMS at `/admin/` → **Site Settings**, there is now a **Certificates**
section. Paste the Web app URL into **endpoint** and publish.

That is the only wiring needed. Nothing else on the site changes.

---

## 6. Turn on the scheduled cleanup

In the Apps Script editor: **Triggers** (alarm-clock icon) → **Add trigger**

* Function: **`runCleanup`**
* Event source: **Time-driven**
* Type: **Day timer**
* Time: **2am–3am**
* Failure notifications: **Notify me daily**

**Save.** This runs every night, permanently, whether or not anyone is logged in.

Each night it finds certificates past their expiry date, moves those PDFs to the
Drive bin, marks the record `expired` and records the timestamp. If Drive is
having a bad day, the record is **left alone** and retried the next night — it is
never marked deleted unless the file really went.

---

## 7. Adding certificates

### A few at a time

1. Upload the PDF into the **UOLCC Certificates** Drive folder
2. Right-click it → **Share → Copy link**. The link contains
   `/d/FILE_ID/view` — copy the `FILE_ID`
3. Go to **https://uolcc.edu.pk/certificates-admin.html**, enter your admin key
4. **Add certificate**, fill in the fields, paste the Drive file ID, **Save**

Expiry is filled in for you: six months after the issue date.

### A whole batch

1. Upload all the PDFs to the Drive folder
2. Build a CSV with exactly these columns:

```
certificate_number,student_name,registration_number,drive_file_id,issue_date
UOLCC-CERT-2026-0001,Muhammad Ali,UOLCC-2026-1234,1AbCdEf...,2026-09-03
UOLCC-CERT-2026-0002,Ayesha Khan,UOLCC-2026-1235,1GhIjKl...,2026-09-03
```

3. On the staff page choose **Bulk import CSV**, paste it, **Validate & import**

If any row is wrong, **nothing is imported** and you are told which rows to fix.
No half-finished imports.

---

## 8. Testing it end to end

1. Put any PDF in the Drive folder, copy its file ID
2. Add a certificate: name `Muhammad Ali`, registration `UOLCC-2026-1234`,
   certificate number `UOLCC-CERT-2026-0001`, today's date
3. Open <https://uolcc.edu.pk/certificates.html> and try:

| What you type | What should happen |
|---|---|
| `Muhammad Ali` + `UOLCC-2026-1234` | certificate shown, preview, download works |
| `  muhammad   ali  ` + `uolcc-2026-1234` | exactly the same — spacing and case are ignored |
| `Muhammad Ali` + `UOLCC-2026-9999` | "Certificate not found" |
| `Wrong Name` + `UOLCC-2026-1234` | "Certificate not found" — the name must match too |
| repeat a wrong guess 9 times | "Too many attempts" |

4. Test expiry: edit the certificate, set the issue date to over six months ago,
   save, then search again → **"This certificate has expired"**
5. Test cleanup: with that expired record in place, press **Run cleanup now** on
   the staff page. The PDF moves to the Drive bin and the record turns `expired`.
   Press it again — nothing happens a second time.

---

## 9. What students can and cannot do

* They can look up **their own** certificate with the right name *and* number
* They cannot list certificates — there is no endpoint that returns them
* They cannot see or use Drive file IDs; the file is streamed through the service
* They cannot guess file IDs; links are short-lived tokens tied to one certificate
* A wrong name and a non-existent number give the **same** message, so nobody can
  probe whether a registration number exists

## 10. Security measures in place

* **Admin key**: compared in constant time, and ten wrong guesses lock the
  endpoint for fifteen minutes. Each failure also pauses for 400 ms.
* **Concurrency**: every write takes a script lock, so two staff saving at once
  (or the nightly cleanup overlapping an edit) cannot corrupt or delete the
  wrong row.
* **File access**: links are 30-minute tokens tied to one certificate. Drive IDs
  never reach the browser, and any file outside the certificate folder is
  refused even if a record points at it.
* **Enumeration**: a wrong name and a non-existent registration number produce
  the identical message, and there is no endpoint that lists certificates.

## 11. Honest limitations

* **Rate limiting is per registration number, not per visitor.** Apps Script does
  not tell the script who is calling, so per-IP limits are impossible there. A
  brute-force attack on one student's number is blocked; broad scanning is bounded
  by Google's own quotas. If you later want per-visitor limits, the service would
  need to move to Cloudflare Workers.
* **Quotas.** Free Google accounts allow roughly 20,000 script calls a day —
  far beyond LSAF's needs, but worth knowing.
* **Large PDFs.** Keep certificates under about 5 MB so the preview stays fast.
* **`certificate-service/` is publicly readable** at
  `https://uolcc.edu.pk/certificate-service/`, because your repository is the web
  root and nobody can change the nginx config. It contains no credentials - only
  the code and this guide - so nothing is exposed, but be aware it is visible.
* **The staff page is protected by one shared key**, not per-person logins. Treat
  it like the CMS password. Change it in Script Properties whenever staff leave.
