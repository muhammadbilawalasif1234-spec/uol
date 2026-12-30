# How to update the site without losing CMS edits

## The problem we are solving

Every time we made content updates through the /admin/ CMS (faculty, notices,
events, news, site settings) and then later uploaded a code update from Claude,
the CMS edits would get wiped out, because the new upload overwrote the
`data/*.json` files that the CMS writes to.

## The fix, two clear "lanes"

The site now operates in two clear lanes:

### CODE lane (Claude updates)
Pages, styles, scripts, CMS schema. Everything in these folders:
- `*.html` (all pages)
- `assets/css/*`
- `assets/js/*`
- `admin/config.yml` (CMS schema, fields and collections only)
- `UPGRADING.md`, `README.md`

When Claude ships a zip, it will ONLY contain these files. Extracting
the zip over the site will only touch code, your CMS content stays
exactly as you left it.

### CONTENT lane (CMS / you)
Live content that the CMS writes to. Everything in these folders:
- `data/*.json` (all content)
- `media/**` (all uploaded images)

These files are ONLY edited via /admin/ (or by you on GitHub). Claude
will NOT overwrite them.

## How to apply a Claude update

1. Download the new code zip from Claude.
2. Extract it into your local `uolcc-site` folder. Allow it to overwrite
 the existing HTML/CSS/JS files. (The zip does not contain `data/` or
 `media/`, so those folders stay untouched.)
3. `git add . && git commit -m "Apply Claude update" && git push`
4. Wait one minute for the cron to pull, then hard-refresh.

Your CMS edits in `data/*.json` and uploaded media stay intact, only
the structural code changes.

## One-time exception: NEW content fields

Sometimes a code update introduces a NEW data field (e.g. when Leadership
Messages were first added, `about.json` needed a `leadership_messages`
array). In those cases:

- Claude will tell you in the response what the new field is.
- The CMS will expose the new field automatically (it's defined in `admin/config.yml`).
- You add or edit the content via /admin/, Claude will NOT touch the
 data file even on first introduction (so we never overwrite your work).

If a code update REQUIRES a piece of seed content to look right on first
load (e.g. the 4 default leadership messages), Claude will provide that
content as plain text in the chat, you can paste it into the CMS once,
and from then on it lives in your CMS like all other content.

## Quick reference

| Asking question | Answer |
|-------------------------------------|-----------------------------------------|
| Can Claude edit my code? | Yes, that's what the zip is for |
| Can Claude edit my CMS content? | No, never. CMS owns `data/` and `media/` |
| Does the zip contain my faculty.json? | No. Your faculty.json stays as-is |
| What if I want Claude to also update content? | Just ask. Claude will give you the text to paste into the CMS, or update a data file as a one-off (clearly labelled) |

## Website Pages content seeds (July 2026)
The files `data/page_*.json` were shipped ONCE (July 2026) to seed the "Website Pages"
CMS collection so every entry exists, is prefilled, and is searchable in the admin.
From now on these files are CMS-managed content. **Never include `data/page_*.json`
in future code-only zips** — doing so would overwrite the admin's text edits.
