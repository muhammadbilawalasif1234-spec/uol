/* LSAF Live Edit Mode  (v2)
   Open any page with #edit at the end of the URL (e.g. uolcc.edu.pk/edc.html#edit).

   What you can do:
   - Click any text to edit it in place (every word on the page is editable).
   - Hover any text -> a small toolbar appears:
       S / M / L  change the text size (Small / Medium / Large)
       Auto       back to the design's default size
       Remove     hide that text from the live site (click again to restore)
   - "+ Add title or paragraph" button in every section opens a panel where
     you choose TITLE or BODY text, pick a size, and type the content.
   - Added blocks can be re-edited, re-sized or deleted the same way.
   - Press Publish to save straight to the live site (via GitHub).

   Works with the same data/page_*.json files as the admin CMS:
     sNN.tNN keys   -> text changes
     extra_blocks   -> blocks you added   [{section,type,text,size}]
     removed_keys   -> texts you removed  ["s01.t07", ...]
     text_styles    -> size overrides     {"s02.t02":"l", ...}                 */
(function () {
  "use strict";
  var OWNER = "alikhawaja44-cpu", REPO = "uolcc-site", BRANCH = "main";
  var TOKEN_KEY = "lsaf_edit_token";
  var SESSION_KEY = "lsaf_edit_on";
  /* Edit-mode password: default is "lsaf-edit-2026".
     To change it: hash the new password with SHA-256 (e.g. an online SHA-256
     tool or `echo -n "newpass" | sha256sum`) and replace PASS_HASH below. */
  var PASS_HASH = "03bb666f28ff6721fe2754114ff331dfe8695aa0121b937072edbcc02ddb43d9";

  var changed = {};      // { fileId: { "sNN.tNN": "new text" } }
  var blocks = {};       // { fileId: [ {section,type,text,size} ] }  new blocks this session
  var removedSet = {};   // { fileId: { "sNN.tNN": true|false } }  true=remove, false=restore
  var sizeSet = {};      // { fileId: { "sNN.tNN": "s"|"m"|"l"|null } }  null = back to default
  var extraDel = {};     // { fileId: { index: true } }        delete existing extra block
  var extraTxt = {};     // { fileId: { index: "new text" } }  edit existing extra block
  var extraSize = {};    // { fileId: { index: "s"|"m"|"l"|null } }
  var roleSet = {};      // { fileId: { "sNN.tNN": "title"|"body"|null } }  make text a title/body
  var extraType = {};    // { fileId: { index: "h3"|"p" } }  convert existing extra block
  var moves = {};        // { fileId: [ {item, target, pos} ] }  drag-and-drop placements
  var cardSet = {};      // { fileId: { "sNN.tNN": "s"|"m"|"l"|null } }  card size (built-in cards)
  var extraCardSz = {};  // { fileId: { index: "s"|"m"|"l"|null } }      card size (added cards)
  var active = false;
  var PID = null, FID = null, MAIN = null;

  function sha256(str) {
    var data = new TextEncoder().encode(str);
    return crypto.subtle.digest("SHA-256", data).then(function (buf) {
      return Array.prototype.map.call(new Uint8Array(buf), function (b) {
        return ("0" + b.toString(16)).slice(-2);
      }).join("");
    });
  }
  function checkPassword() {
    if (sessionStorage.getItem(SESSION_KEY) === "1") return Promise.resolve(true);
    var pw = window.prompt("Enter the edit-mode password:");
    if (!pw) return Promise.resolve(false);
    return sha256(pw).then(function (h) {
      if (h === PASS_HASH) { sessionStorage.setItem(SESSION_KEY, "1"); return true; }
      window.alert("Wrong password.");
      return false;
    });
  }

  // Which data file holds a given key's value.
  //  - Shared keys (hero.*, footer.*, topbar.*, apply_cta.*, theme.*, social.*)
  //    live in site.json, NOT page_<id>.json. Saving them anywhere else loses
  //    the edit silently.
  //  - List-driven content rendered by JavaScript (programs, news, faculty,
  //    faq, downloads, notices, events, campaigns, MoUs, pathways, professional)
  //    lives in its OWN file of the same name: data/<root>.json
  //  - chrome.* lives in page_chrome.json.
  //  - Everything else is a page key: page_<id>.json.
  var SITE_ROOTS = { topbar: 1, hero: 1, theme: 1, apply_cta: 1, footer: 1, why_cards: 1, home_sections: 1, social: 1, brand: 1 };
  var DATA_ROOTS = { programs: 1, news: 1, faculty: 1, faq: 1, downloads: 1, notices: 1, events: 1,
                     campaigns: 1, mou_collaborations: 1, pathways: 1, professional: 1, about: 1,
                     admissions: 1 };
  // Some pages mark up their keys with a short root that differs from the data
  // file that actually feeds them (admissions.html uses "adm.*" but the page is
  // rendered from data/admissions.json). Without this map the edit is written to
  // a file nothing reads, and is silently overwritten on the next page load.
  var ROOT_ALIAS = { adm: "admissions" };
  // A malformed key (a renderer bug, e.g. an undefined variable concatenated into
  // the key) used to be written to an invented file such as page_undefinedcategory.json.
  // The editor reported "Saved" and the change silently vanished. Now it is refused
  // loudly instead, so a bad key can never look like a successful save again.
  function keyIsSane(key) {
    if (!key || typeof key !== "string") return false;
    if (key.indexOf("undefined") !== -1 || key.indexOf("null") !== -1) return false;
    if (key.charAt(0) === "." || key.slice(-1) === "." || key.indexOf("..") !== -1) return false;
    var root = key.split(".")[0];
    if (!root) return false;
    var known = SITE_ROOTS[root] || DATA_ROOTS[root] || ROOT_ALIAS[root] || root === "chrome";
    // page_* files are created per page, so an unknown root is only valid when the
    // page declares it via <main data-page-content="...">
    if (!known) {
      var main = document.querySelector("main[data-page-content]");
      var id = main && main.getAttribute("data-page-content");
      if (root !== id) return false;
    }
    return true;
  }
  function badKey(key, el) {
    console.error("[Live Edit] refusing to save a malformed content key:", key, el);
    if (el && el.style) { el.style.outline = "2px solid #c62828"; el.title = "This text cannot be saved: broken content key (" + key + "). Report it."; }
    var t = document.getElementById("lsaf-badkey-toast");
    if (!t) {
      t = document.createElement("div"); t.id = "lsaf-badkey-toast";
      t.style.cssText = "position:fixed;left:50%;bottom:26px;transform:translateX(-50%);z-index:2147483647;background:#c62828;color:#fff;padding:.7rem 1.1rem;border-radius:8px;font:600 13px/1.4 system-ui,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.35);max-width:min(90vw,520px);";
      document.body.appendChild(t);
    }
    t.textContent = "Not saved: this text has a broken content key (" + key + "). Everything else still saves normally.";
    clearTimeout(badKey._t); badKey._t = setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 7000);
  }
  function fileIdForKey(key) {
    var root = key.split(".")[0];
    if (ROOT_ALIAS[root]) root = ROOT_ALIAS[root];
    if (SITE_ROOTS[root]) return "site";
    if (DATA_ROOTS[root]) return root;
    if (root === "chrome") return "page_chrome";
    return "page_" + root;
  }
  function shortKey(fullKey) { // "edcpage.s01.t07" -> "s01.t07"  |  "hero.eyebrow" -> "hero.eyebrow" (site file keeps root)
    var root = fullKey.split(".")[0];
    if (SITE_ROOTS[root]) return fullKey; // site.json is keyed by full path (hero.eyebrow)
    return fullKey.split(".").slice(1).join(".");
  }

  function css() {
    var s = document.createElement("style");
    s.textContent =
      ".lsaf-edit [data-site-key],.lsaf-edit [data-extra-index]{outline:1.5px dashed rgba(29,133,81,.55);outline-offset:2px;cursor:text;min-height:1em;}" +
      ".lsaf-edit [data-site-key]:hover,.lsaf-edit [data-extra-index]:hover{outline-color:#c9a227;background:rgba(201,162,39,.08);}" +
      ".lsaf-edit [contenteditable=true]{outline:2px solid #1d8551;background:#fff;color:#0a2914;}" +
      ".lsaf-edit [data-site-key],.lsaf-edit [data-extra-part],.lsaf-edit [data-extra-index]{user-select:text !important;-webkit-user-select:text !important;}" +
      /* Decorative overlays (card glows etc.) sit above the text and can swallow
         clicks / caret placement while editing - switch them off in edit mode. */
      /* Content added while editing must be visible at once, not wait for a scroll trigger. */
      ".lsaf-edit .reveal{opacity:1 !important;transform:none !important;}" +
      ".lsaf-placing, .lsaf-placing *{cursor:crosshair !important;}" +
      ".lsaf-placing::after{content:\"Click where the file should go (Esc to cancel)\";position:fixed;top:14px;left:50%;transform:translateX(-50%);background:#0b4b33;color:#fff;padding:.5rem 1rem;border-radius:999px;font:600 13px/1 system-ui,sans-serif;z-index:2147483647;pointer-events:none;}" +
      ".lsaf-edit .why-card::before,.lsaf-edit .prog-tile::before,.lsaf-edit .fac-card::before,.lsaf-edit .ps-card::before,.lsaf-edit .cmp-card::before,.lsaf-edit .notice::before,.lsaf-edit .event::before{display:none !important;}" +
      /* removed texts stay visible (faded, struck) in edit mode so you can restore them */
      ".lsaf-edit .lsaf-removed,.lsaf-edit .lsaf-removed-item{display:revert !important;opacity:.35;text-decoration:line-through;outline-color:#c33 !important;}" +
      ".lsaf-edit-bar{position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:99999;display:flex;gap:10px;align-items:center;background:#0a2914;color:#fff;padding:10px 16px;border-radius:99px;box-shadow:0 12px 40px rgba(0,0,0,.35);font-family:system-ui,sans-serif;font-size:14px;}" +
      ".lsaf-edit-bar button{border:0;border-radius:99px;padding:8px 16px;font-weight:700;cursor:pointer;font-size:13px;}" +
      ".lsaf-edit-bar .pub{background:#c9a227;color:#0a2914;}" +
      ".lsaf-edit-bar .off{background:rgba(255,255,255,.15);color:#fff;}" +
      ".lsaf-edit-bar .ghost{background:transparent;color:#cfe8db;border:1px solid rgba(255,255,255,.25);}" +
      ".lsaf-edit-bar .ghost:hover{background:rgba(255,255,255,.12);color:#fff;}" +
      ".lsaf-edit-bar .cnt{opacity:.85;}" +
      ".lsaf-add-chip{display:inline-flex;align-items:center;border:1.5px dashed #1d8551;background:rgba(29,133,81,.08);color:#1d8551;border-radius:999px;padding:.5rem 1rem;font-weight:700;font-size:.82rem;cursor:pointer;font-family:inherit;}" +
      ".lsaf-add-chip:hover{background:#1d8551;color:#fff;}" +
      ".lsaf-add{display:block;margin:10px auto;border:1.5px dashed #1d8551;background:rgba(29,133,81,.06);color:#1d8551;border-radius:10px;padding:8px 14px;font-weight:700;cursor:pointer;font-size:13px;}" +
      ".lsaf-toast{position:fixed;left:50%;bottom:80px;transform:translateX(-50%);z-index:99999;background:#1d8551;color:#fff;padding:10px 18px;border-radius:10px;font-family:system-ui,sans-serif;font-size:14px;box-shadow:0 8px 30px rgba(0,0,0,.3);}" +
      /* fixed control panel (bottom-left) - controls the hovered/last text; never covers content */
      ".lsaf-chip{position:fixed;left:16px;bottom:16px;z-index:99998;display:none;flex-direction:column;gap:6px;background:#0a2914;border-radius:12px;padding:8px 10px;box-shadow:0 12px 40px rgba(0,0,0,.4);font-family:system-ui,sans-serif;max-width:min(430px,92vw);}" +
      ".lsaf-chip.on{display:flex;}" +
      ".lsaf-chip .tgt{color:#9fd4b7;font-size:11px;font-weight:600;letter-spacing:.02em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%;}" +
      ".lsaf-chip .tgt b{color:#fff;font-weight:700;}" +
      ".lsaf-chip .rowbtns{display:flex;gap:4px;align-items:center;flex-wrap:wrap;}" +
      ".lsaf-hover-mark{outline:2px solid #c9a227 !important;outline-offset:3px !important;}" +
      ".lsaf-chip button{border:0;border-radius:6px;background:rgba(255,255,255,.14);color:#fff;font-size:11px;font-weight:700;padding:4px 7px;cursor:pointer;line-height:1;}" +
      ".lsaf-chip button:hover{background:#c9a227;color:#0a2914;}" +
      ".lsaf-chip button.del{background:rgba(220,60,60,.35);}" +
      ".lsaf-chip button.grab{cursor:grab;background:#c9a227;color:#0a2914;}" +
      ".lsaf-chip button.grab:active{cursor:grabbing;}" +
      ".lsaf-drop-line{position:absolute;z-index:99997;height:3px;background:#c9a227;border-radius:2px;box-shadow:0 0 0 2px rgba(201,162,39,.25);pointer-events:none;display:none;}" +
      ".lsaf-dragging{opacity:.35;outline:2px solid #c9a227 !important;}" +
      ".lsaf-chip button.del:hover{background:#c33;color:#fff;}" +
      /* add-block panel */
      ".lsaf-panel-bg{position:fixed;inset:0;background:rgba(6,24,13,.55);z-index:100000;display:flex;align-items:center;justify-content:center;font-family:system-ui,sans-serif;}" +
      ".lsaf-panel{background:#fff;color:#0a2914;border-radius:16px;box-shadow:0 24px 80px rgba(0,0,0,.4);width:min(440px,92vw);padding:22px;}" +
      ".lsaf-panel h4{margin:0 0 14px;font-size:17px;}" +
      ".lsaf-panel .row{margin-bottom:14px;}" +
      ".lsaf-panel label{display:block;font-size:12px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:#4b5f53;margin-bottom:6px;}" +
      ".lsaf-panel .seg{display:flex;gap:8px;}" +
      ".lsaf-panel .seg button{flex:1;border:1.5px solid #d5e2da;background:#f4f8f5;border-radius:10px;padding:9px 6px;font-weight:700;font-size:13px;cursor:pointer;color:#0a2914;}" +
      ".lsaf-panel .seg button.sel{border-color:#1d8551;background:rgba(29,133,81,.12);color:#1d8551;}" +
      ".lsaf-panel textarea{width:100%;box-sizing:border-box;border:1.5px solid #d5e2da;border-radius:10px;padding:10px;font:inherit;font-size:14px;min-height:84px;resize:vertical;}" +
      ".lsaf-panel .acts{display:flex;gap:10px;justify-content:flex-end;margin-top:6px;}" +
      ".lsaf-panel .acts button{border:0;border-radius:99px;padding:9px 18px;font-weight:700;font-size:13px;cursor:pointer;}" +
      ".lsaf-panel .acts .go{background:#1d8551;color:#fff;}" +
      ".lsaf-panel .acts .no{background:#eef2ef;color:#0a2914;}";
    document.head.appendChild(s);
  }
  function toast(msg, err) {
    var t = document.createElement("div");
    t.className = "lsaf-toast"; t.textContent = msg;
    if (err) t.style.background = "#a33";
    document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, 3500);
  }
  function countChanges() {
    var n = 0;
    [changed, removedSet, sizeSet, roleSet, extraDel, extraTxt, extraSize, extraType, cardSet, extraCardSz].forEach(function (m) {
      Object.keys(m).forEach(function (f) { n += Object.keys(m[f]).length; });
    });
    Object.keys(blocks).forEach(function (f) { n += blocks[f].length; });
    Object.keys(moves).forEach(function (f) { n += moves[f].length; });
    return n;
  }
  function refreshCnt() {
    var el = document.getElementById("lsafCnt");
    if (el) el.textContent = countChanges();
  }
  // Records every change action so "Undo" can reverse the most recent one and
  // "Discard all" can wipe the whole session. Each entry: { undo: function }.
  var history = [];
  function pushHistory(undoFn) { history.push({ undo: undoFn }); }
  function bar() {
    var b = document.createElement("div");
    b.className = "lsaf-edit-bar";
    b.innerHTML = '<span class="cnt">Edit mode &middot; <b id="lsafCnt">0</b> change(s)</span>' +
      '<button class="ghost" id="lsafAttach" title="Insert a PDF or image, placed where you choose">&#128206; Attach file</button>' +
      '<button class="ghost" id="lsafUndo" title="Undo the last change">&#8630; Undo</button>' +
      '<button class="ghost" id="lsafDiscard" title="Discard ALL unpublished changes and reload">Discard</button>' +
      '<button class="pub" id="lsafPub">Publish</button>' +
      '<button class="off" id="lsafOff">Exit</button>';
    document.body.appendChild(b);
    document.getElementById("lsafAttach").onclick = startAttachFlow;
    document.getElementById("lsafOff").onclick = function () {
      if (countChanges() > 0 && !window.confirm("You have unpublished changes. Exit without publishing?")) return;
      sessionStorage.removeItem(SESSION_KEY);
      location.hash = ""; location.reload();
    };
    document.getElementById("lsafUndo").onclick = function () {
      var h = history.pop();
      if (!h) { toast("Nothing to undo."); return; }
      try { h.undo(); } catch (e) {}
      refreshCnt();
      toast("Undid last change.");
    };
    document.getElementById("lsafDiscard").onclick = function () {
      if (countChanges() === 0) { toast("No changes to discard."); return; }
      if (!window.confirm("Discard ALL unpublished changes on this page? The page will reload.")) return;
      // nothing is saved until Publish, so a reload cleanly restores the live state
      location.reload();
    };
    document.getElementById("lsafPub").onclick = publish;
  }

  /* ---------- click-to-edit (keyed texts AND extra blocks) ----------
     Uses elementsFromPoint so editing works even if an invisible layer
     (animation pin-spacer, decorative overlay, etc.) sits on top of the text. */
  function editableFromPoint(x, y) {
    var stack = document.elementsFromPoint ? document.elementsFromPoint(x, y) : [];
    for (var i = 0; i < stack.length; i++) {
      var n = stack[i];
      if (!n.closest) continue;
      if (n.closest(".lsaf-edit-bar") || n.closest(".lsaf-chip") || n.closest(".lsaf-panel-bg") || n.closest(".lsaf-add")) return null;
      if (n.closest(".lsaf-attach")) return null; // attachments are managed, not text-edited
      var c = n.closest("[data-site-key],[data-extra-part],[data-extra-index]");
      if (c && c.classList.contains("lsaf-attach")) return null;
      if (c) return c;
    }
    return null;
  }
  function placeCaret(el, x, y) {
    // Put the text cursor where the user clicked - but ONLY if that position is
    // really inside the element being edited. Decorative overlays (e.g.
    // .why-card::before) can make the browser resolve the point to a parent
    // element; applying that range would move the caret OUT of the editable
    // field and typing would silently do nothing. In that case we fall back to
    // placing the caret at the end of the text.
    var sel = window.getSelection();
    var range = null;
    try {
      if (document.caretRangeFromPoint) {
        range = document.caretRangeFromPoint(x, y);
      } else if (document.caretPositionFromPoint) {
        var pos = document.caretPositionFromPoint(x, y);
        if (pos) {
          range = document.createRange();
          range.setStart(pos.offsetNode, pos.offset);
          range.collapse(true);
        }
      }
    } catch (err) { range = null; }

    if (!range || !el.contains(range.startContainer)) {
      // fall back: caret at the end of this element's text
      range = document.createRange();
      range.selectNodeContents(el);
      range.collapse(false);
    }
    try {
      sel.removeAllRanges();
      sel.addRange(range);
    } catch (err) { /* selection is best-effort */ }
  }
  function startEdit(el, x, y) {
    if (el.getAttribute("contenteditable") === "true") return;
    el.setAttribute("contenteditable", "true");
    el.focus();
    if (x !== undefined) placeCaret(el, x, y); else placeCaret(el);
    chipTarget = el;
    if (chip) positionChip(el);
    var orig = el.textContent;
    function done() {
      el.removeAttribute("contenteditable");
      el.removeEventListener("blur", done);
      var now = el.textContent;
      if (now !== orig) {
        if (el.hasAttribute("data-site-key")) {
          var key = el.getAttribute("data-site-key");
          if (!keyIsSane(key)) { badKey(key, el); return; }
          var fid = fileIdForKey(key);
          var sk = shortKey(key);
          var prev = changed[fid] && changed[fid][sk] !== undefined ? changed[fid][sk] : undefined;
          changed[fid] = changed[fid] || {};
          var cleaned = now.replace(/\s+/g, " ").trim();
          changed[fid][sk] = cleaned;
          // the same wording often appears on other pages too (menu labels, phone
          // numbers, headings). Record it so publish updates every copy, not just this one.
          var was = orig.replace(/\s+/g, " ").trim();
          if (was && was.length > 2 && was !== cleaned) {
            globalRepl = globalRepl.filter(function (r) { return r.from !== was; });
            globalRepl.push({ from: was, to: cleaned });
          }
          pushHistory(function () {
            el.textContent = orig;
            if (prev === undefined) { delete changed[fid][sk]; }
            else { changed[fid][sk] = prev; }
          });
        } else { // an extra block (or a part of one: card field / table cell)
          var container = el.hasAttribute("data-extra-index") ? el : el.closest("[data-extra-index]");
          if (container) {
            recordExtraFromDom(container);
            pushHistory(function () { el.textContent = orig; recordExtraFromDom(container); });
          }
        }
        refreshCnt();
      }
    }
    el.addEventListener("blur", done);
    el.addEventListener("keydown", function (ev) {
      if (ev.key === "Enter" && el.tagName !== "P" && el.tagName !== "LI" && el.tagName !== "TD" && el.tagName !== "TH") { ev.preventDefault(); el.blur(); }
      if (ev.key === "Escape") { el.textContent = orig; el.blur(); }
    });
  }
  function enableEditing() {
    document.documentElement.classList.add("lsaf-edit");
    // Primary path: pointerdown at document level, looking through the whole
    // element stack under the cursor. Cannot be blocked by overlays or by
    // other scripts stopping click events.
    document.addEventListener("pointerdown", function (e) {
      if (!active || e.button !== 0) return;
      if (dragEl) return; // a drag is in progress
      var el = editableFromPoint(e.clientX, e.clientY);
      if (!el) return;
      if (el.getAttribute("contenteditable") === "true") return; // already editing: let native selection work
      e.preventDefault(); e.stopPropagation();
      startEdit(el, e.clientX, e.clientY);
    }, true);
    // Fallback path: plain click (older browsers without elementsFromPoint).
    document.body.addEventListener("click", function (e) {
      if (!active) return;
      var el = e.target.closest ? e.target.closest("[data-site-key],[data-extra-part],[data-extra-index]") : null;
      if (!el) return;
      if (el.closest(".lsaf-edit-bar") || el.closest(".lsaf-chip") || el.closest(".lsaf-panel-bg")) return;
      e.preventDefault(); e.stopPropagation();
      startEdit(el);
    }, true);
    bindPhotoSwap();   // click any photo to replace it
  }

  /* ---------- floating toolbar: size + remove/restore/delete ---------- */
  var chip = null, chipTarget = null;
  function buildChip() {
    chip = document.createElement("div");
    chip.className = "lsaf-chip";
    chip.innerHTML =
      '<span class="tgt" id="lsafTgt">Hover any text to select it</span>' +
      '<span class="rowbtns">' +
      '<button data-act="move" class="grab" draggable="true" title="Drag me to move this anywhere on the page">&#10021; Move</button>' +
      '<button data-act="s" title="Small text">S</button>' +
      '<button data-act="m" title="Medium text">M</button>' +
      '<button data-act="l" title="Large text">L</button>' +
      '<button data-act="auto" title="Default size">Auto</button>' +
      '<button data-act="title" title="Turn this text into a title">Title</button>' +
      '<button data-act="body" title="Turn this text into body text">Body</button>' +
      '<button data-act="del" class="del" title="Remove this text">Remove</button>' +
      '<span class="cardrow" style="display:none;align-items:center;gap:4px;">' +
      '<i style="width:1px;height:16px;background:rgba(255,255,255,.25);display:inline-block;"></i>' +
      '<b style="color:#c9a227;font-size:10px;letter-spacing:.05em;">CARD</b>' +
      '<button data-act="cs-s" title="Compact card">S</button>' +
      '<button data-act="cs-m" title="Wide card (2 columns)">Wide</button>' +
      '<button data-act="cs-l" title="Full-width card">Full</button>' +
      '<button data-act="cs-auto" title="Default card size">Auto</button>' +
      '<button data-act="dupe" title="Duplicate this card/block">&#43; Copy</button>' +
      '</span>' +
      '</span>';
    document.body.appendChild(chip);
    chip.addEventListener("click", function (e) {
      var b = e.target.closest("button");
      if (!b || !chipTarget) return;
      e.preventDefault(); e.stopPropagation();
      var act = b.getAttribute("data-act");
      var isBlockish = !chipTarget.hasAttribute("data-site-key") &&
        (chipTarget.tagName === "TABLE" || chipTarget.classList.contains("lsaf-extra-card"));
      if (act.indexOf("cs-") === 0) { applyCardSize(chipTarget, act === "cs-auto" ? null : act.slice(3)); refreshCnt(); positionChip(chipTarget); return; }
      if (act === "dupe") { duplicateBlock(chipTarget); refreshCnt(); return; }
      if (act === "del") toggleRemove(chipTarget);
      else if (act === "title" || act === "body") { if (!isBlockish) chipTarget = applyRole(chipTarget, act); }
      else applySize(chipTarget, act === "auto" ? null : act);
      refreshCnt();
      positionChip(chipTarget);
    });
  }
  function positionChip(el) {
    chip.classList.add("on");
    // highlight + name the selected element in the panel
    document.querySelectorAll(".lsaf-hover-mark").forEach(function (x) { x.classList.remove("lsaf-hover-mark"); });
    el.classList.add("lsaf-hover-mark");
    var name = (el.textContent || "").replace(/\s+/g, " ").trim().slice(0, 34) || "(empty)";
    var kind = el.hasAttribute("data-site-key") ? "Text" : (el.tagName === "TABLE" ? "Table" : (el.classList.contains("lsaf-extra-card") ? "Card" : "Block"));
    var tgt = document.getElementById("lsafTgt");
    tgt.textContent = "";
    tgt.appendChild(document.createTextNode(kind + ": "));
    var bb = document.createElement("b");
    bb.textContent = "\u201C" + name + "\u201D";
    tgt.appendChild(bb);
    // update Remove label
    var del = chip.querySelector('[data-act="del"]');
    var removed = el.classList.contains("lsaf-removed");
    del.textContent = removed ? "Restore" : "Remove";
    // card-size controls only when this text sits inside a card
    var row = chip.querySelector(".cardrow");
    row.style.display = cardOf(el) ? "inline-flex" : "none";
    // Copy (duplicate) only makes sense for blocks you added (extra blocks)
    var dupeBtn = chip.querySelector('[data-act="dupe"]');
    if (dupeBtn) {
      var isExtra = el.hasAttribute("data-extra-index") || (el.closest && el.closest("[data-extra-index]"));
      dupeBtn.style.display = isExtra ? "" : "none";
      if (isExtra && row.style.display === "none") row.style.display = "inline-flex";
    }
  }
  function chipEligible(el) {
    if (el.hasAttribute("data-extra-index")) return true;
    var key = el.getAttribute("data-site-key");
    // structural controls only for this page's own texts (not header/footer)
    return key && PID && key.indexOf(PID + ".") === 0;
  }
  function enableChip() {
    buildChip();
    chip.classList.add("on");
    var lastMove = 0;
    document.addEventListener("pointermove", function (e) {
      if (!active) return;
      var now = Date.now();
      if (now - lastMove < 120) return; // throttle
      lastMove = now;
      if (e.target.closest && e.target.closest(".lsaf-chip")) return;
      var el = editableFromPoint(e.clientX, e.clientY);
      if (!el) return;
      if (el.hasAttribute("data-extra-part")) el = el.closest("[data-extra-index]") || el;
      if (!chipEligible(el)) return;
      if (el.getAttribute("contenteditable") === "true") return;
      if (el === chipTarget) return;
      chipTarget = el;
      positionChip(el);
    }, true);
  }
  function applySize(el, sz) {
    el.classList.remove("lsaf-size-s", "lsaf-size-m", "lsaf-size-l");
    if (sz) el.classList.add("lsaf-size-" + sz);
    if (el.hasAttribute("data-site-key")) {
      var key = el.getAttribute("data-site-key");
      if (!keyIsSane(key)) { badKey(key, el); return; }
      var fid = fileIdForKey(key);
      sizeSet[fid] = sizeSet[fid] || {};
      sizeSet[fid][shortKey(key)] = sz; // null = clear override
    } else {
      var i = el.getAttribute("data-extra-index");
      extraSize[FID] = extraSize[FID] || {};
      extraSize[FID][i] = sz;
    }
  }
  function cardOf(el) {
    var c = el.closest ? el.closest(".why-card, li, .lsaf-extra-card") : null;
    if (!c) return null;
    // only cards inside this page's content
    if (!c.querySelector("[data-site-key],[data-extra-part]") && !c.hasAttribute("data-extra-index")) return null;
    return c;
  }
  function applyCardSize(el, sz) {
    var card = cardOf(el);
    if (!card) return;
    card.classList.remove("lsaf-card-s", "lsaf-card-m", "lsaf-card-l");
    if (sz) card.classList.add("lsaf-card-" + sz);
    var ex = card.hasAttribute("data-extra-index") ? card : card.querySelector("[data-extra-index]");
    if (ex && !ex.hasAttribute("data-site-key")) {
      var i = ex.getAttribute("data-extra-index");
      if (i.indexOf("new-") === 0) {
        var n = parseInt(i.slice(4), 10);
        if (blocks[FID] && blocks[FID][n]) blocks[FID][n].card_size = sz || undefined;
      } else {
        extraCardSz[FID] = extraCardSz[FID] || {};
        extraCardSz[FID][i] = sz;
      }
      return;
    }
    var k = card.querySelector("[data-site-key]");
    if (!k) return;
    cardSet[FID] = cardSet[FID] || {};
    cardSet[FID][shortKey(k.getAttribute("data-site-key"))] = sz;
  }
  function applyRole(el, role) {
    // Clicking the active role again switches back to the default look.
    if (el.hasAttribute("data-site-key")) {
      var has = el.classList.contains("lsaf-as-" + role);
      el.classList.remove("lsaf-as-title", "lsaf-as-body");
      var next = has ? null : role;
      if (next) el.classList.add("lsaf-as-" + next);
      var key = el.getAttribute("data-site-key");
      if (!keyIsSane(key)) { badKey(key, el); return; }
      var fid = fileIdForKey(key);
      roleSet[fid] = roleSet[fid] || {};
      roleSet[fid][shortKey(key)] = next; // null = back to default
      return el;
    }
    // Extra block: really swap the tag (h3 <-> p) so it takes the design's styles.
    var i = el.getAttribute("data-extra-index");
    var wantTag = role === "title" ? "h3" : "p";
    if (el.tagName.toLowerCase() === wantTag) return el;
    var repl = document.createElement(wantTag);
    repl.textContent = el.textContent;
    repl.className = wantTag === "p" ? "lsaf-extra-p" : "lsaf-extra-h";
    ["lsaf-size-s", "lsaf-size-m", "lsaf-size-l", "lsaf-removed"].forEach(function (c) {
      if (el.classList.contains(c)) repl.classList.add(c);
    });
    repl.setAttribute("data-extra-index", i);
    el.replaceWith(repl);
    if (i && i.indexOf("new-") === 0) {
      var n = parseInt(i.slice(4), 10);
      if (blocks[FID] && blocks[FID][n]) blocks[FID][n].type = wantTag;
    } else {
      extraType[FID] = extraType[FID] || {};
      extraType[FID][i] = wantTag;
    }
    return repl;
  }
  function duplicateBlock(el) {
    var src = el.hasAttribute("data-extra-index") ? el : (el.closest && el.closest("[data-extra-index]"));
    if (!src) { toast("Only added blocks can be copied."); return; }
    // read the block's content straight from the DOM (works for new + CMS blocks)
    var copy = { section: currentSectionKey(src) };
    if (src.tagName === "TABLE" || src.querySelector && src.querySelector("table")) {
      var tbl = src.tagName === "TABLE" ? src : src.querySelector("table");
      copy.type = "table";
      copy.text = serializeTable(tbl);
    } else if (src.classList.contains("lsaf-extra-card")) {
      copy.type = "card";
      var num = src.querySelector('[data-extra-part="num"]');
      var title = src.querySelector('[data-extra-part="title"]');
      var text = src.querySelector('[data-extra-part="text"]');
      if (num) copy.num = num.textContent.trim();
      if (title) copy.title = title.textContent.trim();
      if (text) copy.text = text.textContent.trim();
      ["s", "m", "l"].forEach(function (z) { if (src.classList.contains("lsaf-card-" + z)) copy.card_size = z; });
    } else {
      copy.type = src.tagName === "P" ? "p" : (src.tagName.toLowerCase() === "h2" ? "h2" : "h3");
      copy.text = src.textContent.trim();
      ["s", "m", "l"].forEach(function (z) { if (src.classList.contains("lsaf-size-" + z)) copy.size = z; });
    }
    if (!copy.section) { toast("Could not place the copy."); return; }
    blocks[FID] = blocks[FID] || [];
    var newIdx = "new-" + blocks[FID].length;
    var clone;
    if (copy.type === "card") {
      clone = buildCard(copy, newIdx, src.closest(".why-grid, .edc-council"));
    } else if (copy.type === "table") {
      clone = buildTable(copy, newIdx);
    } else {
      var tag = copy.type === "p" ? "p" : copy.type;
      clone = document.createElement(tag);
      clone.textContent = copy.text || "";
      clone.className = (tag === "p" ? "lsaf-extra-p" : "lsaf-extra-h") + " reveal";
      if (copy.size) clone.classList.add("lsaf-size-" + copy.size);
      clone.setAttribute("data-extra-index", newIdx);
    }
    var anchor = src.tagName === "TABLE" ? (src.closest(".lsaf-table-wrap") || src) : src;
    anchor.parentNode.insertBefore(clone, anchor.nextSibling);
    blocks[FID].push(copy);
    pushHistory(function () { if (clone.parentNode) clone.parentNode.removeChild(clone); blocks[FID][blocks[FID].length - 1] = null; });
    toast("Copied. Edit the copy, then Publish.");
  }
  function currentSectionKey(el) {
    var sec = el.closest ? el.closest("section") : null;
    if (sec && PID) return sectionKeyOf(sec, PID);
    return null;
  }
  function toggleRemove(el) {
    if (el.hasAttribute("data-site-key")) {
      var key = el.getAttribute("data-site-key");
      if (!keyIsSane(key)) { badKey(key, el); return; }
      var fid = fileIdForKey(key);
      var nowRemoved = !el.classList.contains("lsaf-removed");
      el.classList.toggle("lsaf-removed", nowRemoved);
      removedSet[fid] = removedSet[fid] || {};
      removedSet[fid][shortKey(key)] = nowRemoved;
    } else {
      // existing extra block from the CMS, or one added this session
      var i = el.getAttribute("data-extra-index");
      if (i !== null && i !== undefined && i !== "") {
        if (i.indexOf("new-") === 0) { // block added this session -> just discard it
          var n = parseInt(i.slice(4), 10);
          if (blocks[FID]) blocks[FID][n] = null;
          el.remove();
        } else {
          var nowDel = !el.classList.contains("lsaf-removed");
          el.classList.toggle("lsaf-removed", nowDel);
          extraDel[FID] = extraDel[FID] || {};
          if (nowDel) extraDel[FID][i] = true; else delete extraDel[FID][i];
        }
      }
    }
  }

  /* ---------- "+ Add" panel: Title vs Body + size ---------- */
  function openAddPanel(sectionKey, sec, beforeEl) {
    var bg = document.createElement("div");
    bg.className = "lsaf-panel-bg";
    bg.innerHTML =
      '<div class="lsaf-panel">' +
      '<h4>Add content to this section</h4>' +
      '<div class="row"><label>What is it?</label>' +
      '<div class="seg" id="lsafType">' +
      '<button data-v="h2">Big Title</button>' +
      '<button data-v="h3" class="sel">Title</button>' +
      '<button data-v="p">Body</button>' +
      '<button data-v="card">Card</button>' +
      '<button data-v="table">Table</button>' +
      '</div></div>' +
      '<div class="row"><label>Size</label>' +
      '<div class="seg" id="lsafSize">' +
      '<button data-v="s">Small</button>' +
      '<button data-v="" class="sel">Normal</button>' +
      '<button data-v="m">Medium</button>' +
      '<button data-v="l">Large</button>' +
      '</div></div>' +
      '<div class="row" id="lsafCardRows" style="display:none">' +
      '<label>Card number</label><textarea id="lsafNum" style="min-height:38px" placeholder="e.g. 04"></textarea>' +
      '<label style="margin-top:10px">Card title</label><textarea id="lsafTitle" style="min-height:38px" placeholder="e.g. Global Networking"></textarea>' +
      '</div>' +
      '<div class="row"><label id="lsafTxtLabel">Text</label>' +
      '<textarea id="lsafTxt" placeholder="Type the title or paragraph here..."></textarea></div>' +
      '<div class="acts"><button class="no" id="lsafNo">Cancel</button><button class="go" id="lsafGo">Add to page</button></div>' +
      "</div>";
    document.body.appendChild(bg);
    function segWire(id) {
      var seg = bg.querySelector(id);
      seg.addEventListener("click", function (e) {
        var b = e.target.closest("button"); if (!b) return;
        seg.querySelectorAll("button").forEach(function (x) { x.classList.remove("sel"); });
        b.classList.add("sel");
      });
    }
    segWire("#lsafType"); segWire("#lsafSize");
    // Card/Table need different inputs
    bg.querySelector("#lsafType").addEventListener("click", function () {
      var v = bg.querySelector("#lsafType .sel").getAttribute("data-v");
      bg.querySelector("#lsafCardRows").style.display = v === "card" ? "" : "none";
      var lbl = bg.querySelector("#lsafTxtLabel"), txt = bg.querySelector("#lsafTxt");
      if (v === "table") {
        lbl.textContent = "Table (one row per line, cells separated by | )";
        txt.placeholder = "Module | Weeks | Fee\nStrategy | 2 | Rs. 30,000\nFinance | 2 | Rs. 30,000";
      } else if (v === "card") {
        lbl.textContent = "Card body text";
        txt.placeholder = "Short description shown inside the card...";
      } else {
        lbl.textContent = "Text";
        txt.placeholder = "Type the title or paragraph here...";
      }
    });
    bg.querySelector("#lsafNo").onclick = function () { bg.remove(); };
    bg.addEventListener("click", function (e) { if (e.target === bg) bg.remove(); });
    bg.querySelector("#lsafGo").onclick = function () {
      var type = bg.querySelector("#lsafType .sel").getAttribute("data-v");
      var size = bg.querySelector("#lsafSize .sel").getAttribute("data-v") || null;
      var text = bg.querySelector("#lsafTxt").value.trim();
      if (!text) { bg.querySelector("#lsafTxt").focus(); return; }
      blocks[FID] = blocks[FID] || [];
      var idx = "new-" + blocks[FID].length;
      var wrap = sec.querySelector(".wrap") || sec;
      var el;
      if (type === "card") {
        var num = bg.querySelector("#lsafNum").value.trim();
        var title = bg.querySelector("#lsafTitle").value.trim();
        var grid = sec.querySelector(".why-grid, .edc-council");
        el = buildCard({ num: num, title: title, text: text, size: size }, idx, grid);
        (grid || wrap).appendChild(el);
        blocks[FID].push({ section: sectionKey, type: "card", num: num, title: title, text: text, size: size || undefined });
      } else if (type === "table") {
        el = buildTable({ text: text, size: size }, idx);
        wrap.insertBefore(el, beforeEl);
        blocks[FID].push({ section: sectionKey, type: "table", text: text, size: size || undefined });
      } else {
        var tag = type === "p" ? "p" : type; // h2 | h3 | p
        el = document.createElement(tag);
        el.textContent = text;
        el.className = (tag === "p" ? "lsaf-extra-p" : "lsaf-extra-h") + " reveal";
        if (size) el.classList.add("lsaf-size-" + size);
        el.setAttribute("data-extra-index", idx);
        wrap.insertBefore(el, beforeEl);
        blocks[FID].push({ section: sectionKey, type: tag, text: text, size: size || undefined });
      }
      refreshCnt();
      bg.remove();
    };
    setTimeout(function () { bg.querySelector("#lsafTxt").focus(); }, 50);
  }

  function buildCard(b, idx, grid) {
    var art;
    if (grid && grid.classList.contains("edc-council")) {
      art = document.createElement("li");
      art.className = "lsaf-extra-card reveal";
      [["strong", "", "title"], ["span", "", "text"]].forEach(function (pt) {
        var c = document.createElement(pt[0]);
        c.textContent = b[pt[2]] || "";
        c.setAttribute("data-extra-part", pt[2]);
        art.appendChild(c);
      });
    } else {
      art = document.createElement("article");
      art.className = "why-card lsaf-extra-card reveal";
      [["div", "why-card__num", "num"], ["h3", "why-card__title", "title"], ["p", "why-card__text", "text"]].forEach(function (pt) {
        var c = document.createElement(pt[0]);
        c.className = pt[1];
        c.textContent = b[pt[2]] || "";
        c.setAttribute("data-extra-part", pt[2]);
        art.appendChild(c);
      });
    }
    if (b.size) art.classList.add("lsaf-size-" + b.size);
    art.setAttribute("data-extra-index", idx);
    return art;
  }
  function buildTable(b, idx) {
    var wrapT = document.createElement("div");
    wrapT.className = "lsaf-table-wrap reveal";
    var tbl = document.createElement("table");
    tbl.className = "lsaf-extra-table";
    if (b.size) tbl.classList.add("lsaf-size-" + b.size);
    tbl.setAttribute("data-extra-index", idx);
    String(b.text).split(/\r?\n/).forEach(function (line, r) {
      if (!line.trim()) return;
      var tr = document.createElement("tr");
      line.split("|").forEach(function (cell) {
        var td = document.createElement(r === 0 ? "th" : "td");
        td.textContent = cell.trim();
        td.setAttribute("data-extra-part", "cell");
        tr.appendChild(td);
      });
      tbl.appendChild(tr);
    });
    wrapT.appendChild(tbl);
    return wrapT;
  }
  function serializeTable(tbl) {
    return Array.prototype.map.call(tbl.querySelectorAll("tr"), function (tr) {
      return Array.prototype.map.call(tr.children, function (c) {
        return c.textContent.replace(/\s+/g, " ").replace(/\|/g, "/").trim();
      }).join(" | ");
    }).join("\n");
  }
  function recordExtraFromDom(container) {
    var i = container.getAttribute("data-extra-index");
    var val;
    if (container.tagName === "TABLE") val = serializeTable(container);
    else if (container.classList.contains("lsaf-extra-card")) {
      val = {
        num: (container.querySelector('[data-extra-part="num"]') || {}).textContent || "",
        title: (container.querySelector('[data-extra-part="title"]') || {}).textContent || "",
        text: (container.querySelector('[data-extra-part="text"]') || {}).textContent || ""
      };
      val.num = val.num.trim(); val.title = val.title.trim(); val.text = val.text.trim();
    } else val = container.textContent.replace(/\s+/g, " ").trim();
    if (i && i.indexOf("new-") === 0) {
      var n = parseInt(i.slice(4), 10);
      if (blocks[FID] && blocks[FID][n]) {
        if (typeof val === "object") { blocks[FID][n].num = val.num; blocks[FID][n].title = val.title; blocks[FID][n].text = val.text; }
        else blocks[FID][n].text = val;
      }
    } else {
      extraTxt[FID] = extraTxt[FID] || {};
      extraTxt[FID][i] = val;
    }
  }
  /* ---------- drag & drop: move anything anywhere ---------- */
  var dragEl = null, dropLine = null, dropTarget = null, dropPos = "after";
  function moveContainerOf(node) {
    var t = node.closest ? node.closest("[data-extra-index],[data-extra-part],[data-site-key]") : null;
    if (!t) return null;
    if (t.hasAttribute("data-extra-part")) t = t.closest("[data-extra-index]") || t;
    if (t.hasAttribute("data-extra-index")) return t.closest(".lsaf-table-wrap") || t;
    return t.closest(".why-card, li") || t;
  }
  /* A card that can hold an attachment inside it: a program-list row or a why-card. */
  function isCardHost(el) {
    if (!el || !el.classList) return false;
    if (el.classList.contains("why-card")) return true;
    return el.tagName === "LI" && !!el.closest(".edc-council");
  }
  function refOf(c) {
    if (!c) return null;
    var ex = c.hasAttribute("data-extra-index") ? c : c.querySelector("[data-extra-index]");
    if (ex && !ex.hasAttribute("data-site-key")) return "extra:" + ex.getAttribute("data-extra-index");
    if (c.hasAttribute("data-site-key")) return "key:" + shortKey(c.getAttribute("data-site-key"));
    var k = c.querySelector("[data-site-key]");
    return k ? "wrap:" + shortKey(k.getAttribute("data-site-key")) : null;
  }
  function enableDrag() {
    dropLine = document.createElement("div");
    dropLine.className = "lsaf-drop-line";
    document.body.appendChild(dropLine);
    document.body.addEventListener("dragstart", function (e) {
      var grip = e.target.closest && e.target.closest('.lsaf-chip [data-act="move"]');
      if (!grip || !chipTarget) return;
      dragEl = moveContainerOf(chipTarget) || chipTarget;
      dragEl.classList.add("lsaf-dragging");
      e.dataTransfer.setData("text/plain", "lsaf-move");
      e.dataTransfer.effectAllowed = "move";
    });
    document.body.addEventListener("dragover", function (e) {
      if (!dragEl) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      var overEl = editableFromPoint(e.clientX, e.clientY) || e.target;
      var over = moveContainerOf(overEl);
      if (!over || over === dragEl || dragEl.contains(over) || over.contains(dragEl)) { dropTarget = null; dropLine.style.display = "none"; return; }
      var r = over.getBoundingClientRect();
      // An attached file (flyer/image) can be dropped INSIDE a program card, so the
      // button sits within the card instead of becoming a separate block beside it.
      var canNest = dragEl.classList.contains("lsaf-attach") && isCardHost(over);
      dropPos = canNest ? "in" : ((e.clientY - r.top) < r.height / 2 ? "before" : "after");
      dropTarget = over;
      dropLine.style.display = "block";
      dropLine.classList.toggle("lsaf-drop-line--in", dropPos === "in");
      dropLine.style.left = (window.scrollX + r.left + (dropPos === "in" ? 14 : 0)) + "px";
      dropLine.style.width = (r.width - (dropPos === "in" ? 28 : 0)) + "px";
      dropLine.style.top = (window.scrollY + (dropPos === "before" ? r.top - 3 : r.bottom - (dropPos === "in" ? 14 : -1))) + "px";
    });
    document.body.addEventListener("drop", function (e) {
      if (!dragEl) return;
      e.preventDefault();
      if (dropTarget) {
        if (dropPos === "in") dropTarget.appendChild(dragEl);
        else dropTarget.parentNode.insertBefore(dragEl, dropPos === "after" ? dropTarget.nextSibling : dropTarget);
        var item = refOf(dragEl), target = refOf(dropTarget);
        if (item && target) {
          moves[FID] = moves[FID] || [];
          // keep only the latest move per item
          moves[FID] = moves[FID].filter(function (m) { return m.item !== item; });
          moves[FID].push({ item: item, target: target, pos: dropPos });
          refreshCnt();
          toast("Moved. Press Publish to save the new position.");
        }
      }
      endDrag();
    });
    document.body.addEventListener("dragend", endDrag);
  }
  function endDrag() {
    if (dragEl) dragEl.classList.remove("lsaf-dragging");
    dragEl = null; dropTarget = null;
    if (dropLine) dropLine.style.display = "none";
  }
  function sectionKeyOf(section, pid) {
    var el = section.querySelector('[data-site-key^="' + pid + '."]');
    if (!el) return null;
    var parts = el.getAttribute("data-site-key").split(".");
    return parts.length >= 3 ? parts[1] : null;
  }
  /* Inline "+ Add" for pill/chip rows. Any container marked
     data-chip-list="<data.path>" gets an add button that appends a new item
     matching the existing pills, then drops into edit mode to type the label. */
  function addChipButtons() {
    document.querySelectorAll("[data-chip-list]").forEach(function (host) {
      if (host.querySelector(".lsaf-add-chip")) return;
      var base = host.getAttribute("data-chip-list");
      if (!base) return;
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "lsaf-add-chip";
      btn.textContent = "+ Add";
      btn.onclick = function () {
        var idx = host.querySelectorAll('[data-site-key^="' + base + '."]').length;
        var sibs = Array.prototype.filter.call(host.children, function (c) { return c !== btn; });
        var proto = sibs[sibs.length - 1];
        var el;
        if (proto) {
          el = proto.cloneNode(true);
          if (el.tagName === "A") { var sp = document.createElement("span"); sp.className = el.className; sp.innerHTML = el.innerHTML; el = sp; }
        } else {
          el = document.createElement("span");
          el.className = "qual-chip";
          el.innerHTML = '<span class="qual-chip__label"></span>';
        }
        el.classList.remove("lsaf-removed");
        var label = el.querySelector("[data-site-key]") || el;
        var key = base + "." + idx + ".label";
        label.setAttribute("data-site-key", key);
        label.textContent = "New item";
        host.insertBefore(el, btn);
        if (!keyIsSane(key)) { badKey(key, label); return; }
        var fid = fileIdForKey(key);
        changed[fid] = changed[fid] || {};
        changed[fid][shortKey(key)] = "New item";
        pushHistory(function () {
          if (el.parentNode) el.parentNode.removeChild(el);
          delete changed[fid][shortKey(key)];
        });
        refreshCnt();
        startEdit(label);
        toast("Added. Type the label, then Publish.");
      };
      host.appendChild(btn);
    });
  }
  function addButtons() {
    if (!MAIN || !PID) return;
    var sections = MAIN.querySelectorAll("section");
    (sections.length ? sections : [MAIN]).forEach(function (sec) {
      var skey = sectionKeyOf(sec, PID);
      if (!skey) return;
      var btn = document.createElement("button");
      btn.className = "lsaf-add";
      btn.textContent = "+ Add title or paragraph here";
      btn.onclick = function () { openAddPanel(skey, sec, btn); };
      var wrap = sec.querySelector(".wrap") || sec;
      wrap.appendChild(btn);
    });
  }

  /* ---------- GitHub publish ---------- */
  function getToken() {
    var t = localStorage.getItem(TOKEN_KEY);
    if (!t) {
      t = window.prompt("Paste your GitHub access token (saved on this device only). Create one at github.com/settings/tokens with 'repo' access to " + OWNER + "/" + REPO + ":");
      if (t) localStorage.setItem(TOKEN_KEY, t.trim());
    }
    return t ? t.trim() : null;
  }
  function ghGet(path, token) {
    // The contents API is CDN-cached and lags behind reality, which can make a
    // publish merge onto a STALE file and silently wipe recent edits. We force a
    // fresh read with a unique query param + no-store, and ask for the raw blob.
    var url = "https://api.github.com/repos/" + OWNER + "/" + REPO + "/contents/" + path +
      "?ref=" + BRANCH + "&_=" + Date.now();
    return fetch(url, {
      cache: "no-store",
      headers: {
        Authorization: "Bearer " + token,
        Accept: "application/vnd.github+json",
        // defeat any intermediary caching of the API response
        "If-None-Match": ""
      }
    }).then(function (r) {
      if (r.status === 404) return null;
      if (!r.ok) return Promise.reject(new Error("GitHub read failed (" + r.status + ")"));
      return r.json();
    });
  }
  function ghPut(path, token, contentObj, sha) {
    var body = {
      message: "Live edit: update " + path,
      branch: BRANCH,
      content: btoa(unescape(encodeURIComponent(JSON.stringify(contentObj, null, 1))))
    };
    if (sha) body.sha = sha;
    return fetch("https://api.github.com/repos/" + OWNER + "/" + REPO + "/contents/" + path, {
      method: "PUT",
      headers: { Authorization: "Bearer " + token, Accept: "application/vnd.github+json", "Content-Type": "application/json" },
      body: JSON.stringify(body)
    }).then(function (r) {
      if (r.status === 409 || r.status === 422) {
        // SHA conflict: the file changed under us. Signal a retry.
        return Promise.reject({ conflict: true });
      }
      if (!r.ok) {
        if (r.status === 401) localStorage.removeItem(TOKEN_KEY);
        return Promise.reject(new Error("GitHub save failed (" + r.status + ")"));
      }
      return r.json();
    });
  }
  function setPath(obj, dotted, val) {
    var parts = dotted.split("."), o = obj;
    for (var i = 0; i < parts.length - 1; i++) {
      if (typeof o[parts[i]] !== "object" || o[parts[i]] === null) o[parts[i]] = {};
      o = o[parts[i]];
    }
    o[parts[parts.length - 1]] = val;
  }
  /* ---------- ATTACH A FILE (PDF or image), placed where you click ----------
     Flow: pick a file -> click where it should go -> it appears immediately as
     a new block -> on Publish the file is uploaded to /media/uploads/ and the
     block's src is saved so it persists. Files are held in memory until then. */
  var pendingUploads = {}; // path -> base64 (queued for this publish)
  var imgSet = {};         // fid -> { "<original src>": "<new /media path>" }  (photo swaps)
  var globalRepl = [];     // [{from,to}] every text edit, replayed across every data file on publish


  /* ---------- REPLACE ANY PHOTO ----------
     In edit mode a click on any <img> opens the file picker and swaps that
     photo. The change is stored in site.json -> image_overrides, keyed by the
     photo's original src, so it applies wherever that photo appears and needs
     no change to the HTML. */
  function bindPhotoSwap() {
    document.body.addEventListener("click", function (e) {
      if (!active) return;
      var img = e.target && e.target.tagName === "IMG" ? e.target : null;
      if (!img) return;
      if (img.closest(".lsaf-edit-bar") || img.closest(".lsaf-chip") || img.closest(".lsaf-panel-bg") || img.closest(".lsaf-attach")) return;
      e.preventDefault(); e.stopPropagation();
      pickReplacement(img);
    }, true);
  }
  function pickReplacement(img) {
    var input = document.createElement("input");
    input.type = "file";
    input.accept = "image/png,image/jpeg,image/gif,image/webp,image/svg+xml";
    input.style.display = "none";
    document.body.appendChild(input);
    input.onchange = function () {
      var file = input.files && input.files[0];
      input.remove();
      if (!file) return;
      if (file.size > 8 * 1024 * 1024) { toast("Image is larger than 8 MB. Please use a smaller one.", true); return; }
      var reader = new FileReader();
      reader.onload = function () {
        var dataUrl = String(reader.result);
        var clean = file.name.replace(/[^\w.\-]+/g, "_");
        var path = "media/uploads/" + Date.now() + "_" + clean;
        pendingUploads[path] = dataUrl.split(",")[1];
        var orig = img.dataset.lsafOrig || img.getAttribute("src");
        img.dataset.lsafOrig = orig;
        img.src = dataUrl;              // instant preview
        img.removeAttribute("srcset");
        imgSet.site = imgSet.site || {};
        imgSet.site[orig] = "/" + path;
        toast("Photo replaced. Click Publish to save it.");
      };
      reader.onerror = function () { toast("Could not read that image.", true); };
      reader.readAsDataURL(file);
    };
    input.click();
  }

  function startAttachFlow() {
    var input = document.createElement("input");
    input.type = "file";
    input.accept = "image/png,image/jpeg,image/gif,image/webp,image/svg+xml,application/pdf";
    input.style.display = "none";
    document.body.appendChild(input);
    input.onchange = function () {
      var file = input.files && input.files[0];
      input.remove();
      if (!file) return;
      if (file.size > 8 * 1024 * 1024) { toast("File is larger than 8 MB. Please use a smaller file.", true); return; }
      var reader = new FileReader();
      reader.onload = function () {
        var dataUrl = reader.result;                 // data:<mime>;base64,....
        var base64 = String(dataUrl).split(",")[1];
        armPlacement(file, base64, dataUrl);
      };
      reader.onerror = function () { toast("Could not read that file.", true); };
      reader.readAsDataURL(file);
    };
    input.click();
  }

  function armPlacement(file, base64, dataUrl) {
    toast("Now click where you want the file to appear.");
    document.documentElement.classList.add("lsaf-placing");
    function onPick(e) {
      var target = e.target;
      if (target.closest(".lsaf-edit-bar") || target.closest(".lsaf-chip") || target.closest(".lsaf-panel-bg")) return;
      e.preventDefault(); e.stopPropagation();
      cleanup();
      insertAttachment(file, base64, dataUrl, target);
    }
    function onKey(e) { if (e.key === "Escape") { cleanup(); toast("Attach cancelled."); } }
    function cleanup() {
      document.documentElement.classList.remove("lsaf-placing");
      document.removeEventListener("click", onPick, true);
      document.removeEventListener("keydown", onKey, true);
    }
    document.addEventListener("click", onPick, true);
    document.addEventListener("keydown", onKey, true);
  }

  function insertAttachment(file, base64, dataUrl, target) {
    // Pick a safe, unique path in the repo for this file.
    var clean = file.name.replace(/[^\w.\-]+/g, "_");
    var path = "media/uploads/" + Date.now() + "_" + clean;
    var publicSrc = "/" + path;
    pendingUploads[path] = base64;

    var isPdf = /pdf$/i.test(file.type) || /\.pdf$/i.test(file.name);
    var wrap = document.createElement("div");
    wrap.className = "lsaf-attach reveal";
    wrap.setAttribute("data-lsaf-file", path);

    if (isPdf) {
      wrap.classList.add('lsaf-attach--pdf');
      wrap.innerHTML =
        '<a class="lsaf-attach__pdf" href="' + dataUrl + '" target="_blank" rel="noopener" data-live-href="' + publicSrc + '">' +
        '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/></svg>' +
        '<span>View Flyer</span></a>';
    } else {
      wrap.classList.add('lsaf-attach--img');
      wrap.innerHTML = '<img class="lsaf-attach__img" src="' + dataUrl + '" data-live-src="' + publicSrc + '" alt="' + file.name + '" loading="lazy">';
    }

    // Insert after the block the user clicked (or into it if it's a container).
    var host = target.closest("section, article, .wrap, li, p, h1, h2, h3, div") || target;
    if (host.parentNode) host.parentNode.insertBefore(wrap, host.nextSibling);
    else host.appendChild(wrap);

    // Record this as an "extra block" so it is saved to the page data on publish.
    var sec = wrap.closest("section");
    var skey = sec ? sectionKeyOf(sec, PID) : null;
    blocks[FID] = blocks[FID] || [];
    var idx = blocks[FID].length;
    blocks[FID].push({ section: skey || "s01", type: "file", file: publicSrc, filetype: isPdf ? "pdf" : "image", label: file.name });
    wrap.setAttribute("data-extra-index", "new-" + idx);

    pushHistory(function () {
      if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
      blocks[FID][idx] = null;
      delete pendingUploads[path];
    });

    if (window.gsap) { try { wrap.classList.add("is-in"); } catch (e) {} }
    refreshCnt();
    toast("File placed. Click Publish to upload and save it.");
  }

  // Upload any queued files to the repo (called at the start of publish()).
  function uploadPendingFiles(token) {
    var paths = Object.keys(pendingUploads);
    if (!paths.length) return Promise.resolve();
    return paths.reduce(function (chain, path) {
      return chain.then(function () {
        return ghGetSha(path, token).then(function (sha) {
          return ghPutRaw(path, token, pendingUploads[path], sha);
        }).then(function () { delete pendingUploads[path]; });
      });
    }, Promise.resolve());
  }
  function ghGetSha(path, token) {
    return ghGet(path, token).then(function (j) { return j && j.sha ? j.sha : null; }).catch(function () { return null; });
  }
  function ghPutRaw(path, token, base64, sha) {
    var body = { message: "Live edit: upload " + path, branch: BRANCH, content: base64 };
    if (sha) body.sha = sha;
    return fetch("https://api.github.com/repos/" + OWNER + "/" + REPO + "/contents/" + path, {
      method: "PUT",
      headers: { Authorization: "Bearer " + token, Accept: "application/vnd.github+json", "Content-Type": "application/json" },
      body: JSON.stringify(body)
    }).then(function (r) {
      if (!r.ok && r.status !== 422) return Promise.reject(new Error("File upload failed (" + r.status + ")"));
      return r.json().catch(function () { return {}; });
    });
  }


  // Fields that hold links or file paths must never be text-replaced.
  var NO_REPLACE = { url:1, to:1, from:1, image:1, src:1, href:1, file_url:1, link_url:1, official_url:1, flyer:1, logo:1, icon:1, slug:1, match:1, endpoint:1, drive_file_id:1, certificate_number:1, registration_number:1 };
  function replaceEverywhere(obj, pairs) {
    var hits = 0;
    (function walk(o) {
      if (!o || typeof o !== "object") return;
      Object.keys(o).forEach(function (k) {
        var v = o[k];
        if (typeof v === "string") {
          if (NO_REPLACE[k]) return;
          for (var i = 0; i < pairs.length; i++) {
            if (v.replace(/\s+/g, " ").trim() === pairs[i].from) { o[k] = pairs[i].to; hits++; break; }
          }
        } else if (v && typeof v === "object") walk(v);
      });
    })(obj);
    return hits;
  }
  function propagateEverywhere(token, skipFids) {
    if (!globalRepl.length) return Promise.resolve(0);
    return ghGet("data", token).then(function (listing) {
      var files = (Array.isArray(listing) ? listing : [])
        .filter(function (f) { return f && /\.json$/.test(f.name); })
        .map(function (f) { return f.name.replace(/\.json$/, ""); })
        .filter(function (fid) { return skipFids.indexOf(fid) === -1; });
      var total = 0, chain = Promise.resolve();
      files.forEach(function (fid) {
        chain = chain.then(function () {
          var path = "data/" + fid + ".json";
          return ghGet(path, token).then(function (res) {
            if (!res || !res.content) return;
            var data;
            try { data = JSON.parse(decodeURIComponent(escape(atob(res.content.replace(/\n/g, ""))))); } catch (e) { return; }
            var n = replaceEverywhere(data, globalRepl);
            if (!n) return;
            total += n;
            return ghPut(path, token, data, res.sha);
          }).catch(function () { /* one unreadable file must not stop the rest */ });
        });
      });
      return chain.then(function () { return total; });
    }).catch(function () { return 0; });
  }

  function publish() {
    var files = {};
    [changed, blocks, removedSet, sizeSet, roleSet, extraDel, extraTxt, extraSize, extraType, moves, cardSet, extraCardSz, imgSet].forEach(function (m) {
      Object.keys(m).forEach(function (f) {
        var v = m[f];
        if (Array.isArray(v) ? v.filter(Boolean).length : Object.keys(v).length) files[f] = true;
      });
    });
    var names = Object.keys(files);
    if (!names.length) { toast("No changes yet. Click any text to edit it."); return; }
    var token = getToken();
    if (!token) return;
    var btn = document.getElementById("lsafPub");
    btn.disabled = true; btn.textContent = "Publishing...";
    // First upload any attached files, THEN write the data (so their src exists).
    var chain = uploadPendingFiles(token);
    // Read-merge-write ONE file, with automatic retry: if GitHub reports a SHA
    // conflict (the file changed under us, or we read a stale copy), we re-read
    // the freshest version and merge again. This guarantees a publish can never
    // silently overwrite an edit made moments earlier.
    function publishFile(fid, attempt) {
      var path = "data/" + fid + ".json";
      return ghGet(path, token).then(function (res) {
          var data = {};
          if (res && res.content) {
            try { data = JSON.parse(decodeURIComponent(escape(atob(res.content.replace(/\n/g, ""))))); } catch (e) { data = {}; }
          }
          // 1) text changes
          if (changed[fid]) Object.keys(changed[fid]).forEach(function (k) { setPath(data, k, changed[fid][k]); });
          // 2) removed / restored texts
          if (removedSet[fid]) {
            var rk = data.removed_keys || [];
            Object.keys(removedSet[fid]).forEach(function (k) {
              var idx = rk.indexOf(k);
              if (removedSet[fid][k]) { if (idx === -1) rk.push(k); }
              else if (idx !== -1) rk.splice(idx, 1);
            });
            data.removed_keys = rk;
          }
          // 3) size + title/body overrides -> CMS-editable list: data.text_overrides
          if (sizeSet[fid] || roleSet[fid] || data.text_styles) {
            var list = data.text_overrides || [];
            var byKey = {};
            list.forEach(function (o) { if (o && o.key) byKey[o.key] = o; });
            var entry = function (k) {
              if (!byKey[k]) { byKey[k] = { key: k }; list.push(byKey[k]); }
              return byKey[k];
            };
            // migrate the old text_styles object into the list, then drop it
            if (data.text_styles) {
              Object.keys(data.text_styles).forEach(function (k) {
                if (!entry(k).size) entry(k).size = data.text_styles[k];
              });
              delete data.text_styles;
            }
            if (sizeSet[fid]) Object.keys(sizeSet[fid]).forEach(function (k) {
              entry(k).size = sizeSet[fid][k] || "";
            });
            if (roleSet[fid]) Object.keys(roleSet[fid]).forEach(function (k) {
              entry(k).role = roleSet[fid][k] || "";
            });
            data.text_overrides = list.filter(function (o) {
              return o && o.key && (o.size || o.role || o.hidden);
            });
          }
          // 3b) replaced photos -> CMS-editable list: data.image_overrides
          if (imgSet[fid]) {
            var iol = data.image_overrides || [];
            Object.keys(imgSet[fid]).forEach(function (from) {
              iol = iol.filter(function (o) { return !(o && o.from === from); });
              iol.push({ from: from, to: imgSet[fid][from] });
            });
            data.image_overrides = iol;
          }
          // 4) existing extra blocks: edits, sizes, deletions (by index)
          var eb = data.extra_blocks || [];
          if (extraTxt[fid]) Object.keys(extraTxt[fid]).forEach(function (i) {
            if (!eb[i]) return;
            var v = extraTxt[fid][i];
            if (v && typeof v === "object") { eb[i].num = v.num; eb[i].title = v.title; eb[i].text = v.text; }
            else eb[i].text = v;
          });
          if (extraType[fid]) Object.keys(extraType[fid]).forEach(function (i) { if (eb[i]) eb[i].type = extraType[fid][i]; });
          if (extraSize[fid]) Object.keys(extraSize[fid]).forEach(function (i) {
            if (eb[i]) { if (extraSize[fid][i]) eb[i].size = extraSize[fid][i]; else delete eb[i].size; }
          });
          if (extraDel[fid]) {
            eb = eb.filter(function (_, i) { return !extraDel[fid][String(i)]; });
          }
          // 5) newly added blocks
          var baseLen = eb.length;
          if (blocks[fid] && blocks[fid].length) eb = eb.concat(blocks[fid].filter(Boolean));
          data.extra_blocks = eb;
          // 5b) card sizes
          if (cardSet[fid]) {
            var cs = data.card_styles || [];
            Object.keys(cardSet[fid]).forEach(function (k) {
              cs = cs.filter(function (x) { return !(x && x.key === k); });
              if (cardSet[fid][k]) cs.push({ key: k, size: cardSet[fid][k] });
            });
            data.card_styles = cs;
          }
          if (extraCardSz[fid]) Object.keys(extraCardSz[fid]).forEach(function (i) {
            if (eb[i]) { if (extraCardSz[fid][i]) eb[i].card_size = extraCardSz[fid][i]; else delete eb[i].card_size; }
          });
          // 6) drag-and-drop placements
          if (moves[fid] && moves[fid].length) {
            var remap = function (ref) {
              if (ref && ref.indexOf("extra:new-") === 0) return "extra:" + (baseLen + parseInt(ref.slice(10), 10));
              return ref;
            };
            var lm = data.layout_moves || [];
            moves[fid].forEach(function (mv) {
              var item = remap(mv.item), target = remap(mv.target);
              lm = lm.filter(function (x) { return !(x && x.item === item); });
              lm.push({ item: item, target: target, pos: mv.pos });
            });
            data.layout_moves = lm;
          }
          return ghPut(path, token, data, res ? res.sha : null);
        }).catch(function (err) {
          if (err && err.conflict && (attempt || 0) < 4) {
            // brief backoff, then re-read the fresh file and merge again
            return new Promise(function (r) { setTimeout(r, 600 * ((attempt || 0) + 1)); })
              .then(function () { return publishFile(fid, (attempt || 0) + 1); });
          }
          throw (err && err.conflict) ? new Error("Could not save " + fid + " after several tries. Please try Publish again.") : err;
        });
    }
    names.forEach(function (fid) {
      chain = chain.then(function () { return publishFile(fid, 0); });
    });
    chain.then(function () {
      // same wording elsewhere on the site gets the same edit
      return propagateEverywhere(token, names);
    }).then(function (extra) {
      changed = {}; blocks = {}; removedSet = {}; sizeSet = {}; roleSet = {}; extraDel = {}; extraTxt = {}; extraSize = {}; extraType = {}; moves = {}; cardSet = {}; extraCardSz = {}; imgSet = {}; globalRepl = [];
      refreshCnt();
      btn.disabled = false; btn.textContent = "Publish";
      toast(extra
        ? "Published! Also updated " + extra + " matching item" + (extra === 1 ? "" : "s") + " elsewhere on the site."
        : "Published! Your changes are saved. Reload any page to see them live.");
    }).catch(function (e) {
      btn.disabled = false; btn.textContent = "Publish";
      toast(e.message + " - check your token and try again.", true);
    });
  }

  function start() {
    if (active) return;
    active = true;
    MAIN = document.querySelector("main[data-page-content]");
    PID = MAIN ? MAIN.getAttribute("data-page-content") : null;
    FID = PID ? "page_" + PID : null;
    css(); bar(); enableEditing(); enableChip(); enableDrag(); addButtons(); addChipButtons();
    setTimeout(addChipButtons, 1200); setTimeout(addChipButtons, 3000);
    // Keyboard shortcuts: Ctrl/Cmd+S = Publish, Ctrl/Cmd+Z = Undo (when not typing in a field)
    document.addEventListener("keydown", function (e) {
      var mod = e.ctrlKey || e.metaKey;
      if (!mod) return;
      var editing = document.activeElement && document.activeElement.getAttribute &&
        document.activeElement.getAttribute("contenteditable") === "true";
      if (e.key === "s" || e.key === "S") { e.preventDefault(); publish(); }
      else if ((e.key === "z" || e.key === "Z") && !editing) {
        e.preventDefault();
        var btn = document.getElementById("lsafUndo"); if (btn) btn.click();
      }
    });
    toast("Edit mode on. Click any text to edit. Ctrl+S = Publish, Ctrl+Z = Undo.");
  }
  function maybeStart() {
    // Already unlocked this session -> edit mode follows you to every page.
    if (sessionStorage.getItem(SESSION_KEY) === "1") {
      setTimeout(start, 2500);
      return;
    }
    // Fresh entry via #edit -> ask for the password once.
    if (location.hash === "#edit") {
      checkPassword().then(function (ok) {
        if (ok) setTimeout(start, 2000);
        else { location.hash = ""; }
      });
    }
  }
  window.addEventListener("hashchange", maybeStart);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", maybeStart);
  else maybeStart();
})();
