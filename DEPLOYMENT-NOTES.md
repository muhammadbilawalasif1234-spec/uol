# Deployment notes

## Why a published change sometimes did not appear

The server was returning cached HTML. A request for `professional.html` came back
with an **old copy of the page** (outdated menu, insecure `http://` login links),
while `professional.html?cachebust=1` returned the current one. Pages and CMS data
were being cached indefinitely because nothing set a `Cache-Control` header.

`.htaccess` in the site root now fixes this on Apache:

* `.html` and `.json` -> `no-cache, must-revalidate` (always fresh)
* `.css` / `.js` -> cached for a year (safe: every reference carries `?v=`)
* images / PDFs -> one week, revalidated

It also adds `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options` and
`Permissions-Policy`, enables gzip, points 404s at `404.html`, and blocks
`.git`, `.bak`, `.log` and `.md` files from being served.

## If the server runs Nginx, `.htaccess` is ignored

Add this to the server block instead:

```nginx
location ~* \.(html|json)$ {
    add_header Cache-Control "no-cache, must-revalidate, max-age=0";
}
location ~* \.(css|js|woff2?)$ {
    add_header Cache-Control "public, max-age=31536000";
}
location ~* \.(png|jpe?g|gif|webp|svg|ico|pdf)$ {
    add_header Cache-Control "public, max-age=604800, must-revalidate";
}
add_header X-Content-Type-Options "nosniff" always;
add_header Referrer-Policy "strict-origin-when-cross-origin" always;
add_header X-Frame-Options "SAMEORIGIN" always;

location ~ /\.(git|env) { deny all; }
location ~* \.(bak|log)$ { deny all; }
error_page 404 /404.html;
```

To confirm which one you are on: `apachectl -v` or `nginx -v` on the server.

## Checking a deploy actually landed

```bash
curl -sI https://uolcc.edu.pk/professional.html | grep -i cache-control
```

Expect `no-cache, must-revalidate, max-age=0`. If a page still looks old after
that, it is a browser cache, not the server.

## Data files and the CMS

`data/*.json` is edited by Decap CMS and by Live Edit, both of which commit
straight to `main`. If you are also editing files locally, **pull before you
push** or you will overwrite edits made through the website.

Every key stored in `data/*.json` must be declared in `admin/config.yml`.
Decap drops any field it does not know about when that collection is saved,
which silently deletes live content. 52 undeclared keys were found and
declared; keep that in mind when adding new fields by hand.
