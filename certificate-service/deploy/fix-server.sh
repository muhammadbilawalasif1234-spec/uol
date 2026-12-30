#!/usr/bin/env bash
# ---------------------------------------------------------------------------
# One-shot fix for the certificate service. Run ON THE SERVER as root, after
# the latest repo has been pulled into /var/www/uolcc.edu.pk:
#
#   sudo bash /var/www/uolcc.edu.pk/certificate-service/deploy/fix-server.sh [NEW-KEY.json]
#
#   1. deletes any Google key file sitting in the web root
#   2. routes /api/certificates in the RIGHT nginx server block (and removes it
#      from sitting.uolcc.edu.pk), blocks key-like files; rolls back on error
#   3. NEW-KEY.json given -> rebuilds /etc/uolcc-certificates.env from it
#      otherwise           -> fixes the folder ID + rotates the staff password
#   4. installs/restarts the systemd service + nightly cleanup timer
#   5. checks /api/certificates/health locally and publicly
# Safe to run more than once.
# ---------------------------------------------------------------------------
set -euo pipefail
[[ $EUID -eq 0 ]] || { echo "run with sudo" >&2; exit 1; }

WEB=/var/www/uolcc.edu.pk
DEPLOY=$WEB/certificate-service/deploy
ENVFILE=/etc/uolcc-certificates.env
FOLDER_ID=1ygyxGpLoHla8WiZjhLGXfJVZ6yOLLMLC   # lowercase L in "GpLoHla8"
NEWKEY="${1:-}"

echo "== 1. Remove leaked key files from the web root"
found=0
while IFS= read -r -d '' f; do
  if grep -q '"private_key"' "$f" 2>/dev/null; then
    shred -u "$f" 2>/dev/null || rm -f "$f"; echo "   removed $f"; found=1
  fi
done < <(find "$WEB" -path "$WEB/.git" -prune -o -type f -name '*.json' -size -10k -print0)
[[ $found -eq 1 ]] || echo "   none found"

echo "== 2. nginx"
python3 "$DEPLOY/fix-nginx.py"

echo "== 3. Secrets ($ENVFILE)"
if [[ -n "$NEWKEY" ]]; then
  bash "$DEPLOY/make-env.sh" "$NEWKEY"          # prints the new staff password
elif [[ -f "$ENVFILE" ]]; then
  cp -a "$ENVFILE" "$ENVFILE.bak.$(date +%s)"
  NEWPW=$(openssl rand -base64 24 | tr -d '/+=' | cut -c1-24)
  sed -i -E "s|^GOOGLE_DRIVE_FOLDER_ID=.*|GOOGLE_DRIVE_FOLDER_ID=$FOLDER_ID|; s|^CERT_ADMIN_SECRET=.*|CERT_ADMIN_SECRET=$NEWPW|" "$ENVFILE"
  grep -q '^CERT_ADMIN_SECRET=' "$ENVFILE" || echo "CERT_ADMIN_SECRET=$NEWPW" >> "$ENVFILE"
  chown root:root "$ENVFILE"; chmod 600 "$ENVFILE"
  echo "   folder ID checked, staff password rotated."
  echo "   NEW STAFF PAGE PASSWORD (send to Ali privately, then clear history):"
  echo "       $NEWPW"
else
  echo "   $ENVFILE missing — rerun with the key file: fix-server.sh /path/to/key.json" >&2
  exit 1
fi

echo "== 4. systemd"
command -v node >/dev/null || { echo "   node is not installed (apt install nodejs)" >&2; exit 1; }
cp "$DEPLOY"/uolcc-certificates{.service,-cleanup.service,-cleanup.timer} /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now uolcc-certificates-cleanup.timer >/dev/null
systemctl enable uolcc-certificates >/dev/null
systemctl restart uolcc-certificates
sleep 2

echo "== 5. Health"
curl -fsS http://127.0.0.1:8787/api/certificates/health && echo "   <- local OK" \
  || { echo "   local FAILED:"; journalctl -u uolcc-certificates -n 20 --no-pager; exit 1; }
curl -fsS https://uolcc.edu.pk/api/certificates/health && echo "   <- public OK" \
  || { echo "   public route FAILED (local works, so it's nginx)"; exit 1; }
echo
echo "All done."
