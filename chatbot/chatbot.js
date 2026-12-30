/* LSAF website assistant: free, client-side knowledge search + browser speech APIs.
   No third-party requests, API keys, cookies, or conversation persistence. */
(() => {
  'use strict';
  if (window.__LSAF_CHATBOT_LOADED__) return;
  window.__LSAF_CHATBOT_LOADED__ = true;

  const DATA_FILES = [
    'about.json','admissions.json','campaigns.json','downloads.json','events.json',
    'faculty.json','faq.json','mou_collaborations.json','news.json','notices.json',
    'pathways.json','professional.json','programs.json','site.json',
    'page_aboutpage.json','page_admissionspage.json','page_clubspage.json',
    'page_contactpage.json','page_curriculumpage.json','page_downloadspage.json',
    'page_edcpage.json','page_exemptions.json','page_facultypage.json','page_faqpage.json',
    'page_home.json','page_home_sections.json','page_newspage.json','page_programspage.json',
    'page_propage.json','page_privacypage.json','page_termspage.json','page_hero.json'
  ];
  const PAGE_BY_FILE = {
    'about.json':'/about.html','admissions.json':'/admissions.html','downloads.json':'/downloads.html',
    'events.json':'/news.html','faculty.json':'/faculty.html','faq.json':'/faq.html',
    'news.json':'/news.html','notices.json':'/news.html','pathways.json':'/programs.html',
    'professional.json':'/professional.html','programs.json':'/programs.html','site.json':'/contact.html',
    'page_aboutpage.json':'/about.html','page_admissionspage.json':'/admissions.html',
    'page_clubspage.json':'/clubs.html','page_contactpage.json':'/contact.html',
    'page_curriculumpage.json':'/curriculum.html','page_downloadspage.json':'/downloads.html',
    'page_edcpage.json':'/edc.html','page_exemptions.json':'/exemptions.html',
    'page_facultypage.json':'/faculty.html','page_faqpage.json':'/faq.html',
    'page_home.json':'/','page_home_sections.json':'/','page_newspage.json':'/news.html',
    'page_programspage.json':'/programs.html','page_propage.json':'/professional.html',
    'page_privacypage.json':'/privacy.html','page_termspage.json':'/terms.html','page_hero.json':'/'
  };
  const $ = (sel, root=document) => root.querySelector(sel);
  const icon = {
    chat:'<svg viewBox="0 0 32 32" aria-hidden="true"><path fill="currentColor" d="M16 3.1C8.9 3.1 3.1 8.6 3.1 15.4c0 2.4.7 4.7 2.1 6.6L3.8 28.8l7-1.8c1.6.7 3.4 1.1 5.2 1.1 7.1 0 12.9-5.5 12.9-12.3S23.1 3.1 16 3.1Z"/><circle cx="10.5" cy="15.7" r="1.7" fill="#25d366"/><circle cx="16" cy="15.7" r="1.7" fill="#25d366"/><circle cx="21.5" cy="15.7" r="1.7" fill="#25d366"/></svg>',
    mic:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3m-4 0h8"/></svg>',
    send:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/></svg>'
  };
  const root = document.createElement('div');
  root.id = 'lsaf-chatbot';
  root.innerHTML = `
    <button class="lsaf-launcher" type="button" aria-label="Open LSAF assistant" aria-expanded="false">${icon.chat}</button>
    <section class="lsaf-panel" role="dialog" aria-label="LSAF student assistant" aria-modal="false">
      <header class="lsaf-head"><div class="lsaf-mark">LSAF</div><div class="lsaf-headcopy"><strong>LSAF Student Assistant</strong><small>Website information · English & Urdu</small></div><button class="lsaf-iconbtn lsaf-close" type="button" aria-label="Close assistant">×</button></header>
      <div class="lsaf-tools"><label for="lsaf-language">Response language</label><select id="lsaf-language"><option value="en">English</option><option value="ur">اردو</option></select><button class="lsaf-clear" type="button">Clear chat</button></div>
      <div class="lsaf-messages" aria-live="polite" aria-relevant="additions"></div>
      <div class="lsaf-status" role="status"></div>
      <form class="lsaf-compose"><button class="lsaf-action lsaf-mic" type="button" aria-label="Start voice question" title="Speak your question">${icon.mic}</button><input class="lsaf-input" type="text" maxlength="500" autocomplete="off" placeholder="Ask about admissions, programs..." aria-label="Type your question"><button class="lsaf-action send" type="submit" aria-label="Send question">${icon.send}</button></form>
      <div class="lsaf-footnote">Answers use published website content. Browser voice recognition may use browser-provider services; do not speak sensitive personal information.</div>
    </section>`;
  document.body.appendChild(root);

  const panel=$('.lsaf-panel',root), launcher=$('.lsaf-launcher',root), messages=$('.lsaf-messages',root), input=$('.lsaf-input',root), status=$('.lsaf-status',root), language=$('#lsaf-language',root), mic=$('.lsaf-mic',root);
  let docs=[], indexReady=false, recognition=null, isListening=false, lastAnswer='';
  const esc = s => String(s ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const normalize = s => String(s||'').toLocaleLowerCase().normalize('NFKC').replace(/[\u064B-\u065F\u0670]/g,'').replace(/[ـ]/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
  const tokens = s => normalize(s).split(/\s+/).filter(t=>t.length>1);
  function addMessage(text, who='bot', source=null, speakable=false) {
    const el=document.createElement('div'); el.className='lsaf-msg '+who;
    if (/^[\u0600-\u06FF\s\d،۔؟!]+$/.test(text) || language.value==='ur' && who==='bot') el.dir='rtl';
    el.textContent=text;
    if(source && source.url) { const a=document.createElement('a');a.className='lsaf-source';a.href=source.url;a.textContent='Source: '+source.label;a.rel='noopener';el.appendChild(a); }
    if(speakable) { const b=document.createElement('button');b.className='lsaf-speak';b.type='button';b.textContent=language.value==='ur'?'جواب سنیں 🔊':'Listen to answer 🔊';b.addEventListener('click',()=>speak(text));el.appendChild(b); }
    messages.appendChild(el); messages.scrollTop=messages.scrollHeight; return el;
  }
  function welcome() {
    messages.innerHTML='';
    addMessage(language.value==='ur'?'السلام علیکم! لاہور اسکول آف اکاؤنٹنسی اینڈ فنانس میں خوش آمدید۔ داخلوں، پروگرامز، فیکلٹی، فیس اور یونیورسٹی کی معلومات کے بارے میں سوال پوچھیں۔':'Assalam-o-Alaikum! Welcome to the Lahore School of Accountancy & Finance. Ask me about admissions, programs, faculty, fees and university information.');
    const box=document.createElement('div');box.className='lsaf-suggestions';
    (language.value==='ur'?['داخلے کب کھلیں گے؟','کون سے پروگرام دستیاب ہیں؟','یونیورسٹی سے رابطہ کیسے کریں؟']:['Admission requirements','Available programs','University contact details']).forEach(q=>{const b=document.createElement('button');b.type='button';b.textContent=q;b.addEventListener('click',()=>ask(q));box.appendChild(b);});
    messages.appendChild(box);
  }
  function getStrings(value, out=[], depth=0) {
    if(depth>7 || value==null) return out;
    if(typeof value==='string' || typeof value==='number' || typeof value==='boolean') { if(String(value).trim().length>1) out.push(String(value)); return out; }
    if(Array.isArray(value)) { value.forEach(v=>getStrings(v,out,depth+1)); return out; }
    if(typeof value==='object') Object.entries(value).forEach(([k,v])=>{ if(!['image','removed_keys','extra_blocks','layout_moves','text_overrides','image_overrides'].includes(k)) getStrings(v,out,depth+1); });
    return out;
  }
  function collect(value, file, path='') {
    const url=PAGE_BY_FILE[file]||'/';
    if(value==null) return;
    if(Array.isArray(value)) { value.forEach((v,i)=>collect(v,file,path?`${path}.${i}`:String(i))); return; }
    if(typeof value==='object') {
      if(typeof value.q==='string' && typeof value.a==='string') {
        docs.push({title:value.q,text:value.a,source:file,url:value.link_url||url}); return;
      }
      const strings=getStrings(value);
      const title=value.title||value.name||value.full_name||value.code||value.kicker||value.q||path.split('.').pop()||file;
      const link=value.link_url||value.url||value.official_url||value.cta_url||url;
      const body=strings.join(' · ');
      if(body.length>30) docs.push({title:String(title),text:body,source:file,url:typeof link==='string'&&/^https?:\/\//i.test(link)?link:url});
      Object.entries(value).forEach(([k,v])=>{
        if(['removed_keys','extra_blocks','layout_moves','text_overrides','image_overrides','image'].includes(k)) return;
        if(v && typeof v==='object') collect(v,file,path?`${path}.${k}`:k);
      });
    }
  }
  async function loadKnowledge() {
    const results=await Promise.all(DATA_FILES.map(async file=>{
      try { const res=await fetch('/data/'+file,{cache:'no-cache'}); if(!res.ok) return null; return {file,data:await res.json()}; }
      catch(_){return null;}
    }));
    results.filter(Boolean).forEach(({file,data})=>collect(data,file));
    indexReady=true;
  }
  const QUERY_ALIASES = [
    [/داخلہ|داخلے|داخلوں|ایڈمیشن|داخلہ لینا/g, 'admission admissions apply application'],
    [/فیس|اخراجات|فیسیں/g, 'fee fees tuition charges'],
    [/پروگرام|پروگرامز|ڈگری|کورس|کورسز/g, 'program programs degree course courses'],
    [/فیکلٹی|اساتذہ|ٹیچر|استاد/g, 'faculty teacher teachers staff'],
    [/رابطہ|فون|نمبر|ای میل|پتہ/g, 'contact phone number email address'],
    [/وظیفہ|اسکالرشپ|مالی امداد/g, 'scholarship financial aid'],
    [/ٹائم ٹیبل|شیڈول|کلاس/g, 'timetable schedule class'],
    [/نتیجہ|نتائج|ڈیٹ شیٹ|امتحان/g, 'result results date sheet exam examination'],
    [/ٹرانسکرپٹ|ڈگری|سرٹیفکیٹ/g, 'transcript degree certificate'],
    [/اہلیت|شرائط|ضروریات/g, 'eligibility requirements criteria'],
    [/تاریخ|آخری تاریخ|کب/g, 'date deadline when']
  ];
  function expandQuery(query) {
    let expanded=String(query||'');
    QUERY_ALIASES.forEach(([pattern,words])=>{ if(pattern.test(expanded)) expanded+=' '+words; pattern.lastIndex=0; });
    return expanded;
  }
  function search(query) {
    const expanded=expandQuery(query); const q=normalize(expanded), ts=[...new Set(tokens(expanded))];
    if(!q || !ts.length) return [];
    return docs.map(d=>{
      const title=normalize(d.title), text=normalize(d.text), whole=title+' '+text;
      let score=0;
      if(title.includes(q)) score+=18;
      if(text.includes(q)) score+=9;
      ts.forEach(t=>{ if(title.includes(t)) score+=5; else if(whole.includes(t)) score+=Math.max(1,Math.min(3,t.length/3)); });
      const matched=ts.filter(t=>whole.includes(t)).length;
      score += matched/ts.length*5;
      return {...d,score,matched};
    }).filter(d=>d.score>3 && d.matched>0).sort((a,b)=>b.score-a.score).slice(0,3);
  }
  const isUrdu = s => /[\u0600-\u06FF]/.test(s);
  function answerFor(query, hits) {
    const ur=language.value==='ur'||isUrdu(query);
    if(!hits.length) return ur
      ? 'معذرت، مجھے اس سوال کا واضح جواب موجودہ ویب سائٹ کے شائع شدہ مواد میں نہیں ملا۔ براہِ کرم یونیورسٹی سے info@uolcc.edu.pk یا +92 42 35870645-47 پر رابطہ کریں۔'
      : 'Sorry, I could not find a reliable answer to this question in the published website content. Please contact the university at info@uolcc.edu.pk or +92 42 35870645-47.';
    const best=hits[0];
    let text=best.text.replace(/\s+/g,' ').trim();
    if(text.length>650) text=text.slice(0,647).replace(/\s+\S*$/,'')+'…';
    if(ur) return 'ویب سائٹ پر دستیاب متعلقہ معلومات کے مطابق (اصل ویب سائٹ کی عبارت):\n'+text+'\n\nمزید تفصیل کے لیے نیچے دیا گیا ویب سائٹ لنک دیکھیں۔';
    return 'According to the information published on the university website:\n'+text+'\n\nFor more details, please use the source link below.';
  }
  function speak(text) {
    if(!('speechSynthesis' in window)) { status.textContent='Text-to-speech is not supported by this browser.'; return; }
    window.speechSynthesis.cancel();
    const utterance=new SpeechSynthesisUtterance(text);
    const ur=language.value==='ur'||isUrdu(text);
    utterance.lang=ur?'ur-PK':'en-PK';
    const voices=window.speechSynthesis.getVoices();
    const preferred=voices.find(v=>ur?/^ur(-|$)/i.test(v.lang):/^en(-PK|-IN|-GB|-US)?/i.test(v.lang));
    if(preferred) utterance.voice=preferred;
    utterance.rate=ur?0.88:0.96; utterance.pitch=1;
    utterance.onerror=()=>{status.textContent='This device may not have a suitable voice installed. You can still read the answer.';};
    window.speechSynthesis.speak(utterance);
  }
  async function ask(raw) {
    const q=String(raw||'').trim(); if(!q) return;
    addMessage(q,'user'); input.value=''; status.textContent=language.value==='ur'?'معلومات تلاش کی جا رہی ہیں…':'Searching university information…';
    if(!indexReady) await loadKnowledge();
    const hits=search(q); const text=answerFor(q,hits); lastAnswer=text;
    const top=hits[0]; const src=top?{label:top.source.replace('.json','')+' · '+top.title,url:top.url}:null;
    addMessage(text,'bot',src,true);
    status.textContent=hits.length?(language.value==='ur'?'ویب سائٹ کے مواد سے تلاش مکمل':'Found matching website content'):(language.value==='ur'?'مزید تصدیق درکار ہے':'No matching source found');
    // Speak only on explicit voice-originated questions; typed users can press Listen.
    if(ask.voiceRequest) { speak(text); ask.voiceRequest=false; }
  }
  ask.voiceRequest=false;
  const SpeechRecognition=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(SpeechRecognition) {
    recognition=new SpeechRecognition(); recognition.continuous=false; recognition.interimResults=true; recognition.maxAlternatives=1;
    recognition.onstart=()=>{isListening=true;mic.classList.add('listening');status.textContent=language.value==='ur'?'سن رہا ہوں… اب سوال بولیں۔':'Listening… Please speak your question.';};
    recognition.onresult=e=>{let final='';for(let i=e.resultIndex;i<e.results.length;i++){if(e.results[i].isFinal) final+=e.results[i][0].transcript;} if(final.trim()){input.value=final.trim();ask.voiceRequest=true;ask(final.trim());}};
    recognition.onerror=e=>{status.textContent=e.error==='not-allowed'?'Microphone permission was blocked. Allow microphone access in your browser settings.':'Voice recognition error: '+e.error;};
    recognition.onend=()=>{isListening=false;mic.classList.remove('listening');};
  } else { mic.disabled=true; mic.title='Speech recognition is not supported in this browser. Try a recent version of Chrome.'; mic.style.opacity='.45'; }
  launcher.addEventListener('click',()=>{const open=!panel.classList.contains('is-open');panel.classList.toggle('is-open',open);launcher.setAttribute('aria-expanded',String(open));if(open){if(!messages.children.length)welcome();input.focus();}});
  $('.lsaf-close',root).addEventListener('click',()=>{panel.classList.remove('is-open');launcher.setAttribute('aria-expanded','false');if(window.speechSynthesis)window.speechSynthesis.cancel();});
  $('.lsaf-clear',root).addEventListener('click',()=>{if(window.speechSynthesis)window.speechSynthesis.cancel();welcome();status.textContent='';});
  language.addEventListener('change',()=>{if(window.speechSynthesis)window.speechSynthesis.cancel();welcome();});
  $('.lsaf-compose',root).addEventListener('submit',e=>{e.preventDefault();ask(input.value);});
  mic.addEventListener('click',()=>{if(!recognition)return;if(isListening){recognition.stop();return;}try{recognition.lang=language.value==='ur'?'ur-PK':'en-PK';recognition.start();}catch(_){status.textContent='Voice recognition is already starting. Please wait.';}});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&panel.classList.contains('is-open')){$('.lsaf-close',root).click();}});
  // Load published JSON data in the background; no data is sent to a third party.
  loadKnowledge().catch(()=>{status.textContent='Some university content could not be loaded. Please refresh the page.';});
})();
