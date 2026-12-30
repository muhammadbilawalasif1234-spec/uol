#!/usr/bin/env bash
# ---------------------------------------------------------------------------
# Builds /etc/uolcc-certificates.env from the Google service-account key.
#
# Run this ON THE SERVER, as root, with the key file you were sent privately.
# The key is read once, encoded, and written only into the protected env file.
# It is never copied into the website directory or the git repository.
#
#   sudo bash make-env.sh /path/to/uolcc-certificate-system-XXXX.json
# ---------------------------------------------------------------------------
set -euo pipefail

KEYFILE="${1:-}"
ENVFILE=/etc/uolcc-certificates.env
FOLDER_ID=1ygyxGpLoHla8WiZjhLGXfJVZ6yOLLMLC
DATA_DIR=/var/lib/uolcc-certificates

if [[ -z "$KEYFILE" || ! -f "$KEYFILE" ]]; then
  echo "usage: sudo bash make-env.sh /path/to/service-account.json" >&2
  exit 1
fi
if [[ $EUID -ne 0 ]]; then echo "run with sudo" >&2; exit 1; fi

# Sanity-check the file before trusting it.
if ! grep -q '"type"[[:space:]]*:[[:space:]]*"service_account"' "$KEYFILE"; then
  echo "That does not look like a service-account key file." >&2; exit 1
fi

if [[ -f "$ENVFILE" ]]; then
  cp -a "$ENVFILE" "$ENVFILE.bak.$(date +%s)"
  echo "existing env file backed up"
fi

KEY_B64=$(base64 -w0 "$KEYFILE")
ADMIN_SECRET=$(openssl rand -base64 32)

umask 077
cat > "$ENVFILE" <<EOF
# UOLCC certificate service - generated $(date -u +%Y-%m-%dT%H:%M:%SZ)
# Contains a private key. Keep mode 600, owned by root. Never copy into
# /var/www or into the git repository.
GOOGLE_DRIVE_FOLDER_ID=$FOLDER_ID
GOOGLE_SERVICE_ACCOUNT_JSON=$KEY_B64
CERT_ADMIN_SECRET=$ADMIN_SECRET
CERT_DATA_DIR=$DATA_DIR
CERT_PORT=8787
CERT_HOST=127.0.0.1
EOF
chown root:root "$ENVFILE"
chmod 600 "$ENVFILE"

mkdir -p "$DATA_DIR"
chown www-data:www-data "$DATA_DIR"
chmod 700 "$DATA_DIR"

echo
echo "Wrote $ENVFILE (mode 600, root only)"
echo "Created $DATA_DIR (owned by www-data)"
echo
echo "-------------------------------------------------------------"
echo "STAFF PAGE PASSWORD - send this to Ali securely, then clear"
echo "your terminal history:"
echo
echo "    $ADMIN_SECRET"
echo
echo "-------------------------------------------------------------"
echo "Now securely delete the key file you were sent:"
echo "    shred -u \"$KEYFILE\"    # or: rm -P on macOS"
echo
echo "Next: node check-drive.js  (see CERTIFICATE_DEPLOYMENT.md step 5)"
