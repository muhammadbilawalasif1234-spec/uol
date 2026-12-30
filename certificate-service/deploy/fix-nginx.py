#!/usr/bin/env python3
"""Route /api/certificates into the uolcc.edu.pk server block(s) only.

Removes any earlier copy of the proxy block from EVERY server block (e.g. the
one wrongly put into sitting.uolcc.edu.pk), then inserts one marked block into
each server block whose server_name is uolcc.edu.pk / www.uolcc.edu.pk.
Idempotent. Backs up every file it touches; restores them if `nginx -t` fails.

    sudo python3 fix-nginx.py            # apply
    sudo python3 fix-nginx.py --dry-run  # show what would change
"""
import glob, os, re, shutil, subprocess, sys, time

DOMAINS = {"uolcc.edu.pk", "www.uolcc.edu.pk"}
BEGIN, END = "# BEGIN uolcc-certificates", "# END uolcc-certificates"
BLOCK = BEGIN + r"""
    # ^~ so regex locations (e.g. static-file caching) can't hijack API URLs
    location ^~ /api/certificates {
        proxy_pass         http://127.0.0.1:8787;
        proxy_http_version 1.1;
        proxy_set_header   Host              $host;
        proxy_set_header   X-Real-IP         $remote_addr;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
        proxy_read_timeout 60s;
        client_max_body_size 2m;
        proxy_buffering off;
    }
    # service source/data and anything key-like must never be served
    location ^~ /certificate-service/ { deny all; return 404; }
    location ~ /\.(git|env) { deny all; return 404; }
    location ~* (service[-_]account|credentials|client_secret|uolcc-certificate-system-)[^/]*\.json$ { deny all; return 404; }
    location ~* \.(pem|p12|pfx)$ { deny all; return 404; }
    """ + END + "\n"

LEGACY = [r"location\s+(\^~\s+)?/api/certificates\s*\{",
          r"location\s+\^~\s+/certificate-service/\s*\{"]


def code_mask(t):
    """Same-length copy of t with comments and quoted strings blanked."""
    out, i, n = list(t), 0, len(t)
    while i < n:
        c = t[i]
        if c == "#":
            j = t.find("\n", i)
            j = n if j < 0 else j
            out[i:j] = " " * (j - i); i = j
        elif c in "'\"":
            j = i + 1
            while j < n and t[j] != c:
                j += 2 if t[j] == "\\" else 1
            j = min(j + 1, n)
            out[i + 1:j - 1] = " " * max(0, j - i - 2); i = j
        else:
            i += 1
    return "".join(out)


def match_brace(m, open_at):
    depth = 0
    for k in range(open_at, len(m)):
        if m[k] == "{": depth += 1
        elif m[k] == "}":
            depth -= 1
            if depth == 0: return k
    raise ValueError("unbalanced braces")


def strip_ours(t):
    t = re.sub(r"[ \t]*" + re.escape(BEGIN) + r".*?" + re.escape(END) + r"[ \t]*\n?", "", t, flags=re.S)
    for pat in LEGACY:
        while True:
            m = code_mask(t)
            hit = re.search(pat, m)
            if not hit: break
            s = t.rfind("\n", 0, hit.start()) + 1
            s = s if t[s:hit.start()].strip() == "" else hit.start()
            e = match_brace(m, hit.end() - 1) + 1
            if e < len(t) and t[e] == "\n": e += 1
            t = t[:s] + t[e:]
    return t


def server_blocks(t):
    m = code_mask(t)
    for hit in re.finditer(r"(?<![\w$])server\s*\{", m):
        o = hit.end() - 1
        c = match_brace(m, o)
        body, depth, top = m[o + 1:c], 0, []
        for ch in body:                      # keep only depth-0 text of the block
            if ch == "{": depth += 1
            top.append(ch if depth == 0 else " ")
            if ch == "}": depth -= 1
        top = "".join(top)
        names = set()
        for d in re.finditer(r"\bserver_name\s+([^;]+);", top):
            names |= set(d.group(1).split())
        root = re.search(r"\broot\s+([^;]+);", top)
        yield o, c, names, root.group(1).strip() if root else "-"


def files():
    seen = []
    for f in ["/etc/nginx/nginx.conf"] + sorted(glob.glob("/etc/nginx/conf.d/*.conf")) \
            + sorted(glob.glob("/etc/nginx/sites-enabled/*")):
        r = os.path.realpath(f)
        if os.path.isfile(r) and r not in seen: seen.append(r)
    return seen


def transform(t):
    t = strip_ours(t)
    targets = [c for o, c, names, _ in server_blocks(t) if names & DOMAINS]
    for c in sorted(targets, reverse=True):
        line_start = t.rfind("\n", 0, c) + 1
        at = line_start if t[line_start:c].strip() == "" else c
        t = t[:at] + "    " + BLOCK + t[at:]
    return t, len(targets)


def main():
    dry = "--dry-run" in sys.argv
    changed, total = {}, 0
    for f in files():
        old = open(f).read()
        for _, _, names, root in server_blocks(old):
            print(f"  {f}: server_name {' '.join(sorted(names)) or '-'}  root {root}")
        new, n = transform(old)
        total += n
        if new != old: changed[f] = (old, new)
    if total == 0:
        sys.exit("ERROR: no server block with server_name uolcc.edu.pk found — nothing changed.")
    print(f"\n{total} uolcc.edu.pk server block(s) get the API route; {len(changed)} file(s) change.")
    if dry or not changed:
        return
    bak = f"/root/nginx-backup-{int(time.time())}"
    os.makedirs(bak)
    for f, (old, new) in changed.items():
        shutil.copy2(f, os.path.join(bak, f.strip("/").replace("/", "__")))
        open(f, "w").write(new)
    t = subprocess.run(["nginx", "-t"], capture_output=True, text=True)
    if t.returncode != 0:
        for f, (old, _) in changed.items():
            open(f, "w").write(old)
        sys.exit("nginx -t FAILED — all files restored, nothing applied:\n" + t.stderr)
    subprocess.run(["systemctl", "reload", "nginx"], check=True)
    print(f"nginx reloaded. Backups in {bak}")


if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] == "--selftest":
        sample = """server { listen 80; server_name sitting.uolcc.edu.pk; root /var/www/sitting;
  location /api/certificates { proxy_pass http://127.0.0.1:8787; }
  location ^~ /certificate-service/ { deny all; return 404; }
}
server {
  listen 443 ssl; server_name uolcc.edu.pk www.uolcc.edu.pk; # comment with } brace
  root /var/www/uolcc.edu.pk;
  location / { try_files $uri $uri/ =404; }
}
"""
        a, n = transform(sample)
        b, n2 = transform(a)
        assert n == 1 and a == b, "not idempotent"
        sit, main_ = a.split("server {")[1], a.split("server {")[2]
        assert "/api/certificates" not in sit and "certificate-service" not in sit
        assert main_.count("location ^~ /api/certificates") == 1 and BEGIN in main_
        assert "try_files" in main_ and main_.rstrip().endswith("}")
        print("selftest ok")
    else:
        main()
