# LSAF, Lahore School of Accountancy & Finance

Cinematic static site for **uolcc.edu.pk**, University of Lahore's specialised school of accountancy and finance.

> Mint + green light theme. Static HTML / CSS / JS, no build step.
> **9 CMS collections** via Sveltia at `/admin/` covering Slider · Faculty · Programs · Professional Programs · Notices · Events · News · About page · Site Settings.

---

## What's CMS-editable (at /admin/)

| Collection | What you edit |
|---|---|
| **Homepage Slider** | Campaign creatives with images |
| **Faculty** | Departments → members with portrait uploads |
| **Programs** | All 9 degrees (covers, copy, meta facts) |
| **Professional Programs** | ACCA, CA Pakistan, CIMA, CIPFA, CFA, CMA, CPA, CIA, ACA, PIPFA, full pathways, MoU partner firms, contact strip |
| **Notice Board** | Timetables, datesheets, Google Forms, results, announcements |
| **Upcoming Events** | Events with day/month/title/link |
| **News Articles** | Articles with cover images |
| **About Page** | Hero copy, mission, vision, values |
| **Site Settings** | Topbar contact (phone/email/address/deadline), footer copy, social URLs, apply CTA |

All commit directly to GitHub via Sveltia. Auto-pull cron on the server picks up changes within 1 minute.

### How the Site Settings collection works

Many elements across the site now carry a `data-site-key` attribute (topbar phone, email, address, deadline notice, apply-CTA deadline, footer description). A small piece of JS fetches `data/site.json` on every page load and replaces the text in these elements with the values from the JSON.

That means editing the phone number once in /admin/ → Site Settings updates it across **all 10 pages** instantly after auto-pull + browser refresh.

### What's still hardcoded (will be CMS-editable next round)

- Page hero copy on Admissions / Exemptions / Contact / News page (the body content not yet)
- Top navigation menu items (these point to actual HTML files, adding/removing a nav item requires creating/deleting a page)
- Long-form static content on About page **other than** mission/vision/values (e.g. campus description sections)
- Footer "Explore" and "For students" link lists

If you want any of these editable too, tell me and I'll wire them up.

---

## New this round

- **`/professional.html` page added**, Built from the old uolcc.edu.pk content. Covers ACCA, CA Pakistan, ACA (Emile Woolf), CFA, CIMA, ICMAP, CIPFA, CIA, CPA, PIPFA, each with full description, exemption notes, highlight bullets, and a link to the official body. Includes a section for the 5 MoU chartered firm training partners (Haroon Asim, Haroon Malik, Arshad Raheem, Zahid Jamil, Ilyas Saeed).
- **Professional appears in nav** across all pages (primary nav, mobile menu, footer).
- **Admin Portal hidden from public-facing UI**, Removed from topbar, mobile menu and the footer "For students" list. The only remaining /admin/ link is the tiny "Content Manager" text in the footer-bottom corner. Bookmark `/admin/` for direct access.
- **Site Settings CMS collection**, phone, email, address, deadline notice, apply CTA, footer text, social URLs, all editable from one place, applied live across every page.
- **About page CMS collection**, hero, mission, vision and the four values.

---

## Stack

HTML5 · CSS3 (~52 KB) · vanilla JS (~32 KB) · GSAP 3.12 · ScrollTrigger · Lenis · three.js r128 · Sveltia CMS.

All animation libraries bundled in `assets/js/lib/`, no CDN at runtime.

---

## Folder layout

```
/
├── admin/
│ ├── index.html Sveltia CMS
│ └── config.yml 9 collections
├── assets/
│ ├── css/main.css
│ ├── img/logo.png
│ └── js/
│ ├── lib/ GSAP, ScrollTrigger, Lenis
│ ├── three.min.js
│ ├── lsaf-3d.js
│ └── main.js
├── data/
│ ├── campaigns.json
│ ├── faculty.json
│ ├── programs.json
│ ├── professional.json NEW
│ ├── notices.json
│ ├── events.json
│ ├── news.json
│ ├── about.json NEW
│ └── site.json NEW (drives live updates via data-site-key)
├── media/
│ ├── campaigns/
│ ├── faculty/
│ ├── programs/
│ ├── professional/ NEW
│ ├── notices/
│ ├── news/
│ └── about/ NEW
├── index.html
├── about.html
├── programs.html
├── professional.html NEW
├── faculty.html
├── admissions.html
├── exemptions.html
├── news.html
├── contact.html
├── 404.html
└── README.md
```

---

## Deploying

The auto-pull cron is already configured on your server. Just push files to GitHub:

```bash
cd /var/www/uolcc.edu.pk
sudo -u www-data git pull
```

…or wait 1 minute and the cron pulls automatically. Hard-refresh the browser (Ctrl-F5) to see new CSS/JS.

---

## To-do before going live

1. **Replace `YOUR_FORM_ID`** in `contact.html` with your real Formspree form ID.
2. **Update the Teacher Login URL** if it's different from `http://sis.uol.edu.pk/sis`.
3. **Real faculty data**, replace placeholder portraits via /admin/ → Faculty.
4. **Real professional exemption tables**, the data file has placeholder text for exemptions; replace with actual exemption tables (e.g. the ICAP/CIMA tables on the old site at /exemptions-in-icap-ca-pak/).

---

© LSAF, Lahore School of Accountancy & Finance, University of Lahore.


## Free bilingual voice chatbot prototype

A browser-only English/Urdu chatbot prototype is included in `chatbot/`. It searches the published JSON data, supports browser speech recognition and speech synthesis where available, and requires no API key. See `chatbot/README.md` for setup, limitations and testing instructions. For production Nginx deployments, configure the equivalent microphone Permissions-Policy header in the active server block.
