// ⚠️ ফিক্স: App-এর প্রায় ২২টা জায়গায় সরাসরি `S.page='x';render();` লেখা
// আছে, navTo() ব্যবহার না করেই (যেমন leaderboard/offers/home-এর অনেক
// শর্টকাট বাটন) — সেই পথগুলোতে navTo()-এর ভেতরের page-entry-ad চেক
// একদমই ট্রিগার হতো না। এখানে render()-এ একটা fallback হুক যোগ করা
// হলো, যাতে S.page যেভাবেই বদলাক না কেন (navTo() দিয়ে হোক বা সরাসরি),
// page-entry ad ঠিকভাবে ট্রিগার হয়। maybeShowPageEntryAd() নিজেই
// cooldown/skip-list চেক করে, তাই navTo() থেকে ইতিমধ্যে কল হয়ে থাকলে
// এখানে আবার কল হলেও কোনো সমস্যা নেই (দ্বিতীয়বার চুপচাপ স্কিপ হয়ে যাবে)।
let _lastRenderedPageForAd = null;
function render(){
  if(S.page !== 'social') S.socialView = null; // Social Task detail শুধু social পেজেই থাকে
  if(S.page !== 'quiz') S.quiz = null;         // Quiz-এ ঢুকলেই ডেটাবেস থেকে নতুন করে লোড হয়
  if(S.page !== _lastRenderedPageForAd){
    _lastRenderedPageForAd = S.page;
    maybeShowPageEntryAd(S.page); // fire-and-forget — render() ব্লক করবে না
  }
  try{
    // auth পেজে ইন্ডিগো স্ট্যাটাস বার, অ্যাপের ভেতরে আগের নীল
    const _authPg = ['login','register','verify','forgot','resetOtp'].includes(S.page);
    setStatusBarColor((!S.user || S.page==='verify' || S.page==='resetOtp') && _authPg ? '#303f9f' : '#2563eb');
  }catch(e){}
  try{
    if(!S.user || S.page==='verify' || S.page==='resetOtp'){
      renderAuth();
    } else {
      renderApp();
    }
  }catch(err){
    // কোনো পেজ বানাতে গিয়ে error হলে সাদা স্ক্রিনের বদলে Retry/Logout বাটন দেখাবে
    console.error('Render error:', err);
    showRenderFallback(err);
  }
  try{ hxSyncBanner(); }catch(e){} // নিচের ব্যানার: লগইন থাকলে দেখায়, লগআউটে লুকায়
}

function setStatusBarColor(color){
  try{
    const SB = window.Capacitor?.Plugins?.StatusBar;
    if(SB) SB.setBackgroundColor({ color });
  }catch(e){}
}

function showRenderFallback(err){
  const ldr=document.getElementById('ldr');
  const app=document.getElementById('app');
  if(ldr) ldr.style.display='none';
  if(!app) return;
  app.style.display='block';
  app.innerHTML=`<div style="padding:40px 24px;text-align:center;font-family:sans-serif">
    <div style="font-size:42px;margin-bottom:10px">⚠️</div>
    <div style="font-size:16px;font-weight:700;margin-bottom:8px">Something went wrong</div>
    <div style="font-size:12px;color:#64748b;margin-bottom:20px;word-break:break-word">${String(err&&err.message||err).replace(/</g,'&lt;')}</div>
    <button class="btn bp" style="margin-bottom:10px" onclick="location.reload()">Retry</button>
    <button class="btn bh" onclick="doLogout()">Logout</button>
  </div>`;
}

function renderAuth(){
  const app=$('#app');
  const dir=LANGS[S.lang]?.d||'ltr';
  if(S.page==='welcome') {
    if(!hasSelectedLang()){
      app.innerHTML = buildLangSelect();
      return;
    }
    app.innerHTML=buildWelcome(); loadWelcomeStats();
  }
  else if(S.page==='login') app.innerHTML=buildLogin();
  else if(S.page==='register') app.innerHTML=buildRegister();
  else if(S.page==='verify') app.innerHTML=buildVerify();
  else if(S.page==='forgot') app.innerHTML=buildForgot();
  else if(S.page==='resetOtp') app.innerHTML=buildResetOtp();
  else { S.page='welcome'; app.innerHTML=buildWelcome(); }
  attachAuthEvents();
}

// ─── WELCOME / INTRO SCREEN ───────────────────────────
async function loadWelcomeStats(){
  try{
    // Direct Supabase call — stats table থেকে data নেয়
    const {data, error} = await sb.from('stats').select('total_users,total_earned').eq('id','stats').maybeSingle();
    const userCount = data?.total_users || 0;
    const totalEarned = data?.total_earned || 0;
    // Update DOM
    const el1 = document.getElementById('wlUserCount');
    const el2 = document.getElementById('wlEarned');
    const el3 = document.getElementById('wlOnline');
    if(el1) el1.textContent = userCount.toLocaleString();
    if(el2) el2.textContent = '$'+parseFloat(totalEarned).toFixed(2);
    if(el3) el3.textContent = '🟢 LIVE — '+userCount.toLocaleString()+' Members';
  } catch(e){ /* stats load error — silent */ }
}

// ── LANGUAGE SELECTION SCREEN (first-time, unregistered only) ──
const LANG_SELECT_KEY = 'ez_lang_selected';

function hasSelectedLang(){
  return !!localStorage.getItem(LANG_SELECT_KEY);
}

function buildLangSelect(){
  const langs = Object.entries(LANGS).map(([code,cfg])=>`
    <button class="ezw-lb" onclick="selectLangFirst('${code}')"
      style="display:flex;align-items:center;gap:14px;width:100%;background:rgba(255,255,255,.07);border:1.5px solid rgba(255,255,255,.12);border-radius:16px;padding:14px 16px;cursor:pointer;transition:background .18s;text-align:left;margin-bottom:10px"
      >
      <span class="ezw-flag" style="font-size:28px;flex-shrink:0">${cfg.f||'🌐'}</span>
      <div>
        <div class="ezw-t1" style="font-weight:700;font-size:15px;color:#fff">${cfg.n||code}</div>
        <div class="ezw-t2" style="font-size:12px;color:rgba(255,255,255,.5);margin-top:2px">${cfg.t?.langName||cfg.n||''}</div>
      </div>
      <span class="ezw-ar" style="margin-left:auto;font-size:18px;color:rgba(255,255,255,.4)">›</span>
    </button>`).join('');

  return `<div class="ezw ezw-lang" style="min-height:100vh;background:linear-gradient(145deg,#0f172a,#1e3a5f);padding:40px 20px 30px;display:flex;flex-direction:column">
    <div style="text-align:center;margin-bottom:30px">
      <div class="ezw-ico" style="font-size:42px;margin-bottom:12px">🌐</div>
      <div class="ezw-h" style="font-family:'Syne',sans-serif;font-size:22px;font-weight:800;color:#fff;margin-bottom:8px">Choose Your Language</div>
      <div class="ezw-s" style="font-size:13px;color:rgba(255,255,255,.5)">আপনার ভাষা বেছে নিন • Select your language</div>
    </div>
    <div style="flex:1">${langs}</div>
  </div>`;
}

function selectLangFirst(code){
  applyLang(code);
  localStorage.setItem(LANG_SELECT_KEY, '1');
  S.page = 'welcome';
  render();
}

function buildWelcome(){
  return `
  <div class="ezw ezw-wel" style="min-height:100vh;background:linear-gradient(160deg,#0f172a 0%,#1e3a5f 50%,#064e3b 100%);display:flex;flex-direction:column;align-items:center;padding:0 0 40px">

    <!-- Header -->
    <div style="width:100%;padding:18px 20px;display:flex;align-items:center;justify-content:space-between">
      <div class="ezw-brand" style="font-family:'Syne',sans-serif;font-size:17px;font-weight:800;color:#fff">${ezBrand()}</div>
      <button class="ezw-lgbtn" onclick="S.page='login';renderAuth()" style="background:rgba(255,255,255,.12);border:1px solid rgba(255,255,255,.25);border-radius:10px;padding:7px 16px;color:#fff;font-size:12px;font-weight:700;cursor:pointer;font-family:'DM Sans',sans-serif">${T('loginBtn')}</button>
    </div>

    <!-- Hero -->
    <div style="text-align:center;padding:20px 24px 0;max-width:480px;width:100%">
      <div id="wlOnline" class="ezw-pill" style="display:inline-flex;align-items:center;gap:6px;background:rgba(34,197,94,.15);border:1px solid rgba(34,197,94,.3);border-radius:20px;padding:5px 14px;font-size:11px;font-weight:700;color:#4ade80;margin-bottom:16px;letter-spacing:.04em">🟢 Loading…</div>
      <h1 class="ezw-h1" style="font-family:'Syne',sans-serif;font-size:30px;font-weight:800;color:#fff;line-height:1.25;margin-bottom:12px">${T('heroTitle1')}<br><span style="background:linear-gradient(90deg,#2563eb,#22c55e);-webkit-background-clip:text;-webkit-text-fill-color:transparent">${T('heroTitle2')}</span></h1>
      <p class="ezw-p" style="font-size:13px;color:rgba(255,255,255,.65);line-height:1.7;margin-bottom:24px">${T('heroSub')}</p>

      <!-- Stats — Real Supabase data -->
      <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px;margin-bottom:24px">
        <div class="ezw-card" style="background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.12);border-radius:14px;padding:14px 8px;text-align:center">
          <div id="wlUserCount" style="font-family:'Syne',sans-serif;font-size:18px;font-weight:800;color:#22c55e">…</div>
          <div class="ezw-t2" style="font-size:10px;color:rgba(255,255,255,.5);margin-top:3px">${T('statMembers')}</div>
        </div>
        <div class="ezw-card" style="background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.12);border-radius:14px;padding:14px 8px;text-align:center">
          <div id="wlEarned" style="font-family:'Syne',sans-serif;font-size:18px;font-weight:800;color:#2563eb">…</div>
          <div class="ezw-t2" style="font-size:10px;color:rgba(255,255,255,.5);margin-top:3px">${T('statPaid')}</div>
        </div>
        <div class="ezw-card" style="background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.12);border-radius:14px;padding:14px 8px;text-align:center">
          <div style="font-family:'Syne',sans-serif;font-size:18px;font-weight:800;color:#f59e0b">150+</div>
          <div class="ezw-t2" style="font-size:10px;color:rgba(255,255,255,.5);margin-top:3px">${T('statCountries')}</div>
        </div>
      </div>

      <!-- YouTube Tutorial -->
      <div class="ezw-card" style="background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.12);border-radius:16px;padding:16px;margin-bottom:22px;text-align:left">
        <div class="ezw-cap" style="font-size:11px;font-weight:700;color:rgba(255,255,255,.5);text-transform:uppercase;letter-spacing:.06em;margin-bottom:10px">${T('tutorialTitle')}</div>
        <div style="position:relative;width:100%;padding-top:56.25%;border-radius:12px;overflow:hidden;background:#000">
          <iframe
            style="position:absolute;top:0;left:0;width:100%;height:100%;border:none"
            src="https://www.youtube.com/embed/VIDEO_ID_HERE"
            title="How to earn on Cash Dollar"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowfullscreen>
          </iframe>
        </div>
        <div class="ezw-t2" style="font-size:11px;color:rgba(255,255,255,.4);margin-top:8px;text-align:center">${T('tutorialNote')}</div>
      </div>

      <!-- How it works -->
      <div style="text-align:left;margin-bottom:22px">
        <div class="ezw-cap" style="font-size:11px;font-weight:700;color:rgba(255,255,255,.5);text-transform:uppercase;letter-spacing:.06em;margin-bottom:12px">${T('howWorksTitle')}</div>
        ${[['1️⃣',T('step1Title'),T('step1Desc')],['2️⃣',T('step2Title'),T('step2Desc')],['3️⃣',T('step3Title'),T('step3Desc')],['4️⃣',T('step4Title'),T('step4Desc')]].map(([n,t,d],i)=>`
        <div style="display:flex;align-items:flex-start;gap:12px;margin-bottom:12px">
          <div class="ezw-num" style="font-size:22px;flex-shrink:0">${i+1}</div>
          <div><div class="ezw-t1w" style="font-size:13px;font-weight:700;color:#fff">${t}</div><div class="ezw-t2w" style="font-size:12px;color:rgba(255,255,255,.5);margin-top:2px">${d}</div></div>
        </div>`).join('')}
      </div>

      <!-- Buttons -->
      <!-- ── রিভিউ সেকশন: বানানো রিভিউ সরানো হয়েছে। সত্যিকারের Trustpilot widget পেলে নিচে বসান ── -->
      <!-- TRUSTPILOT_WIDGET_START -->
      <!-- TRUSTPILOT_WIDGET_END -->

      <button class="ezw-b1" onclick="S.page='register';renderAuth()" style="width:100%;background:linear-gradient(135deg,#2563eb,#059669);border:none;border-radius:14px;padding:15px;font-size:15px;font-weight:800;color:#fff;cursor:pointer;font-family:'Syne',sans-serif;box-shadow:0 6px 24px rgba(37,99,235,.4);margin-bottom:10px">${T('startEarningBtn')}</button>
      <button class="ezw-b2" onclick="S.page='login';renderAuth()" style="width:100%;background:rgba(255,255,255,.08);border:1.5px solid rgba(255,255,255,.2);border-radius:14px;padding:13px;font-size:14px;font-weight:600;color:#fff;cursor:pointer;font-family:'DM Sans',sans-serif">${T('alreadyLoginBtn')}</button>
      <div class="ezw-legal" style="font-size:10px;color:rgba(255,255,255,.3);margin-top:16px;line-height:1.6">${T('legalAgree')} <a href="terms.html" onclick="openLink('terms.html');return false;" style="color:#2563eb">${T('termsWord')}</a> ${T('andWord')} <a href="privacy.html" onclick="openLink('privacy.html');return false;" style="color:#2563eb">${T('privacyWord')}</a></div>
    </div>
  </div>`;
}

// ─── LOGIN PAGE ───────────────────────────────────────
// ⚠️ নতুন — Google/Facebook বাটন (Login ও Register দুই ফর্মেই ব্যবহার হয়)

// ⚠️ নতুন — Cloudflare Turnstile CAPTCHA বক্স (Supabase Attack Protection
// চালু থাকলে দরকার হয়; না থাকলেও বক্সটা দেখাতে সমস্যা নেই, শুধু টোকেন
// আনভেরিফায়েড থাকবে)। প্রতিটা ফর্মের জন্য আলাদা container id লাগে।
// Turnstile site key (public) — captcha চালু আছে কি না এখান থেকে জানা যায়
const EZ_TURNSTILE_SITE_KEY = '0x4AAAAAAFBcA3dirFl1ug29';
function captchaRequired(){ return !!EZ_TURNSTILE_SITE_KEY && !EZ_TURNSTILE_SITE_KEY.includes('PASTE_YOUR'); }
function buildCaptchaBox(containerId){
  return `<div id="${containerId}" class="cf-turnstile" style="margin-bottom:14px;display:flex;justify-content:center"></div>`;
}

/**
 * DOM-এ বসানোর পরে Turnstile widget রেন্ডার করে এবং টোকেন পেলে callback
 * চালায়। Turnstile স্ক্রিপ্ট (index.html এ যোগ করা) লোড না হলে চুপচাপ
 * স্কিপ করে — অ্যাপ ভেঙে পড়বে না, শুধু captchaToken খালি থাকবে।
 * @param {string} containerId
 * @param {(token:string)=>void} onToken
 */
function renderCaptcha(containerId, onToken){
  const el = document.getElementById(containerId);
  if(!el) return;
  // ⚠️ capacitor.config.json/README এর নির্দেশ অনুযায়ী নিজের Turnstile
  // site key এখানে বসাতে হবে — placeholder থাকলে widget দেখাবে না।
  const TURNSTILE_SITE_KEY = EZ_TURNSTILE_SITE_KEY;
  if(!TURNSTILE_SITE_KEY || TURNSTILE_SITE_KEY.includes('PASTE_YOUR')){
    console.warn('⚠️ Turnstile site key সেট করা হয়নি — captcha বক্স স্কিপ করা হলো।');
    return;
  }
  if(typeof turnstile === 'undefined'){
    console.warn('⚠️ Turnstile script লোড হয়নি — index.html চেক করুন।');
    // আগে চুপচাপ স্কিপ হতো (ফলে captcha ছাড়াই ফর্ম যেত) — এখন স্পষ্ট বার্তা, আর ফর্ম ব্লক হয়
    el.innerHTML='<div style="font-size:12px;color:#f87171;text-align:center;padding:6px">⚠️ Captcha লোড হয়নি — ইন্টারনেট চেক করে অ্যাপ আবার খুলুন</div>';
    return;
  }
  try{
    turnstile.render(`#${containerId}`, {
      sitekey: TURNSTILE_SITE_KEY,
      callback: (token)=>{ onToken(token); },
      'expired-callback': ()=>{ onToken(''); },
      'error-callback': ()=>{ onToken(''); }
    });
  }catch(e){ console.warn('Turnstile render failed', e); }
}

// ══════════════════════════════════════════════════════════
//  AUTH PAGES — নতুন ডিজাইন (Indigo app bar + হালকা নীল ব্যাকগ্রাউন্ড + নীল কার্ড)
//  সব ID (lgEm, lgPw, rgBtn, veOtp ...) আগের মতোই — শুধু চেহারা বদলেছে
// ══════════════════════════════════════════════════════════
// ─── সুন্দর বার্তা-কার্ড (error/info) — সাধারণ লাল toast-এর বদলে গুরুত্বপূর্ণ বার্তায় ───
// o = {kind:'error'|'warn'|'info', title, text, btn, onBtn, btn2, onBtn2}
function hxAuthMsg(o){
  try{
    const old=document.getElementById('hxAm'); if(old) old.remove();
    const icons={
      error:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.4v.1"/></svg>',
      warn:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3.5 2.8 19.5h18.4L12 3.5z"/><path d="M12 10v4.5M12 17.4v.1"/></svg>',
      info:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.6v.1"/></svg>'
    };
    const kind=icons[o.kind]?o.kind:'info';
    const box=document.createElement('div');
    box.className='hx-am'; box.id='hxAm';
    box.innerHTML=`<div class="hx-am-card" role="alertdialog" aria-modal="true">
      <div class="hx-am-ic ${kind}">${icons[kind]}</div>
      <div class="hx-am-t">${escapeHtml(o.title||'')}</div>
      <div class="hx-am-s">${escapeHtml(o.text||'')}</div>
      ${o.btn?`<button type="button" class="hx-am-b" id="hxAmB">${escapeHtml(o.btn)}</button>`:''}
      <button type="button" class="hx-am-b2" id="hxAmB2">${escapeHtml(o.btn2||T('amOk'))}</button>
    </div>`;
    const close=()=>{ box.remove(); };
    box.addEventListener('click',(e)=>{ if(e.target===box) close(); });
    document.body.appendChild(box);
    const b1=box.querySelector('#hxAmB'); if(b1) b1.onclick=()=>{ close(); if(o.onBtn) o.onBtn(); };
    box.querySelector('#hxAmB2').onclick=()=>{ close(); if(o.onBtn2) o.onBtn2(); };
  }catch(e){ toast(o.text||o.title||'','e',4500); }
}
// "আগে থেকেই অ্যাকাউন্ট আছে" — Login বোতামসহ
function hxShowAcctExists(text){
  hxAuthMsg({kind:'info',title:T('amExistsT'),text:text||T('gAcctExists'),btn:T('amLoginBtn'),
    onBtn:()=>{ S.page='login'; render(); }});
}
function hxShowDevLimit(){
  hxAuthMsg({kind:'warn',title:T('amLimitT'),text:T('amLimitS').replace('{n}',CFG.maxDevAcc),btn:T('amLoginBtn'),
    onBtn:()=>{ S.page='login'; render(); }});
}

// থিম আইকন: system (ফোন) / light (সূর্য) / dark (চাঁদ)
function hxThemeIcon(size,mode){
  const m=mode||S.themeMode||'system', z=size||17;
  const a=`width="${z}" height="${z}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"`;
  if(m==='light') return `<svg ${a}><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>`;
  if(m==='dark') return `<svg ${a}><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>`;
  return `<svg ${a}><rect x="6" y="2.5" width="12" height="19" rx="2.6"/><path d="M11 18.5h2"/></svg>`;
}

function axShell(title, inner, footer){
  return `<div class="ax">
    <div class="ax-bar"><div class="ax-bar-t">${title}</div></div>
    <div class="ax-body">
      <img class="ax-logo" src="icon.png" alt="" onerror="this.style.display='none'">
      <div class="ax-brand">${ezBrand(false,true)}</div>
      <div class="ax-tag">${T('appTag')}</div>
      <div class="ax-card">${inner}</div>
      ${footer||''}
    </div>
  </div>`;
}
// সাদা pill ইনপুট + নিচে গোলাপি underline; chkId থাকলে ডানে "পাসওয়ার্ড দেখান" চেকবক্স
function axField(label, id, type, ph, extra, chkId){
  const chk = chkId ? `<input type="checkbox" class="ax-chk" id="${chkId}" onclick="axTogglePw('${id}',this)" aria-label="show password">` : '';
  return `<label class="ax-lbl" for="${id}">${label}</label>
  <div class="ax-f${chkId?' has-chk':''}"><input class="ax-inp" id="${id}" type="${type}" placeholder="${ph||''}" ${extra||''}>${chk}</div>`;
}
function axTogglePw(id, cb){
  const p=document.getElementById(id);
  if(p) p.type = cb.checked ? 'text' : 'password';
}
// শুধু Google বাটন (Facebook লুকানো থাকছে)। Login ও Register দুই পাতাতেই দেখায়।
const GOOGLE_G_SVG='<svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 7.1-10.1 7.1-17.5z"/><path fill="#FBBC05" d="M10.5 28.7a14.5 14.5 0 0 1 0-9.4l-7.9-6.1a24 24 0 0 0 0 21.6l7.9-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.9 2.3-8.4 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z"/></svg>';
function buildSocialButtons(){
  return `<div class="ax-or"><span>${T('orDivider')}</span></div>
  <button type="button" class="ax-soc" id="socGoogleBtn">${GOOGLE_G_SVG}<span>${T('gContinue')}</span></button>`;
}

function buildLogin(){
  return axShell(T('li'), `
  <div class="ax-h1">${T('li')}</div>
  ${axField(T('em'),'lgEm','email','you@email.com','autocomplete="email"')}
  ${axField(T('pw'),'lgPw','password','','autocomplete="current-password"','lgEye')}
  <div style="text-align:right;margin:2px 6px 8px"><button type="button" class="ax-link ax-link-w" id="lgFP">${T('fp')}</button></div>
  ${buildCaptchaBox('lgCaptcha')}
  <div class="ax-actions"><button type="button" class="ax-btn" id="lgBtn">${T('li')}</button></div>
  ${buildSocialButtons()}
  <div style="text-align:center;margin-top:14px"><button type="button" class="ax-link ax-link-w" id="lgLang">${T('languageBtn')}</button></div>
  `, `<div class="ax-foot">${T('na')} <button type="button" class="ax-link" id="lgToReg">${T('reg')}</button>
  <div class="ax-legal"><a href="privacy.html" onclick="openLink('privacy.html');return false;">${T('privacyPolicyLink')}</a> &nbsp;•&nbsp; <a href="terms.html" onclick="openLink('terms.html');return false;">${T('termsOfServiceLink')}</a></div></div>`);
}

function buildRegister(){
  // URL থেকে referral code auto-fill
  const urlRef = new URLSearchParams(window.location.search).get('ref')||
                 new URLSearchParams(window.location.search).get('r')||'';
  if(urlRef && !S.regRefCode) S.regRefCode = urlRef.toUpperCase();
  return axShell(T('reg'), `
  <div class="ax-h1">${T('reg')}</div>
  ${axField(T('nm'),'rgNm','text',T('namePlaceholder'),'autocomplete="name"')}
  ${axField(T('em'),'rgEm','email','you@email.com','autocomplete="email"')}
  ${axField(T('pw'),'rgPw','password',T('pwMinPlaceholder'),'autocomplete="new-password"','rgEye')}
  ${axField(T('cpw'),'rgCpw','password',T('repeatPwPlaceholder'),'autocomplete="new-password"','rgEye2')}
  ${axField(T('rc'),'rgRef','text','XXXXXX',`value="${S.regRefCode||''}"`)}
  <div class="ax-promo">${T('regPromo')}</div>
  ${buildCaptchaBox('rgCaptcha')}
  <div class="ax-actions"><button type="button" class="ax-btn" id="rgBtn">${T('reg')}</button></div>
  ${buildSocialButtons()}
  `, `<div class="ax-foot">${T('ha')} <button type="button" class="ax-link" id="rgToLi">${T('li')}</button>
  <div class="ax-legal">${T('legalAgree')}
    <a href="terms.html" onclick="openLink('terms.html');return false;">${T('termsWord')}</a> ${T('andWord')}
    <a href="privacy.html" onclick="openLink('privacy.html');return false;">${T('privacyWord')}</a></div>
  <div class="ax-legal"><a href="services.html" onclick="openLink('services.html');return false;">${T('choiceServiceTitle')}</a></div></div>`);
}

function selectChoice(type){
  const wCard = document.getElementById('choiceWorker');
  const eCard = document.getElementById('choiceEmployer');
  if(type==='worker'){
    wCard.style.borderColor='#2563eb'; wCard.style.background='#eff6ff';
    wCard.querySelector('div:nth-child(2)').style.color='#2563eb';
    eCard.style.borderColor='#dbeafe'; eCard.style.background='#fff';
    eCard.querySelector('div:nth-child(2)').style.color='#475569';
    document.getElementById('workerForm').style.display='block';
  } else {
    // Employer — go to services page directly
    openLink('services.html');
  }
}

//  OTP ভেরিফিকেশন পেজ (রেজিস্টারের পর ইমেইলে আসা কোড)
function buildVerify(){
  return axShell(T('otpTitle'), `
  <div class="ax-h1">${T('otpTitle')}</div>
  <p class="ax-p">${T('otpDesc')}</p>
  <div class="ax-f"><input class="ax-inp ax-otp" id="veOtp" type="text" inputmode="numeric" maxlength="10" placeholder="${T('otpPlaceholder')}" autocomplete="one-time-code"></div>
  <div class="ax-actions"><button type="button" class="ax-btn" id="veChk">${T('otpSubmit')}</button></div>
  <div class="ax-actions"><button type="button" class="ax-btn ax-btn-w" id="veRe">${T('re')}</button></div>
  <div class="ax-actions"><button type="button" class="ax-btn ax-btn-r" id="veLo">${T('lo')}</button></div>
  `);
}

//  পাসওয়ার্ড ভুলে গেলে: ইমেইল দিয়ে OTP পাঠানো
function buildForgot(){
  return axShell(T('rp'), `
  <div class="ax-h1">${T('rp')}</div>
  <p class="ax-p ax-p-note">${T('fpn')}</p>
  ${axField(T('em'),'fpEm','email',T('registeredEmailPlaceholder'))}
  ${buildCaptchaBox('fpCaptcha')}
  <div class="ax-actions"><button type="button" class="ax-btn" id="fpBtn">${T('rp')}</button></div>
  <div class="ax-actions"><button type="button" class="ax-btn ax-btn-w" id="fpBack">${T('back')}</button></div>
  `);
}

//  পাসওয়ার্ড রিসেট: OTP + নতুন পাসওয়ার্ড
function buildResetOtp(){
  return axShell(T('resetOtpTitle'), `
  <div class="ax-h1">${T('resetOtpTitle')}</div>
  <p class="ax-p">${T('resetOtpDesc')}</p>
  <div class="ax-f"><input class="ax-inp ax-otp" id="roOtp" type="text" inputmode="numeric" maxlength="10" placeholder="${T('otpPlaceholder')}" autocomplete="one-time-code"></div>
  ${axField(T('newPasswordPlaceholder'),'roPw','password',T('pwMinPlaceholder'),'autocomplete="new-password"','roEye')}
  <div class="ax-actions"><button type="button" class="ax-btn" id="roBtn">${T('resetOtpSubmit')}</button></div>
  <div class="ax-actions"><button type="button" class="ax-btn ax-btn-w" id="roBack">${T('back')}</button></div>
  `);
}

async function attachAuthEvents(){
  // ⚠️ নতুন — প্রতিটা captcha widget-এর সর্বশেষ টোকেন এখানে জমা থাকে।
  // attachAuthEvents() প্রতিবার render()-এর পর নতুন করে কল হয়, তাই এই
  // ভ্যারিয়েবলগুলো প্রতি রেন্ডারে ফ্রেশ হয়ে যায় — পুরনো টোকেন কখনো
  // পরের ফর্মে "লিক" করে না।
  let lgCaptchaToken='', rgCaptchaToken='', fpCaptchaToken='';

  // Login
  const lgBtn=$('#lgBtn');
  if(lgBtn){
    renderCaptcha('lgCaptcha', (tok)=>{ lgCaptchaToken=tok; });
    lgBtn.onclick=async()=>{
      const email=$('#lgEm').value.trim();
      const pw=$('#lgPw').value;
      if(!email||!pw){ toast(T('fillAllFieldsMsg'),'e'); return; }
      lgBtn.disabled=true;
      lgBtn.innerHTML='<span style="display:inline-flex;align-items:center;gap:8px"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="animation:spin .7s linear infinite"><path d="M12 2a10 10 0 0 1 10 10"/></svg> Logging in…</span>';
      await doLogin(email,pw,lgCaptchaToken);
      lgBtn.disabled=false;
      lgBtn.textContent=T('li');
    };
    $('#lgEye').onclick=()=>{ const p=$('#lgPw'); p.type=p.type==='password'?'text':'password'; };
    $('#lgFP').onclick=()=>{ S.page='forgot'; render(); };
    $('#lgToReg').onclick=()=>{ S.page='register'; render(); };
    $('#lgLang').onclick=()=>EZ.openLM();
    { const _g=$('#socGoogleBtn'); if(_g) _g.onclick=()=>signInWithGoogle('login'); }
  }
  // Register
  const rgBtn=$('#rgBtn');
  if(rgBtn){
    renderCaptcha('rgCaptcha', (tok)=>{ rgCaptchaToken=tok; });
    // ── Auto-fill referral code from URL param or localStorage ──
    const rgRefEl=$('#rgRef');
    if(rgRefEl && !rgRefEl.value){
      const savedRef=localStorage.getItem('ez_ref')||'';
      if(savedRef){
        rgRefEl.value=savedRef;
        // Helpful hint (ইনপুটের pill-এর বাইরে বসবে)
        const hint=document.createElement('div');
        hint.style.cssText='font-size:12px;font-weight:700;color:#fff;text-align:center;margin:6px 0 8px';
        hint.textContent='✅ Referral code applied automatically!';
        const anchor = rgRefEl.closest('.ax-f') || rgRefEl;
        anchor.parentNode.insertBefore(hint, anchor.nextSibling);
      }
    }
    rgBtn.onclick=async()=>{
      const nm=$('#rgNm').value.trim(),em=$('#rgEm').value.trim(),
            pw=$('#rgPw').value,cpw=$('#rgCpw').value,ref=$('#rgRef').value.trim();
      if(!nm||!em||!pw){ toast(T('fillAllFieldsMsg'),'e'); return; }
      if(pw.length<6){ toast(T('pwMin6CharsMsg'),'e'); return; }
      if(pw!==cpw){ toast(T('pwMismatchMsg'),'e'); return; }
      rgBtn.disabled=true;
      rgBtn.innerHTML='<span style="display:inline-flex;align-items:center;gap:8px"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="animation:spin .7s linear infinite"><path d="M12 2a10 10 0 0 1 10 10"/></svg> Creating account…</span>';
      await doRegister(nm,em,pw,ref,rgCaptchaToken);
      rgBtn.disabled=false; rgBtn.textContent=T('reg');
    };
    $('#rgEye').onclick=()=>{ const p=$('#rgPw'); p.type=p.type==='password'?'text':'password'; };
    $('#rgToLi').onclick=()=>{ S.page='login'; render(); };
    { const _g=$('#socGoogleBtn'); if(_g) _g.onclick=async()=>{
        // (update32) ঘরে রেফারেল কোড লেখা থাকলে Google রেজিস্টারেও সেটা কাজ করবে
        const _rc=(($('#rgRef')||{}).value||'').trim();
        if(_rc){
          if(_g.dataset.busy==='1') return;
          _g.dataset.busy='1';
          let _owner=null, _ok=true;
          try{ const {data:_o}=await sb.rpc('ref_code_owner',{p_code:_rc}); _owner=_o||null; }
          catch(e){ _ok=false; }
          _g.dataset.busy='';
          if(_ok && !_owner){ toast(T('rnf'),'e'); return; }   // ভুল কোড → Google খোলার আগেই জানানো
          if(_owner){ try{ localStorage.setItem('ez_ref',_rc); }catch(e){} }
        }
        signInWithGoogle('register');
      }; }
  }
  // ⚠️ ফিক্স: Verify — এখন OTP কোড দিয়ে, sb.auth.getUser() এর বদলে
  // verifySignupOtp()/resendSignupOtp() ব্যবহার করে, আর fAuth.currentUser
  // এর বদলে S.verifyEmail থেকে email নেয় (sign-out এর পরেও টিকে থাকে)
  const veChk=$('#veChk');
  if(veChk){
    const email = S.verifyEmail || fAuth.currentUser?.email || '';
    veChk.onclick=async()=>{
      const otp=$('#veOtp').value.trim();
      if(!email){ toast(T('otpInvalid'),'e'); return; }
      veChk.disabled=true; veChk.textContent='...';
      await verifySignupOtp(email, otp);
      veChk.disabled=false; veChk.textContent=T('otpSubmit');
    };
    $('#veRe').onclick=async()=>{
      if(!email){ toast(T('otpInvalid'),'e'); return; }
      await resendSignupOtp(email);
    };
    $('#veLo').onclick=()=>doLogout();
  }
  // Forgot — ধাপ ১: কোড চাওয়া
  const fpBtn=$('#fpBtn');
  if(fpBtn){
    renderCaptcha('fpCaptcha', (tok)=>{ fpCaptchaToken=tok; });
    fpBtn.onclick=async()=>{
      fpBtn.disabled=true; fpBtn.textContent='Sending…';
      await doForgotPw($('#fpEm').value.trim(), fpCaptchaToken);
      fpBtn.disabled=false; fpBtn.textContent=T('rp');
    };
    $('#fpBack').onclick=()=>{ S.page='login'; render(); };
  }
  // ⚠️ নতুন — Forgot ধাপ ২: কোড + নতুন পাসওয়ার্ড
  const roBtn=$('#roBtn');
  if(roBtn){
    roBtn.onclick=async()=>{
      const otp=$('#roOtp').value.trim();
      const newPw=$('#roPw').value;
      const email = S.resetEmail || '';
      if(!email){ toast(T('otpInvalid'),'e'); S.page='forgot'; render(); return; }
      roBtn.disabled=true; roBtn.textContent='...';
      await confirmPasswordResetOtp(email, otp, newPw);
      roBtn.disabled=false; roBtn.textContent=T('resetOtpSubmit');
    };
    $('#roEye').onclick=()=>{ const p=$('#roPw'); p.type=p.type==='password'?'text':'password'; };
    $('#roBack').onclick=()=>{ S.page='forgot'; render(); };
  }
}

// ─── MAIN APP RENDER ──────────────────────────────────
function renderApp(){
  if(!S.userData){ $('#app').innerHTML='<div class="ldr"><div class="sp"></div></div>'; return; }
  let html='';
  html+=(S.page==='home')?'':buildNav();  // Home-এ নিজের হেডার আছে (buildHomeHeader)
  html+=`<div class="scr fu" id="scr">`;
  html+=`<div class="ctr" id="pgContent">`;
  // Pages
  if(S.page==='home') html+=buildHome();
  else if(S.page==='wallet') html+=buildWallet();
  else if(S.page==='offers') html+=buildOffers();
  else if(S.page==='referral') html+=buildReferralPage();
  else if(S.page==='offerwall') html+=buildOfferwallPage();
  else if(S.page==='profile') html+=buildProfile();
  else if(S.page==='admin' && S.userData?.isAdmin===true) html+=buildAdmin();
  else if(S.page==='notices') html+=buildNotices();
  else if(S.page==='faq') html+=buildFAQ();
  else if(S.page==='social') html+=buildSocialTasks();
  else if(S.page==='unlock') html+=buildUnlock(S.unlockWallId);
  else if(S.page==='wallview') html+=buildWallView(S.unlockWallId);
  else if(S.page==='wallframe') html+=buildWallFramePage();
  else if(S.page==='leaderboard') html+=buildLeaderboardPage();
  else if(S.page==='spin') html+=buildSpinPage();
  else if(S.page==='quiz') html+=buildQuizPage();
  else if(S.page==='games' || S.page==='gameplay') html+=buildGamesPage();   // (update33) Games
  else html+=buildHome();
  html+=`</div></div>`;
  html+=buildBottomNav();
  $('#app').innerHTML=html;
  attachAppEvents();
  if(S.page==='home' && typeof hxInitHome==='function') hxInitHome();
  // Auto-load page data
  if(S.page==='social') loadSocialTasks();
  if(S.page==='quiz') quizInit();
  if(S.page==='games' && typeof gamesInit==='function') gamesInit();   // (update33)
  if(S.page==='offers') updateWallCardStatuses();
}

function buildNav(){
  const ud=S.userData||{};
  const hasNotice=S.noticeQueue.length>0;
  // ⚠️ FIX: পুরনো/ভাঙা ডেটার কারণে announcement মাঝেমধ্যে string না হয়ে object হয়ে
  // আসতে পারে (DB-তে কখনো ভুলভাবে সেভ হয়ে থাকলে) — তখন ${announcement} সরাসরি বসালে
  // "[object Object]" দেখাত। এখন শুধু আসল string থাকলেই ব্যানার দেখাবে, নাহলে চুপচাপ hide।
  const rawAnnouncement = S.siteSettings?.announcement;
  const announcement = (typeof rawAnnouncement==='string') ? rawAnnouncement.trim() : '';
    const icoSun='<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>';
  const icoMoon='<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';
  // সব পেজের জন্য একই sticky হেডার (Home বাদে — Home-এর নিজের বড় হেডার buildHomeHeader)
  // id/class আগের মতোই রাখা: #navMenu → openSidebar, #navAv → Profile, .nav-bal / .nav-nd → updateNavBar() আপডেট করে
  const icoMenu='<svg width="19" height="19" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" viewBox="0 0 24 24"><line x1="4" y1="6" x2="20" y2="6"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="18" x2="20" y2="18"/></svg>';
  const ini=escapeHtml(String((ud.name||ud.email||'?')).trim().charAt(0).toUpperCase()||'?');
  return `
  ${announcement?`<div class="hx-ann"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="flex-shrink:0"><path d="M3 11l18-5v12L3 14v-3z"/><path d="M11.6 16.8a2 2 0 1 1-3.2 2.4"/></svg><span>${escapeHtml(announcement)}</span><button onclick="this.parentElement.style.display='none'" aria-label="Close">✕</button></div>`:''}
  <nav class="hx-nav">
    <button class="hx-ib" id="navMenu" aria-label="Menu">${icoMenu}</button>
    <div class="hx-plaque hx-sm" id="navBrand"><div class="hx-plaque-in"><img src="icons/hx-logo.png" alt=""><b>${ezBrand(true)}</b></div></div>
    <span class="hx-sp"></span>
    <div class="hx-bpill"><small>${T('hxTotalBal')}</small><b class="nav-bal" id="navBal">${fmt$(ud.usdEarned||0)}</b></div>
    <button class="hx-ib" onclick="toggleDarkMode()" title="${T('darkModeTitle')}" aria-label="${T('darkModeTitle')}">${hxThemeIcon(17)}</button>
    <button class="hx-av2 hx-navav" id="navAv" aria-label="${T('pr')}">${ini}${hasNotice?'<div class="nav-nd"></div>':''}</button>
  </nav>`;
}

// ── Professional line-style icon set (নেভিগেশনের জন্য) ──
const NAV_ICONS = {
  quiz:    '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.6.5 1.1 1.2 1.1 2V16h5v-.2c0-.8.5-1.5 1.1-2A6 6 0 0 0 12 3z"/></svg>',
  home:    '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9.5 12 3l9 6.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1V9.5z"/></svg>',
  wallet:  '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="6" width="20" height="14" rx="2"/><path d="M2 10h20"/><circle cx="17" cy="15" r="1.4"/></svg>',
  target:  '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none"/></svg>',
  globe:   '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18 14 14 0 0 1 0-18z"/></svg>',
  social:  '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.4 8.4 0 0 1-8.9 8.4 8.6 8.6 0 0 1-3.3-.7L3 20l1-4.5a8.4 8.4 0 1 1 17-4z"/></svg>',
  users:   '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
  user:    '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>',
  bell:    '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/></svg>',
  question:'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M9.1 9a3 3 0 1 1 4.9 2.4c-.8.6-1.5 1.1-1.5 2.1"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
  trophy:  '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4z"/><path d="M17 5h3a1 1 0 0 1 1 1 4 4 0 0 1-4 4M7 5H4a1 1 0 0 0-1 1 4 4 0 0 0 4 4"/></svg>',
  info:    '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>',
  building:'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3" width="16" height="18" rx="1"/><line x1="9" y1="8" x2="9" y2="8"/><line x1="15" y1="8" x2="15" y2="8"/><line x1="9" y1="12" x2="9" y2="12"/><line x1="15" y1="12" x2="15" y2="12"/><line x1="9" y1="16" x2="15" y2="16"/></svg>',
  mail:    '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 6-10 7L2 6"/></svg>',
  ticket:  '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 9a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4V9z"/><line x1="9" y1="7" x2="9" y2="17"/></svg>',
  gear:    '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
  spin:    '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 3v9l6 3"/><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none"/></svg>',
};

function buildBottomNav(){
  // NOTE: wallet/offers/offerwall/referral বাদ দেওয়া হয়েছে — এই পেজগুলোতে যাওয়ার বাটন
  // হোম স্ক্রিনেই (Withdraw বাটন + Quick Actions কার্ড) আলাদাভাবে আছে, তাই bottom nav-এ
  // ডুপ্লিকেট রাখা হয়নি। এই ফাংশনের ওল্ড ভার্সন (৮টা ট্যাব) সরানো হলো, কোনো ফিচার মুছে
  // ফেলা হয়নি — শুধু ওই পেজগুলোতে যাওয়ার এই একটা রাস্তা কমানো হয়েছে।
  //
  // ICON SOURCE: প্রতিটা ট্যাবের আইকন এখন repo-র icons/nav-*.png থেকে লোড হয় (ইউজার নিজে
  // GitHub-এ আপলোড দেবে)। ইমেজ এখনো আপলোড না হলে বা লোড fail করলে onerror দিয়ে আগের
  // emoji/SVG আইকনে fallback হয়ে যায় — তাই কোনো অবস্থাতেই nav bar ভাঙবে না বা খালি দেখাবে না।
  const pages=[
    {p:'home',   ic:NAV_ICONS.home,   lb:T('db'),        img:'icons/nav-home.png'},
    {p:'offerwall', ic:NAV_ICONS.globe, lb:T('qaWallLabel'), img:'icons/qa-wall.png'},
    {p:'quiz',   ic:NAV_ICONS.quiz,   lb:(typeof ezTx==='function'?ezTx('navQuiz'):'Quiz'), img:'icons/home-quiz.png'},
    {p:'social', ic:NAV_ICONS.social, lb:T('navSocial'), img:'icons/nav-social.png'},
    {p:'profile',ic:NAV_ICONS.user,   lb:T('pr'),        img:'icons/nav-profile.png'},
  ];
  return `<nav class="bnav">${pages.map(pg=>`
  <button class="bni${S.page===pg.p?' on':''}" data-page="${pg.p}">
    <span class="ic">
      <img class="bni-img" src="${pg.img}" alt="" loading="lazy"
        onerror="this.style.display='none';this.nextElementSibling.style.display='inline-flex'">
      <span class="bni-fallback" style="display:none">${pg.ic}</span>
    </span>
    <span class="lb">${pg.lb}</span>
  </button>`).join('')}</nav>`;
}

function buildSidebar(){
  const ud=S.userData||{};
  const icoLogout='<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>';
  return `<div class="sov" id="sov"><div class="sdb">
  <div class="sdb-hd">◆ ${ezBrand()}</div>
  <div class="sdb-sg">${T('sdbMain')}</div>
  <button class="si${S.page==='home'?' on':''}" data-page="home"><span class="si-ico">${NAV_ICONS.home}</span>${T('db')}</button>
  <button class="si${S.page==='wallet'?' on':''}" data-page="wallet"><span class="si-ico">${NAV_ICONS.wallet}</span>${T('wl')}</button>
  <button class="si${S.page==='offers'?' on':''}" data-page="offers"><span class="si-ico">${NAV_ICONS.target}</span>${T('of')}</button>
  <button class="si${S.page==='offerwall'?' on':''}" data-page="offerwall"><span class="si-ico">${NAV_ICONS.globe}</span>${T('sdbWallBtn')}</button>
  <button class="si${S.page==='social'?' on':''}" data-page="social"><span class="si-ico">${NAV_ICONS.social}</span>${T('sdbSocialTasks')}</button>
  <div class="sdb-sg">${T('sdbAccount')}</div>
  <button class="si${S.page==='profile'?' on':''}" data-page="profile"><span class="si-ico">${NAV_ICONS.user}</span>${T('pr')}</button>
  <button class="si${S.page==='notices'?' on':''}" data-page="notices"><span class="si-ico">${NAV_ICONS.bell}</span>${T('ns')} ${S.noticeQueue.length>0?`<span class="bdg bdr" style="margin-left:auto">${S.noticeQueue.length}</span>`:''}</button>
  <button class="si${S.page==='faq'?' on':''}" data-page="faq"><span class="si-ico">${NAV_ICONS.question}</span>${T('sdbFAQ')}</button>
  <button class="si${S.page==='leaderboard'?' on':''}" data-page="leaderboard"><span class="si-ico">${NAV_ICONS.trophy}</span>${T('sdbLeaderboard')}</button>
  <button class="si${S.page==='quiz'?' on':''}" data-page="quiz"><span class="si-ico">${NAV_ICONS.quiz}</span>${T('qzTitle')}</button>
  <button class="si${(S.page==='games'||S.page==='gameplay')?' on':''}" data-page="games"><span class="si-ico">${NAV_ICONS.games||'🎮'}</span>${typeof ezGamesT==='function'?ezGamesT('title'):'Games'}</button>
  <div class="sdb-sg">${T('sdbInfo')}</div>
  <a href="about.html" onclick="openLink('about.html');return false;" class="si" style="text-decoration:none;color:inherit"><span class="si-ico">${NAV_ICONS.building}</span>${T('sdbAboutUs')}</a>
  <a href="contact.html" onclick="openLink('contact.html');return false;" class="si" style="text-decoration:none;color:inherit"><span class="si-ico">${NAV_ICONS.mail}</span>${T('sdbContact')}</a>
  <a href="support.html" onclick="openLink('support.html');return false;" class="si" style="text-decoration:none;color:inherit"><span class="si-ico">${NAV_ICONS.ticket}</span>${T('sdbSupport')}</a>

  ${ud.isAdmin?`<div class="sdb-sg">${T('sdbAdmin')}</div><button class="si${S.page==='admin'?' on':''}" data-page="admin"><span class="si-ico">${NAV_ICONS.gear}</span>${T('ap')}</button>`:''}
  <div style="margin-top:auto;padding-top:12px;border-top:1px solid rgba(255,255,255,.07)">
  <div class="hx-thm-lb">${T('thmTitle')}</div>
  <div class="hx-thm">${['system','light','dark'].map(m=>`<button type="button" class="${S.themeMode===m?'on':''}" onclick="setThemeMode('${m}')">${hxThemeIcon(14,m)}<span>${T(m==='system'?'thmSystem':m==='light'?'thmLight':'thmDark')}</span></button>`).join('')}</div>
  <button class="si" id="sbLang"><span class="si-ico">${NAV_ICONS.globe}</span>${T('ln')}: ${LANGS[S.lang]?.f||'🇺🇸'}</button>
  <button class="si" id="sbLo"><span class="si-ico">${icoLogout}</span>${T('lo')}</button>
  </div>
  </div></div>`;
}

// ─── HOME PAGE ────────────────────────────────────────

// ── QS Card helper functions (template-in-template fix) ──
const QS_COLOR_MAP = {
  '#ef4444':{bg:'#fee2e2',shadow:'rgba(239,68,68,.18)',bc:'#fca5a5'},
  '#8b5cf6':{bg:'#ede9fe',shadow:'rgba(139,92,246,.18)',bc:'#c4b5fd'},
  '#2563eb':{bg:'#dbeafe',shadow:'rgba(37,99,235,.18)',bc:'#93c5fd'},
  '#f59e0b':{bg:'#fef3c7',shadow:'rgba(245,158,11,.18)',bc:'#fde68a'},
  '#10b981':{bg:'#d1fae5',shadow:'rgba(16,185,129,.18)',bc:'#6ee7b7'},
  '#ec4899':{bg:'#fce7f3',shadow:'rgba(236,72,153,.18)',bc:'#f9a8d4'},
};

function buildQsCards(){
  return CFG.walls.slice(0,5).map((w,i)=>{
    const cm = QS_COLOR_MAP[w.color]||{bg:'#dbeafe',shadow:'rgba(37,99,235,.18)',bc:'#93c5fd'};
    const badge = i===0 ? '<div class="qs-card-badge" style="background:#ef4444;color:#fff">HOT</div>' : '';
    const name = (S.wallData[w.id]?.name||w.defaultName||'Offerwall');
    return '<div class="qs-card" data-goto-wall="'+w.id+'" style="--qs-bg:'+cm.bg+';--qs-shadow:'+cm.shadow+';--qs-bc:'+cm.bc+'">'+
      badge+
      '<div class="qs-icon-wrap">'+w.icon+'</div>'+
      '<div class="qs-name">'+name+'</div>'+
    '</div>';
  }).join('');
}

// Wall gradient map
const WALL_GRADIENTS = {
  '#ef4444':{ grad:'linear-gradient(135deg,#ef4444 0%,#b91c1c 100%)', shadow:'rgba(239,68,68,.35)' },
  '#8b5cf6':{ grad:'linear-gradient(135deg,#8b5cf6 0%,#6d28d9 100%)', shadow:'rgba(139,92,246,.35)' },
  '#2563eb':{ grad:'linear-gradient(135deg,#2563eb 0%,#1e40af 100%)', shadow:'rgba(37,99,235,.35)' },
  '#f59e0b':{ grad:'linear-gradient(135deg,#f59e0b 0%,#b45309 100%)', shadow:'rgba(245,158,11,.35)' },
  '#10b981':{ grad:'linear-gradient(135deg,#10b981 0%,#065f46 100%)', shadow:'rgba(16,185,129,.35)' },
  '#ec4899':{ grad:'linear-gradient(135deg,#ec4899 0%,#9d174d 100%)', shadow:'rgba(236,72,153,.35)' },
};
const WALL_BADGES = ['hot','hot','new','top','new','top'];

// Dashboard এ শুধু 2টা wall card — same wall-card style, click → offers tab
function buildHomeDashWalls(){
  return CFG.walls.slice(0,2).map((w,i)=>{
    const gm = WALL_GRADIENTS[w.color] || WALL_GRADIENTS['#2563eb'];
    const badge = WALL_BADGES[i]||'';
    const badgeHTML = badge==='hot'
      ? '<div class="wc-badge wc-badge-hot">🔥 HOT</div>'
      : badge==='new'
      ? '<div class="wc-badge wc-badge-new">✨ NEW</div>'
      : badge==='top'
      ? '<div class="wc-badge wc-badge-top">⭐ TOP</div>'
      : '';
    return '<div class="wall-card" data-page="offers" style="--wc-grad:'+gm.grad+';--wc-shadow:'+gm.shadow+'">'
      + badgeHTML
      + '<div class="wc-icon-wrap">'+w.icon+'</div>'
      + '<div id="wc-status-'+w.id+'" class="wc-status wc-status-locked">🔒 Locked</div>'
      + '<div class="wc-wall-name">'+(S.wallData[w.id]?.name||w.defaultName||'Offerwall')+'</div>'
      + '<div class="wc-earn-rate">Earn per offer</div>'
      + '<div class="wc-earn-amt">$'+(S.countryEarn||0.30).toFixed(2)+'</div>'
      + '<div class="wc-arrow">›</div>'
      + '</div>';
  }).join('');
}

function buildQsCardsAll(walls){
  return `<div class="ofc-grid">`+(walls||[]).map((w,i)=>{
    const gm = WALL_GRADIENTS[w.color] || WALL_GRADIENTS['#2563eb'];
    const badge = WALL_BADGES[i]||'';
    const badgeHTML = badge==='hot'
      ? '<div class="ofc-badge wc-badge-hot">🔥 HOT</div>'
      : badge==='new'
      ? '<div class="ofc-badge wc-badge-new">✨ NEW</div>'
      : badge==='top'
      ? '<div class="ofc-badge wc-badge-top">⭐ TOP</div>'
      : '';
    return '<div class="ofc" data-goto-wall="'+w.id+'" style="background:'+gm.grad+';box-shadow:0 6px 24px '+gm.shadow+'">'
      + '<div class="ofc-glow"></div>'
      + badgeHTML
      + '<div class="ofc-icon">'+w.icon+'</div>'
      + '<div style="position:relative">'
      + '<div id="wc-status-'+w.id+'" class="ofc-status" style="background:rgba(0,0,0,.25);color:rgba(255,255,255,.9)">🔒 '+T('lockedWord')+'</div>'
      + '<div class="ofc-name">'+(w.name||'Offerwall')+'</div>'
      + '<div class="ofc-earn">Per offer <span class="ofc-earn-val">$'+(S.countryEarn||0.30).toFixed(2)+'</span></div>'
      + '<div id="wc-timer-'+w.id+'" style="display:none;font-size:10px;color:rgba(255,255,255,.75);margin-top:3px;font-weight:600">⏱ --h --m left</div>'
      + '</div>'
      + '<div class="ofc-arrow">›</div>'
      + '</div>';
  }).join('')+'</div>';
}

// ── ফিক্স: আগে প্রতিটা wall কার্ডের জন্য আলাদা আলাদা checkWallUnlock(w.id) কল হতো,
//    মানে প্রতিটা কার্ড আলাদা আলাদা ভাবে আনলক করা লাগত। কিন্তু আসল আনলক progress
//    সবসময় একটাই shared key ('offerwall') এ সেভ হয় (openWall() দেখুন) — তাই
//    আলাদা w.id দিয়ে চেক করলে কার্ড সবসময় locked-ই দেখাত, ৫টা অ্যাড দেখেও।
//    এখন পুরো পেজের জন্য একবারই 'offerwall' চেক হয়, আর সব কার্ড একসাথে
//    unlock/lock হয় — একটা একটা করে আলাদা কার্ড আনলক করা লাগবে না।
async function updateWallCardStatuses(){
  let st;
  try{ st = await checkWallUnlock('offerwall'); }catch(e){ return; }
  for(const w of (CFG.walls||[])){
    const statusEl = document.getElementById('wc-status-'+w.id);
    const timerEl  = document.getElementById('wc-timer-'+w.id);
    if(!statusEl) continue;
    if(!st.locked){
      statusEl.className = 'wc-status wc-status-unlocked';
      statusEl.textContent = '✅ Unlocked';
      if(timerEl && st.remaining > 0){
        timerEl.style.display = 'flex';
        timerEl.textContent = '⏱ '+msToHM(st.remaining)+' left';
      }
    } else {
      statusEl.className = 'wc-status wc-status-locked';
      statusEl.textContent = '🔒 Locked';
      if(timerEl) timerEl.style.display = 'none';
    }
  }
}

// ══════════════════════════════════════════════════════════
//  HOME PAGE হেডার/কার্ড — নতুন ডিজাইন (রেফারেন্স স্ক্রিনশট অনুযায়ী)
// ══════════════════════════════════════════════════════════
function buildHomeHeader(){
  // Home-এ উপরের সাদা বার (buildNav) দেখানো হয় না — তার কাজ এই হেডারে:
  //   ☰ মেনু (#navMenu → openSidebar), 🔔 বেল (#hhBell), 🌙 ডার্ক মোড, "R" কার্ড (#navAv → Profile)
  // id গুলো পুরনো navMenu/navAv-ই রাখা হয়েছে যাতে app-events.js এর বাঁধা হ্যান্ডলার আগের মতোই কাজ করে।
  const ud=S.userData||{};
  const hasNotice=S.noticeQueue.length>0;
  const ver=ud.emailVerified===true;
  const ini=escapeHtml(String((ud.name||ud.email||'?')).trim().charAt(0).toUpperCase()||'?');
  const icoSun='<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>';
  const icoMoon='<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';
  const icoMenu='<svg width="19" height="19" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" viewBox="0 0 24 24"><line x1="4" y1="6" x2="20" y2="6"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="18" x2="20" y2="18"/></svg>';
  return `<div class="hx-hd">
    <div class="hx-hd-ctl">
      <button class="hx-ib" id="navMenu" aria-label="Menu">${icoMenu}</button>
      <span class="hx-sp"></span>
      <button class="hx-ib${hasNotice?' has-dot':''}" id="hhBell" aria-label="Notices">${NAV_ICONS.bell}${hasNotice?'<span class="hx-ibdot"></span>':''}</button>
      <button class="hx-ib" onclick="toggleDarkMode()" title="${T('darkModeTitle')}" aria-label="${T('darkModeTitle')}">${hxThemeIcon(17)}</button>
    </div>
    <div class="hx-hd-row">
      <div class="hx-brand">
        <div class="hx-plaque"><div class="hx-plaque-in"><img src="icons/hx-logo.png" alt=""><b>${ezBrand(true)}</b></div></div>
        <div class="hx-tag">${T('hxTagline')}</div>
      </div>
      <button class="hx-vcard${ver?'':' no'}" id="navAv" aria-label="${T('pr')}">
        <div class="hx-av2">${ini}</div>
        <div class="hx-vtx"><b><i>${ver?'✓':'!'}</i>${ver?T('hxVerified'):T('hxNotVerified')}</b><span>${ver?T('hxEmailVer'):T('hxEmailNotVer')}</span></div>
      </button>
    </div>
  </div>`;
}

function buildQuickActions(){
  // ICON SOURCE: bottom nav-এর মতোই — প্রতিটা আইকন icons/qa-*.png থেকে লোড হয় (ইউজার
  // নিজে GitHub-এ আপলোড দেবে)। ছবি না থাকলে/fail করলে onerror দিয়ে আগের emoji-তে
  // fallback হয়ে যায়, তাই Quick Actions কখনো ভাঙবে না বা আইকনবিহীন দেখাবে না।
  const items=[
    {page:'offers', icon:'💼', label:T('qaOffersLabel'),     img:'icons/qa-tasks.png'},
    {page:'spin',   icon:'🎡', label:T('navSpin'),         img:'icons/nav-spin.png'},
    {page:'wallet', icon:'👛', label:T('wl'),              img:'icons/nav-wallet.png'},
    {page:'referral', icon:'👥', label:T('qaReferLabel'),    img:'icons/qa-refer.png'},
  ];
  return `<div class="card mb12">
    <div class="card-hd">${T('quickActionsTitle')}</div>
    <div class="qa-grid">
      ${items.map(it=>`<button class="qa-item" ${it.page?`data-page="${it.page}"`:`id="${it.id}"`}>
        <span class="qa-ic">
          <img src="${it.img}" alt="" loading="lazy"
            onload="this.parentNode.classList.add('hasimg')"
            onerror="this.style.display='none';this.nextElementSibling.style.display='inline'">
          <span style="display:none">${it.icon}</span>
        </span>
        <span class="qa-lb">${it.label}</span>
      </button>`).join('')}
    </div>
    <div class="qa-grid qa-grid3">
      ${buildQuickActions2()}
    </div>
  </div>`;
}

// দ্বিতীয় সারি: Daily Bonus · Games · Boost (আগের বড় কার্ডগুলোর কাজ হুবহু একই)
function buildQuickActions2(){
  const L=(typeof S!=='undefined'&&S.lang)||'en';
  const safe=(f,d)=>{try{return typeof f==='function'?f():d}catch(e){return d}};
  const lbBonus=safe(()=>ezTx('bT'),'Daily Bonus');
  const lbGames=safe(()=>ezGamesT('title'),'Games');
  const lbBoost=safe(()=>bxT('shortTitle'),'Boost');
  const items=[
    {attr:'data-ezbonus="1"', icon:'🎁', label:lbBonus, img:'icons/qa-bonus.png'},
    {attr:'data-page="games"', icon:'🎮', label:lbGames, img:'icons/qa-games.png'},
    {attr:'onclick="qaBoostOpen()"', icon:'🚀', label:lbBoost, img:'icons/qa-boost.png'},
    {attr:'onclick="qaShopOpen()"', icon:'🛍️', label:(QA_SHOP_LB[L]||QA_SHOP_LB.en), img:'icons/qa-shop.png'},
  ];
  return items.map(it=>`<button class="qa-item" type="button" ${it.attr}>
        <span class="qa-ic">
          <img src="${it.img}" alt="" loading="lazy"
            onload="this.parentNode.classList.add('hasimg')"
            onerror="this.style.display='none';this.nextElementSibling.style.display='inline'">
          <span style="display:none">${it.icon}</span>
        </span>
        <span class="qa-lb">${it.label}</span>
      </button>`).join('');
}
// ══ SHOP ট্যাব: নিচের লাইনে নিজের ওয়েবসাইটের লিংক বসান (খালি থাকলে "শীঘ্রই আসছে" দেখাবে) ══
const SHOP_SITE_LINK = '';
const QA_SHOP_LB={en:'Shop',bn:'শপ',hi:'शॉप',ar:'المتجر',tr:'Mağaza',es:'Tienda',fr:'Boutique',id:'Toko',ur:'شاپ',pt:'Loja'};
function qaShopOpen(){
  const link=String(SHOP_SITE_LINK||(typeof CFG!=='undefined'&&CFG&&CFG.shopSiteLink)||'').trim();
  if(link){ openLink(link); return; }
  const m={en:'Shop is coming soon',bn:'শপ শীঘ্রই আসছে',hi:'शॉप जल्द आ रहा है',ar:'المتجر قريبًا',tr:'Mağaza yakında',es:'La tienda llegará pronto',fr:'La boutique arrive bientôt',id:'Toko segera hadir',ur:'شاپ جلد آ رہی ہے',pt:'Loja em breve'};
  toast(m[(typeof S!=='undefined'&&S.lang)||'en']||m.en,'w');
}
function qaBoostOpen(){
  const link=String((typeof CFG!=='undefined'&&CFG&&CFG.boostSiteLink)||'').trim();
  if(link){ openLink(link); return; }
  const m={en:'Boost is not available right now',bn:'বুস্ট এখন চালু নেই',hi:'बूस्ट अभी उपलब्ध नहीं है',ar:'الميزة غير متاحة حاليًا',tr:'Boost şu an kullanılamıyor',es:'Boost no está disponible ahora',fr:'Boost indisponible pour le moment',id:'Boost belum tersedia',ur:'بوسٹ ابھی دستیاب نہیں',pt:'Boost indisponível no momento'};
  toast(m[(typeof S!=='undefined'&&S.lang)||'en']||m.en,'w');
}

function buildRecentActivities(){
  const list=(typeof getActivityLog==='function'?getActivityLog():[]).slice(0,4);
  return `<div class="card mb12">
    <div class="card-hd">${T('recentActivitiesTitle')}</div>
    ${list.length? list.map(a=>{
      const pos=a.amount>=0;
      return `<div class="ra-item">
        <span class="ra-ic ${pos?'up':'dn'}">${pos?'+':'−'}</span>
        <div style="flex:1;min-width:0">
          <div class="ra-t">${pos?T('activityEarnedWord'):T('activityDeductedWord')}</div>
          <div class="ra-s">${timeAgoLabel(a.t)}</div>
        </div>
        <div class="ra-amt ${pos?'up':'dn'}">${pos?'+':'-'}${fmt$(Math.abs(a.amount))}</div>
      </div>`;
    }).join('') : `<div style="text-align:center;padding:14px 0;color:#94a3b8;font-size:12px">${T('noActivityMsg')}</div>`}
  </div>`;
}

function buildCommunityNews(){
  const cv=S.siteSettings?.communityVideo;
  const embed=cv?.url ? communityVideoEmbedUrl(cv.url) : null;
  return `<div class="card mb12">
    <div class="card-hd">${T('communityNewsTitle')}</div>
    ${embed?`<div class="cn-video"><iframe src="${embed}" frameborder="0" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen loading="lazy"></iframe></div>`
      :`<div style="text-align:center;padding:18px 0;color:#94a3b8;font-size:12px">📺 ${T('noCommunityVideoMsg')}</div>`}
  </div>`;
}

// ══════════════════════════════════════════════════════════
//  HOME HERO — নতুন প্রফেশনাল ডিজাইন (রুপালি প্যানেল + নেভি কার্ড + ধাতব Withdraw বার)
//  সব সংখ্যা আসল ডেটা থেকে আসে। চার্ট/হিটম্যাপ ফোনে সেভ থাকা সাম্প্রতিক আয়ের লগ (getActivityLog) থেকে আঁকা হয়।
// ══════════════════════════════════════════════════════════
function hxMoney(v,d){ d=(d==null)?2:d; return '$'+(parseFloat(v)||0).toFixed(d); }
function hxFill(s,o){ return String(s).replace(/%([a-z])/g,(m,k)=>(o[k]!=null?o[k]:m)); }
function hxMinW(){ return parseFloat(CFG.minUSD)||12; }
function hxTodayEarn(ud){ return (ud&&ud.todayDate===new Date().toDateString())?(ud.todayEarned||0):0; }

function hxChartSvg(){
  const log=(typeof getActivityLog==='function'?getActivityLog():[]);
  const d0=new Date(); d0.setHours(0,0,0,0);
  const sums=[0,0,0,0,0,0,0], labels=[];
  for(let i=0;i<7;i++){
    const st=d0.getTime()-(6-i)*86400000;
    labels.push(new Date(st).toLocaleDateString(undefined,{weekday:'short'}));
    log.forEach(a=>{ if(a.amount>0 && a.t>=st && a.t<st+86400000) sums[i]+=a.amount; });
  }
  const cum=[]; sums.reduce((c,v,i)=>(cum[i]=c+v),0);
  const mx=Math.max(...sums), mc=Math.max(...cum);
  const X=i=>(4+i*(104/6)).toFixed(1);
  const Y1=v=>(mx>0?62-(v/mx)*52:62).toFixed(1);
  const Y2=v=>(mc>0?62-(v/mc)*40:62).toFixed(1);
  const p1=sums.map((v,i)=>X(i)+' '+Y1(v)), p2=cum.map((v,i)=>X(i)+' '+Y2(v));
  const pk=mx>0?sums.indexOf(mx):-1;
  return `<svg viewBox="0 0 112 76" role="img" aria-label="7 days">
    <defs><linearGradient id="hxga" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1fd5b3" stop-opacity=".45"/><stop offset="1" stop-color="#1fd5b3" stop-opacity="0"/></linearGradient></defs>
    <path class="hx-ar" d="M${p1.join(' L')} L108 66 L4 66Z" fill="url(#hxga)"/>
    <path class="hx-ln1" pathLength="1" d="M${p1.join(' L')}" fill="none" stroke="#25e0bd" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
    <path class="hx-ln2" pathLength="1" d="M${p2.join(' L')}" fill="none" stroke="#e8b84a" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
    ${pk>=0?`<circle class="hx-dot" cx="${X(pk)}" cy="${Y1(sums[pk])}" r="3" fill="#0b1c30" stroke="#25e0bd" stroke-width="1.6"/>`:''}
    ${mc>0?`<circle class="hx-dot" cx="108" cy="${Y2(cum[6])}" r="2.6" fill="#0b1c30" stroke="#e8b84a" stroke-width="1.5"/>`:''}
    <g fill="#7f90a6" font-size="6" font-family="DM Sans,sans-serif" text-anchor="middle"><text x="${X(0)}" y="74">${labels[0]}</text><text x="${X(2)}" y="74">${labels[2]}</text><text x="${X(4)}" y="74">${labels[4]}</text><text x="${X(6)}" y="74">${labels[6]}</text></g>
  </svg>`;
}

function hxHeatHtml(){
  // ৩২টি ঘর × ৪৫ মিনিট = গত ২৪ ঘণ্টা; সোনালি ঘর = ওই সময়ে আয় হয়েছে (উজ্জ্বলতা = পরিমাণ)
  const log=(typeof getActivityLog==='function'?getActivityLog():[]);
  const now=Date.now(), B=45*60000, cells=new Array(32).fill(0);
  log.forEach(a=>{ if(a.amount>0){ const k=Math.floor((now-a.t)/B); if(k>=0&&k<32) cells[31-k]+=a.amount; } });
  const mx=Math.max(...cells);
  return cells.map((v,i)=>{
    if(v>0){ const o=(0.55+0.45*(v/mx)).toFixed(2); return `<i style="background:#f0c768;opacity:${o}"></i>`; }
    return `<i style="background:${(i+Math.floor(i/8))%2?'#14907f':'#0f7f78'};opacity:.5"></i>`;
  }).join('');
}

function hxBuildHero(){
  const ud=S.userData||{};
  const bal=ud.usdEarned||0, td=hxTodayEarn(ud), m=hxMinW();
  const lv=getUserLevel(bal);
  const nm=escapeHtml(ud.name||(ud.email||'').split('@')[0]||'User');
  const dt=new Date().toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'});
  const pct=Math.max(0.015,Math.min(1,bal/m));
  const ready=bal>=m;
  return `<div class="hx-wrap">
  <div class="hx-sv">
    <div class="hx-wb">
      <div class="hx-wb-l">
        <small>${T('hxWelcomeBack')}</small>
        <div class="hx-nm">${nm}</div>
        <div class="hx-tier">${T('hxTier')}: ${lv.name} ${T('hxMember')}</div>
      </div>
      <div class="hx-pill">
        <small>${T('hxTotalBal')}</small>
        <b id="liveHeroPill">${hxMoney(bal)}</b><br>
        <span class="hx-chip">${T('hxToday')} +<span id="liveHeroChip">${hxMoney(td,4)}</span></span>
      </div>
    </div>
    <div class="hx-upd">${T('hxLastUpd')}: ${dt}</div>

    <div class="hx-nv hx-ring">
      <div class="hx-top">
        <div class="hx-chart">${hxChartSvg()}</div>
        <div class="hx-big">
          <div class="hx-amt" id="liveHeroBal">${hxMoney(bal)}</div>
          <div class="hx-lb">${T('hxVerBal')}</div>
          <div class="hx-sub">${hxFill(T('hxBasedOn'),{n:ud.offersCompleted||0})}<br>${hxFill(T('hxRatePer'),{r:hxMoney(S.countryEarn)})}</div>
        </div>
        <div class="hx-coinbox"><span class="hx-cglow"></span><div class="hx-cfloat"><div class="hx-coin"><i class="hx-e" style="transform:translateZ(-2px)"></i><i class="hx-e" style="transform:translateZ(-1px)"></i><i class="hx-e" style="transform:translateZ(0px)"></i><i class="hx-e" style="transform:translateZ(1px)"></i><i class="hx-e" style="transform:translateZ(2px)"></i><img class="hx-f" alt="" src="icons/hx-coin.webp"><img class="hx-b" alt="" src="icons/hx-coin.webp"></div></div></div>
      </div>

      <div class="hx-rate"><span>${T('hxBaseRate')}</span><b>${hxMoney(S.countryEarn)} USD (${S.country||'…'})</b></div>

      <div class="hx-tri">
        <div class="hx-bx">
          <h4>${T('hxTaskPerf')}</h4>
          <div class="hx-vis"><img class="hx-bars3d" alt="" src="icons/hx-bars.webp"></div>
          <p class="hx-hl">${T('hxCompleted')} <b id="liveHeroOffers">${ud.offersCompleted||0}</b></p>
          <p>${T('hxStreakW')} <b>${ud.loginStreak||0}</b> ${T('daysWord')}</p>
        </div>
        <div class="hx-bx">
          <h4>${T('hxNetwork')}</h4>
          <div class="hx-vis"><div class="hx-map" style="background-image:url(icons/hx-map.jpg)"></div></div>
          <p class="hx-hl">${T('hxVerRefs')} <b id="liveHeroRefs">${ud.activeReferrals||0}</b></p>
          <p>${T('hxTotalRef')} <b>${ud.referralCount||0}</b></p>
        </div>
        <div class="hx-bx">
          <h4>${T('hxGains')}</h4>
          <div class="hx-vis"><div class="hx-heat" id="hxHeat">${hxHeatHtml()}</div></div>
          <div class="hx-gain" id="liveHeroToday">${hxMoney(td,4)}</div>
          <p>${T('hxTodayEarned')}<br>${T('hxLast24')}</p>
        </div>
      </div>

      <div class="hx-note">${T('hxNote')}</div>

      <div class="hx-prog${ready?' hx-ok':''}" id="hxProg"><div class="hx-prog-l"><span id="liveHeroProgText">${hxFill(T('hxOf'),{a:hxMoney(bal),b:hxMoney(m)})}</span><b id="liveHeroProgLeft">${ready?T('hxReady'):hxFill(T('hxToGo'),{a:hxMoney(m-bal)})}</b></div><div class="hx-prog-t"><i id="hxProgF" style="transform:scaleX(${pct.toFixed(3)})"></i></div></div>
      <div class="hx-wd${ready?' hx-ready':''}" id="hxWd" role="button" tabindex="0" data-page="wallet">
        <div class="hx-kn hx-l"></div><i class="hx-rg"></i>
        <div class="hx-st"><b>${T('withdrawWord')}<i>›</i></b><span>${hxFill(T('hxMinW'),{m:hxMoney(m)})}</span></div>
        <i class="hx-rg"></i><div class="hx-kn hx-r"></div><i class="hx-rg"></i>
        <div class="hx-lock"><div class="hx-lock-in">
          <svg viewBox="0 0 24 24" fill="none"><path class="hx-sh" d="M8 11V8a4 4 0 0 1 8 0v3" stroke="#3df0cc" stroke-width="2.4" stroke-linecap="round"/><rect class="hx-bd" x="5" y="10.5" width="14" height="10.5" rx="2.4" fill="#3df0cc"/><circle cx="12" cy="15.2" r="1.5" fill="#062a2e"/><rect x="11.2" y="15.5" width="1.6" height="3.2" rx=".8" fill="#062a2e"/></svg>
        </div></div>
      </div>
    </div>
  </div>
  </div>`;
}

// লাইভ আপডেট (পুরো পেজ আবার না এঁকে) — db.js এর updateNavBar() এটা ডাকে
function hxRefreshHero(){
  const ud=S.userData, wd=document.getElementById('hxWd');
  if(!ud||!wd) return;
  const g=id=>document.getElementById(id), set=(id,v)=>{ const e=g(id); if(e) e.textContent=v; };
  const bal=ud.usdEarned||0, td=hxTodayEarn(ud), m=hxMinW(), ready=bal>=m;
  if(!window._hxCounting){ set('liveHeroBal',hxMoney(bal)); set('liveHeroPill',hxMoney(bal)); }
  set('liveHeroChip',hxMoney(td,4)); set('liveHeroToday',hxMoney(td,4));
  set('liveHeroOffers',ud.offersCompleted||0); set('liveHeroRefs',ud.activeReferrals||0);
  set('liveHeroProgText',hxFill(T('hxOf'),{a:hxMoney(bal),b:hxMoney(m)}));
  set('liveHeroProgLeft',ready?T('hxReady'):hxFill(T('hxToGo'),{a:hxMoney(m-bal)}));
  const f=g('hxProgF'); if(f) f.style.transform='scaleX('+Math.max(0.015,Math.min(1,bal/m)).toFixed(3)+')';
  const was=wd.classList.contains('hx-ready');
  wd.classList.toggle('hx-ready',ready);
  const pg=g('hxProg'); if(pg) pg.classList.toggle('hx-ok',ready);
  if(ready&&!was){ hxBurst(); try{ toast(T('hxReady'),'s'); }catch(e){} }
}

const HX_CAN_ANIM = !!(Element.prototype.animate) && !(window.matchMedia && matchMedia('(prefers-reduced-motion:reduce)').matches);

function hxBurst(){
  if(!HX_CAN_ANIM) return;
  const li=document.querySelector('.hx-lock-in'); if(!li) return;
  const r=li.getBoundingClientRect(), cx=r.left+r.width/2, cy=r.top+r.height/2;
  for(let i=0;i<14;i++){
    const s=document.createElement('i'); s.className='hx-spark';
    s.style.background=['#fff6c8','#f0c768','#7dffd0','#ffb347','#18c9a6','#fff'][i%6];
    s.style.left=cx+'px'; s.style.top=cy+'px'; document.body.appendChild(s);
    const a=Math.PI*2*i/14+Math.random()*.4, d=34+Math.random()*34;
    s.animate([{transform:'translate(-50%,-50%) scale(1)',opacity:1},
      {transform:`translate(calc(-50% + ${Math.cos(a)*d}px),calc(-50% + ${Math.sin(a)*d-14}px)) scale(.2)`,opacity:0}],
      {duration:700+Math.random()*300,easing:'cubic-bezier(.2,.8,.3,1)'}).onfinish=()=>s.remove();
  }
}

// কয়েনের ঝাঁক — কার্ডের কয়েন থেকে ছোট কয়েন ছিটকে মিলিয়ে যায়
function hxCoinShower(force){
  if(!HX_CAN_ANIM || document.hidden) return;
  const box=document.querySelector('.hx-coinbox'); if(!box) return;
  let layer=document.getElementById('hxFx');
  if(!layer){ layer=document.createElement('div'); layer.id='hxFx'; layer.className='hx-fx'; layer.setAttribute('aria-hidden','true'); document.body.appendChild(layer); }
  if(layer.childElementCount>44) return;
  if(!force && Date.now()-(window._hxTouch||0)<1500) return;
  const r=box.getBoundingClientRect(), o={x:r.left+r.width/2,y:r.top+r.height/2};
  const W=innerWidth,H=innerHeight, rnd=(a,b)=>a+Math.random()*(b-a);
  const n=Math.round(((navigator.hardwareConcurrency||8)<=4?12:22)*(force?1.5:1));
  for(let i=0;i<n;i++){
    const im=new Image(), size=rnd(11,22);
    im.src='icons/hx-coin-s.webp'; im.alt=''; im.className='hx-fxi'; im.style.width=size+'px';
    im.style.left=(o.x-size/2)+'px'; im.style.top=(o.y-size/2)+'px'; layer.appendChild(im);
    const ang=rnd(0,Math.PI*2), bst=rnd(30,90), bx=Math.cos(ang)*bst, by=Math.sin(ang)*bst-rnd(10,40);
    const tx=rnd(.04,.96)*W-o.x, ty=rnd(.04,.96)*H-o.y, s1=rnd(1,1.3), s2=rnd(1.1,1.9);
    const sp=(Math.round(rnd(1,3))*360+rnd(0,180))*(Math.random()<.5?1:-1), rz=rnd(-35,35);
    im.animate([
      {transform:'translate(0,0) rotateY(0deg) rotateZ(0deg) scale(.2)',opacity:0,offset:0,easing:'cubic-bezier(.15,.9,.3,1)'},
      {transform:`translate(${bx}px,${by}px) rotateY(${sp*.35}deg) rotateZ(${rz*.5}deg) scale(${s1})`,opacity:.9,offset:.16,easing:'cubic-bezier(.4,0,.6,1)'},
      {transform:`translate(${tx}px,${ty}px) rotateY(${sp}deg) rotateZ(${rz}deg) scale(${s2})`,opacity:.8,offset:.7,easing:'ease-in'},
      {transform:`translate(${tx*1.06}px,${ty*1.06}px) rotateY(${sp*1.1}deg) rotateZ(${rz}deg) scale(${s2*1.1})`,opacity:0,offset:1}
    ],{duration:rnd(3200,5200),delay:i*45,fill:'both'}).onfinish=()=>im.remove();
  }
}

// প্রথমবার হোম খোলার সময় ব্যালেন্স ০ থেকে গুনে ওঠে
function hxCountUp(){
  const ud=S.userData; if(!ud||!HX_CAN_ANIM||window._hxCounted) return;
  window._hxCounted=true;
  const to=ud.usdEarned||0; if(to<=0) return;
  const a=document.getElementById('liveHeroBal'), b=document.getElementById('liveHeroPill');
  window._hxCounting=true; const t0=performance.now();
  (function step(n){
    const p=Math.min(1,(n-t0)/1000), v=to*(1-Math.pow(1-p,3));
    if(!document.getElementById('liveHeroBal')){ window._hxCounting=false; return; }
    document.getElementById('liveHeroBal').textContent=hxMoney(v);
    const pl=document.getElementById('liveHeroPill'); if(pl) pl.textContent=hxMoney(v);
    if(p<1) requestAnimationFrame(step); else { window._hxCounting=false; hxRefreshHero(); }
  })(t0);
}

// কাত করলে ধাতব আভা + আঙুল রাখলে হালকা ৩D হেলা (একবারই বাঁধা হয়)
function hxBindOnce(){
  if(window._hxBound) return; window._hxBound=true;
  const SEL='.hx-bx,.hx-pill,.hx-nv', root=document.documentElement;
  let cur=null, pressed=false, raf=0;
  const light=(x,y)=>{ if(raf) return; raf=requestAnimationFrame(()=>{ raf=0; root.style.setProperty('--hmx',x.toFixed(1)); root.style.setProperty('--hmy',y.toFixed(1)); }); };
  const clear=e=>{ if(!e) return; e.classList.remove('hx-on'); ['--hrx','--hry','--hmx','--hmy'].forEach(k=>e.style.removeProperty(k)); };
  const apply=(e,x,y)=>{
    const r=e.getBoundingClientRect(), px=Math.max(0,Math.min(1,(x-r.left)/r.width)), py=Math.max(0,Math.min(1,(y-r.top)/r.height));
    const k=e.classList.contains('hx-nv')?5:11;
    e.classList.add('hx-on');
    e.style.setProperty('--hry',((px-.5)*k*2).toFixed(2)+'deg'); e.style.setProperty('--hrx',(-(py-.5)*k*2).toFixed(2)+'deg');
    e.style.setProperty('--hmx',(px*100).toFixed(1)); e.style.setProperty('--hmy',(py*100).toFixed(1));
  };
  const hit=ev=>{
    if(!pressed) return;
    const e=ev.target.closest&&ev.target.closest(SEL);
    if(e!==cur){ clear(cur); cur=e; }
    if(cur) apply(cur,ev.clientX,ev.clientY);
  };
  document.addEventListener('pointerdown',ev=>{ window._hxTouch=Date.now(); pressed=true; hit(ev);
    const w=ev.target.closest&&ev.target.closest('.hx-wd');
    if(w){ w.classList.add('hx-down'); hxRipple(w,ev); if(navigator.vibrate) navigator.vibrate(12); }
    if(ev.target.closest&&ev.target.closest('.hx-coinbox')) hxCoinShower(true);
  },{passive:true});
  document.addEventListener('pointermove',hit,{passive:true});
  ['pointerup','pointercancel'].forEach(n=>document.addEventListener(n,()=>{ pressed=false; clear(cur); cur=null; const w=document.querySelector('.hx-wd'); if(w) w.classList.remove('hx-down'); },{passive:true}));
  ['scroll','touchmove'].forEach(n=>addEventListener(n,()=>{ window._hxTouch=Date.now(); },{passive:true,capture:true}));
  if(window.DeviceOrientationEvent && typeof DeviceOrientationEvent.requestPermission!=='function'){
    addEventListener('deviceorientation',e=>{
      if(e.gamma==null||!document.querySelector('.hx-wrap')) return;
      const g=Math.max(-30,Math.min(30,e.gamma)), b=Math.max(-25,Math.min(25,(e.beta||45)-45));
      light(50+g/30*50,30+b/25*40);
    });
  }
  (function loop(first){ setTimeout(()=>{ hxCoinShower(false); loop(); }, first||(22000+Math.random()*12000)); })(4000);
}
function hxRipple(w,ev){
  if(!HX_CAN_ANIM) return;
  const r=w.getBoundingClientRect(), s=document.createElement('i'); s.className='hx-rip';
  s.style.left=(ev.clientX-r.left)+'px'; s.style.top=(ev.clientY-r.top)+'px'; w.appendChild(s);
  s.animate([{transform:'translate(-50%,-50%) scale(0)',opacity:.45},{transform:'translate(-50%,-50%) scale(1)',opacity:0}],{duration:520,easing:'ease-out'}).onfinish=()=>s.remove();
}
function hxInitHome(){
  if(!document.querySelector('.hx-wrap')) return;
  hxBindOnce();
  hxCountUp();
}

function buildHome(){
  const ud=S.userData||{};
  const today=new Date().toDateString();
  const todayEarn=ud.todayDate===today?(ud.todayEarned||0):0;
  return `<div class="home-top-glow">
  ${buildHomeHeader()}
  </div>
  ${hxBuildHero()}

  ${buildQuickActions()}
  ${buildRecentActivities()}
  ${buildCommunityNews()}

  <!-- LIVE PAYOUT TICKER — সাম্প্রতিক approved withdrawal (মাস্কড নাম) স্ক্রল করে দেখায় -->
  <div id="payoutTicker" style="display:none;background:#fff;border:1.5px solid #e0eaff;border-radius:12px;padding:8px 12px;margin-bottom:12px;overflow:hidden;white-space:nowrap;font-size:12px;color:#334155"></div>

  <!-- LEVEL & STREAK CARD -->
  <div class="card mb12" style="padding:14px 16px">
    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px">
      <div>
        <div style="font-size:11px;color:#64748b;font-weight:600;text-transform:uppercase;letter-spacing:.06em">${T('yourLevelLabel')}</div>
        <div style="font-family:'Syne',sans-serif;font-size:18px;font-weight:800;color:${getUserLevel(ud.usdEarned).color}">${getUserLevel(ud.usdEarned).icon} ${getUserLevel(ud.usdEarned).name}</div>
      </div>
      <div style="text-align:right">
        <div style="font-size:11px;color:#64748b;font-weight:600">${T('streakLabel')}</div>
        <div style="font-family:'Syne',sans-serif;font-size:18px;font-weight:800;color:#ea580c">${ud.loginStreak||0} ${T('daysWord')}</div>
      </div>
    </div>
    ${getUserLevel(ud.usdEarned).next?`
    <div style="font-size:11px;color:#64748b;margin-bottom:4px">${T('progressToLabel')} ${getUserLevel(ud.usdEarned).next?T('nextLevelWord'):''}</div>
    <div class="lvl-bar-wrap"><div class="lvl-bar" style="width:${Math.min(getUserLevel(ud.usdEarned).progress,100)}%"></div></div>
    <div style="font-size:10px;color:#94a3b8;text-align:right">${getUserLevel(ud.usdEarned).progress}%</div>`:`<div style="font-size:12px;color:#7c3aed;font-weight:700;text-align:center">${T('maxLevelMsg')}</div>`}
    <div style="margin-top:10px">
      ${buildStreakUI(ud)}
    </div>
  </div>

  <!-- (PWA Install Banner সরানো হয়েছে — এটা "Add to Home Screen" প্রম্পট ছিল,
       নেটিভ App-এর ভেতরে দেখানো অর্থহীন, কারণ ইউজার তো আগে থেকেই App-এর ভেতরে) -->

  <!-- PUSH NOTIFICATION BANNER -->
  ${S.pushNeedsHelp && !S.pushEnabled?`<div class="push-banner" onclick="enablePush()">
    <span style="font-size:24px">🔔</span>
    <div style="flex:1">
      <div style="font-size:13px;font-weight:700;color:#fff">${T('enableNotifTitle')}</div>
      <div style="font-size:11px;color:rgba(255,255,255,.7)">${T('enableNotifDesc')}</div>
    </div>
    <div style="font-size:12px;color:rgba(255,255,255,.8);font-weight:700">${T('enableArrow')}</div>
  </div>`:''}

  <!-- LEADERBOARD PREVIEW -->
  <div class="card mb12">
    <div class="card-hd" style="display:flex;align-items:center;justify-content:space-between">
      <span>${T('topEarnersTitle')}</span>
      <button onclick="S.page='leaderboard';render()" style="background:none;border:none;cursor:pointer;font-size:12px;color:#2563eb;font-weight:700">${T('seeAllBtn')}</button>
    </div>
    <div id="lbPreview">${buildHomeLeaderboardPreview()}</div>
  </div>

  <!-- OFFERS PREVIEW on Dashboard -->
  <div class="card mb12">
    <div class="card-hd" style="display:flex;align-items:center;justify-content:space-between">
      <span>${T('liveOffersTitle')}</span>
      <button onclick="S.page='offers';render()" style="background:none;border:none;cursor:pointer;font-size:12px;color:#2563eb;font-weight:700">${T('seeAllBtn')}</button>
    </div>
    <div id="homeOfferPreview">
      ${S.allOffers?.length ? S.allOffers.slice(0,4).map(o=>{
        const pay = getUserPayout(o.payout);
        return `<div onclick="S.page='offers';render()"
          style="display:flex;align-items:center;gap:10px;padding:10px 0;border-bottom:1px solid #f1f5f9;cursor:pointer">
          <div style="width:38px;height:38px;border-radius:10px;background:linear-gradient(135deg,#eff6ff,#f0fdf4);border:1px solid #dbeafe;display:flex;align-items:center;justify-content:center;font-size:18px;flex-shrink:0">${o.img?`<img src="${o.img}" style="width:100%;height:100%;object-fit:cover;border-radius:10px" onerror="this.parentNode.textContent='🎯'">`:'🎯'}</div>
          <div style="flex:1;min-width:0">
            <div style="font-weight:700;font-size:12px;color:#0f172a;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${escapeHtml(o.title)}</div>
          </div>
          <div style="font-family:'Syne',sans-serif;font-size:13px;font-weight:800;color:#059669;flex-shrink:0">+$${pay.toFixed(2)}</div>
        </div>`;
      }).join('') : `<div style="text-align:center;padding:16px 0;color:#94a3b8;font-size:13px">
        <div style="font-size:24px;margin-bottom:6px">🎯</div>
        <div>${T('goToOffersMsg')}</div>
      </div>`}
    </div>
    <button onclick="S.page='offers';render()" class="btn bp bau" style="width:100%;margin-top:10px;font-size:13px">${T('viewAllOffersBtn')}</button>
  </div>

  <button class="btn bh mb12" data-page="offers" style="width:100%;font-size:13px">${T('browseOffersBtn')}</button>
  ${S.noticeQueue.length>0?`<div class="nc-item mt16" id="homeNotice"><div class="nc-dot"></div><div style="flex:1"><div class="fw6 sm">📢 ${T('nt')}</div></div><button class="btn bp bau bsm">${T('vn')}</button></div>`:''}
  <div class="div mt16"></div>
  <div style="text-align:center;padding:8px 0 20px">
    <div style="font-size:10px;color:#94a3b8;text-transform:uppercase;letter-spacing:.09em;font-weight:700;margin-bottom:6px">◆ Cash Dollar</div>
    <div style="font-size:10px;color:#cbd5e1">${T('copyrightText')}</div>
  </div>`;
}

// ─── SPIN PAGE (আলাদা bottom-nav ট্যাব — আগে home-এ সরাসরি ছিল) ──────────
function buildSpinPage(){
  return `<div class="ph"><div class="pt">🎡 ${T('spinPageTitle')}</div><div class="ps">${T('spinPageSub')}</div></div>
  ${buildSpinWheelCard()}`;
}

// ─── WALLET PAGE ──────────────────────────────────────
function getMethodsForCountry(){
  const cc = (S.country||'').toUpperCase();
  if(cc==='BD') return CFG.methodsByCountry.BD;
  return CFG.methodsByCountry.default;
}

// ─── Withdraw ফর্ম: পদ্ধতি অনুযায়ী ঘর/লেখা/যাচাই + টাকা↔ডলার ───
function hxWdApply(m){
  const f=CFG.payFields[m]||{type:'text'}, k=f.type;
  const bdt=CFG.bdtMethods.includes(m);
  const amt=$('#wdAmt'); if(!amt) return;
  const acc=$('#wdAcc'), nameW=$('#wdNameWrap');
  S._wdMethod=m;
  const minBdt=Math.ceil(CFG.minUSD*CFG.bdtRate);
  const cur=bdt?'bdt':'usd';
  if(amt.dataset.cur!==cur){ amt.value=''; amt.dataset.cur=cur; }
  $('#wdAmtLbl').textContent = bdt ? T('wdAmtBdt').replace('{min}',minBdt.toLocaleString('en-US'))
                                   : T('wdAmtUsd').replace('{min}',CFG.minUSD);
  amt.step = bdt?'1':'0.01';
  amt.min = bdt?minBdt:CFG.minUSD;
  amt.placeholder = bdt?String(minBdt):(CFG.minUSD+'.00');
  amt.setAttribute('inputmode', bdt?'numeric':'decimal');
  if(acc.dataset.m!==m){ acc.value=''; acc.dataset.m=m; const nm=$('#wdName'); if(nm) nm.value=''; }
  const has = (key)=>{ const v=T(key); return v && v!==key ? v : ''; };
  if(k==='text'){
    $('#wdAccLbl').textContent=T('accountDetailsLabel'); acc.placeholder=T('accountPlaceholder'); $('#wdHint').textContent='';
  }else{
    $('#wdAccLbl').textContent=has('wdLbl_'+k);
    acc.placeholder=has('wdPh_'+k);
    $('#wdHint').textContent=has('wdHint_'+k);
  }
  acc.setAttribute('inputmode', k==='phone'?'tel':k==='email'?'email':k==='card'?'numeric':'text');
  acc.maxLength = k==='phone'?16:k==='card'?23:k==='trc20'?40:80;
  if(nameW){
    nameW.style.display = k==='card'?'block':'none';
    if(k==='card'){ $('#wdNameLbl').textContent=T('wdLbl_cardname'); $('#wdName').placeholder=T('wdPh_cardname'); }
  }
  hxWdConv();
}
function hxWdConv(){
  const conv=$('#wdConv'), amt=$('#wdAmt'); if(!conv||!amt) return;
  const m=S._wdMethod;
  if(!CFG.bdtMethods.includes(m)){ conv.innerHTML=''; return; }
  const tk=parseInt(amt.value,10)||0;
  let h=T('wdRate').replace('{r}',CFG.bdtRate);
  if(tk>0){
    const usd=Math.floor(tk*100/CFG.bdtRate+1e-6)/100;
    h+=' · <b>'+T('wdConvLine').replace('{usd}',usd.toFixed(2))+'</b>';
  }
  conv.innerHTML=h;
}
function hxWdBind(){
  const amt=$('#wdAmt'), acc=$('#wdAcc');
  if(amt) amt.oninput=hxWdConv;
  if(acc) acc.oninput=()=>{
    const f=CFG.payFields[S._wdMethod]||{};
    if(f.type==='card'){
      const d=acc.value.replace(/\D/g,'').slice(0,19);
      acc.value=d.replace(/(.{4})/g,'$1 ').trim();
    }
  };
}
function hxLuhn(num){
  let sum=0, alt=false;
  for(let i=num.length-1;i>=0;i--){
    let n=parseInt(num[i],10);
    if(alt){ n*=2; if(n>9) n-=9; }
    sum+=n; alt=!alt;
  }
  return sum%10===0;
}
// ফর্ম থেকে মান নিয়ে যাচাই করে: {ok, account, usd} অথবা {ok:false, err, focus}
function hxWdCollect(m){
  const f=CFG.payFields[m]||{type:'text'};
  const bdt=CFG.bdtMethods.includes(m);
  const raw=(($('#wdAmt')||{}).value||'').trim();
  const bad=(key,focus,extra)=>({ok:false,err:(extra||T(key)),focus});
  let usd;
  if(bdt){
    const tk=parseInt(raw,10), minTk=Math.ceil(CFG.minUSD*CFG.bdtRate);
    if(!tk||tk<=0) return bad('wdErrAmt','wdAmt');
    if(tk<minTk) return bad('','wdAmt',T('wdErrMinBdt').replace('{min}',minTk.toLocaleString('en-US')));
    usd=Math.floor(tk*100/CFG.bdtRate+1e-6)/100;
  }else{
    usd=parseFloat(raw);
    if(isNaN(usd)||usd<=0) return bad('wdErrAmt','wdAmt');
  }
  let account=((($('#wdAcc')||{}).value)||'').trim();
  const emailRe=/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  switch(f.type){
    case 'phone':{
      let d=account.replace(/\D/g,'');
      if(d.startsWith('880')) d='0'+d.slice(3);
      if(!/^01[3-9]\d{8}$/.test(d)) return bad('wdErrPhone','wdAcc');
      account=d; break;
    }
    case 'email':
      account=account.toLowerCase();
      if(!emailRe.test(account)) return bad('wdErrEmail','wdAcc');
      break;
    case 'binance':{
      if(account.includes('@')){
        account=account.toLowerCase();
        if(!emailRe.test(account)) return bad('wdErrBinance','wdAcc');
      }else{
        const d=account.replace(/\s/g,'');
        if(!/^\d{5,16}$/.test(d)) return bad('wdErrBinance','wdAcc');
        account=d;
      }
      break;
    }
    case 'trc20':
      account=account.replace(/\s/g,'');
      if(!/^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(account)) return bad('wdErrTrc20','wdAcc');
      break;
    case 'card':{
      const nm=((($('#wdName')||{}).value)||'').trim().replace(/\s+/g,' ');
      if(nm.length<3) return bad('wdErrCardName','wdName');
      const d=account.replace(/\D/g,'');
      if(d.length<13||d.length>19||!hxLuhn(d)) return bad('wdErrCardNo','wdAcc');
      account=nm.toUpperCase()+' | '+d.replace(/(.{4})/g,'$1 ').trim();
      break;
    }
    default:
      if(account.length<4) return bad('invalidAccountMsg','wdAcc');
  }
  return {ok:true, account, usd:usd.toFixed(2)};
}

function buildWallet(){
  const ud=S.userData||{};
  const methods=getMethodsForCountry();
  const isBD=(S.country||'').toUpperCase()==='BD';
  return `<div class="ph"><div class="pt">${T('wt')}</div><div class="ps">${T('mw')}</div></div>
  <div class="hx-plate">
    <div class="hx-plate-lb">${T('bal')}</div>
    <div class="hx-plate-code" style="font-size:38px;letter-spacing:0;margin-bottom:6px">${fmt$(ud.usdEarned||0)}</div>
    ${isBD?`<div class="wd-bdt">${T('wdBalBdt').replace('{b}',Math.floor((ud.usdEarned||0)*CFG.bdtRate).toLocaleString('en-US'))}</div>`:''}
    <div style="font-size:12px;color:#c4cfdc">${S.country||'Detecting…'}</div>
    <div style="margin-top:12px;display:flex;gap:8px;justify-content:center;flex-wrap:wrap">
      <div class="hx-chipx">${isBD?T('bdMethodsLabel'):T('globalMethodsLabel')}</div>
    </div>
  </div>
  <div class="card">
    <div class="card-hd">💳 ${T('withdrawMethod')}</div>
    ${isBD?`<div style="background:#fff3cd;border:1px solid #ffc107;border-radius:9px;padding:8px 12px;font-size:12px;color:#856404;margin-bottom:12px">${T('bdPaymentNote')}</div>`:`<div style="background:#e8f4fd;border:1px solid #93c5fd;border-radius:9px;padding:8px 12px;font-size:12px;color:#1e40af;margin-bottom:12px">${T('intlPaymentNote')}</div>`}
    <div class="mg">${methods.map(m=>`<button class="mb2" data-mth="${m}">
      <span class="method-logo-wrap">${CFG.methodLogo[m]||''}</span>
      <span class="method-name-txt">${CFG.methodEmoji[m]||m}</span>
    </button>`).join('')}</div>
    <label class="lbl" id="wdAmtLbl"></label>
    <input class="inp" id="wdAmt" type="number" min="${CFG.minUSD}" step="0.01" autocomplete="off">
    <div class="wd-conv" id="wdConv"></div>
    <div id="wdNameWrap" style="display:none">
      <label class="lbl" id="wdNameLbl"></label>
      <input class="inp" id="wdName" type="text" autocomplete="off" maxlength="60">
    </div>
    <label class="lbl" id="wdAccLbl"></label>
    <input class="inp" id="wdAcc" type="text" autocomplete="off">
    <div class="wd-hint" id="wdHint"></div>
    <button class="btn bo" id="wdBtn">💸 ${T('sw')}</button>
  </div>
  <div class="sl">${T('history')}</div>
  <div id="wdHist"></div>`;
}

async function loadWithdrawHistory(){
  const hist=$('#wdHist'); if(!hist||!S.user) return;
  hist.innerHTML='<div style="text-align:center;padding:20px;color:#64748b;font-size:13px">⏳ Loading history...</div>';
  try{
    // Supabase থেকে withdraw history নাও
    const {data, error} = await sb
      .from('withdrawals')
      .select('*')
      .eq('uid', S.user.uid)
      .order('created_at', {ascending: false})
      .limit(20);
    if(error) throw error;
    const items = data || [];
    if(!items.length){
      hist.innerHTML=`<div class="empty"><div class="ein">📭</div><div class="etx">${T('noHistory')}</div></div>`;
      return;
    }
    hist.innerHTML=items.map(w=>{
      const accMasked = (w.account||'').length > 6
        ? (w.account||'').slice(0,3)+'****'+(w.account||'').slice(-3)
        : (w.account||'***');
      const statusClass = w.status==='approved'?'bdg2':w.status==='rejected'?'bdr':'bdy';
      const statusText = w.status==='approved'?T('apd'):w.status==='rejected'?T('rjd'):T('pd');
      const statusIcon = w.status==='approved'?'✅':w.status==='rejected'?'❌':'⏳';
      return `<div class="arow">
        <div class="arow-l">
          <div class="fw6 sm dfc" style="gap:7px">
            ${CFG.methodLogo[w.method]||'💳'}
            <span>${escapeHtml(CFG.methodEmoji[w.method]||w.method||'Payment')}</span>
            — <span style="color:#059669;font-weight:700">${fmt$(w.amount||0)}${CFG.bdtMethods.includes(w.method)?` (৳${Math.round((parseFloat(w.amount)||0)*CFG.bdtRate).toLocaleString('en-US')})`:''}</span>
          </div>
          <div class="xs mu mt8">
            🗓 ${fmtD(w.created_at)} ·
            <span id="wdacc_${w.id}" data-full="${escapeHtml(w.account||'')}" data-masked="${escapeHtml(accMasked)}">${escapeHtml(accMasked)}</span>
            <button onclick="
              var el=document.getElementById('wdacc_${w.id}');
              el.textContent=el.textContent.includes('*')?el.dataset.full:el.dataset.masked;
            " style="background:none;border:none;cursor:pointer;font-size:11px;color:#2563eb;margin-left:4px">👁</button>
          </div>
        </div>
        <span class="bdg ${statusClass}">${statusIcon} ${statusText}</span>
      </div>`;
    }).join('');
  }catch(e){
    console.error('History load error:', e);
    hist.innerHTML=`<div class="empty"><div class="ein">⚠️</div><div class="etx">${T('historyLoadError')}</div></div>`;
  }
}

// 🆕 অ্যাপের নাম — আপনার বানানো লোগো ছবি (icons/brand-name.png / brand-logo.png);
//    ছবি না আসলে নিজে থেকে আগের CASH(সিলভার)+DOLLAR(সোনালি) লেখায় ফিরে যায়
function ezBrand(up, full){
  let n=String(T('appName')||'Cash Dollar').trim(); if(up) n=n.toUpperCase();
  const i=n.indexOf(' ');
  const a=i<0?n:n.slice(0,i), b=i<0?'':n.slice(i+1);
  const txt='<span class="ez-bt"><span class="ez-b1">'+escapeHtml(a)+'</span>'+(b?' <span class="ez-b2">'+escapeHtml(b)+'</span>':'')+'</span>';
  const src= full ? 'icons/brand-logo.png' : 'icons/brand-name.png';
  return '<span class="ez-bw">'+txt+'<img class="ez-bimg'+(full?' ez-bfull':'')+'" src="'+src+'" alt="'+escapeHtml(String(T('appName')||'Cash Dollar'))+'" onload="this.parentNode.classList.add(\'has\')" onerror="this.remove()"></span>';
}
