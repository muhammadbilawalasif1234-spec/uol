/* ============================================================================
 LSAF · Cinematic Edition · main.js
 ============================================================================ */
(function () {
 "use strict";

 // Signal that JS is alive; disarms the CSS-only reveal/body fail-safes.
 document.documentElement.classList.add("js-live");

 /* ---------- ICONS ---------- */
 var ICON = {
 arrow:'<path d="M5 12h14M13 5l7 7-7 7"/>',
 "arrow-up":'<path d="M12 19V5M5 12l7-7 7 7"/>',
 "chev-l":'<path d="M15 18l-6-6 6-6"/>',
 "chev-r":'<path d="M9 18l6-6-6-6"/>',
 close:'<path d="M18 6 6 18M6 6l12 12"/>',
 phone:'<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3 19.5 19.5 0 0 1-6-6 19.8 19.8 0 0 1-3-8.7A2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/>',
 mail:'<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 6-10 7L2 6"/>',
 pin:'<path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/>',
 clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'
 };
 window.lsafIcon = function (name, size) {
 size = size || 22;
 return '<svg width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(ICON[name]||'')+'</svg>';
 };

 var prefersReducedMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
 var isTouch = (window.matchMedia && (window.matchMedia("(hover: none)").matches || window.matchMedia("(pointer: coarse)").matches));

 /* ---------- LOADER ---------- */
 function runLoader(done) {
 var loader = document.querySelector(".loader");
 if (!loader) { done(); return; }
 var called = false;
 function finish() {
 if (called) return;
 called = true;
 loader.style.pointerEvents = "none";
 done();
 }
 var paths = loader.querySelectorAll(".loader__svg path, .loader__svg line, .loader__svg rect");
 var bar = loader.querySelector(".loader__bar span");
 var text = loader.querySelector(".loader__text");
 if (prefersReducedMotion || !window.gsap) {
 if (window.gsap) gsap.set(loader, {opacity: 0, pointerEvents: "none"});
 else loader.style.display = "none";
 finish();
 return;
 }
 paths.forEach(function (p) {
 try {
 var len = p.getTotalLength ? p.getTotalLength() : 200;
 p.style.strokeDasharray = len;
 p.style.strokeDashoffset = len;
 } catch(e){}
 });
 var tl = gsap.timeline({onComplete: finish});
 tl.to(paths, {strokeDashoffset: 0, duration: 0.7, stagger: 0.015, ease: "power3.out"}, 0)
 .to(bar, {width: "100%", duration: 0.8, ease: "power2.inOut"}, 0.1)
 .to(text, {opacity: 1, duration: 0.4}, 0.3)
 .to(loader, {opacity: 0, duration: 0.4, ease: "power2.inOut"}, "+=0.1")
 .set(loader, {display: "none"});
 // Watchdog: if the intro animation stalls for any reason (hidden tab,
 // throttled rendering, slow device), never let it block the whole site.
 setTimeout(function () {
 if (called) return;
 try { tl.kill(); } catch (e) {}
 gsap.set(loader, {opacity: 0, display: "none", pointerEvents: "none"});
 finish();
 }, 4000);
 }

 /* ---------- LENIS SMOOTH SCROLL ---------- */
 var lenis = null;
 function initLenis() {
 if (prefersReducedMotion || isTouch || !window.Lenis) return;
 lenis = new Lenis({
 duration: 1.15,
 easing: function (t) { return Math.min(1, 1.001 - Math.pow(2, -10 * t)); },
 smoothWheel: true,
 wheelMultiplier: 1,
 touchMultiplier: 1.5
 });
 function raf(time) {
 lenis.raf(time);
 requestAnimationFrame(raf);
 }
 requestAnimationFrame(raf);
 // Sync GSAP ScrollTrigger
 if (window.ScrollTrigger) {
 lenis.on("scroll", ScrollTrigger.update);
 gsap.ticker.lagSmoothing(0);
 }
 }

 /* ---------- CUSTOM CURSOR (DISABLED) ---------- */
 function initCursor() { /* disabled - using native arrow cursor */ }

 /* ---------- MAGNETIC BUTTONS ---------- */
 function initMagnetic() {
 if (isTouch || prefersReducedMotion) return;
 document.querySelectorAll("[data-magnet]").forEach(function (el) {
 var r;
 function enter() { r = el.getBoundingClientRect(); }
 function move(e) {
 if (!r) return;
 var dx = e.clientX - (r.left + r.width/2);
 var dy = e.clientY - (r.top + r.height/2);
 var strength = parseFloat(el.dataset.magnetStrength || 0.25);
 el.style.transform = "translate(" + (dx*strength) + "px," + (dy*strength) + "px)";
 }
 function leave() { el.style.transform = ""; r = null; }
 el.addEventListener("mouseenter", enter);
 el.addEventListener("mousemove", move);
 el.addEventListener("mouseleave", leave);
 });
 }

 /* ---------- SPLIT TEXT (simple, no GSAP plugin) ---------- */
 function splitTitle(el) {
 if (!el || el.dataset.split === "1") return;
 el.dataset.split = "1";
 var text = el.textContent.trim();
 var html = el.innerHTML.trim();
 // Preserve <em> inside title
 if (html.indexOf("<em>") > -1) {
 // wrap words but keep emphasis
 var parts = html.split(/(<em[^>]*>.*?<\/em>)/g);
 var out = '<span class="line"><span>';
 parts.forEach(function(part){
 if (part.indexOf("<em") === 0) { out += part; return; }
 var words = part.split(/\s+/);
 words.forEach(function(w,i){
 if (w) out += w + (i < words.length-1 ? " " : "");
 });
 });
 out += '</span></span>';
 el.innerHTML = out;
 } else {
 el.innerHTML = '<span class="line"><span>'+text+'</span></span>';
 }
 }

 /* ---------- HERO INTRO ANIMATION (cinematic word reveal) ---------- */
 var _heroAnimated = false;
 function animateHero() {
 if (_heroAnimated) return;
 var hero = document.querySelector(".fx-hero");
 if (!hero) return;
 _heroAnimated = true;
 var eyebrow = hero.querySelector(".fx-eyebrow");
 var sub = hero.querySelector(".fx-sub");
 var cta = hero.querySelector(".fx-cta");
 var chips = hero.querySelector(".fx-chips");
 var scroll = hero.querySelector(".fx-scroll");
 var mainEl = hero.querySelector(".fx-title__main");
 var accentEl = hero.querySelector(".fx-title__accent");

 // Split each title part into word-masking spans for the kinetic reveal
 function splitWords(el) {
 if (!el) return [];
 var text = el.textContent.trim();
 el.textContent = "";
 var inners = [];
 text.split(/\s+/).forEach(function (word, i, arr) {
 var outer = document.createElement("span");
 outer.className = "fx-word";
 var inner = document.createElement("span");
 inner.className = "fx-word__in";
 inner.textContent = word;
 outer.appendChild(inner);
 el.appendChild(outer);
 if (i < arr.length - 1) el.appendChild(document.createTextNode(" "));
 inners.push(inner);
 });
 return inners;
 }

 var mainWords = splitWords(mainEl);
 // Accent line: keep as ONE masked unit. Splitting into inline-block words
 // breaks the background-clip:text gradient, so we wrap the whole phrase once.
 var accentWords = [];
 if (accentEl) {
 var atext = accentEl.textContent.trim();
 accentEl.textContent = "";
 var ao = document.createElement("span"); ao.className = "fx-word";
 var ai = document.createElement("span"); ai.className = "fx-word__in"; ai.textContent = atext;
 ao.appendChild(ai); accentEl.appendChild(ao);
 accentWords = [ai];
 }
 var allWords = mainWords.concat(accentWords);
 var titleEl = hero.querySelector(".fx-title");

 if (prefersReducedMotion || !window.gsap) {
 // Show everything immediately, no motion
 if (titleEl) titleEl.style.opacity = 1;
 allWords.forEach(function (w) { w.style.transform = "none"; });
 [eyebrow, sub, cta, chips, scroll].forEach(function (el) { if (el) el.style.opacity = 1; });
 return;
 }

 // Title was hidden on loader lift; make it visible now that words are masked
 if (titleEl) gsap.set(titleEl, {opacity: 1});
 gsap.set(allWords, {yPercent: 115});
 var tl = gsap.timeline({delay: 0.1});
 tl.to(eyebrow, {opacity: 1, duration: 0.5, ease: "power2.out"}, 0)
 .to(mainWords, {yPercent: 0, duration: 0.85, ease: "expo.out", stagger: 0.07}, 0.12)
 .to(accentWords, {yPercent: 0, duration: 0.95, ease: "expo.out", stagger: 0.08}, 0.32)
 .to(sub, {opacity: 1, duration: 0.5, ease: "power2.out"}, 0.7)
 .to(cta, {opacity: 1, y: 0, duration: 0.5, ease: "power2.out"}, 0.85)
 .to(chips, {opacity: 1, duration: 0.45}, 0.98)
 .to(scroll, {opacity: 1, duration: 0.4}, 1.1);
 }

 /* ---------- SCROLL ANIMATIONS ---------- */
 function initScrollAnimations() {
 if (!window.gsap || !window.ScrollTrigger) {
 // Fallback: IntersectionObserver for .reveal
 if ("IntersectionObserver" in window) {
 var io = new IntersectionObserver(function(es){
 es.forEach(function(en){
 if (en.isIntersecting) { en.target.classList.add("is-in"); io.unobserve(en.target); }
 });
 }, {threshold: 0.12, rootMargin: "0px 0px -8% 0px"});
 document.querySelectorAll(".reveal, .clip-reveal").forEach(function(el){ io.observe(el); });
 }
 return;
 }
 gsap.registerPlugin(ScrollTrigger);

 // Generic reveals
 gsap.utils.toArray(".reveal").forEach(function (el, i) {
 gsap.fromTo(el, {opacity: 0, y: 50}, {
 opacity: 1, y: 0, duration: 0.55, ease: "expo.out",
 scrollTrigger: {trigger: el, start: "top 92%", toggleActions: "play none none none"}
 });
 });

 // Clip reveals
 gsap.utils.toArray(".clip-reveal").forEach(function (el) {
 gsap.fromTo(el, {clipPath: "inset(0 0 100% 0)"}, {
 clipPath: "inset(0 0 0% 0)", duration: 0.7, ease: "expo.out",
 scrollTrigger: {trigger: el, start: "top 90%"}
 });
 });

 // Section heading split reveals
 gsap.utils.toArray(".reveal-title").forEach(function (el) {
 var lines = el.querySelectorAll(".line > span");
 if (lines.length) {
 gsap.set(lines, {yPercent: 110});
 gsap.to(lines, {
 yPercent: 0, duration: 0.65, ease: "expo.out", stagger: 0.06,
 scrollTrigger: {trigger: el, start: "top 90%"}
 });
 } else {
 gsap.fromTo(el, {opacity: 0, y: 40}, {opacity: 1, y: 0, duration: 0.6, ease: "expo.out",
 scrollTrigger: {trigger: el, start: "top 90%"}});
 }
 });

 // Parallax images
 gsap.utils.toArray("[data-parallax]").forEach(function (el) {
 var speed = parseFloat(el.dataset.parallax || 0.15);
 gsap.to(el, {
 yPercent: -100 * speed,
 ease: "none",
 scrollTrigger: {trigger: el.closest("[data-parallax-wrap]") || el, start: "top bottom", end: "bottom top", scrub: 1}
 });
 });

 // Counters
 gsap.utils.toArray("[data-count]").forEach(function (el) {
 // The visible number is the source of truth (editable in the CMS and readable
 // by search engines); data-count is only a fallback.
 var target = parseFloat(String(el.textContent).replace(/[^\d.]/g, "")) || parseFloat(el.dataset.count) || 0;
 var obj = {val: 0};
 ScrollTrigger.create({
 trigger: el, start: "top 88%", once: true,
 onEnter: function () {
 gsap.to(obj, {val: target, duration: 2, ease: "power3.out",
 onUpdate: function () { el.textContent = Math.round(obj.val).toLocaleString(); }});
 }
 });
 });
 }

 /* ---------- HEADER + MOBILE MENU ---------- */
 function initHeader() {
 function onScroll() {
 var y = window.scrollY || window.pageYOffset;
 document.body.classList.toggle("is-scrolled", y > 40);
 var tt = document.querySelector(".to-top");
 if (tt) tt.classList.toggle("is-show", y > 800);
 }
 window.addEventListener("scroll", onScroll, {passive: true});
 if (lenis) lenis.on("scroll", function(){ onScroll(); });
 onScroll();

 var tt = document.querySelector(".to-top");
 if (tt) tt.addEventListener("click", function () {
 if (lenis) lenis.scrollTo(0, {duration: 1.4});
 else window.scrollTo({top: 0, behavior: "smooth"});
 });

 var burger = document.querySelector(".burger");
 var mmenu = document.querySelector(".mobile-menu");
 var scrim = document.querySelector(".scrim");
 function open() {
 burger && burger.classList.add("is-open");
 mmenu && mmenu.classList.add("is-open");
 scrim && scrim.classList.add("is-open");
 if (lenis) lenis.stop();
 document.body.style.overflow = "hidden";
 }
 function close() {
 burger && burger.classList.remove("is-open");
 mmenu && mmenu.classList.remove("is-open");
 scrim && scrim.classList.remove("is-open");
 if (lenis) lenis.start();
 document.body.style.overflow = "";
 }
 if (burger) burger.addEventListener("click", function () {
 mmenu && mmenu.classList.contains("is-open") ? close() : open();
 });
 if (scrim) scrim.addEventListener("click", close);
 var mx = document.querySelector(".mobile-menu__x");
 if (mx) mx.addEventListener("click", close);
 document.addEventListener("keydown", function (e) { if (e.key === "Escape") close(); });
 }

 /* ---------- SMOOTH ANCHORS ---------- */
 function initAnchors() {
 document.querySelectorAll('a[href^="#"]').forEach(function (a) {
 var id = a.getAttribute("href");
 if (!id || id.length < 2) return;
 a.addEventListener("click", function (e) {
 var target;
 try { target = document.querySelector(id); } catch (er) { return; }
 if (!target) return;
 e.preventDefault();
 var hdr = document.querySelector(".site-header");
 var off = (hdr ? hdr.offsetHeight : 0) + 12;
 if (lenis) lenis.scrollTo(target, {offset: -off, duration: 1.4});
 else {
 var top = target.getBoundingClientRect().top + window.scrollY - off;
 window.scrollTo({top: top, behavior: "smooth"});
 }
 });
 });
 }

 /* ---------- I18N: ENGLISH / URDU TOGGLE ---------- */


 /* ---------- PAGE TRANSITIONS ---------- */
 function initPageTransitions() {
 var prefersReduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
 if (prefersReduce) { document.body.classList.add('page-ready'); return; }

 // Mark page as ready on load
 requestAnimationFrame(function () {
 requestAnimationFrame(function () {
 document.body.classList.add('page-ready');
 });
 });

 // Intercept internal link clicks for smooth crossfade
 document.body.addEventListener('click', function (e) {
 var a = e.target.closest('a');
 if (!a) return;
 var href = a.getAttribute('href');
 if (!href) return;
 // Skip externals, anchors, target=_blank, downloads, mailto/tel/whatsapp, admin
 if (a.target === '_blank') return;
 if (a.hasAttribute('download')) return;
 if (href.charAt(0) === '#') return;
 if (/^(mailto:|tel:|https?:\/\/(?!uolcc\.edu\.pk)|whatsapp:)/i.test(href)) return;
 if (/^\/admin\//.test(href)) return;
 if (a.hasAttribute('data-no-transition')) return;
 // Same path? don't transition
 if (a.pathname === window.location.pathname && !a.hash) return;

 e.preventDefault();
 document.body.classList.add('page-leaving');
 setTimeout(function () {
 window.location.href = a.href;
 }, 320);
 // If navigation is blocked or hangs, restore the page
 setTimeout(function () {
 document.body.classList.remove('page-leaving');
 }, 1800);
 });

 // Handle back/forward navigation (restore opacity)
 window.addEventListener('pageshow', function () {
 document.body.classList.remove('page-leaving');
 document.body.classList.add('page-ready');
 });
 }

 /* ---------- MAGNETIC BUTTONS (subtle mouse tracking) ---------- */
 function initMagneticButtons() {
 if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
 if (window.matchMedia('(hover: none)').matches) return; // skip touch devices
 var buttons = document.querySelectorAll('.btn--primary, .btn--gold, .btn--lg');
 buttons.forEach(function (btn) {
 btn.addEventListener('mousemove', function (e) {
 var rect = btn.getBoundingClientRect();
 var mx = e.clientX - rect.left;
 var my = e.clientY - rect.top;
 var dx = (mx - rect.width / 2) / rect.width;
 var dy = (my - rect.height / 2) / rect.height;
 btn.style.transform = 'translate(' + (dx * 6) + 'px, ' + (dy * 4 - 2) + 'px)';
 btn.style.setProperty('--mx', mx + 'px');
 btn.style.setProperty('--my', my + 'px');
 });
 btn.addEventListener('mouseleave', function () {
 btn.style.transform = '';
 btn.style.removeProperty('--mx');
 btn.style.removeProperty('--my');
 });
 });
 }

 /* ---------- CAREER PATHWAY VISUALIZER (homepage signature) ---------- */
 function bindPathwayPills() {
 var pills = document.querySelectorAll('.pathway-pill');
 var cards = document.querySelectorAll('.pathway-card');
 if (!pills.length) return;
 pills.forEach(function (pill) {
 pill.addEventListener('click', function () {
 var p = pill.dataset.pathway;
 pills.forEach(function (x) { x.classList.toggle('is-active', x === pill); });
 cards.forEach(function (c) { c.classList.toggle('is-active', c.dataset.pathway === p); });
 });
 });
 }
 function initPathway() { bindPathwayPills(); }

 /* Rebuild the pathway section from CMS data (data/site.json -> pathways).
    Each item: { pill, title, description, goal_label, steps: [{title, text}] }.
    The last step is automatically styled as the goal step. */
 function renderPathwaysFromCMS(items) {
 var chooser = document.querySelector('.pathway-chooser');
 var stage = document.querySelector('.pathway-stage');
 if (!chooser || !stage || !items || !items.length) return;
 var pillsHtml = '', cardsHtml = '';
 items.forEach(function (it, i) {
 var id = 'cms-path-' + i;
 var act = i === 0 ? ' is-active' : '';
 pillsHtml += '<button class="pathway-pill' + act + '" data-pathway="' + id + '"><span' + dsk('pathways.pathways.' + i + '.pill') + '>' + esc(it.pill || it.title || ('Pathway ' + (i + 1))) + '</span></button>';
 cardsHtml += '<article class="pathway-card' + act + '" data-pathway="' + id + '">';
 cardsHtml += '<div class="pathway-card__head">';
 var pk = 'pathways.pathways.' + i + '.';
 cardsHtml += '<span class="pathway-card__goal"' + dsk(pk + 'goal_label') + '>' + esc(it.goal_label || '5-year goal') + '</span>';
 cardsHtml += '<h3' + dsk(pk + 'title') + '>' + esc(it.title || '') + '</h3>';
 if (it.description) cardsHtml += '<p' + dsk(pk + 'description') + '>' + esc(it.description) + '</p>';
 cardsHtml += '</div>';
 var steps = it.steps || [];
 if (steps.length) {
 cardsHtml += '<div class="pathway-flow">';
 steps.forEach(function (st, si) {
 if (si) cardsHtml += '<div class="pathway-arrow"></div>';
 var goal = si === steps.length - 1 ? ' pathway-step--goal' : '';
 var num = (si + 1 < 10 ? '0' : '') + (si + 1);
 cardsHtml += '<div class="pathway-step' + goal + '"><span class="pathway-step__num">' + num + '</span><h4' + dsk(pk + 'steps.' + si + '.title') + '>' + esc(st.title || '') + '</h4><p' + dsk(pk + 'steps.' + si + '.text') + '>' + esc(st.text || '') + '</p></div>';
 });
 cardsHtml += '</div>';
 }
 cardsHtml += '</article>';
 });
 chooser.innerHTML = pillsHtml;
 stage.innerHTML = cardsHtml;
 bindPathwayPills();
 }

 /* Rebuild the hero certification chips from CMS data (hero.chips: list of strings). */
 function renderHeroChipsFromCMS(chips) {
 var host = document.querySelector('.fx-chips');
 if (!host || !chips || !chips.length) return;
 host.innerHTML = chips.map(function (c) { return '<span class="fx-chip">' + esc(c) + '</span>'; }).join('');
 }

 /* ---------- ENQUIRY FORM (multi-step, admissions page) ---------- */
 function initEnquiryForm() {
 var form = document.getElementById('enquiryForm');
 if (!form) return;

 function showStep(n) {
 form.querySelectorAll('.enq-step').forEach(function (s) {
 s.classList.toggle('is-active', String(s.dataset.step) === String(n));
 });
 // Scroll into view smoothly
 var rect = form.getBoundingClientRect();
 if (rect.top < 0 || rect.top > window.innerHeight) {
 form.scrollIntoView({behavior: 'smooth', block: 'start'});
 }
 }

 form.querySelectorAll('.enq-next').forEach(function (btn) {
 btn.addEventListener('click', function () {
 // Validate current step before advancing
 var current = btn.closest('.enq-step');
 var inputs = current.querySelectorAll('input[required], select[required], textarea[required]');
 var valid = true;
 inputs.forEach(function (input) {
 if (!input.checkValidity()) {
 input.reportValidity();
 valid = false;
 }
 });
 if (valid) showStep(btn.dataset.next);
 });
 });
 form.querySelectorAll('.enq-back').forEach(function (btn) {
 btn.addEventListener('click', function () { showStep(btn.dataset.back); });
 });

 // Submit handler — real submission with graceful fallback (shared helper)
 form.addEventListener('submit', function (e) {
 e.preventDefault();
 submitViaAjax(form, showSuccess);
 });

 function showSuccess() {
 form.querySelectorAll('.enq-step').forEach(function (s) { s.classList.remove('is-active'); });
 var ok = document.getElementById('enqSuccess');
 if (ok) ok.removeAttribute('hidden');
 }
 }

 /* ---------- SHARED FORM SUBMISSION (enquiry + contact) ---------- */
 function submitViaAjax(form, onSuccess) {
 var data = new FormData(form);
 var submitBtn = form.querySelector('button[type="submit"]');
 var orig = submitBtn ? submitBtn.innerHTML : '';
 if (submitBtn) { submitBtn.innerHTML = 'Sending...'; submitBtn.disabled = true; }

 function restore() {
 if (submitBtn) { submitBtn.innerHTML = orig; submitBtn.disabled = false; }
 }

 function whatsappFallback() {
 // Build a prefilled WhatsApp message from the form so the enquiry is never lost.
 var lines = ['Hello LSAF, I tried to send a message via the website form:'];
 data.forEach(function (v, k) {
 if (k.charAt(0) === '_' || !String(v).trim()) return;
 lines.push(k.charAt(0).toUpperCase() + k.slice(1) + ': ' + v);
 });
 var url = 'https://wa.me/923361110440?text=' + encodeURIComponent(lines.join('\n'));
 if (confirm('Sorry, the form could not be sent right now. Send your message via WhatsApp instead?')) {
 window.open(url, '_blank', 'noopener');
 } else {
 alert('You can also email us at info@uolcc.edu.pk or call +92 42 35870645-47.');
 }
 }

 fetch(form.getAttribute('action'), {
 method: 'POST',
 body: data,
 headers: { 'Accept': 'application/json' }
 })
 .then(function (r) {
 if (!r.ok) throw new Error('Submission failed');
 return r.json().catch(function () { return {}; });
 })
 .then(function () { onSuccess(); })
 .catch(function () {
 restore();
 whatsappFallback();
 });
 }

 /* ---------- CONTACT PAGE FORM ---------- */
 function initContactForm() {
 var form = document.getElementById('contactForm');
 if (!form) return;
 form.addEventListener('submit', function (e) {
 e.preventDefault();
 submitViaAjax(form, function () {
 var ok = document.getElementById('contactSuccess');
 if (ok) ok.removeAttribute('hidden');
 var btn = form.querySelector('button[type="submit"]');
 if (btn) { btn.innerHTML = 'Sent ✓'; btn.disabled = true; }
 form.querySelectorAll('input:not([type="hidden"]), select, textarea').forEach(function (f) { f.value = ''; });
 });
 });
 }

 /* ---------- FEE CALCULATOR (admissions page) ---------- */
 function initFeeCalculator() {
 var sel = document.getElementById('feeProgram');
 var schol = document.getElementById('feeScholarship');
 if (!sel || !schol) return;

 function fmt(n) {
 return 'Rs ' + Math.round(n).toLocaleString('en-PK');
 }

 function calc() {
 var opt = sel.options[sel.selectedIndex];
 var tuition = parseInt(opt.dataset.tuition, 10) || 0;
 var sems = parseInt(opt.dataset.sems, 10) || 0;
 var reg = parseInt(opt.dataset.reg, 10) || 0;
 var avg = sems > 0 ? Math.round(tuition / sems) : 0;
 // Free-form discount: any percentage from 0 to 100, applied to tuition only
 var pctRaw = parseFloat(schol.value);
 if (isNaN(pctRaw)) pctRaw = 0;
 if (pctRaw < 0) pctRaw = 0;
 if (pctRaw > 100) { pctRaw = 100; schol.value = 100; }
 var pct = pctRaw / 100;
 var disc = tuition * pct;
 var total = reg + (tuition - disc);

 var qs = function (k) { return document.querySelector('[data-fee="' + k + '"]'); };
 if (qs('reg')) qs('reg').textContent = fmt(reg);
 if (qs('tuition')) qs('tuition').textContent = fmt(tuition);
 if (qs('sems')) qs('sems').textContent = sems;
 if (qs('avg')) qs('avg').textContent = fmt(avg);
 if (qs('disc')) qs('disc').textContent = '-' + fmt(disc);
 if (qs('total')) qs('total').textContent = fmt(total);
 }

 sel.addEventListener('change', calc);
 schol.addEventListener('input', calc);
 schol.addEventListener('change', calc);
 calc();
 }

 /* ---------- ANIMATED CINEMATIC BACKGROUND ---------- */
 function initBgFx() {
 var c = document.querySelector(".bg-fx");
 if (!c) return;
 var ctx = c.getContext("2d");
 if (!ctx) return;
 var dpr = Math.min(window.devicePixelRatio || 1, 2);
 var W = 0, H = 0;
 function resize() {
 W = c.width = Math.floor(window.innerWidth * dpr);
 H = c.height = Math.floor(window.innerHeight * dpr);
 c.style.width = window.innerWidth + "px";
 c.style.height = window.innerHeight + "px";
 }
 resize();
 window.addEventListener("resize", resize);

 var blobs = [
 { c: "45,167,110", x: 0.22, y: 0.28, r: 0.66, ax: 0.18, ay: 0.12, ph: 0.0, a: 0.58 },
 { c: "26,93,63",  x: 0.74, y: 0.46, r: 0.70, ax: 0.15, ay: 0.20, ph: 2.1, a: 0.55 },
 { c: "200,160,53", x: 0.56, y: 0.78, r: 0.54, ax: 0.20, ay: 0.14, ph: 4.0, a: 0.42 },
 { c: "20,74,49",  x: 0.86, y: 0.18, r: 0.50, ax: 0.13, ay: 0.18, ph: 1.2, a: 0.50 },
 { c: "45,167,110", x: 0.10, y: 0.74, r: 0.52, ax: 0.17, ay: 0.15, ph: 5.2, a: 0.42 }
 ];
 var particles = [];
 for (var i = 0; i < 70; i++) {
 particles.push({
 x: Math.random(), y: Math.random(),
 z: Math.random() * 0.8 + 0.2,
 s: Math.random() * 1.6 + 0.5,
 gold: Math.random() < 0.4
 });
 }

 var targetScroll = window.pageYOffset || 0, scrollY = targetScroll;
 window.addEventListener("scroll", function () {
 targetScroll = window.pageYOffset || document.documentElement.scrollTop || 0;
 }, { passive: true });

 function paint(t) {
 scrollY += (targetScroll - scrollY) * 0.06;
 var sp = scrollY * dpr;
 ctx.clearRect(0, 0, W, H);
 for (var k = 0; k < blobs.length; k++) {
 var b = blobs[k];
 var bx = (b.x + Math.sin(t * 0.6 + b.ph) * b.ax) * W;
 var by = (b.y + Math.cos(t * 0.5 + b.ph) * b.ay) * H - sp * (0.05 + b.r * 0.05);
 var rad = b.r * Math.max(W, H);
 var g = ctx.createRadialGradient(bx, by, 0, bx, by, rad);
 g.addColorStop(0, "rgba(" + b.c + "," + b.a + ")");
 g.addColorStop(1, "rgba(" + b.c + ",0)");
 ctx.fillStyle = g;
 ctx.fillRect(0, 0, W, H);
 }
 for (var j = 0; j < particles.length; j++) {
 var p = particles[j];
 var px = (p.x + Math.sin(t * 0.3 + p.z * 10) * 0.02) * W;
 var py = (((p.y * H) - sp * 0.16 * p.z) % H + H) % H;
 var size = p.s * dpr * p.z;
 ctx.beginPath();
 ctx.arc(px, py, size, 0, Math.PI * 2);
 ctx.fillStyle = p.gold
 ? "rgba(200,160,53," + (0.28 * p.z) + ")"
 : "rgba(40,120,80," + (0.24 * p.z) + ")";
 ctx.fill();
 }
 }

 // The moving background is the site's signature effect, so it runs even when
 // the OS "reduce motion" setting is on (it is gentle and non-jarring). The
 // speed eases down a little under reduced motion to stay comfortable.
 var speed = prefersReducedMotion ? 0.0065 : 0.011;

 var t0 = 0;
 function frame() {
 t0 += speed;
 paint(t0);
 requestAnimationFrame(frame);
 }
 requestAnimationFrame(frame);
 }

 /* ---------- 3D LIVING BOOK BACKGROUND (whole-page scroll) ---------- */
 function initBook() {
 var stage = document.querySelector(".book-stage");
 if (!stage) return;
 var book = stage.querySelector(".book");
 var leaves = Array.prototype.slice.call(stage.querySelectorAll(".leaf"));
 if (!book || !leaves.length) return;

 // Fallback: no GSAP/ScrollTrigger or reduced motion -> static open book
 if (!window.gsap || !window.ScrollTrigger || prefersReducedMotion) {
 stage.classList.add("book-static");
 return;
 }

 var n = leaves.length;
 leaves.forEach(function (lf, i) {
 gsap.set(lf, { rotateY: 0, zIndex: 200 - i });
 });

 // Pin the book full-screen and turn its pages as the user scrolls through it.
 var tl = gsap.timeline({
 scrollTrigger: {
 trigger: stage,
 start: "top top",
 end: "+=" + (n * 95 + 90) + "%",
 pin: ".book-pin",
 scrub: 1,
 anticipatePin: 1,
 invalidateOnRefresh: true
 }
 });

 // Intro: tilt + scale the book into reading position
 tl.fromTo(book,
 { scale: 0.82, rotateX: 30, y: 40 },
 { scale: 1, rotateX: 16, y: 0, duration: 1, ease: "power2.out" }, 0);

 // Turn each leaf in sequence, managing z-index as it crosses the spine
 leaves.forEach(function (lf, i) {
 tl.to(lf, {
 rotateY: -178,
 duration: 1.25,
 ease: "power1.inOut",
 onUpdate: function () {
 var r = gsap.getProperty(lf, "rotateY");
 lf.style.zIndex = (r <= -90) ? i : (200 - i);
 }
 }, 1 + i * 1.1);
 });

 // Outro: ease the tilt down so the final right-hand page reads cleanly
 tl.to(book, { rotateX: 8, duration: 0.9, ease: "power2.out" }, "-=0.5");
 }

 /* ---------- FAQ PAGE ---------- */
 function initFaq() {
 var mount = document.getElementById("faq-mount");
 if (!mount) return;
 fetch("/data/faq.json?t=" + Date.now(), {cache: "no-store"})
 .then(function (r) { return r.ok ? r.json() : null; })
 .catch(function () { return null; })
 .then(function (data) {
 if (!data || !data.categories || !data.categories.length) {
 mount.innerHTML = '<p style="text-align:center;color:var(--muted);padding:3rem 0;">No FAQs available yet.</p>';
 return;
 }
 var html = '';
 var schemaItems = [];
 data.categories.forEach(function (cat, ci) {
 html += '<div class="faq-cat reveal"' + (ci ? ' data-delay="' + Math.min(ci, 3) + '"' : '') + '>';
 html += '<h2 class="faq-cat__title"' + dsk('faq.categories.' + ci + '.name') + '>' + esc(cat.name) + '</h2>';
 html += '<div class="faq-list">';
 (cat.items || []).forEach(function (item, ii) {
 var qid = 'faq-' + ci + '-' + ii;
 html += '<details class="faq-item" id="' + qid + '">';
 html += '<summary class="faq-item__q">';
 html += '<span' + dsk('faq.categories.' + ci + '.items.' + ii + '.q') + '>' + esc(item.q) + '</span>';
 html += '<svg class="faq-item__icon" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>';
 html += '</summary>';
 // The answer stays escaped; only an explicitly configured phrase becomes a
 // link, so no HTML from the CMS can reach the page.
 var ans = esc(item.a);
 if (item.link_text && item.link_url) {
 var needle = esc(item.link_text);
 var i = ans.indexOf(needle);
 if (i !== -1) {
 var ext = /^https?:/i.test(item.link_url);
 ans = ans.slice(0, i)
 + '<a class="faq-link" href="' + esc(item.link_url) + '"'
 + (ext ? ' target="_blank" rel="noopener"' : '') + '>' + needle + '</a>'
 + ans.slice(i + needle.length);
 }
 }
 html += '<div class="faq-item__a"><p' + dsk('faq.categories.' + ci + '.items.' + ii + '.a') + '>' + ans + '</p></div>';
 html += '</details>';
 schemaItems.push({
 "@type": "Question",
 "name": item.q,
 "acceptedAnswer": { "@type": "Answer", "text": item.a }
 });
 });
 html += '</div></div>';
 });
 mount.innerHTML = html;
 attachReveals(mount);

 // Add FAQ schema JSON-LD for SEO (rich results in Google)
 if (schemaItems.length && !document.getElementById('faq-schema')) {
 var s = document.createElement('script');
 s.type = 'application/ld+json';
 s.id = 'faq-schema';
 s.textContent = JSON.stringify({
 "@context": "https://schema.org",
 "@type": "FAQPage",
 "mainEntity": schemaItems
 });
 document.head.appendChild(s);
 }
 });
 }

 /* ---------- DOWNLOADS PAGE ---------- */
 function initDownloads() {
 var mount = document.getElementById("downloads-mount");
 if (!mount) return;
 fetch("/data/downloads.json?t=" + Date.now(), {cache: "no-store"})
 .then(function (r) { return r.ok ? r.json() : null; })
 .catch(function () { return null; })
 .then(function (data) {
 if (!data || !data.groups || !data.groups.length) {
 mount.innerHTML = '<p style="text-align:center;color:var(--muted);padding:3rem 0;">No downloads available yet.</p>';
 return;
 }
 var html = '';
 data.groups.forEach(function (group, gi) {
 html += '<div class="dl-group reveal"' + (gi ? ' data-delay="' + Math.min(gi, 3) + '"' : '') + '>';
 html += '<h2 class="dl-group__title"' + dsk('downloads.groups.' + gi + '.name') + '>' + esc(group.name) + '</h2>';
 html += '<div class="dl-list">';
 (group.items || []).forEach(function (item, di) {
 var dk_ = 'downloads.groups.' + gi + '.items.' + di + '.';
 var isExternal = item.file_url && (item.file_url.indexOf('http') === 0);
 html += '<a class="dl-row" href="' + esc(item.file_url) + '"' + (isExternal ? ' target="_blank" rel="noopener"' : '') + '>';
 html += '<div class="dl-row__icon"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg></div>';
 html += '<div class="dl-row__body">';
 if (item.category) html += '<span class="dl-row__cat"' + dsk(dk_ + 'category') + '>' + esc(item.category) + '</span>';
 html += '<h3 class="dl-row__title"' + dsk(dk_ + 'title') + '>' + esc(item.title) + '</h3>';
 if (item.description) html += '<p class="dl-row__desc"' + dsk(dk_ + 'description') + '>' + esc(item.description) + '</p>';
 html += '</div>';
 html += '<div class="dl-row__action">';
 if (item.file_size) html += '<span class="dl-row__size"' + dsk(dk_ + 'file_size') + '>' + esc(item.file_size) + '</span>';
 html += '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>';
 html += '</div>';
 html += '</a>';
 });
 html += '</div></div>';
 });
 mount.innerHTML = html;
 attachReveals(mount);
 });
 }

 /* ---------- INDUSTRY PARTNERSHIPS (homepage) ---------- */
 function initMou() {
 var mount = document.getElementById("mou-mount");
 if (!mount) return;
 fetch("/data/mou_collaborations.json?t=" + Date.now(), {cache: "no-store"})
 .then(function (r) { return r.ok ? r.json() : null; })
 .catch(function () { return null; })
 .then(function (data) {
 if (!data || !data.items || !data.items.length) {
 mount.style.display = "none";
 return;
 }
 function fmtDate(d) {
 if (!d) return "";
 try {
 var dt = new Date(d);
 if (isNaN(dt)) return d;
 return dt.toLocaleDateString("en-GB", {day:"numeric", month:"long", year:"numeric"});
 } catch(e) { return d; }
 }
 var html = '';
 function initials(name) {
 return (name || 'MoU').split(/\s+/).filter(Boolean).slice(0, 2).map(function (w) { return w.charAt(0).toUpperCase(); }).join('');
 }
 data.items.forEach(function (m, i) {
 var delay = i ? ' data-delay="' + Math.min(i, 3) + '"' : '';
 html += '<article class="mou-card reveal"' + delay + '>';
 html += '<div class="mou-card__img">';
 var fb = '<div class="mou-card__fallback"><span>' + esc(initials(m.firm_name)) + '</span><em class="mou-card__fallback-cap">Memorandum of Understanding</em><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg></div>';
 if (m.image) {
 html += '<img class="mou-card__photo" src="' + esc(m.image) + '" alt="' + esc(m.firm_name || '') + ' MoU signing" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.style.display=\'none\';var f=this.parentNode.querySelector(\'.mou-card__fallback\');if(f)f.style.display=\'flex\';">' + fb.replace('class="mou-card__fallback"', 'class="mou-card__fallback" style="display:none"');
 } else {
 html += fb;
 }
 html += '<div class="mou-card__badge"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg> MoU</div>';
 html += '</div>';
 html += '<div class="mou-card__body">';
 html += '<div class="mou-card__date">' + esc(fmtDate(m.date)) + '</div>';
 var mok = 'mou_collaborations.items.' + i + '.';
 html += '<h3 class="mou-card__title"' + dsk(mok + 'firm_name') + '>' + esc(m.firm_name || '') + '</h3>';
 if (m.firm_type) html += '<div class="mou-card__type"' + dsk(mok + 'firm_type') + '>' + esc(m.firm_type) + '</div>';
 html += '<p class="mou-card__desc"' + dsk(mok + 'description') + '>' + esc(m.description || '') + '</p>';
 if (m.signed_by_lsaf || m.signed_by_partner) {
 html += '<div class="mou-card__sig">';
 if (m.signed_by_lsaf) {
 html += '<div class="mou-card__sig-row"><span class="mou-card__sig-l">LSAF</span><span class="mou-card__sig-v"' + dsk(mok + 'signed_by_lsaf') + '>' + esc(m.signed_by_lsaf) + '</span></div>';
 }
 if (m.signed_by_partner) {
 html += '<div class="mou-card__sig-row"><span class="mou-card__sig-l">Partner</span><span class="mou-card__sig-v"' + dsk(mok + 'signed_by_partner') + '>' + esc(m.signed_by_partner) + '</span></div>';
 }
 html += '</div>';
 }
 html += '</div></article>';
 });
 mount.innerHTML = html;
 // Belt-and-braces: if a hotlinked photo did not decode, reveal the fallback
 // so the card never renders as an empty box (this is what broke on mobile).
 mount.querySelectorAll('.mou-card__photo').forEach(function (img) {
 var showFallback = function () {
 img.style.display = 'none';
 var f = img.parentNode.querySelector('.mou-card__fallback');
 if (f) f.style.display = 'flex';
 };
 if (img.complete && img.naturalWidth === 0) showFallback();
 else img.addEventListener('error', showFallback);
 });
 attachReveals(mount);
 });
 }

 /* ---------- LEADERSHIP MESSAGES (about page) ---------- */

 /* ---------- MoU PARTNER FIRM LIST (CMS-driven, mou_collaborations.firm_list) ----------
    A compact, animated directory of every firm we hold an MoU with. Sits under
    the three featured signing cards on the home page. */
 function initMouFirmList() {
 var mount = document.getElementById("mou-list-mount");
 if (!mount) return;
 fetch("/data/mou_collaborations.json?t=" + Date.now(), {cache: "no-store"})
 .then(function (r) { return r.ok ? r.json() : null; })
 .catch(function () { return null; })
 .then(function (data) {
 var fl = data && data.firm_list;
 if (!fl || !fl.firms || !fl.firms.length) { mount.style.display = "none"; return; }

 var html = '';
 html += '<div class="mou-list">';
 html += '<div class="mou-list__head">';
 if (fl.title) html += '<h3 class="mou-list__title reveal"' + dsk('mou_collaborations.firm_list.title') + '>' + esc(fl.title) + '</h3>';
 if (fl.lead) html += '<p class="mou-list__lead reveal" data-delay="1"' + dsk('mou_collaborations.firm_list.lead') + '>' + esc(fl.lead) + '</p>';
 html += '<span class="mou-list__count reveal" data-delay="1">' + fl.firms.length + ' partner firms</span>';
 html += '</div>';
 html += '<ol class="mou-list__grid">';
 fl.firms.forEach(function (f, i) {
 if (!f || !f.name) return;
 var fk = 'mou_collaborations.firm_list.firms.' + i + '.';
 var delay = ' style="--i:' + i + '"';
 var linked = f.url && /^https?:\/\//i.test(f.url);
 html += '<li class="mou-firm reveal' + (linked ? '' : ' mou-firm--plain') + '"' + delay + '>';
 if (linked) html += '<a class="mou-firm__link" href="' + esc(f.url) + '" target="_blank" rel="noopener">';
 html += '<span class="mou-firm__num">' + (i + 1 < 10 ? '0' : '') + (i + 1) + '</span>';
 html += '<span class="mou-firm__name"' + dsk(fk + 'name') + '>' + esc(f.name) + '</span>';
 if (linked) {
 html += '<svg class="mou-firm__ico" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17L17 7M9 7h8v8"/></svg>';
 html += '</a>';
 }
 html += '</li>';
 });
 html += '</ol></div>';

 mount.innerHTML = html;
 attachReveals(mount);
 if (typeof lsafApplyMarks === 'function') lsafApplyMarks(mount);
 });
 }

 function initLeadershipMessages() {
 var mount = document.getElementById("leadership-messages-mount");
 if (!mount) return;
 fetch("/data/about.json?t=" + Date.now(), {cache: "no-store"})
 .then(function (r) { return r.ok ? r.json() : null; })
 .catch(function () { return null; })
 .then(function (data) {
 if (!data || !data.leadership_messages || !data.leadership_messages.length) {
 // Gracefully hide if no messages configured
 mount.style.display = "none";
 return;
 }
 var msgs = data.leadership_messages;
 var head = data.leadership_messages_head || {};
 var kicker = head.kicker || "03 / Messages from leadership";
 var title = head.title || "From the office of leadership.";
 var sub = head.sub || "Messages from the Patron, Chairman, Rector and Dean, the people who set the school\u2019s direction.";

 var html = '';
 html += '<div class="wrap">';
 html += '<div class="section-head"><div class="section-head__l">';
 html += '<span class="kicker"' + dsk('about.leadership_messages_head.kicker') + '>' + esc(kicker) + '</span>';
 html += '<h2 class="section-head__title reveal" style="color:var(--ink);"' + dsk('about.leadership_messages_head.title') + '>' + esc(title) + '</h2>';
 html += '<p class="section-head__sub reveal" data-delay="1"' + dsk('about.leadership_messages_head.sub') + '>' + esc(sub) + '</p>';
 html += '</div></div>';
 html += '<div class="msg-grid">';

 msgs.forEach(function (m, i) {
 var msgId = 'msg-' + i;
 var delay = i ? ' data-delay="' + Math.min(i, 3) + '"' : '';
 html += '<article class="msg-card reveal"' + delay + '>';
 html += '<div class="msg-card__top">';
 if (m.image) {
 html += '<img class="msg-card__photo" src="' + esc(m.image) + '" alt="' + esc(m.from_name || '') + '" loading="lazy">';
 } else {
 html += '<div class="msg-card__photo msg-card__photo--placeholder" aria-hidden="true">' + esc((m.from_name || '?').charAt(0)) + '</div>';
 }
 html += '<div class="msg-card__meta">';
 var lk = 'about.leadership_messages.' + i + '.';
 html += '<span class="msg-card__role"' + dsk(lk + 'role') + '>' + esc(m.role || '') + '</span>';
 html += '<h3 class="msg-card__name"' + dsk(lk + 'from_name') + '>' + esc(m.from_name || '') + '</h3>';
 if (m.subtitle) html += '<span class="msg-card__sub"' + dsk(lk + 'subtitle') + '>' + esc(m.subtitle) + '</span>';
 html += '</div></div>';

 // Full message, always visible (these messages are short, so the
 // truncated preview + "Read full message" toggle only got in the way).
 var paragraphs = m.paragraphs || [];
 if (m.message_text && (!paragraphs.length)) paragraphs = String(m.message_text).split(/\n\n+/);

 html += '<div class="msg-card__full" id="' + msgId + '">';
 paragraphs.forEach(function (p, pi) { html += '<p' + dsk(m.paragraphs && m.paragraphs.length ? lk + 'paragraphs.' + pi : null) + '>' + esc(p) + '</p>'; });
 if (m.signature) html += '<p class="msg-card__sig"><b' + dsk(lk + 'signature') + '>' + esc(m.signature) + '</b>' + (m.signature_title ? ', <span' + dsk(lk + 'signature_title') + '>' + esc(m.signature_title) + '</span>' : '') + '</p>';
 html += '</div>';

 html += '</article>';
 });

 html += '</div></div>';
 mount.innerHTML = html;
 mount.removeAttribute("aria-hidden");
 attachReveals(mount);

 });
 }

 /* ---------- WHATSAPP FLOATING BUTTON ---------- */
 function initWhatsapp() {
 if (document.querySelector(".wa-fab")) return;
 var a = document.createElement("a");
 a.className = "wa-fab";
 a.href = "https://wa.me/923361110440?text=" + encodeURIComponent("Hello LSAF, I have a question about admissions.");
 a.target = "_blank";
 a.rel = "noopener";
 a.setAttribute("aria-label", "Chat with LSAF on WhatsApp");
 a.innerHTML = '<svg viewBox="0 0 32 32" width="28" height="28" fill="currentColor" aria-hidden="true"><path d="M16.003 2.667c-7.36 0-13.336 5.976-13.336 13.336 0 2.355.616 4.65 1.789 6.673L2.667 29.333l6.812-1.788a13.27 13.27 0 0 0 6.51 1.703h.014c7.36 0 13.336-5.976 13.336-13.336s-5.976-13.245-13.336-13.245zm0 24.421h-.01a11.07 11.07 0 0 1-5.642-1.547l-.405-.24-4.198 1.1 1.122-4.094-.264-.42a11.085 11.085 0 0 1-1.697-5.886c0-6.115 4.978-11.093 11.103-11.093a11.022 11.022 0 0 1 7.847 3.253 11.022 11.022 0 0 1 3.247 7.85c-.001 6.116-4.978 11.077-11.103 11.077zm6.078-8.305c-.333-.167-1.971-.972-2.277-1.084-.305-.111-.527-.167-.75.167-.222.334-.86 1.084-1.055 1.306-.194.223-.389.25-.722.084-.333-.167-1.408-.519-2.683-1.655-.992-.885-1.66-1.977-1.855-2.311-.194-.334-.02-.514.146-.68.15-.149.334-.389.5-.583.166-.195.222-.334.333-.556.111-.222.056-.417-.028-.583-.083-.167-.75-1.808-1.027-2.475-.27-.65-.546-.562-.75-.572-.194-.01-.417-.012-.638-.012a1.22 1.22 0 0 0-.889.417c-.305.334-1.166 1.139-1.166 2.78 0 1.64 1.194 3.224 1.36 3.447.166.223 2.349 3.59 5.692 5.034.795.343 1.416.547 1.9.7.798.253 1.524.218 2.099.132.64-.096 1.971-.806 2.249-1.585.278-.778.278-1.445.194-1.584-.084-.139-.305-.222-.638-.389z"/></svg>';
 document.body.appendChild(a);
 }

 /* Apply CMS key/value content to [data-site-key] elements.
    prefix limits application to keys starting with it (stripped before lookup). */

 /* ---------- GLOBAL "REMOVED" + TEXT-STYLE REGISTRY ----------------------
    Removals and style overrides used to be applied only from the CURRENT
    page's data file, and only for keys starting with that page's id. That
    silently ignored:
      - shared content in site.json  (hero, footer, topbar, why_cards...)
      - list content in its own file (news.json, events.json, faculty.json...)
    so "Remove" looked like it worked, then the text came back on refresh.

    Now every /data/*.json response is inspected as it loads, its removals and
    styles are registered against the FULL data-site-key, and they are applied
    document-wide - including to content JavaScript renders later. */
 var LSAF_REMOVED = {};
 var LSAF_STYLES = {};

 function lsafPrefixForUrl(url) {
 var m = String(url).split('?')[0].match(/\/data\/([^\/]+)\.json$/);
 if (!m) return null;
 var name = m[1];
 if (name === 'site') return ''; // site.json keys are already full (hero.eyebrow)
 if (name.indexOf('page_') === 0) return name.slice(5) + '.'; // page_edcpage -> edcpage.
 // admissions.json feeds keys marked up as "adm.*" on the page, not "admissions.*"
 if (name === 'admissions') return 'adm.';
 return name + '.'; // news.json -> news.
 }

 function lsafIngestData(url, data) {
 if (!data || typeof data !== 'object') return;
 var prefix = lsafPrefixForUrl(url);
 if (prefix === null) return;
 var changed = false;
 (data.removed_keys || []).forEach(function (k) {
 if (k) { LSAF_REMOVED[prefix + k] = true; changed = true; }
 });
 (data.text_overrides || []).forEach(function (o) {
 if (!o || !o.key) return;
 LSAF_STYLES[prefix + o.key] = o;
 if (o.hidden) LSAF_REMOVED[prefix + o.key] = true;
 changed = true;
 });
 if (changed) lsafApplyMarks();
 }

 function lsafApplyMarks(root) {
 var scope = root && root.querySelectorAll ? root : document;
 scope.querySelectorAll('[data-site-key]').forEach(function (el) {
 var k = el.getAttribute('data-site-key');
 if (LSAF_REMOVED[k]) el.classList.add('lsaf-removed');
 var st = LSAF_STYLES[k];
 if (st) {
 if (st.size === 's' || st.size === 'm' || st.size === 'l') el.classList.add('lsaf-size-' + st.size);
 if (st.role === 'title') el.classList.add('lsaf-as-title');
 else if (st.role === 'body') el.classList.add('lsaf-as-body');
 }
 });
 // If every keyed text inside a list item / card is removed, hide the whole item.
 document.querySelectorAll('li, .event, .notice').forEach(function (item) {
 var keyed = item.querySelectorAll('[data-site-key]');
 if (keyed.length && Array.prototype.every.call(keyed, function (e) {
 return e.classList.contains('lsaf-removed');
 })) item.classList.add('lsaf-removed-item');
 });
 }

 // Watch for content rendered later (programs, news, faculty...) and mark it too.
 if (window.MutationObserver) {
 var lsafMo = new MutationObserver(function (muts) {
 for (var i = 0; i < muts.length; i++) {
 if (muts[i].addedNodes && muts[i].addedNodes.length) { lsafApplyMarks(); return; }
 }
 });
 document.addEventListener('DOMContentLoaded', function () {
 lsafMo.observe(document.body, {childList: true, subtree: true});
 });
 }

 // Inspect every CMS data file as it is fetched (one hook, covers all loaders).
 (function () {
 if (!window.fetch) return;
 var _fetch = window.fetch;
 window.fetch = function (url) {
 var res = _fetch.apply(this, arguments);
 try {
 if (typeof url === 'string' && url.indexOf('/data/') === 0) {
 res = res.then(function (r) {
 try {
 r.clone().json().then(function (d) { lsafIngestData(url, d); }).catch(function () {});
 } catch (e) {}
 return r;
 });
 }
 } catch (e) {}
 return res;
 };
 })();

 function applyKeyedContent(data, prefix) {
 var els = document.querySelectorAll("[data-site-key]");
 if (!els.length || !data) return;
 var getByPath = function (obj, path) {
 return path.split(".").reduce(function (acc, key) {
 return (acc && typeof acc === "object") ? acc[key] : undefined;
 }, obj);
 };
 els.forEach(function (el) {
 var key = el.getAttribute("data-site-key");
 if (prefix) {
 if (key.indexOf(prefix) !== 0) return;
 key = key.slice(prefix.length);
 } else if (key.indexOf("adm.") === 0 || /^[a-z]+\.s\d\d\.t\d\d/.test(key)) {
 return; // page-scoped keys are handled by their own loader
 }
 var val = getByPath(data, key);
 if (val === undefined || val === null) return;
 // An empty CMS field means "keep the built-in text", never blank the page.
 if (typeof val === "string" && val.trim() === "") return;
 if (typeof val !== "string" && typeof val !== "number") return;
 // If the hero reveal already split this element into word spans, don't
 // overwrite it with plain text (that would wipe the animation).
 if (el.querySelector && el.querySelector(".fx-word")) return;
 var attr = el.getAttribute("data-site-key-attr");
 if (attr) {
 el.setAttribute(attr, val);
 } else {
 // Preserve the element's original surrounding whitespace so words
 // never fuse with neighbouring styled text (e.g. "pays great").
 var cur = el.textContent;
 var lead = (cur.match(/^\s*/) || [""])[0];
 var trail = (cur.match(/\s*$/) || [""])[0];
 el.textContent = lead + String(val) + trail;
 }
 });
 }


 /* ---------- REPLACEABLE PHOTOS (site-wide) ----------
    data/site.json -> image_overrides: [{ from: "<original src>", to: "/media/uploads/x.jpg" }]
    Lets any photo on any page be swapped from Live Edit or the CMS without
    touching the HTML. Matching is on the tail of the URL so the query string
    a stock photo carries (?w=1400&q=80) never breaks the match. */
 function applyImageOverrides(list) {
   if (!list || !list.length) return;
   var map = {};
   list.forEach(function (o) { if (o && o.from && o.to) map[normImg(o.from)] = o.to; });
   var apply = function (root) {
     (root || document).querySelectorAll("img[src]").forEach(function (img) {
       var hit = map[normImg(img.getAttribute("src"))];
       if (hit && img.getAttribute("src") !== hit) {
         if (!img.dataset.lsafOrig) img.dataset.lsafOrig = img.getAttribute("src");
         img.src = hit;
         img.removeAttribute("srcset");
       }
     });
   };
   apply(document);
   // sections rendered later by JS get the same treatment
   window.__lsafApplyImages = apply;
   if (!window.__lsafImgObserver) {
     window.__lsafImgObserver = new MutationObserver(function () { apply(document); });
     window.__lsafImgObserver.observe(document.body, { childList: true, subtree: true });
   }
 }
 function normImg(u) {
   if (!u) return "";
   return String(u).split("?")[0].split("#")[0].replace(/^https?:\/\//, "").toLowerCase();
 }

 /* ---------- SITE SETTINGS (CMS-driven global content) ---------- */
 function initSiteSettings() {
 fetch("/data/site.json?t=" + Date.now(), {cache: "no-store"})
 .then(function (r) { return r.ok ? r.json() : null; })
 .catch(function () { return null; })
 .then(function (data) {
 if (data) {
 // Apply theme colours (admin-controlled brand palette)
 if (data.theme) applyTheme(data.theme);
 // Rebuild CMS-driven structural sections when data is provided
 if (data.pathways && data.pathways.length) renderPathwaysFromCMS(data.pathways);
 if (data.hero && data.hero.chips && data.hero.chips.length) renderHeroChipsFromCMS(data.hero.chips);
 applyImageOverrides(data.image_overrides);
 applyKeyedContent(data);
 }
 // Hero text is finalised (or load failed); run the cinematic word reveal now.
 // This is the single trigger, so it never races with the default text.
 if (typeof animateHero === "function") animateHero();
 });
 }

 /* ---------- PER-PAGE CONTENT (CMS-driven, data/page_<id>.json) ----------
    Every page's <main> carries data-page-content="<id>". All text elements
    on that page carry data-site-key="<id>.tNN". The matching CMS file lets
    the admin edit every word; empty fields keep the built-in text. */
 function initPageContent() {
 // Shared header, mobile menu and footer texts (every page)
 fetch('/data/page_chrome.json?t=' + Date.now(), {cache: 'no-store'})
 .then(function (r) { return r.ok ? r.json() : null; })
 .catch(function () { return null; })
 .then(function (data) { if (data) applyKeyedContent(data, 'chrome.'); });
 var main = document.querySelector('main[data-page-content]');
 if (!main) return;
 var id = main.getAttribute('data-page-content');
 if (!id) return;
 fetch('/data/page_' + id + '.json?t=' + Date.now(), {cache: 'no-store'})
 .then(function (r) { return r.ok ? r.json() : null; })
 .catch(function () { return null; })
 .then(function (data) {
 if (!data) return;
 applyKeyedContent(data, id + '.');
 // Hide list items whose keyed texts are all removed (shared helper).
 var hideEmptyLis = function () {
 main.querySelectorAll('li').forEach(function (li) {
 var keyed = li.querySelectorAll('[data-site-key]');
 if (keyed.length && Array.prototype.every.call(keyed, function (e) {
 return e.classList.contains('lsaf-removed');
 })) li.classList.add('lsaf-removed-item');
 });
 };
 // Buttons whose link comes from the CMS stay hidden until a file is attached.
 main.querySelectorAll('.js-hide-if-no-href').forEach(function (a) {
 var h = a.getAttribute('href');
 a.style.display = (!h || h === '#') ? 'none' : '';
 });
 // Hide texts the editor removed (data.removed_keys = ["s01.t07", ...]).
 // In edit mode they reappear faded so they can be restored.
 if (data.removed_keys && data.removed_keys.length) {
 data.removed_keys.forEach(function (k) {
 var el = main.querySelector('[data-site-key="' + id + '.' + k + '"]');
 if (el) el.classList.add('lsaf-removed');
      // punctuation that only exists to close that phrase goes with it,
      // otherwise removing the <em> leaves an orphan full stop behind
      var pun = main.querySelector('[data-follows="' + id + '.' + k + '"]');
      if (pun) pun.classList.add('lsaf-removed');
 });
 }
 // Apply per-text size overrides (legacy shape: data.text_styles = {"s02.t02": "s"|"m"|"l"}).
 if (data.text_styles) {
 Object.keys(data.text_styles).forEach(function (k) {
 var sz = data.text_styles[k];
 if (sz !== 's' && sz !== 'm' && sz !== 'l') return;
 var el = main.querySelector('[data-site-key="' + id + '.' + k + '"]');
 if (el) el.classList.add('lsaf-size-' + sz);
 });
 }
 // Per-text overrides, CMS-editable list form:
 // data.text_overrides = [{key:"s02.t02", size:"s|m|l|", role:"title|body|", hidden:true|false}]
 if (data.text_overrides && data.text_overrides.length) {
 data.text_overrides.forEach(function (o) {
 if (!o || !o.key) return;
 var el = main.querySelector('[data-site-key="' + id + '.' + o.key + '"]');
 if (!el) return;
 el.classList.remove('lsaf-size-s', 'lsaf-size-m', 'lsaf-size-l');
 if (o.size === 's' || o.size === 'm' || o.size === 'l') el.classList.add('lsaf-size-' + o.size);
 el.classList.remove('lsaf-as-title', 'lsaf-as-body');
 if (o.role === 'title') el.classList.add('lsaf-as-title');
 else if (o.role === 'body') el.classList.add('lsaf-as-body');
 if (o.hidden) el.classList.add('lsaf-removed');
 });
 }
 hideEmptyLis();
 // Card sizes for built-in cards (data.card_styles = [{key, size}]).
 // key = any text inside the card; the style applies to the whole card.
 if (data.card_styles && data.card_styles.length) {
 data.card_styles.forEach(function (o) {
 if (!o || !o.key) return;
 var el = main.querySelector('[data-site-key="' + id + '.' + o.key + '"]');
 var card = el ? el.closest('.why-card, li') : null;
 if (!card) return;
 card.classList.remove('lsaf-card-s', 'lsaf-card-m', 'lsaf-card-l');
 if (o.size === 's' || o.size === 'm' || o.size === 'l') card.classList.add('lsaf-card-' + o.size);
 });
 }
 // Render extra blocks (titles/paragraphs added via Live Edit or the CMS)
 if (data.extra_blocks && data.extra_blocks.length && !main.hasAttribute('data-extras-done')) {
 main.setAttribute('data-extras-done', '1'); // guard: never render added blocks twice
 data.extra_blocks.forEach(function (b, i) {
 if (!b || !b.section) return;
 var anchor = main.querySelector('[data-site-key^="' + id + '.' + b.section + '."]');
 var sec = anchor ? (anchor.closest('section') || main) : null;
 if (!sec) return;
 var host = sec.querySelector('.wrap') || sec;
 var szClass = (b.size === 's' || b.size === 'm' || b.size === 'l') ? 'lsaf-size-' + b.size : '';
 // FILE: an image or PDF attached via Live Edit "Attach file".
 if (b.type === 'file' && b.file) {
 var fwrap = document.createElement('div');
 fwrap.className = 'lsaf-attach reveal';
 fwrap.setAttribute('data-extra-index', i);
 if (b.filetype === 'pdf') {
 fwrap.classList.add('lsaf-attach--pdf');
 fwrap.innerHTML = '<a class="lsaf-attach__pdf" href="' + encodeURI(b.file) + '" target="_blank" rel="noopener">' +
 '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/></svg>' +
 '<span>' + esc(b.label || 'View Flyer') + '</span></a>';
 } else {
 fwrap.classList.add('lsaf-attach--img');
 fwrap.innerHTML = '<img class="lsaf-attach__img" src="' + encodeURI(b.file) + '" alt="' + esc(b.label || '') + '" loading="lazy">';
 }
 host.appendChild(fwrap);
 attachReveals(sec);
 return;
 }
 // CARD: a card matching the section's own grid design.
 // In a why-grid: number + title + body. In a program list (.edc-council):
 // title + subtitle, same as the built-in program cards.
 if (b.type === 'card') {
 var cardSz = (b.card_size === 's' || b.card_size === 'm' || b.card_size === 'l') ? 'lsaf-card-' + b.card_size : '';
 var grid = sec.querySelector('.why-grid, .edc-council');
 var art;
 if (grid && grid.classList.contains('edc-council')) {
 art = document.createElement('li');
 art.className = 'lsaf-extra-card reveal';
 [['strong', '', 'title'], ['span', '', 'text']].forEach(function (pt) {
 var c = document.createElement(pt[0]);
 c.textContent = b[pt[2]] || '';
 c.setAttribute('data-extra-part', pt[2]);
 art.appendChild(c);
 });
 } else {
 art = document.createElement('article');
 art.className = 'why-card lsaf-extra-card reveal';
 [['div', 'why-card__num', 'num'], ['h3', 'why-card__title', 'title'], ['p', 'why-card__text', 'text']].forEach(function (pt) {
 var c = document.createElement(pt[0]);
 c.className = pt[1];
 c.textContent = b[pt[2]] || '';
 c.setAttribute('data-extra-part', pt[2]);
 art.appendChild(c);
 });
 }
 if (szClass) art.classList.add(szClass);
 if (cardSz) art.classList.add(cardSz);
 art.setAttribute('data-extra-index', String(i));
 (grid || host).appendChild(art);
 attachReveals(sec);
 return;
 }
 // TABLE: pipe format in b.text -> one row per line, cells split by |, first line = header
 if (b.type === 'table') {
 if (!b.text) return;
 var wrapT = document.createElement('div');
 wrapT.className = 'lsaf-table-wrap';
 var tbl = document.createElement('table');
 tbl.className = 'lsaf-extra-table';
 wrapT.className += ' reveal';
 if (szClass) tbl.classList.add(szClass);
 tbl.setAttribute('data-extra-index', String(i));
 String(b.text).split(/\r?\n/).forEach(function (line, r) {
 if (!line.trim()) return;
 var tr = document.createElement('tr');
 line.split('|').forEach(function (cell) {
 var td = document.createElement(r === 0 ? 'th' : 'td');
 td.textContent = cell.trim();
 td.setAttribute('data-extra-part', 'cell');
 tr.appendChild(td);
 });
 tbl.appendChild(tr);
 });
 wrapT.appendChild(tbl);
 host.appendChild(wrapT);
 return;
 }
 if (!b.text) return;
 var tag = (b.type === 'h2' || b.type === 'h3') ? b.type : 'p';
 var el = document.createElement(tag);
 el.textContent = b.text;
 el.className = (tag === 'p' ? 'lsaf-extra-p' : 'lsaf-extra-h') + ' reveal';
 if (szClass) el.classList.add(szClass);
 el.setAttribute('data-extra-index', String(i));
 host.appendChild(el);
 attachReveals(sec);
 });
 }
 // Re-apply saved drag-and-drop moves (data.layout_moves = [{item,target,pos}]).
 // Refs: "key:sNN.tNN" = a single text, "wrap:sNN.tNN" = the card/item holding
 // that text, "extra:N" = an added block.
 // pos = "before" | "after" | "in" (nested inside the target card).
 if (data.layout_moves && data.layout_moves.length) {
 var resolveRef = function (ref) {
 if (!ref) return null;
 var c = ref.indexOf(':');
 var kind = ref.slice(0, c), v = ref.slice(c + 1);
 if (kind === 'extra') {
 var ex = main.querySelector('[data-extra-index="' + v + '"]');
 return ex ? (ex.closest('.lsaf-table-wrap') || ex) : null;
 }
 var el = main.querySelector('[data-site-key="' + id + '.' + v + '"]');
 if (!el) return null;
 if (kind === 'key') return el;
 return el.closest('.why-card, li') || el;
 };
 data.layout_moves.forEach(function (m) {
 if (!m || !m.item || !m.target) return;
 var a = resolveRef(m.item), b = resolveRef(m.target);
 if (!a || !b || a === b || a.contains(b) || b.contains(a)) return;
 // pos "in" nests the block inside the target card; otherwise it sits beside it.
 if (m.pos === 'in') b.appendChild(a);
 else b.parentNode.insertBefore(a, m.pos === 'after' ? b.nextSibling : b);
 });
 }
 // Attach flyers to program cards (data.program_flyers = [{label,key,file}]).
 // Clicking the card, or its "View flyer" pill, opens the file (PDF or image) in a new tab.
 if (data.program_flyers && data.program_flyers.length) {
 data.program_flyers.forEach(function (f) {
 if (!f || !f.file || !f.key) return;
 var li;
 if (f.key.indexOf('extra:') === 0) {
 // Cards added through Live Edit have no data-site-key, only data-extra-index.
 li = main.querySelector('[data-extra-index="' + f.key.slice(6) + '"]');
 } else {
 var el = main.querySelector('[data-site-key="' + id + '.' + f.key + '"]');
 li = el && (el.closest('li') || el.parentElement);
 }
 if (!li || li.querySelector('.edc-flyer-link')) return;
 var a = document.createElement('a');
 a.className = 'edc-flyer-link';
 a.href = f.file;
 a.target = '_blank';
 a.rel = 'noopener';
 a.innerHTML = '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/></svg> View flyer';
 li.appendChild(a);
 li.classList.add('has-flyer');
 li.addEventListener('click', function (ev) {
 // In live-edit mode the card must stay editable, not navigate.
 if (document.documentElement.classList.contains('lsaf-edit')) return;
 if (ev.target.closest && ev.target.closest('a')) return;
 window.open(f.file, '_blank', 'noopener');
 });
 });
 }
 });
 }

 /* ---------- CAREER PATHWAYS CONTENT (CMS-driven, data/pathways.json) ---------- */
 function initPathwaysContent() {
 if (!document.querySelector('.pathway-chooser')) return;
 fetch("/data/pathways.json?t=" + Date.now(), {cache: "no-store"})
 .then(function (r) { return r.ok ? r.json() : null; })
 .catch(function () { return null; })
 .then(function (data) {
 if (data && data.pathways && data.pathways.length) renderPathwaysFromCMS(data.pathways);
 });
 }

 /* ---------- ADMISSIONS PAGE CONTENT (CMS-driven, data/admissions.json) ---------- */
 function initAdmissionsContent() {
 if (!document.querySelector('[data-site-key^="adm."]')) return;
 fetch("/data/admissions.json?t=" + Date.now(), {cache: "no-store"})
 .then(function (r) { return r.ok ? r.json() : null; })
 .catch(function () { return null; })
 .then(function (data) {
 if (!data) return;
 applyKeyedContent(data, "adm.");
 // Rebuild the fee estimator's program list when provided by the CMS.
 var sel = document.getElementById("feeProgram");
 if (sel && data.fee_programs && data.fee_programs.length) {
 var html = '';
 data.fee_programs.forEach(function (p, i) {
 if (!p || !p.label) return;
 html += '<option value="p' + i + '"'
 + ' data-tuition="' + (parseInt(p.tuition, 10) || 0) + '"'
 + ' data-reg="' + (parseInt(p.reg, 10) || 0) + '"'
 + ' data-sems="' + (parseInt(p.sems, 10) || 1) + '"'
 + (i === 0 ? ' selected' : '') + '>' + esc(p.label) + '</option>';
 });
 if (html) {
 sel.innerHTML = html;
 // Recalculate with the new figures
 try { sel.dispatchEvent(new Event("change", {bubbles: true})); } catch (e) {}
 }
 }
 });
 }

 function applyTheme(theme) {
 if (!theme || typeof theme !== "object") return;
 var root = document.documentElement;
 // Map theme keys to CSS variables (only set if a valid colour is provided)
 var map = {
 primary_color: ['--green-600'],
 primary_dark: ['--green-700','--green-800'],
 gold_accent: ['--gold-500'],
 ink: ['--ink'],
 hero_accent_start: ['--hero-accent-start'],
 hero_accent_mid: ['--hero-accent-mid'],
 hero_accent_mid2: ['--hero-accent-mid2'],
 hero_accent_end: ['--hero-accent-end']
 };
 Object.keys(map).forEach(function (k) {
 var v = theme[k];
 if (typeof v === "string" && /^#?[0-9a-fA-F]{3,8}$/.test(v.replace('#',''))) {
 var color = v.charAt(0) === '#' ? v : ('#' + v);
 map[k].forEach(function (cssVar) {
 root.style.setProperty(cssVar, color);
 });
 }
 });
 }

 /* Exemption bullets link to the awarding body's exemption page. The URL per
    body comes from programs.json -> exemption_links; anything without one falls
    back to the site's own exemptions page so the bullet is always clickable. */
 function exemptionHref(text, data) {
 // exemption_links is a list of {match, url}. It used to be an object keyed by
 // body name, but names like "CA (UK)" are not valid CMS field names.
 var list = (data && data.exemption_links) || [];
 if (!Array.isArray(list)) {
 list = Object.keys(list).map(function (k) { return {match: k, url: list[k]}; });
 }
 var fb = (data && data.exemption_link_fallback) || '/exemptions.html';
 // Match on word boundaries: a plain substring test makes "ACCA (UK)" match
 // "CA (UK)" and send ACCA to the ICAEW page.
 var best = '', bestLen = 0;
 list.forEach(function (e) {
 var k = e && e.match;
 if (!k || !e.url) return;
 var rx = new RegExp('(^|[^A-Za-z0-9])' + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([^A-Za-z0-9]|$)', 'i');
 if (rx.test(text) && k.length > bestLen) { best = e.url; bestLen = k.length; }
 });
 return best || fb;
 }
 /* ---------- CURRICULUM PAGE (per-program detail + roadmap iframe) ---------- */
 function initCurriculum() {
 var mount = document.getElementById("curriculum-mount");
 if (!mount) return;
 var params = new URLSearchParams(window.location.search);
 var slug = params.get("program");

 fetch("/data/programs.json?t=" + Date.now(), {cache: "no-store"})
 .then(function (r) { return r.ok ? r.json() : null; })
 .catch(function () { return null; })
 .then(function (data) {
 if (!data || !data.items) {
 mount.innerHTML = '<section class="curr-head"><div class="wrap"><a href="/programs.html" class="curr-head__back">← Back</a><h1 class="curr-head__title">Curriculum unavailable</h1><p class="curr-head__sub">The program data could not be loaded. Please try again later.</p></div></section>';
 return;
 }
 var pIndex = data.items.findIndex(function (x) { return x.slug === slug; });
 var p = pIndex >= 0 ? data.items[pIndex] : null;
 var pk = 'programs.items.' + pIndex + '.';   // edit-key prefix for this program
 if (!p) {
 mount.innerHTML = '<section class="curr-head"><div class="wrap"><a href="/programs.html" class="curr-head__back">← Back to all programs</a><h1 class="curr-head__title">Program not found</h1><p class="curr-head__sub">The program you\u2019re looking for doesn\u2019t exist. Pick one from <a href="/programs.html" style="color:var(--green-700);font-weight:600;">our programs page</a>.</p></div></section>';
 return;
 }


 // Page title swap
 document.title = p.title + ", Curriculum & Roadmap, LSAF";

 var html = '';

 // HEAD section
 html += '<section class="curr-head"><div class="wrap reveal">';
 html += '<a href="/programs.html" class="curr-head__back"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5M12 19l-7-7 7-7"/></svg> Back to all programs</a>';
 html += '<span class="curr-head__tier"><span' + dsk(pk + 'tier') + '>' + esc(p.tier) + '</span> · <span' + dsk(pk + 'code') + '>' + esc(p.code) + '</span></span>';
 html += '<h1 class="curr-head__title"' + dsk(pk + 'title') + '>' + esc(p.title) + '</h1>';
 html += '<p class="curr-head__sub"' + dsk(pk + (p.long_description ? 'long_description' : 'short_description')) + '>' + esc(p.long_description || p.short_description) + '</p>';
 if (p.meta && p.meta.length) {
 html += '<div class="curr-head__meta">';
 p.meta.forEach(function (m, mi) {
 html += '<div><span' + dsk(pk + 'meta.' + mi + '.label') + '>' + esc(m.label) + '</span><b' + dsk(pk + 'meta.' + mi + '.value') + '>' + esc(m.value) + '</b></div>';
 });
 html += '</div>';
 }
 html += '</div></section>';

 // CAREER PROSPECTS + ELIGIBILITY + EXEMPTIONS, side-by-side cards
 html += '<section class="section section--paper"><div class="wrap">';
 html += '<div class="section-head"><div class="section-head__l">';
 html += '<span class="kicker"' + dsk(pk + 'details_kicker') + '>' + esc(p.details_kicker || 'Program details') + '</span>';
 html += '<h2 class="section-head__title reveal"' + dsk(pk + 'details_title') + '>' + esc(p.details_title || 'Career prospects, eligibility & exemptions.') + '</h2>';
 html += '</div></div>';
 html += '<div class="curr-grid">';

 // Career prospects block
 if (p.career_prospects) {
 html += '<div class="curr-block reveal" style="grid-column:1 / -1;">';
 html += '<h3' + dsk(pk + 'career_prospects_title') + '>' + esc(p.career_prospects_title || 'Career prospects') + '</h3>';
 html += '<p style="font-size:.96rem;line-height:1.6;color:var(--body);margin:0;"' + dsk(pk + 'career_prospects') + '>' + esc(p.career_prospects) + '</p>';
 html += '</div>';
 }

 // Eligibility
 if (p.eligibility && p.eligibility.length) {
 html += '<div class="curr-block reveal" data-delay="1">';
 html += '<h3' + dsk(pk + 'eligibility_title') + '>' + esc(p.eligibility_title || 'Entry requirements') + '</h3><ul>';
 p.eligibility.forEach(function (e, ei) { html += '<li' + dsk(pk + 'eligibility.' + ei) + '>' + esc(e) + '</li>'; });
 html += '</ul></div>';
 }

 // Professional exemptions (gold-highlighted)
 if (p.professional_exemptions && p.professional_exemptions.length) {
 html += '<div class="curr-block curr-block--gold reveal" data-delay="2">';
 html += '<h3' + dsk(pk + 'professional_exemptions_title') + '>' + esc(p.professional_exemptions_title || 'Professional exemptions') + '</h3><ul>';
 p.professional_exemptions.forEach(function (e, ei) {
 var href = exemptionHref(String(e), data);
 html += '<li><a class="exempt-link" href="' + esc(href) + '"' + (/^https?:/.test(href) ? ' target="_blank" rel="noopener"' : '') + '><span' + dsk(pk + 'professional_exemptions.' + ei) + '>' + esc(e) + '</span></a></li>';
 });
 html += '</ul></div>';
 }

 // Objectives if present (Taxation program)
 if (p.objectives && p.objectives.length) {
 html += '<div class="curr-block reveal" data-delay="3" style="grid-column:1 / -1;">';
 html += '<h3' + dsk(pk + 'objectives_title') + '>' + esc(p.objectives_title || 'Program objectives') + '</h3><ul>';
 p.objectives.forEach(function (o, oi) { html += '<li' + dsk(pk + 'objectives.' + oi) + '>' + esc(o) + '</li>'; });
 html += '</ul></div>';
 }

 // Specialisations (M.Phil program)
 if (p.specialisations) {
 html += '<div class="curr-block reveal" data-delay="3" style="grid-column:1 / -1;">';
 html += '<h3' + dsk(pk + 'specialisations_title') + '>' + esc(p.specialisations_title || 'Specialisation tracks') + '</h3>';
 html += '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:1.4rem;margin-top:.6rem;">';
 // Accepts the CMS list form [{track,label,courses}] and the older
 // object form {Track: [courses]}, so either shape renders identically.
 var tracks = p.specialisations;
 if (!Array.isArray(tracks)) {
 tracks = Object.keys(tracks).map(function (k) {
 return { track: k, label: (p.specialisation_labels && p.specialisation_labels[k]) || k, courses: p.specialisations[k] };
 });
 }
 tracks.forEach(function (t, ti) {
 if (!t || !t.courses || !t.courses.length) return;
 html += '<div>';
 html += '<h4 style="font-family:var(--font-display);font-weight:700;font-size:.95rem;color:var(--green-700);margin:0 0 .5rem;letter-spacing:-.01em;"' + dsk(pk + 'specialisations.' + ti + '.label') + '>' + esc(t.label || t.track) + '</h4>';
 html += '<ul style="margin:0;">';
 t.courses.forEach(function (course, ci) {
 html += '<li style="font-size:.88rem;"' + dsk(pk + 'specialisations.' + ti + '.courses.' + ci) + '>' + esc(course) + '</li>';
 });
 html += '</ul></div>';
 });
 html += '</div></div>';
 }

 html += '</div></div></section>';

 // ROADMAP section, embedded Google Sheet
 html += '<section class="section section--white"><div class="wrap">';
 html += '<div class="section-head"><div class="section-head__l">';
 html += '<span class="kicker"' + dsk(pk + 'roadmap_kicker') + '>' + esc(p.roadmap_kicker || 'Semester roadmap') + '</span>';
 html += '<h2 class="section-head__title reveal"><span' + dsk(pk + 'roadmap_title_suffix') + '>' + esc(p.roadmap_title_suffix || 'Curriculum roadmap.') + '</span></h2>';
 html += '</div></div>';

 // The detailed curriculum is not published on the website; registered
 // students get it through the student portal.
 html += '<div class="roadmap-notice reveal">';
 html += '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>';
 html += '<p' + dsk(pk + 'roadmap_notice') + '>' + esc(p.roadmap_notice || 'The detailed roadmap of the program is available to registered students in their student portal.') + '</p>';
 html += '</div>';

 html += '</div></section>';



 mount.innerHTML = html;
 attachReveals(mount);
 });
 }

 /* ---------- PROFESSIONAL QUALIFICATIONS (CMS-driven) ---------- */

 /* ---------- QUALIFICATION CHIPS (professional.json -> qual_chips) ----------
    One uniform, wrapping row of pills under the page intro. Previously these
    labels were split between the page-hero stat row (4 of them) and stacked
    extra_blocks (the rest), so they rendered in mismatched sizes on separate
    lines. Now they are a single list: consistent styling, wraps naturally,
    each label editable, and extendable from the CMS or edit mode. */
 function initQualChips() {
 var mount = document.getElementById("qual-chips-mount");
 if (!mount) return;
 fetch("/data/professional.json?t=" + Date.now(), {cache: "no-store"})
 .then(function (r) { return r.ok ? r.json() : null; })
 .catch(function () { return null; })
 .then(function (data) {
 var chips = data && data.qual_chips;
 if (!chips || !chips.length) { mount.style.display = "none"; return; }
 var html = '';
 chips.forEach(function (c, i) {
 if (!c || !c.label) return;
 var k = 'professional.qual_chips.' + i + '.label';
 var inner = '<span class="qual-chip__label"' + dsk(k) + '>' + esc(c.label) + '</span>';
 if (c.url) html += '<a class="qual-chip reveal" href="' + esc(c.url) + '" style="--i:' + i + '">' + inner + '</a>';
 else html += '<span class="qual-chip reveal" style="--i:' + i + '">' + inner + '</span>';
 });
 mount.innerHTML = html;
 mount.setAttribute('data-chip-list', 'professional.qual_chips');
 attachReveals(mount);
 if (typeof lsafApplyMarks === 'function') lsafApplyMarks(mount);
 });
 }

 function initProfessional() {
 var mount = document.getElementById("professional-mount");
 if (!mount) return;
 fetch("/data/professional.json?t=" + Date.now(), {cache: "no-store"})
 .then(function (r) { return r.ok ? r.json() : null; })
 .catch(function () { return null; })
 .then(function (data) {
 if (!data) {
 mount.innerHTML = '<section class="section section--paper"><div class="wrap"><p style="text-align:center;color:var(--muted);padding:2rem;">Professional programs are being updated. Please check back soon.</p></div></section>';
 return;
 }
 var html = '';

 // Intro section
 if (data.intro) {
 html += '<section class="section section--paper"><div class="wrap">';
 html += '<div class="section-head"><div class="section-head__l">';
 html += '<span class="kicker"' + dsk('professional.intro.kicker') + '>' + esc((data.intro && data.intro.kicker) || '01 / Why professional') + '</span>';
 html += '<h2 class="section-head__title reveal"' + dsk('professional.intro.title') + '>' + esc(data.intro.title) + '</h2>';
 html += '<p class="section-head__sub reveal" data-delay="1"' + dsk('professional.intro.lead') + '>' + esc(data.intro.lead) + '</p>';
 html += '</div></div></div></section>';
 }

 // Each qualification, alternating section bg, image left or right
 if (data.qualifications && data.qualifications.length) {
 data.qualifications.forEach(function (q, i) {
 var sectionClass = i % 2 === 0 ? 'section--white' : 'section--deep';
 var imgRight = i % 2 === 0;
 html += '<section class="section ' + sectionClass + '" id="' + esc(q.slug) + '"><div class="wrap">';
 // Right-hand column: a photo when one is set, otherwise the logo fills the
 // empty space beside the text. Full width only when there is neither.
 var qualMod = q.image ? '' : (q.logo ? ' qual--logoaside' : ' qual--noimg');
 html += '<div class="qual' + qualMod + '">';
 // Body
 html += '<div class="qual__body">';
 var qk = 'professional.qualifications.' + i + '.';
 html += '<span class="qual__code"><span' + dsk(qk + 'code') + '>' + esc(q.code) + '</span> · <span' + dsk(qk + 'country') + '>' + esc(q.country) + '</span></span>';
 html += '<h2 class="qual__title reveal"' + dsk(qk + 'full_name') + '>' + esc(q.full_name) + '</h2>';
 html += '<p class="qual__summary reveal" data-delay="1"' + dsk(qk + 'summary') + '>' + esc(q.summary) + '</p>';
 html += '<p class="qual__long reveal" data-delay="2"' + dsk(qk + 'long_description') + '>' + esc(q.long_description) + '</p>';
 if (q.highlights && q.highlights.length) {
 html += '<ul class="qual__highlights reveal" data-delay="3">';
 q.highlights.forEach(function (h, hi) {
 html += '<li' + dsk(qk + 'highlights.' + hi) + '>' + esc(h) + '</li>';
 });
 html += '</ul>';
 }
 if (q.official_url || q.flyer) {
 html += '<span class="qual__ctas">';
 if (q.official_url) {
 html += '<a class="qual__cta" href="' + esc(q.official_url) + '" target="_blank" rel="noopener"><span' + dsk(qk + 'cta_label') + '>' + esc(q.cta_label || 'Official site') + '</span> →</a>';
 }
 if (q.flyer) {
 html += '<a class="qual__flyer" href="' + esc(mediaSrc(q.flyer)) + '" target="_blank" rel="noopener">' +
 '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/></svg>' +
 '<span' + dsk(qk + 'flyer_label') + '>' + esc(q.flyer_label || 'View Flyer') + '</span></a>';
 }
 html += '</span>';
 }
 html += '</div>';
 // Image
 // Only render the photo column when an image is actually set; otherwise the
 // text should use the full width instead of leaving an empty box.
 if (q.image) {
 html += '<div class="qual__img reveal" data-delay="1">';
 html += '<img src="' + esc(mediaSrc(q.image)) + '" alt="' + esc(q.full_name || 'Professional qualification') + '" loading="lazy" decoding="async" onerror="this.closest(\'.qual__img\').style.display=\'none\'">';
 html += '</div>';
 } else if (q.logo) {
 // Logo card in the right-hand column, vertically centred against the copy.
 html += '<div class="qual__logo-col reveal" data-delay="1">';
 html += '<div class="qual__logo"><img src="' + esc(mediaSrc(q.logo)) + '" alt="' + esc(q.code || q.full_name || 'Logo') + '" loading="lazy" decoding="async" onerror="this.closest(\'.qual__logo-col\').style.display=\'none\'"></div>';
 html += '</div>';
 }
 html += '</div></div></section>';
 });
 }

 // MoU partners section
 if (data.mou_partners && data.mou_partners.firms && data.mou_partners.firms.length) {
 html += '<section class="section section--paper"><div class="wrap">';
 html += '<div class="section-head"><div class="section-head__l">';
 html += '<span class="kicker">Training partners</span>';
 html += '<h2 class="section-head__title reveal">' + esc(data.mou_partners.title) + '</h2>';
 html += '<p class="section-head__sub reveal" data-delay="1">' + esc(data.mou_partners.lead) + '</p>';
 html += '</div></div>';
 html += '<div class="mou-grid">';
 data.mou_partners.firms.forEach(function (f, i) {
 html += '<article class="mou-card reveal"' + (i ? ' data-delay="' + Math.min(i, 4) + '"' : '') + '>';
 html += '<div class="mou-card__name">' + esc(f.name) + '</div>';
 html += '<div class="mou-card__signer">Signed by ' + esc(f.signed_by) + '</div>';
 html += '</article>';
 });
 html += '</div></div></section>';
 }

 // Contact strip
 if (data.contact) {
 html += '<section class="section section--green-dark"><div class="wrap" style="text-align:center;">';
 html += '<span class="kicker" style="color:var(--gold-400);"' + dsk('professional.contact.kicker') + '>' + esc(data.contact.kicker || 'Need clarity?') + '</span>';
 html += '<h3 style="font-family:var(--font-display);font-size:clamp(1.6rem,3vw,2.4rem);color:#fff;margin:.4rem 0 1rem;"' + dsk('professional.contact.note') + '>' + esc(data.contact.note) + '</h3>';
 html += '<p style="color:rgba(255,255,255,.85);">';
 html += '<a href="tel:' + esc((data.contact.phone || '').replace(/\\s/g, '')) + '" style="color:var(--gold-400);font-weight:600;"><span' + dsk('professional.contact.phone') + '>' + esc(data.contact.phone) + '</span></a>';
 html += ' &nbsp;·&nbsp; ';
 html += '<a href="mailto:' + esc(data.contact.email) + '" style="color:var(--gold-400);font-weight:600;"><span' + dsk('professional.contact.email') + '>' + esc(data.contact.email) + '</span></a>';
 html += '</p></div></section>';
 }

 mount.innerHTML = html;
 attachReveals(mount);
 });
 }

 /* ---------- NOTICES (CMS-driven) ---------- */
 function initNotices() {
 var mount = document.getElementById("notices-mount");
 if (!mount) return;
 fetch("/data/notices.json?t=" + Date.now(), {cache: "no-store"})
 .then(function (r) { return r.ok ? r.json() : null; })
 .catch(function () { return null; })
 .then(function (data) {
 if (!data || !data.items || !data.items.length) {
 mount.innerHTML = '<div class="notices-empty">No notices posted right now. Editors can add timetables, datesheets, forms or announcements via the <a href="/admin/" style="color:var(--green-700);font-weight:600;text-decoration:underline;text-underline-offset:3px;">admin portal</a>.</div>';
 return;
 }
 var items = data.items.slice();
 items.forEach(function (it, ix) { if (it.__i === undefined) it.__i = ix; });
 // Sort: pinned first, then most recent date
 items.sort(function (a, b) {
 if (a.pinned && !b.pinned) return -1;
 if (!a.pinned && b.pinned) return 1;
 return (b.date || "").localeCompare(a.date || "");
 });
 var html = '<div class="notices-grid">';
 items.forEach(function (n, i) {
 var nk = 'notices.items.' + n.__i + '.';   // must be declared before first use
 var catKey = (n.category || "").toLowerCase().replace(/\s+/g, "-");
 var catClass = "notice__cat";
 if (catKey === "timetable") catClass += " notice__cat--timetable";
 else if (catKey === "datesheet") catClass += " notice__cat--datesheet";
 else if (catKey === "google-form" || catKey === "form") catClass += " notice__cat--form";
 else if (catKey === "result") catClass += " notice__cat--result";
 else if (catKey === "announcement") catClass += " notice__cat--announcement";
 html += '<article class="notice' + (n.pinned ? ' notice--pinned' : '') + '">';
 html += '<div class="notice__head">';
 html += '<span class="' + catClass + '">' + (n.pinned ? '★ ' : '') + '<span' + dsk(nk + 'category') + '>' + esc(n.category || 'Notice') + '</span></span>';
 if (n.date) {
 var d = new Date(n.date);
 var dateStr = isNaN(d.getTime()) ? n.date : d.toLocaleDateString("en-GB", {day: "numeric", month: "short", year: "numeric"});
 html += '<span class="notice__date">' + esc(dateStr) + '</span>';
 }
 html += '</div>';
 html += '<h3 class="notice__title"' + dsk(nk + 'title') + '>' + esc(n.title) + '</h3>';
 if (n.description) html += '<p class="notice__desc"' + dsk(nk + 'description') + '>' + esc(n.description) + '</p>';
 if (n.link_url) {
 var label = n.link_label || "View";
 html += '<a class="notice__cta" href="' + esc(n.link_url) + '" target="_blank" rel="noopener"><span' + dsk(nk + 'link_label') + '>' + esc(label) + '</span> →</a>';
 }
 html += '</article>';
 });
 html += '</div>';
 mount.innerHTML = html;
 attachReveals(mount);
 });
 }

 /* ---------- EVENTS (CMS-driven, optional on news.html) ---------- */
 function initEvents() {
 var mount = document.getElementById("events-mount");
 var homeMount = document.getElementById("events-home-mount");
 if (!mount && !homeMount) return;
 fetch("/data/events.json?t=" + Date.now(), {cache: "no-store"})
 .then(function (r) { return r.ok ? r.json() : null; })
 .catch(function () { return null; })
 .then(function (data) {
 if (!data || !data.items) return;
 data.items.forEach(function (it, ix) { if (it.__i === undefined) it.__i = ix; });
 if (mount) renderEvents(mount, data.items, false);
 if (homeMount) {
 var featured = data.items.filter(function (e) { return e.featured_on_home; });
 if (featured.length) renderEvents(homeMount, featured.slice(0, 4), true);
 else homeMount.style.display = "none"; // nothing flagged for the home page
 }
 });
 }
 function renderEvents(host, items, homeStyle) {
 var html = '';
 items.forEach(function (e, i) {
 var delay = i ? ' data-delay="' + Math.min(i, 3) + '"' : '';
 var ek = 'events.items.' + (e.__i === undefined ? i : e.__i) + '.';
 html += '<article class="event reveal"' + delay + '>';
 html += '<div class="event__date"><span' + dsk(ek + 'month') + '>' + esc(e.month || '') + '</span><strong' + dsk(ek + 'day') + '>' + esc(e.day || '') + '</strong></div>';
 html += '<div>';
 // the whole title is the link, not just the small arrow at the end
 html += '<h3 class="event__title"><a class="event__link" href="' + esc(e.link_url || '/contact.html') + '"' + dsk(ek + 'title') + '>' + esc(e.title) + '</a></h3>';
 if (e.meta) html += '<div class="event__meta"' + dsk(ek + 'meta') + '>' + esc(e.meta) + '</div>';
 html += '</div>';
 html += '<a href="' + esc(e.link_url || '/contact.html') + '" class="event__cta" aria-label="More">';
 html += '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 5l7 7-7 7"/></svg>';
 html += '</a></article>';
 });
 host.innerHTML = html;
 attachReveals(host);
 }

 /* ---------- NEWS ARTICLES (CMS-driven, news.html) ---------- */
 function initNews() {
 var mount = document.getElementById("news-mount");
 if (!mount) return;
 fetch("/data/news.json?t=" + Date.now(), {cache: "no-store"})
 .then(function (r) { return r.ok ? r.json() : null; })
 .catch(function () { return null; })
 .then(function (data) {
 if (!data || !data.items) return;
 data.items.forEach(function (it, ix) { if (it.__i === undefined) it.__i = ix; });
 var items = data.items.slice().sort(function (a, b) {
 return (b.date || "").localeCompare(a.date || "");
 });
 var html = '<div class="prog-grid-light" style="grid-template-columns:repeat(3,1fr);">';
 items.forEach(function (a, i) {
 var delay = i ? ' data-delay="' + Math.min(i, 3) + '"' : '';
 var d = a.date ? new Date(a.date) : null;
 var dateStr = (d && !isNaN(d.getTime())) ? d.toLocaleDateString("en-GB", {day: "numeric", month: "short", year: "numeric"}) : (a.date || "");
 html += '<article class="prog-card reveal"' + delay + ' style="background:rgba(255,255,255,.08);border-color:rgba(255,255,255,.18);">';
 if (a.image) {
 html += '<div style="margin:-1.8rem -1.8rem 1.2rem -1.8rem;aspect-ratio:16/9;overflow:hidden;border-radius:var(--r) var(--r) 0 0;background:rgba(0,0,0,.2);">';
 html += '<img src="' + esc(mediaSrc(a.image)) + '" alt="' + esc(a.title || 'News') + '" loading="lazy" decoding="async" style="width:100%;height:100%;object-fit:cover;" onerror="this.style.opacity=0">';
 html += '</div>';
 }
 html += '<h3 style="color:#fff;"' + dsk('news.items.' + a.__i + '.title') + '>' + esc(a.title) + '</h3>';
 html += '<p class="prog-card__meta" style="color:var(--gold-400);">' + esc(dateStr) + '</p>';
 html += '<p class="prog-card__text" style="color:rgba(255,255,255,.85);"' + dsk('news.items.' + a.__i + '.summary') + '>' + esc(a.summary) + '</p>';
 html += '</article>';
 });
 html += '</div>';
 mount.innerHTML = html;
 attachReveals(mount);
 });
 }

 /* ---------- COUNTER ANIMATION (hero stats) ---------- */
 function initCounters() {
 var els = document.querySelectorAll("[data-count]");
 if (!els.length) return;
 function animate(el) {
 var target = parseFloat(String(el.textContent).replace(/[^\d.]/g, "")) || parseFloat(el.getAttribute("data-count")) || 0;
 var dur = 1500;
 var start = performance.now();
 function tick(now) {
 var t = Math.min(1, (now - start) / dur);
 var eased = 1 - Math.pow(1 - t, 3);
 var val = Math.floor(target * eased);
 el.textContent = val.toLocaleString();
 if (t < 1) requestAnimationFrame(tick);
 else el.textContent = target.toLocaleString();
 }
 requestAnimationFrame(tick);
 }
 if ("IntersectionObserver" in window) {
 var io = new IntersectionObserver(function (entries) {
 entries.forEach(function (e) {
 if (e.isIntersecting && !e.target._counted) {
 e.target._counted = true;
 animate(e.target);
 io.unobserve(e.target);
 }
 });
 }, {threshold: 0.3});
 els.forEach(function (el) { io.observe(el); });
 } else {
 els.forEach(animate);
 }
 }

 /* ---------- ATTACH REVEALS to dynamically-rendered content ---------- */
 function attachReveals(container) {
 if (!container) return;
 var els = container.querySelectorAll(".reveal");
 if (!window.gsap || !window.ScrollTrigger) {
 // Fallback, just show them
 els.forEach(function (el) { el.classList.add("is-in"); });
 return;
 }
 els.forEach(function (el) {
 gsap.fromTo(el, {opacity: 0, y: 40}, {
 opacity: 1, y: 0, duration: 0.55, ease: "expo.out",
 scrollTrigger: {trigger: el, start: "top 95%", toggleActions: "play none none none"}
 });
 });
 if (window.ScrollTrigger) ScrollTrigger.refresh();
 }

 /* ---------- FACULTY (CMS-driven) ---------- */
 function initFaculty() {
 var full = document.getElementById("faculty-mount");
 var preview = document.getElementById("faculty-preview-mount");
 if (!full && !preview) return;
 fetch("/data/faculty.json?t=" + Date.now(), {cache: "no-store"})
 .then(function (r) { return r.ok ? r.json() : null; })
 .catch(function () { return null; })
 .then(function (data) {
 if (!data || !data.departments) return;
 if (preview) renderFacultyPreview(preview, data);
 if (full) renderFacultyFull(full, data);
 });
 }
 /* Homepage faculty preview. The homepage no longer shows profile cards -
    the section is heading + link only - so this only runs if the mount exists. */
 function renderFacultyPreview(host, data) {
 // Members can be hidden from the homepage via the CMS flag `hide_on_home`.
 var pool = [];
 (data.departments || []).forEach(function (dept, di) {
 (dept.members || []).forEach(function (m, mi) { if (m.__k === undefined) m.__k = 'faculty.departments.' + di + '.members.' + mi + '.'; pool.push(m); });
 });
 var members = pool.filter(function (m) {
 if (m.hide_on_home) return false; // set per person in the CMS (Faculty > member > Hide from homepage preview)
 return true;
 }).slice(0, 3);
 if (!members.length) return;
 var html = '';
 members.forEach(function (m, i) {
 // Homepage preview is deliberately text-only - no portraits in this section.
 html += '<article class="fac-card fac-card--text reveal"' + (i ? ' data-delay="' + i + '"' : '') + '>';
 html += '<div class="fac-card__body">';
 html += '<div class="fac-card__name"' + dsk(m.__k && m.__k + 'name') + '>' + esc(m.name) + '</div>';
 html += '<div class="fac-card__role"' + dsk(m.__k && m.__k + 'role') + '>' + esc(m.role) + '</div>';
 if (m.bio) html += '<div class="fac-card__bio"' + dsk(m.__k && m.__k + 'bio') + '>' + esc(m.bio) + '</div>';
 html += '</div></article>';
 });
 host.innerHTML = html;
 attachReveals(host);
 }
 function renderFacultyFull(host, data) {
 var html = '';
 data.departments.forEach(function (dept, di) {
 var sectionClass = di % 2 === 0 ? "section section--white" : "section section--deep";
 var dk = 'faculty.departments.' + di + '.';
 html += '<section class="' + sectionClass + '"><div class="wrap">';
 html += '<div class="section-head"><div class="section-head__l">';
 html += '<span class="kicker"' + dsk(dk + 'kicker') + '>' + esc(dept.kicker || '') + '</span>';
 html += '<h2 class="section-head__title reveal"' + dsk(dk + 'name') + '>' + esc(dept.name) + '</h2>';
 if (dept.intro) html += '<p class="section-head__sub reveal" data-delay="1"' + dsk(dk + 'intro') + '>' + esc(dept.intro) + '</p>';
 html += '</div></div>';

 var layout = dept.layout || 'cards';
 var members = dept.members || [];

 function initialsOf(name) {
 return (name || '?').replace(/^(Mr\.|Ms\.|Mrs\.|Dr\.|Prof\.)\s+/i, '')
 .split(/\s+/).filter(Boolean).slice(0, 2)
 .map(function (w) { return w.charAt(0).toUpperCase(); }).join('');
 }

 /* ---- PROFILE layout: full side-by-side profiles (Leadership) ---- */
 if (layout === 'profile') {
 html += '<div class="lead-profiles">';
 members.forEach(function (m, mi) {
 var mk = dk + 'members.' + mi + '.';
 html += '<article class="lead-profile reveal"' + (mi ? ' data-delay="1"' : '') + '>';
 html += '<div class="lead-profile__head">';
 if (m.image) {
 html += '<div class="lead-profile__photo"><img src="' + esc(mediaSrc(m.image)) + '" alt="' + esc(m.name) + '" loading="lazy" onerror="this.parentNode.innerHTML=\'<span>' + esc(initialsOf(m.name)) + '</span>\'"></div>';
 } else {
 html += '<div class="lead-profile__photo"><span>' + esc(initialsOf(m.name)) + '</span></div>';
 }
 html += '<div class="lead-profile__id">';
 html += '<h3 class="lead-profile__name"' + dsk(mk + 'name') + '>' + esc(m.name) + '</h3>';
 html += '<div class="lead-profile__role"' + dsk(mk + 'role') + '>' + esc(m.role || '') + '</div>';
 if (m.credentials) html += '<div class="lead-profile__creds"' + dsk(mk + 'credentials') + '>' + esc(m.credentials) + '</div>';
 html += '</div></div>';
 var paras = (m.paragraphs && m.paragraphs.length) ? m.paragraphs : (m.bio ? [m.bio] : []);
 if (paras.length) {
 // Long profiles are clamped so every card lines up; "View more" expands.
 var bioId = 'facbio-' + di + '-' + mi;
 html += '<div class="lead-profile__bio is-clamped" id="' + bioId + '">';
 paras.forEach(function (t, pi) {
 html += '<p' + dsk(m.paragraphs && m.paragraphs.length ? mk + 'paragraphs.' + pi : mk + 'bio') + '>' + esc(t) + '</p>';
 });
 html += '</div>';
 html += '<button class="lead-profile__more" type="button" data-bio="' + bioId + '" aria-expanded="false">View more' +
 '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg></button>';
 }
 html += '</article>';
 });
 html += '</div>';
 }

 /* ---- LIST layout: compact name + designation rows (Lecturers, Admin) ---- */
 else if (layout === 'list') {
 html += '<ol class="fac-list">';
 members.forEach(function (m, mi) {
 var mk = dk + 'members.' + mi + '.';
 html += '<li class="fac-list__row reveal" style="--i:' + mi + '">';
 html += '<span class="fac-list__num">' + (mi + 1 < 10 ? '0' : '') + (mi + 1) + '</span>';
 html += '<span class="fac-list__name"' + dsk(mk + 'name') + '>' + esc(m.name) + '</span>';
 html += '<span class="fac-list__role"' + dsk(mk + 'role') + '>' + esc(m.role || '') + '</span>';
 html += '</li>';
 });
 html += '</ol>';
 }

 /* ---- STAFF layout: boxed cards with a square photo (Administrative Staff) ---- */
 else if (layout === 'staff') {
 html += '<div class="staff-grid">';
 members.forEach(function (m, mi) {
 var mk = dk + 'members.' + mi + '.';
 html += '<article class="staff-card reveal"' + (mi ? ' data-delay="' + Math.min(mi, 3) + '"' : '') + '>';
 var sfb = '<div class="staff-card__fallback"><span>' + esc(initialsOf(m.name)) + '</span></div>';
 html += '<div class="staff-card__img">';
 if (m.image) {
 html += '<img src="' + esc(mediaSrc(m.image)) + '" alt="' + esc(m.name) + '" loading="lazy" decoding="async" onerror="this.style.display=\'none\';var f=this.parentNode.querySelector(\'.staff-card__fallback\');if(f)f.style.display=\'flex\';">';
 html += sfb.replace('class="staff-card__fallback"', 'class="staff-card__fallback" style="display:none"');
 } else {
 html += sfb;
 }
 html += '</div>';
 html += '<div class="staff-card__body">';
 html += '<div class="staff-card__name"' + dsk(mk + 'name') + '>' + esc(m.name) + '</div>';
 html += '<div class="staff-card__role"' + dsk(mk + 'role') + '>' + esc(m.role || '') + '</div>';
 html += '</div></article>';
 });
 html += '</div>';
 }

 /* ---- CARDS layout (default): photo card + profile text ---- */
 else {
 html += '<div class="faculty-grid">';
 members.forEach(function (m, mi) {
 var mk = dk + 'members.' + mi + '.';
 html += '<article class="fac-card reveal"' + (mi ? ' data-delay="' + Math.min(mi, 3) + '"' : '') + '>';
 var fb = '<div class="fac-card__fallback"><span>' + esc(initialsOf(m.name)) + '</span></div>';
 if (m.image) {
 html += '<div class="fac-card__img"><img src="' + esc(mediaSrc(m.image)) + '" alt="' + esc(m.name) + '" loading="lazy" onerror="this.style.display=\'none\';var f=this.parentNode.querySelector(\'.fac-card__fallback\');if(f)f.style.display=\'flex\';">' + fb.replace('class="fac-card__fallback"', 'class="fac-card__fallback" style="display:none"') + '</div>';
 } else {
 html += '<div class="fac-card__img">' + fb + '</div>';
 }
 html += '<div class="fac-card__overlay"></div>';
 html += '<div class="fac-card__body">';
 html += '<div class="fac-card__name"' + dsk(mk + 'name') + '>' + esc(m.name) + '</div>';
 html += '<div class="fac-card__role"' + dsk(mk + 'role') + '>' + esc(m.role) + '</div>';
 if (m.bio) html += '<div class="fac-card__bio"' + dsk(mk + 'bio') + '>' + esc(m.bio) + '</div>';
 html += '</div></article>';
 });
 html += '</div>';
 }

 html += '</div></section>';
 });
 host.innerHTML = html;
 attachReveals(host);
 // "View more" toggles for clamped profile text
 host.querySelectorAll('.lead-profile__more').forEach(function (btn) {
 var bio = document.getElementById(btn.getAttribute('data-bio'));
 if (!bio) return;
 // hide the button when the text is short enough to fit anyway
 requestAnimationFrame(function () {
 if (bio.scrollHeight <= bio.clientHeight + 4) { btn.style.display = 'none'; bio.classList.remove('is-clamped'); }
 });
 btn.addEventListener('click', function () {
 var open = bio.classList.toggle('is-clamped') === false;
 btn.setAttribute('aria-expanded', open ? 'true' : 'false');
 btn.classList.toggle('is-open', open);
 btn.childNodes[0].nodeValue = open ? 'View less' : 'View more';
 });
 });

 }

 /* ---------- PROGRAMS (CMS-driven) ---------- */
 function initPrograms() {
 var full = document.getElementById("programs-mount");
 var preview = document.getElementById("programs-preview-mount");
 if (!full && !preview) return;
 fetch("/data/programs.json?t=" + Date.now(), {cache: "no-store"})
 .then(function (r) { return r.ok ? r.json() : null; })
 .catch(function () { return null; })
 .then(function (data) {
 if (!data || !data.items) return;
 if (preview) renderProgramsPreview(preview, data.items);
 if (data.groups && data.groups.length) window.__LSAF_PROGRAM_GROUPS = data.groups;
 if (full) renderProgramsFull(full, data.items);
 });
 }
 function renderProgramsPreview(host, items) {
 function cardHtml(p, i, isDupe) {
 var html = '';
 html += '<article class="ps-card"' + (isDupe ? ' aria-hidden="true"' : '') + '>';
 html += '<div class="ps-card__img">';
 html += '<span class="ps-card__tag"' + (isDupe ? '' : dsk('programs.items.' + p.__i + '.tier')) + '>' + esc(p.tier) + '</span>';
 html += '<img src="' + esc(mediaSrc(p.image)) + '" alt="' + esc(p.title || 'Program') + '" loading="lazy" decoding="async">';
 html += '</div>';
 html += '<div class="ps-card__body">';
 html += '<div class="ps-card__type"' + (isDupe ? '' : dsk('programs.items.' + p.__i + '.code')) + '>' + esc(p.code) + '</div>';
 html += '<h3 class="ps-card__title"' + (isDupe ? '' : dsk('programs.items.' + p.__i + '.title')) + '>' + esc(p.title) + '</h3>';
 html += '<p class="ps-card__text"' + (isDupe ? '' : dsk('programs.items.' + p.__i + '.short_description')) + '>' + esc(p.short_description) + '</p>';
 html += '<div class="ps-card__foot">';
 html += '<span class="ps-card__duration"' + (isDupe ? '' : dsk('programs.items.' + p.__i + '.duration_label')) + '>' + esc(p.duration_label) + '</span>';
 html += '<a href="/curriculum.html?program=' + esc(p.slug) + '" class="ps-card__go" aria-label="Read more"' + (isDupe ? ' tabindex="-1"' : '') + '>';
 html += '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 5l7 7-7 7"/></svg>';
 html += '</a></div></div></article>';
 return html;
 }
 items.forEach(function (it, ix) { if (it.__i === undefined) it.__i = ix; });
 var slice = items.slice(0, 6);
 // Render TWICE for seamless marquee loop (-50% transform wraps).
 // Skip the duplicate if the user prefers reduced motion (otherwise the cards stack visibly).
 var prefersReduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
 var html = '';
 slice.forEach(function (p, i) { html += cardHtml(p, i, false); });
 if (!prefersReduce) {
 slice.forEach(function (p, i) { html += cardHtml(p, i, true); });
 }
 host.innerHTML = html;
 attachReveals(host);
 }
 function renderProgramsFull(host, items) {
 // Group by tier
 var grouped = {Undergraduate: [], Postgraduate: [], Doctoral: []};
 items.forEach(function (p, ix) {
 if (p.__i === undefined) p.__i = ix;
 if (grouped[p.tier]) grouped[p.tier].push(p);
 });
 var html = '';
 var tierIndex = 0;
 (window.__LSAF_PROGRAM_GROUPS || [
 {key: "Undergraduate", title: "Bachelor's programs.", intro: "Four-year degrees built for students entering after intermediate. Each program leads into a distinct professional pathway."},
 {key: "Postgraduate", title: "Master's programs.", intro: "Research-intensive Master's for graduates aiming at advanced practice or academia."},
 {key: "Doctoral", title: "The PhD.", intro: "A doctoral degree for the scholars who will shape the field."}
 ]).forEach(function (group, gi) {
 if (!grouped[group.key].length) return;
 var sectionClass = tierIndex % 2 === 0 ? "section section--white" : "section section--deep";
 tierIndex++;
 html += '<section class="' + sectionClass + '" id="' + group.key.toLowerCase() + '"><div class="wrap">';
 html += '<div class="section-head"><div class="section-head__l">';
 var gk = 'programs.groups.' + gi + '.';
 html += '<span class="kicker"' + dsk(gk + 'key') + '>' + esc(group.key) + '</span>';
 html += '<h2 class="section-head__title reveal"' + dsk(gk + 'title') + '>' + esc(group.title) + '</h2>';
 html += '<p class="section-head__sub reveal" data-delay="1"' + dsk(gk + 'intro') + '>' + esc(group.intro) + '</p>';
 html += '</div></div>';
 html += '<div class="prog-grid">';
 grouped[group.key].forEach(function (p, i) {
 var delay = i ? ' data-delay="' + Math.min(i, 3) + '"' : '';
 var pk = 'programs.items.' + p.__i + '.';
 html += '<article class="prog-tile reveal"' + delay + ' id="' + esc(p.slug) + '">';
 html += '<div class="prog-tile__img"><img src="' + esc(mediaSrc(p.image)) + '" alt="' + esc(p.title || 'Program') + '" loading="lazy" decoding="async">';
 html += '<span class="prog-tile__tag"' + dsk(pk + 'code') + '>' + esc(p.code) + '</span>';
 html += '</div>';
 html += '<div class="prog-tile__body">';
 html += '<h3 class="prog-tile__title"' + dsk(pk + 'title') + '>' + esc(p.title) + '</h3>';
 html += '<p class="prog-tile__text"' + dsk(pk + 'short_description') + '>' + esc(p.short_description) + '</p>';
 html += '<div class="prog-tile__meta"' + dsk(pk + 'duration_label') + '>' + esc(p.duration_label) + '</div>';
 html += '<a href="/curriculum.html?program=' + esc(p.slug) + '" class="prog-tile__cta" aria-label="View details: ' + esc(p.title || 'program') + '">';
 html += 'View Details';
 html += '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 5l7 7-7 7"/></svg>';
 html += '</a>';
 html += '</div>';
 html += '</article>';
 });
 html += '</div>';
 html += '</div></section>';
 });
 host.innerHTML = html;
 attachReveals(host);
 }

 /* ---------- CAMPAIGN SLIDER ---------- */
 function initSlider() {
 var mount = document.getElementById("campaigns-mount");
 if (!mount) return;
 fetch("/data/campaigns.json?t=" + Date.now(), {cache: "no-store"})
 .then(function (r) { return r.ok ? r.json() : null; })
 .catch(function () { return null; })
 .then(function (data) {
 var items = (data && data.items) ? data.items : [];
 items = items.filter(function (it) { return it && it.image; });
 if (!items.length) {
 mount.style.display = 'none';
 return;
 }
 renderSlider(mount, items);
 });
 }
 function esc(s){return String(s||"").replace(/[&<>"']/g,function(c){return ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c];});}
 // Safely URL-encode a media path (filenames may contain spaces/brackets),
 // without double-encoding an already-encoded path. Missing this definition
 // crashed the professional/news/programs renderers, blanking those sections.
 function mediaSrc(u){ u=String(u||''); if(!u) return ''; try { return encodeURI(decodeURI(u)); } catch(e){ return encodeURI(u); } }
 /* Tag a rendered element with the data path it came from, so Edit Mode can
    edit list-driven content (programs, news, faculty, FAQ...) that JavaScript
    builds at runtime. Path example: "news.items.3.title" -> data/news.json.
    Only pass paths to RAW stored values - never to formatted/derived text
    (dates, initials), or an edit would overwrite the source with display text. */
 function dsk(path){ return path ? ' data-site-key="' + path + '"' : ''; }
 function renderSlider(host, items) {
 // Render duplicates for seamless marquee loop, unless reduced-motion
 var prefersReduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

 function cardHtml(it, i, isDupe) {
 var clickable = it.button_url ? true : false;
 var tag = clickable ? 'a' : 'div';
 var hrefAttr = clickable ? ' href="' + esc(it.button_url) + '"' : '';
 var html = '<' + tag + ' class="cmp-card"' + hrefAttr + (isDupe ? ' aria-hidden="true" tabindex="-1"' : '') + '>';
 html += '<div class="cmp-card__img">';
 html += '<img src="' + encodeURI(it.image) + '" alt="' + esc(it.alt || it.heading || it.eyebrow || "Campaign") + '" loading="' + (i === 0 && !isDupe ? 'eager' : 'lazy') + '">';
 html += '</div>';
 if (it.eyebrow || it.heading || it.text || it.button_text) {
 html += '<div class="cmp-card__body">';
 var ck = isDupe ? null : 'campaigns.items.' + it.__i + '.';
 if (it.eyebrow) html += '<span class="cmp-card__eyebrow"' + dsk(ck && ck + 'eyebrow') + '><i class="cmp-card__dot"></i>' + esc(it.eyebrow) + '</span>';
 if (it.heading) html += '<h3 class="cmp-card__title"' + dsk(ck && ck + 'heading') + '>' + esc(it.heading) + '</h3>';
 if (it.text) html += '<p class="cmp-card__text"' + dsk(ck && ck + 'text') + '>' + esc(it.text) + '</p>';
 if (it.button_text && it.button_url) {
 html += '<span class="cmp-card__cta"' + dsk(ck && ck + 'button_text') + '>' + esc(it.button_text);
 html += ' <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 5l7 7-7 7"/></svg>';
 html += '</span>';
 }
 html += '</div>';
 }
 html += '</' + tag + '>';
 return html;
 }

 items.forEach(function (it, ix) { if (it.__i === undefined) it.__i = ix; });
 var html = '<div class="cmp-wrap"><div class="cmp-track">';
 items.forEach(function (it, i) { html += cardHtml(it, i, false); });
 if (!prefersReduce && items.length > 1) {
 // Duplicate so the marquee loops seamlessly
 items.forEach(function (it, i) { html += cardHtml(it, i, true); });
 }
 html += '</div></div>';
 host.innerHTML = html;
 }
 function runSlider(){/* legacy fade slider replaced by CSS marquee, no JS needed */}

 /* ---------- JOURNEY RAIL (homepage) ----------
    A fixed, slim progress spine on the right edge: one dot per section,
    a gold fill that tracks scroll piecewise between dots, a glowing comet
    head, hover labels, and click-to-jump (Lenis-aware). Never overlaps
    content because it lives in the viewport gutter. Desktop only. */
 function initJourneyRail() {
   if (!document.querySelector(".pathway-section") || !document.querySelector(".section.stats")) return;
   var main = document.querySelector("main");
   if (!main || window.innerWidth < 1101) return;

   // Sections worth a stop (hero first, then every substantial section)
   var secs = Array.prototype.filter.call(
     main.querySelectorAll(":scope > section"),
     function (s) { return s.offsetHeight > 150; }
   );
   if (secs.length < 3) return;

   function labelFor(s, i) {
     if (s.classList.contains("fx-hero")) return "Top";
     if (s.classList.contains("apply-cta")) return "Apply";
     var k = s.querySelector(".kicker");
     if (k) {
       var t = k.textContent.replace(/^\s*\d+\s*\/\s*/, "").trim();
       if (t) return t;
     }
     var al = s.getAttribute("aria-label");
     if (al) return al;
     var h = s.querySelector("h2");
     if (h) {
       var ht = h.textContent.trim();
       return ht.length > 26 ? ht.slice(0, 24) + "..." : ht;
     }
     return "Section " + (i + 1);
   }

   var rail = document.createElement("nav");
   rail.className = "journey-rail";
   rail.setAttribute("aria-label", "Page sections");
   var track = document.createElement("div");
   track.className = "journey-rail__track";
   var fill = document.createElement("div");
   fill.className = "journey-rail__fill";
   var comet = document.createElement("div");
   comet.className = "journey-rail__comet";
   track.appendChild(fill);
   track.appendChild(comet);
   rail.appendChild(track);

   var dots = [];
   secs.forEach(function (s, i) {
     var b = document.createElement("button");
     b.type = "button";
     b.className = "journey-rail__dot";
     b.style.top = (i / (secs.length - 1) * 100) + "%";
     var lbl = labelFor(s, i);
     b.setAttribute("aria-label", "Go to " + lbl);
     var span = document.createElement("span");
     span.className = "journey-rail__label";
     span.textContent = lbl;
     b.appendChild(span);
     b.addEventListener("click", function () {
       var hdr = document.querySelector(".site-header");
       var off = (hdr ? hdr.offsetHeight : 0) + 12;
       if (i === 0) {
         if (lenis) lenis.scrollTo(0, { duration: 1.4 });
         else window.scrollTo({ top: 0, behavior: "smooth" });
       } else if (lenis) {
         lenis.scrollTo(s, { offset: -off, duration: 1.4 });
       } else {
         var top = s.getBoundingClientRect().top + window.scrollY - off;
         window.scrollTo({ top: top, behavior: "smooth" });
       }
     });
     track.appendChild(b);
     dots.push(b);
   });
   document.body.appendChild(rail);

   var tops = [];
   function measure() {
     tops = secs.map(function (s) {
       return s.getBoundingClientRect().top + window.scrollY;
     });
   }
   measure();

   function update() {
     // Reference point: 35% down the viewport feels like "where I am"
     var y = window.scrollY + window.innerHeight * 0.35;
     var n = tops.length;
     var seg = n - 1, frac = 1;
     for (var i = 0; i < n - 1; i++) {
       if (y < tops[i + 1]) {
         seg = i;
         frac = (y - tops[i]) / Math.max(1, tops[i + 1] - tops[i]);
         break;
       }
     }
     if (y >= tops[n - 1]) {
       var endY = document.documentElement.scrollHeight - window.innerHeight * 0.65;
       seg = n - 1;
       frac = Math.min(1, (y - tops[n - 1]) / Math.max(1, endY - tops[n - 1]));
     }
     frac = Math.max(0, Math.min(1, frac));
     var progress = seg >= n - 1 ? (n - 2 + frac) / (n - 1) : (seg + frac) / (n - 1);
     progress = Math.max(0, Math.min(1, progress));
     fill.style.height = (progress * 100) + "%";
     comet.style.top = (progress * 100) + "%";
     var active = seg >= n - 1 ? n - 1 : (frac > 0.5 ? seg + 1 : seg);
     for (var k = 0; k < dots.length; k++) {
       dots[k].classList.toggle("is-active", k === active);
       dots[k].classList.toggle("is-past", k < active);
     }
   }
   update();

   var ticking = false;
   window.addEventListener("scroll", function () {
     if (ticking) return;
     ticking = true;
     requestAnimationFrame(function () { update(); ticking = false; });
   }, { passive: true });

   var rT;
   window.addEventListener("resize", function () {
     clearTimeout(rT);
     rT = setTimeout(function () {
       if (window.innerWidth < 1101) { rail.style.display = "none"; return; }
       rail.style.display = "";
       measure(); update();
     }, 200);
   });
 }

 /* ---------- INIT ---------- */
 document.addEventListener("DOMContentLoaded", function () {
 // Run the animated background immediately and independently, so it can never
 // be blocked by an error in any other init.
 try { initBgFx(); } catch (e) {}

 // Helper: isolate every init so one failure cannot cascade and kill the rest
 // (this is what previously caused "nothing works": one error stopped everything).
 function run(fn) { try { fn(); } catch (e) {} }

 runLoader(function () {
 // Reveal the hero headline immediately and reliably the moment the loader
 // lifts (idempotent, so initSiteSettings/fallback below can't double-run it).
 run(animateHero);
 run(initLenis);
 run(initCursor);
 run(initMagnetic);
 run(initHeader);
 run(initAnchors);
 run(initSlider);
 run(initFaculty);
 run(initPrograms);
 run(initCurriculum);
 run(initQualChips);
 run(initProfessional);
 run(initMouFirmList);
 run(initSiteSettings);
 run(initPageTransitions);
 run(initMagneticButtons);
 run(initLeadershipMessages);
 run(initMou);
 run(initDownloads);
 run(initFaq);
 run(initEnquiryForm);
  run(initContactForm);
  run(initAdmissionsContent);
  run(initPathwaysContent);
  run(initPageContent);
 run(initFeeCalculator);
 run(initPathway);
 run(initJourneyRail);
 run(initBook);
 run(initWhatsapp);
 run(initNotices);
 run(initEvents);
 run(initNews);
 run(initCounters);
 // Hero reveal fallback if the primary trigger stalls.
 setTimeout(function () { run(animateHero); }, 2500);

 /* ---------- REVEAL FAIL-SAFE WATCHDOG ----------
    Whatever else breaks (partial deploys, extension interference, a stuck
    ScrollTrigger), no reveal element that is in or above the viewport may
    stay invisible. Runs after a grace period so real animations win. */
 function initRevealFailsafe() {
   function rescue() {
     var vh = window.innerHeight;
     document.querySelectorAll(".reveal, .clip-reveal").forEach(function (el) {
       var r = el.getBoundingClientRect();
       if (r.top >= vh * 0.96 || r.bottom <= 0 || r.height === 0) return;
       var cs = getComputedStyle(el);
       var hidden = parseFloat(cs.opacity || "1") < 0.05 ||
                    (cs.clipPath && cs.clipPath.indexOf("100%") > -1);
       if (hidden) {
         el.classList.add("is-in");
         el.style.opacity = "1";
         el.style.transform = "none";
         el.style.clipPath = "inset(0 0 0% 0)";
       }
     });
     // split-line headings: spans shifted out of their mask
     document.querySelectorAll(".reveal-title .line > span").forEach(function (sp) {
       var r = sp.getBoundingClientRect();
       if (r.top >= vh * 0.96 || r.height === 0) return;
       var tr = getComputedStyle(sp).transform;
       if (tr && tr !== "none") {
         var m = tr.match(/matrix\(([^)]+)\)/);
         if (m) {
           var ty = parseFloat(m[1].split(",")[5] || "0");
           if (Math.abs(ty) > r.height * 0.5) sp.style.transform = "none";
         }
       }
     });
   }
   var t = null;
   function schedule() { clearTimeout(t); t = setTimeout(rescue, 800); }
   window.addEventListener("load", schedule);
   window.addEventListener("scroll", schedule, { passive: true });
   window.addEventListener("resize", schedule);
   setTimeout(rescue, 2000);
   setTimeout(rescue, 4000);
 }

 run(initScrollAnimations);


 /* ---------- DASH SANITIZER ----------
    House style: no em/en dashes anywhere. Static files are already clean;
    this neutralizes dashes in CMS-rendered content at display time,
    including future content, without touching the data files. */
 function initDashSanitizer() {
   var HAS = /[\u2012\u2013\u2014\u2015]/;
   function cleanText(t) {
     if (!HAS.test(t)) return null;
     return t
       .replace(/(\d)\s*[\u2013\u2012]\s*(\d)/g, "$1-$2")
       .replace(/[\u2013\u2014\u2015\u2012]/g, " - ")
       .replace(/ {2,}/g, " ");
   }
   function walk(root) {
     if (!root) return;
     var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
     var n;
     while ((n = w.nextNode())) {
       var pn = n.parentNode && n.parentNode.nodeName;
       if (pn === "SCRIPT" || pn === "STYLE") continue;
       var c = cleanText(n.nodeValue);
       if (c !== null) n.nodeValue = c;
     }
   }
   walk(document.body);
   if (window.MutationObserver) {
     var mo = new MutationObserver(function (muts) {
       muts.forEach(function (m) {
         if (m.type === "characterData") {
           var c = cleanText(m.target.nodeValue);
           if (c !== null) m.target.nodeValue = c;
           return;
         }
         if (m.addedNodes) {
           for (var i = 0; i < m.addedNodes.length; i++) {
             var nd = m.addedNodes[i];
             if (nd.nodeType === 1) walk(nd);
             else if (nd.nodeType === 3) {
               var ct = cleanText(nd.nodeValue);
               if (ct !== null) nd.nodeValue = ct;
             }
           }
         }
       });
     });
     mo.observe(document.body, { childList: true, subtree: true, characterData: true });
   }
 }

 run(initRevealFailsafe);
 run(initDashSanitizer);
 });
 });
})();
