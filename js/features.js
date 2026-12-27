

// ── SKELETON LOADER ────────────────────────────────────
function buildSkeleton(count=3){
  return Array(count).fill(0).map(()=>`
    <div style="display:flex;align-items:center;gap:12px;padding:14px;background:#fff;border:1.5px solid #dbeafe;border-radius:14px;margin-bottom:10px">
      <div class="skel skel-avatar"></div>
      <div style="flex:1">
        <div class="skel skel-text" style="margin-bottom:8px"></div>
        <div class="skel skel-text sm"></div>
      </div>
    </div>`).join('');
}

// ── LEVEL SYSTEM ───────────────────────────────────────
function getUserLevel(totalEarned){
  const e=parseFloat(totalEarned)||0;
  if(e>=500) return {name:'Diamond',icon:'💎',color:'#7c3aed',next:null,progress:100,cls:'lv-diamond'};
  if(e>=100) return {name:'Platinum',icon:'🏆',color:'#2563eb',next:500,progress:Math.round((e-100)/4),cls:'lv-platinum'};
  if(e>=50)  return {name:'Gold',icon:'🥇',color:'#d97706',next:100,progress:Math.round((e-50)/0.5),cls:'lv-gold'};
  if(e>=10)  return {name:'Silver',icon:'🥈',color:'#64748b',next:50,progress:Math.round((e-10)/0.4),cls:'lv-silver'};
  return      {name:'Bronze',icon:'🥉',color:'#b45309',next:10,progress:Math.round(e*10),cls:'lv-bronze'};
}

// ── সার্ভার-সাইড পুরস্কার: ছোট সহায়ক ফাংশন ──────────────
// পুরস্কারের হিসাব (কত টাকা, আজ পেয়েছে কি না) এখন Supabase সার্ভারে হয়; ফোন শুধু ফলাফল দেখায়।
function ezUtcDay(){ return new Date().toISOString().slice(0,10); }          // সার্ভারের তারিখের ধরন (UTC)
function ezIsToday(v){ return !!v && (v===new Date().toDateString() || v===ezUtcDay()); }  // নতুন ও পুরোনো দুই ধরনের তারিখ চেনে
// সার্ভার থেকে নিজের আসল ব্যালেন্স পড়ে স্ক্রিনের সংখ্যা ঠিক করে (সার্ভারেই যোগ হয়েছে, তাই এটাই সত্যি মান)।
// ⚠️ আগে এখানে ফোনে আলাদা করে যোগ করা হতো — realtime আগেই আসল মান বসিয়ে দিলে তখন দুবার যোগ হয়ে
//    স্ক্রিনে দ্বিগুণ দেখাত (Spin-এ ৪ সেকেন্ড পরে যোগ হওয়ায় সবচেয়ে বেশি)। এখন শুধু সার্ভারের মান বসে।
async function ezSyncBalance(){
  try{
    if(!S.user?.uid || !S.userData) return false;
    const { data, error } = await sb.from('users')
      .select('usd_earned,today_earned,today_date').eq('id', S.user.uid).maybeSingle();
    if(error || !data) return false;
    S.userData.usdEarned   = parseFloat(data.usd_earned)  || 0;
    S.userData.todayEarned = parseFloat(data.today_earned)|| 0;
    if(data.today_date) S.userData.todayDate = data.today_date;
    try{ EZCache.invalidate(`users/${S.user.uid}`); }catch(e){}
    return true;
  }catch(e){ return false; }
}
async function ezApplyLocalReward(amt){
  amt = parseFloat(amt)||0;
  if(!S.userData || !(amt>0)) return;
  if(await ezSyncBalance()) return;          // সার্ভারের মান বসেছে — কিছু যোগ করার দরকার নেই
  // নেটওয়ার্ক না পেলে শুধু তখনই আনুমানিক যোগ (পরের realtime/রিফ্রেশে আসল মান বসবে)
  S.userData.usdEarned = (parseFloat(S.userData.usdEarned)||0) + amt;
  const t = new Date().toDateString();
  S.userData.todayEarned = (S.userData.todayDate===t ? (parseFloat(S.userData.todayEarned)||0) : 0) + amt;
  S.userData.todayDate = t;
  try{ EZCache.invalidate(`users/${S.user?.uid}`); }catch(e){}
}

// ── STREAK SYSTEM ──────────────────────────────────────
function getStreakData(ud){
  const today=new Date().toDateString();
  const lastLogin=ud.lastLoginDate||'';
  let streak=parseInt(ud.loginStreak||0);
  return {streak, today, lastLogin};
}

async function updateLoginStreak(uid, ud){
  if(ezIsToday(ud.lastLoginDate)) return; // আজ ইতিমধ্যে গোনা হয়েছে
  try{
    const { data, error } = await sb.rpc('claim_login_streak', { p_client_today: new Date().toDateString() });
    if(error || !data || !data.counted) return;
    const streak = parseInt(data.streak||0), bonus = parseFloat(data.bonus||0);
    if(S.userData){ S.userData.loginStreak = streak; S.userData.lastLoginDate = ezUtcDay(); }
    if(bonus>0){
      await ezApplyLocalReward(bonus);
      toast(`🔥 7-day streak! +$${bonus.toFixed(2)} bonus!`,'s',4000);
      sendLocalNotif('🔥 Streak Bonus!',`7-day streak! You earned +$${bonus.toFixed(2)}`);
    } else if(streak>1){
      toast(`🔥 ${streak}-day streak! Keep it up!`,'s',3000);
    }
  }catch(e){ /* পরের বার আবার চেষ্টা হবে */ }
}

// ── DAILY LOGIN BONUS ──────────────────────────────────
async function checkDailyBonus(uid, ud){
  if(ezIsToday(ud.dailyBonusDate)) return; // দ্রুত চেক: আজ ইতিমধ্যে নেওয়া হয়েছে
  try{
    // দিনে একবার + অঙ্ক — দুটোই সার্ভারে ঠিক হয় (দুই ডিভাইস থেকে একসাথে খুললেও একবারই)
    const { data, error } = await sb.rpc('claim_daily_bonus', { p_client_today: new Date().toDateString() });
    if(error) return;
    if(S.userData) S.userData.dailyBonusDate = ezUtcDay();
    const bonus = parseFloat(data||0);
    if(!(bonus>0)) return;
    await ezApplyLocalReward(bonus);
    toast(`🎁 Daily Login Bonus: +$${bonus.toFixed(2)}!`,'s',3500);
    sendLocalNotif('🎁 Daily Bonus!',`You earned $${bonus.toFixed(2)} for logging in today!`);
  }catch(e){ /* পরের বার আবার চেষ্টা হবে */ }
}

// ══════════════════════════════════════════════════════════
// 🎡 DAILY SPIN WHEEL — প্রতিদিন একবার ঘুরিয়ে র‍্যান্ডম বোনাস
// ══════════════════════════════════════════════════════════
function canSpinToday(ud){
  return !ezIsToday(ud?.lastSpinDate);
}

// ── Home পেজের ছোট কার্ড — স্পিন করা যাবে কিনা দেখায় ──
function buildSpinWheelCard(){
  const ud=S.userData||{};
  const canSpin=canSpinToday(ud);
  return `<div class="hx-plate" style="cursor:pointer" onclick="openSpinWheel()">
    <div style="font-size:34px;margin-bottom:6px">🎡</div>
    <div class="hx-plate-code" style="font-size:20px;letter-spacing:.04em;margin-bottom:4px">Daily Spin Wheel</div>
    <div style="font-size:12px;color:#c4cfdc">${canSpin ? 'Spin now for a free bonus! 🎁' : '✅ Already spun today — come back tomorrow!'}</div>
  </div>`;
}

// ── weighted random prize বাছাই — CFG.spinPrizes এর weight অনুযায়ী ──
function pickWeightedPrize(){
  const prizes = CFG.spinPrizes;
  const totalWeight = prizes.reduce((s,p)=>s+p.weight,0);
  let r = Math.random()*totalWeight;
  for(let i=0;i<prizes.length;i++){
    r -= prizes[i].weight;
    if(r<=0) return i;
  }
  return 0;
}

// ── চাকা তৈরি (CSS conic-gradient — সমান ৮ ভাগ, রঙ CFG থেকে) ──
function buildSpinWheelSVG(){
  const prizes = CFG.spinPrizes;
  const seg = 360/prizes.length;
  const gradParts = prizes.map((p,i)=>`${p.color} ${i*seg}deg ${(i+1)*seg}deg`).join(',');
  const labels = prizes.map((p,i)=>{
    const angle = i*seg + seg/2; // segment-এর মাঝ বরাবর label বসানো
    return `<div style="position:absolute;top:50%;left:50%;width:0;height:0;transform:rotate(${angle}deg)">
      <span style="position:absolute;left:-18px;top:-92px;width:36px;text-align:center;font-size:11px;font-weight:800;color:#fff;text-shadow:0 1px 3px rgba(0,0,0,.4);transform:rotate(${-angle}deg) translateY(0)">$${p.amount.toFixed(2)}</span>
    </div>`;
  }).join('');
  return `
  <div style="position:relative;width:220px;height:220px;margin:0 auto">
    <!-- পয়েন্টার -->
    <div style="position:absolute;top:-6px;left:50%;transform:translateX(-50%);z-index:3;width:0;height:0;border-left:12px solid transparent;border-right:12px solid transparent;border-top:20px solid #dc2626;filter:drop-shadow(0 2px 3px rgba(0,0,0,.3))"></div>
    <div id="spinWheelDisc" style="width:220px;height:220px;border-radius:50%;background:conic-gradient(${gradParts});border:6px solid #fff;box-shadow:0 8px 30px rgba(0,0,0,.25);position:relative;transition:transform 4s cubic-bezier(.17,.67,.12,.99)">
      ${labels}
    </div>
    <div style="position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);width:44px;height:44px;border-radius:50%;background:#fff;box-shadow:0 2px 8px rgba(0,0,0,.25);z-index:2;display:flex;align-items:center;justify-content:center;font-size:20px">🎯</div>
  </div>`;
}

let _spinning = false;
function openSpinWheel(){
  const ud=S.userData||{};
  if(!canSpinToday(ud)){ toast('✅ আজকের স্পিন হয়ে গেছে — কাল আবার আসুন!','i'); return; }
  if(document.getElementById('spinWheelOverlay')) return;
  const ov=document.createElement('div');
  ov.id='spinWheelOverlay';
  ov.style.cssText='position:fixed;inset:0;z-index:99990;background:rgba(15,23,42,.85);backdrop-filter:blur(6px);display:flex;align-items:center;justify-content:center;padding:24px';
  ov.innerHTML=`
  <div style="background:#fff;border-radius:22px;padding:26px 20px;max-width:320px;width:100%;text-align:center;box-shadow:0 24px 60px rgba(0,0,0,.35)">
    <div class="sf" style="font-size:18px;font-weight:800;color:#0f172a;margin-bottom:4px">🎡 Daily Spin Wheel</div>
    <div style="font-size:12px;color:#64748b;margin-bottom:18px">Spin once a day for a free bonus!</div>
    ${buildSpinWheelSVG()}
    <div id="spinResultMsg" style="min-height:24px;margin:14px 0 4px;font-size:14px;font-weight:800;color:#059669"></div>
    <button id="spinNowBtn" class="btn bp" style="width:100%;margin-top:8px">🎯 Spin Now</button>
    <button id="spinCloseBtn" class="btn bh" style="width:100%;margin-top:8px">Close</button>
  </div>`;
  document.body.appendChild(ov);
  document.getElementById('spinNowBtn').onclick = doSpin;
  document.getElementById('spinCloseBtn').onclick = ()=>{ ov.remove(); };
}

async function doSpin(){
  if(_spinning || !S.user?.uid) return;
  const ud=S.userData||{};
  if(!canSpinToday(ud)){ toast('✅ আজকের স্পিন হয়ে গেছে','i'); return; }
  _spinning = true;

  // কোন পুরস্কার আসবে + দিনে একবার + ব্যালেন্সে যোগ — সবই সার্ভার (claim_spin) করে।
  // ফোন শুধু সার্ভারের দেওয়া ফলাফলে চাকা ঘোরায়, তাই পুরস্কার বদলানো যায় না।
  let res = null;
  try{
    const { data, error } = await sb.rpc('claim_spin', { p_client_today: new Date().toDateString() });
    if(error) throw error;
    res = data;
  }catch(e){
    toast('⚠️ Spin এ সমস্যা হয়েছে, আবার চেষ্টা করুন','w'); _spinning=false; return;
  }
  if(!res){
    toast('✅ আজকের স্পিন হয়ে গেছে','i');
    if(S.userData) S.userData.lastSpinDate = ezUtcDay();
    _spinning = false;
    return;
  }

  const btn=document.getElementById('spinNowBtn'); if(btn) btn.disabled=true;
  const prizeIdx = Math.max(0, Math.min(CFG.spinPrizes.length-1, parseInt(res.idx)||0));
  const prize = { amount: (parseFloat(res.amount) || CFG.spinPrizes[prizeIdx].amount) };
  const seg = 360/CFG.spinPrizes.length;

  // যে সেগমেন্টে পয়েন্টার (উপরে, 0deg) গিয়ে থামবে সেটা যেন prizeIdx হয় —
  // কয়েক পাক (৫-৮ বার) ঘুরিয়ে বাস্তবসম্মত দেখানো হচ্ছে
  const targetAngle = 360*6 + (360 - (prizeIdx*seg + seg/2));
  const disc = document.getElementById('spinWheelDisc');
  if(disc) disc.style.transform = `rotate(${targetAngle}deg)`;

  setTimeout(async ()=>{
    try{
      await ezApplyLocalReward(prize.amount);   // সার্ভারে আগেই জমা হয়ে গেছে; এখানে শুধু স্ক্রিন আপডেট
      if(S.userData) S.userData.lastSpinDate = ezUtcDay();
      const msgEl=document.getElementById('spinResultMsg');
      if(msgEl) msgEl.textContent = `🎉 You won $${prize.amount.toFixed(2)}!`;
      toast(`🎉 Spin Wheel: +$${prize.amount.toFixed(2)}!`,'s',4000);
      trackEvent('spin_wheel_used', { amount: prize.amount });
      const closeBtn=document.getElementById('spinCloseBtn');
      if(closeBtn) closeBtn.textContent='🎉 Awesome!';
      render(); // home page balance/card আপডেট করতে
    }catch(e){
      toast('⚠️ Spin এ সমস্যা হয়েছে, আবার চেষ্টা করুন','w');
    }
    _spinning = false;
  }, 4200); // চাকার animation (4s) শেষ হওয়ার একটু পরে ফলাফল দেখানো হচ্ছে
}

// ── LEADERBOARD ────────────────────────────────────────
async function loadLeaderboard(){
  try{
    const cacheKey='leaderboard';
    const lbCached=EZCache._store[cacheKey];
    if(lbCached && (Date.now()-lbCached.ts)<10*60*1000){
      S.leaderboard=lbCached.value;
      return;
    }
    // Supabase — শুধু snake_case columns select করো
    const {data, error} = await sb.rpc('get_leaderboard');
    if(error){ console.log('Leaderboard skipped:', error.message); S.leaderboard=[]; return; }
    S.leaderboard = (data||[])
      .map(u=>({
        uid: u.is_me ? (S.user?.uid||'') : '',
        name: u.name||'',
        email: '',
        usdEarned: parseFloat(u.usd_earned||0),
        activeReferrals: parseInt(u.active_referrals||0),
        banned: false,
        isAdmin: false,
      }))
      .filter(u => u.usdEarned > 0 && !u.banned && !u.isAdmin)
      .sort((a,b) => b.usdEarned - a.usdEarned) // JS এ sort
      .slice(0,10);
    EZCache.set(cacheKey, S.leaderboard);
  }catch(e){
    console.error('Leaderboard error:', e);
    S.leaderboard=[];
  }
}

// ══════════════════════════════════════════════════════════
// TRUST STATS — Total Paid Out + Live Payout Ticker
// ══════════════════════════════════════════════════════════
// কেন দরকার: earning app-এ নতুন ইউজার প্রথমেই সন্দেহ করে "এটা কি আসল
// টাকা দেয়?" — approved withdrawal-এর real সংখ্যা দেখালে বিশ্বাস বাড়ে।
// শুধু status='approved' withdrawal গণনা হয়, pending/rejected বাদ।
async function loadTrustStats(){
  try{
    const cacheKey='trustStats';
    const cached=EZCache._store[cacheKey];
    if(cached && (Date.now()-cached.ts)<15*60*1000){
      return cached.value;
    }
    // ── Total: stats.total_paid_out থেকে (exact, সব সময়ের হিসাব — admin
    //    approve করার সাথে সাথে বাড়ে, দেখুন js/admin.js) ──
    const { data: statRow } = await sb.from('stats').select('total_paid_out').eq('id','stats').maybeSingle();
    const total = parseFloat(statRow?.total_paid_out||0);

    // ── Ticker: শুধু সাম্প্রতিক ১০টা approved withdrawal (মাস্কড নাম) ──
    const { data: spData, error } = await sb.rpc('get_social_proof');
    if(error){ console.log('Trust stats ticker skipped:', error.message); return { total, recent:[] }; }
    const recent = ((spData && spData.withdrawals) || []).map(r=>({
      name: maskName(r.user_name||'User'),
      amount: parseFloat(r.amount)||0,
      method: r.method||'',
    }));
    const result = { total, recent };
    EZCache.set(cacheKey, result);
    return result;
  }catch(e){
    console.error('Trust stats error:', e);
    return null;
  }
}

function maskName(name){
  if(!name||name.length<2) return 'User';
  if(name.length<=4) return name[0]+'***';
  return name.slice(0,2) + '*'.repeat(Math.min(name.length-2,4));
}

// ── HOME পেজের "Top Earners" প্রিভিউ (টপ ৩) — একটা জায়গায় বানানো ──
// ⚠️ ফিক্স: আগে এই একই লজিকের দুইটা প্রায়-হুবহু কপি ছিল — একটা
// pages-core.js এর buildHome() এ (প্রথমবার পেজ আঁকার সময়, T() দিয়ে
// অনুবাদ করা), আরেকটা app-events.js এ (loadLeaderboard() ডেটা আসার
// পর #lbPreview রি-রেন্ডার করত, কিন্তু hardcoded English "YOU"/"earned"
// ব্যবহার করত — অনুবাদ ছাড়া, আর নামও escapeHtml() ছাড়া সরাসরি বসানো
// হতো)। ফলাফল: বাংলা/অন্য ভাষায় থাকা ইউজার প্রথমে সঠিক ভাষায় প্রিভিউ
// দেখত, তারপর কয়েক মুহূর্ত পরেই সেটা ইংরেজি ভার্সন দিয়ে বদলে যেত —
// আর দুই জায়গাতেই ইউজারের নাম escape ছাড়া innerHTML এ যেত (Stored XSS)।
// এখন থেকে দুই জায়গাই এই একটা ফাংশন কল করে — সবসময় সঠিক ভাষা, আর নাম
// সবসময় escapeHtml() দিয়ে নিরাপদ।
function buildHomeLeaderboardPreview(){
  const top3 = S.leaderboard.slice(0,3);
  if(!top3.length) return `<div style="text-align:center;padding:20px 0;color:#94a3b8;font-size:13px">${T('noEarnersYet')}</div>`;
  const ri=['🥇','🥈','🥉'];
  const rc=['#f59e0b','#94a3b8','#b45309'];
  return top3.map((u,i)=>{
    const isMe = u.uid===S.user?.uid;
    const rawName = u.name||u.email?.split('@')[0]||'User';
    const dn = escapeHtml(isMe ? rawName : maskName(rawName));
    const initial = dn ? dn[0].toUpperCase() : 'U';
    return '<div class="lb-row'+(i===0?' top1':i===1?' top2':i===2?' top3':'')+'" style="display:flex;align-items:center;gap:12px;padding:12px 14px;border-radius:13px;margin-bottom:8px;border:1.5px solid '+(rc[i]||'#dbeafe')+'40">'
      +'<div style="font-size:20px;width:28px;text-align:center">'+ri[i]+'</div>'
      +'<div style="width:38px;height:38px;border-radius:50%;background:linear-gradient(135deg,#2563eb,#059669);display:flex;align-items:center;justify-content:center;color:#fff;font-weight:700;font-size:15px;flex-shrink:0">'+initial+'</div>'
      +'<div style="flex:1;min-width:0">'
        +'<div style="font-weight:700;font-size:13px">'+dn+(isMe?' <span style="background:#dbeafe;color:#2563eb;font-size:9px;padding:1px 5px;border-radius:6px">'+T('youBadge')+'</span>':'')+'</div>'
        +'<div style="font-size:11px;color:#059669;font-weight:700">'+fmt$(u.usdEarned||0)+' '+T('earnedWord')+' · 👥 '+(u.activeReferrals||0)+'</div>'
      +'</div>'
      +'<div style="font-size:18px">'+getUserLevel(u.usdEarned).icon+'</div>'
    +'</div>';
  }).join('');
}

function buildLeaderboardSection(){
  if(!S.leaderboard.length) return `<div class="empty"><div class="ein">🏆</div><div class="etx">No earners yet — be the first!</div></div>`;
  const rankIcons=['🥇','🥈','🥉'];
  const rankColors=['#f59e0b','#94a3b8','#b45309'];
  const rankBg=['rgba(245,158,11,.12)','rgba(148,163,184,.1)','rgba(180,83,9,.1)'];
  return S.leaderboard.map((u,i)=>{
    const isMe = u.uid===S.user?.uid;
    const displayName = isMe ? (u.name||'You') : maskName(u.name||u.email?.split('@')[0]||'User');
    const initial = displayName[0].toUpperCase();
    const level = getUserLevel(u.usdEarned);
    return `
    <div class="lb-row${i===0?' top1':i===1?' top2':i===2?' top3':''}" style="${i<3?'background:'+rankBg[i]+';border:1.5px solid '+rankColors[i]+'40':''}">
      <div class="lb-rank" style="${i<3?'color:'+rankColors[i]+';font-size:22px':''}">${rankIcons[i]||`<span style="font-size:13px;color:#64748b">#${i+1}</span>`}</div>
      <div class="lb-av" style="${i===0?'background:linear-gradient(135deg,#f59e0b,#d97706);color:#fff;font-size:18px':i===1?'background:linear-gradient(135deg,#94a3b8,#64748b);color:#fff':i===2?'background:linear-gradient(135deg,#b45309,#92400e);color:#fff':''}">${escapeHtml(initial)}</div>
      <div class="lb-inf">
        <div class="lb-nm">
          ${escapeHtml(displayName)}
          ${isMe?'<span style="background:#dbeafe;color:#2563eb;font-size:9px;padding:2px 6px;border-radius:8px;margin-left:4px">YOU</span>':''}
        </div>
        <div class="lb-am">
          <span style="color:#059669;font-weight:700">${fmt$(u.usdEarned||0)}</span> earned
          ${u.activeReferrals>0?`· 👥 ${u.activeReferrals} refs`:''}
        </div>
      </div>
      <div style="text-align:center">
        <div style="font-size:20px">${level.icon}</div>
        <div style="font-size:9px;color:#64748b">${level.name}</div>
      </div>
    </div>`}).join('');
}

// ── LEADERBOARD PAGE ───────────────────────────────────
function buildLeaderboardPage(){
  const myRank = S.leaderboard.findIndex(u=>u.uid===S.user?.uid);
  return `<div class="ph">
    <button class="btn bh bau bsm mb12" onclick="S.page='home';render()">← ${T('back')}</button>
    <div class="pt">${T('lbPageTitle')}</div>
    <div class="ps">${T('lbPageSub')}</div>
  </div>

  ${myRank>=0?`
  <div style="background:linear-gradient(180deg,#0f2f4f,#081a31);border:1.5px solid rgba(180,200,215,.6);box-shadow:0 0 0 2px rgba(18,30,45,.85),0 8px 18px rgba(5,15,30,.3);border-radius:14px;padding:14px 16px;margin-bottom:14px;display:flex;align-items:center;justify-content:space-between">
    <div>
      <div style="font-size:11px;color:rgba(255,255,255,.7);font-weight:600">${T('lbYourRank')}</div>
      <div style="font-size:28px;font-weight:800;color:#fbbf24">#${myRank+1}</div>
    </div>
    <div style="text-align:right">
      <div style="font-size:11px;color:rgba(255,255,255,.7)">${T('lbYourEarningsSmall')}</div>
      <div style="font-size:20px;font-weight:700;color:#fff">${fmt$(S.leaderboard[myRank]?.usdEarned||0)}</div>
    </div>
  </div>`:''}

  <div class="card mb12">
    <div class="card-hd" style="display:flex;justify-content:space-between;align-items:center">
      <span>${T('lbTop10')}</span>
      <span style="font-size:11px;color:#94a3b8;font-weight:400">${T('lbPrivacyMasked')}</span>
    </div>
    <div id="lbContent">${buildLeaderboardSection()}</div>
  </div>

  <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:12px 16px;font-size:12px;color:#64748b;text-align:center;margin-bottom:14px">
    ${T('lbPrivacyNote')}
  </div>`;
}

// ── STREAK UI ──────────────────────────────────────────
function buildStreakUI(ud){
  const {streak}=getStreakData(ud);
  const days=Math.min(streak,7);
  return `<div class="streak-wrap">
    ${Array(7).fill(0).map((_,i)=>`
      <div class="streak-day${i<days?' done':i===days?' today':''}">
        ${i<days?'✓':i+1}
      </div>`).join('')}
  </div>
  <div style="text-align:center;font-size:12px;color:#64748b">
    ${streak>=7?'🔥 Max streak! Bonus earned!':streak>0?`🔥 ${streak} day streak — ${7-streak} more for bonus!`:'Start your streak today!'}
  </div>`;
}

// ── UPDATE HOME PAGE with new features ─────────────────
// Dark mode toggle in navbar — handled via buildNav update


// ════════════════════════════════════════════════════════
//  COUNTRY-WISE TASKS + MONTHLY AWARD SYSTEM
// ════════════════════════════════════════════════════════

// ── COUNTRY-WISE TASK FILTER ─────────────────────────
// task.country = 'ALL' → সবাই দেখবে
// task.country = 'BD'  → শুধু BD user দেখবে
// task.country = 'BD,IN,PK' → এই দেশগুলো দেখবে
function taskVisibleForUser(task){
  const tc = (task.country||'ALL').toUpperCase().trim();
  if(tc === 'ALL' || tc === '') return true;
  const userCC = (S.country||'').toUpperCase();
  if(!userCC) return true; // country detect না হলে দেখাবে
  const allowed = tc.split(',').map(x=>x.trim());
  return allowed.includes(userCC);
}

// ── MONTHLY AWARD SYSTEM ─────────────────────────────

// Current month string: "2025-01"
function currentMonth(){
  const d = new Date();
  return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');
}

// Get month display name: "January 2025"
function monthDisplayName(m){
  if(!m) m = currentMonth();
  const [y,mo] = m.split('-');
  const names=['January','February','March','April','May','June',
    'July','August','September','October','November','December'];
  return (names[parseInt(mo)-1]||mo)+' '+y;
}

// Award amounts for rank 1, 2, 3
const AWARD_BONUS = {1: 2.00, 2: 1.00, 3: 0.50};

// ── Calculate top 3 earners for a month ──
// Uses monthly_earnings JSONB field in users table — {"2026-07": 12.50, ...}
async function calcMonthlyTop3(month){
  month = month || currentMonth();
  try{
    const snap = await fDB.ref('users').once('value');
    const data = snap.val()||{};

    const earners = Object.values(data)
      .filter(u => !u.banned)
      .map(u => {
        const me = u.monthly_earnings || u.monthlyEarnings || {};
        return {
          uid: u.uid||u.id,
          name: u.name||u.email?.split('@')[0]||'User',
          email: u.email||'',
          earned: parseFloat(me[month]||0),
        };
      })
      .filter(u => u.earned >= 10) // min $10
      .sort((a,b) => b.earned - a.earned)
      .slice(0,3);

    return earners;
  }catch(e){
    /* calcMonthlyTop3 error — silent */
    return [];
  }
}

// ── Save monthly awards to DB (admin triggers this) ──
async function generateMonthlyAwards(month){
  month = month || currentMonth();
  const top3 = await calcMonthlyTop3(month);
  if(!top3.length){
    toast('No eligible users (min $10 earned)','w');
    return;
  }
  for(let i=0; i<top3.length; i++){
    const u = top3[i];
    const rank = i+1;
    const awardId = `award_${month}_rank${rank}`;
    // Check if already exists
    const existing = await fDB.ref(`monthlyAwards/${awardId}`).once('value');
    if(existing.exists()) continue; // already generated
    await fDB.ref(`monthlyAwards/${awardId}`).set({
      id: awardId,
      month, uid: u.uid,
      user_name: u.name,
      user_email: u.email,
      rank, earned: u.earned,
      bonus: AWARD_BONUS[rank]||0,
      status: 'pending',
      created_at: Date.now(),
    });
  }
  toast(`✅ ${top3.length} award(s) generated for ${monthDisplayName(month)}`,'s');
  EZCache.invalidate('monthlyAwards');
  loadAdminAwards(document.getElementById('adminContent'));
}

// ── Admin approve award ──
async function approveAward(awardId){
  const snap = await fDB.ref(`monthlyAwards/${awardId}`).once('value');
  const award = snap.val();
  if(!award || award.status !== 'pending'){
    toast('Award not found or already processed','w'); return;
  }
  // Give bonus to user
  await atomicIncrement(award.uid,'usdEarned',award.bonus);
  // Mark approved
  await fDB.ref(`monthlyAwards/${awardId}`).update({
    status:'approved', approvedAt: Date.now()
  });
  // Notify user (add to notices)
  const noticeId = 'notice_award_'+awardId;
  await fDB.ref(`notices/${noticeId}`).set({
    id: noticeId,
    text: `🏆 Congratulations! You won Rank #${award.rank} in ${monthDisplayName(award.month)}! +$${award.bonus.toFixed(2)} has been added to your account.`,
    created_at: Date.now(),
    posted_by: S.user?.uid||'admin',
    target_uid: award.uid,
  });
  toast(`✅ Award approved! $${award.bonus} sent to ${award.userName}`,'s');
  EZCache.invalidate('monthlyAwards');
  loadAdminAwards(document.getElementById('adminContent'));
}

// ── Admin reject award ──
async function rejectAward(awardId){
  await fDB.ref(`monthlyAwards/${awardId}`).update({status:'rejected'});
  toast('Award rejected','s');
  EZCache.invalidate('monthlyAwards');
  loadAdminAwards(document.getElementById('adminContent'));
}

// ── Load awards for admin ──
async function loadAdminAwards(c){
  if(!c) return;
  c.innerHTML = '<div class="empty"><div class="ein">⏳</div></div>';
  const month = currentMonth();

  // Load all awards
  const snap = await fDB.ref('monthlyAwards').once('value');
  const data = snap.val()||{};
  const awards = Object.values(data).sort((a,b)=>b.createdAt-a.createdAt);

  // Load current month top 3 preview
  const top3 = await calcMonthlyTop3(month);

  const rankMedal = ['🥇','🥈','🥉'];

  c.innerHTML = `
    <div class="card mb12">
      <div class="card-hd">📊 ${monthDisplayName(month)} — Current Top 3</div>
      <div style="font-size:12px;color:#64748b;margin-bottom:10px">Min $10 earned this month to qualify</div>
      ${top3.length ? top3.map((u,i)=>`
        <div style="display:flex;align-items:center;gap:10px;padding:10px;background:#f8fafc;border-radius:10px;margin-bottom:6px">
          <div style="font-size:20px">${rankMedal[i]}</div>
          <div style="flex:1">
            <div style="font-weight:700;font-size:13px">${escapeHtml(u.name)}</div>
            <div style="font-size:11px;color:#64748b">${escapeHtml(u.email)} · Earned: $${u.earned.toFixed(2)}</div>
          </div>
          <div style="font-size:12px;font-weight:700;color:#059669">+$${(AWARD_BONUS[i+1]||0).toFixed(2)}</div>
        </div>`).join('')
      : '<div style="text-align:center;padding:20px;color:#94a3b8">No users with $10+ earned this month</div>'}
      <button class="btn bp mt12" style="width:100%" onclick="generateMonthlyAwards('${month}')">
        🏆 Generate ${monthDisplayName(month)} Awards
      </button>
    </div>

    <div class="card mb12">
      <div class="card-hd">📋 All Awards</div>
      ${awards.length ? awards.map(a=>`
        <div class="award-card rank${a.rank} mb8">
          <div class="award-badge">${rankMedal[a.rank-1]||'🏆'}</div>
          <div style="font-weight:700;font-size:14px">${escapeHtml(a.user_name||a.userName)}</div>
          <div style="font-size:12px;color:#64748b;margin:2px 0">${escapeHtml(a.user_email||a.userEmail)}</div>
          <div style="font-size:12px;margin:4px 0">
            📅 ${monthDisplayName(a.month)} · 
            Rank #${a.rank} · 
            Earned: <b>$${parseFloat(a.earned).toFixed(2)}</b> · 
            Bonus: <b style="color:#059669">+$${parseFloat(a.bonus).toFixed(2)}</b>
          </div>
          <div style="display:flex;align-items:center;justify-content:space-between;margin-top:8px">
            <span class="award-status-${a.status}">${
              a.status==='approved'?'✅ Approved':
              a.status==='rejected'?'❌ Rejected':
              '⏳ Pending'
            }</span>
            ${a.status==='pending'?`
              <div style="display:flex;gap:6px">
                <button class="btn bp bsm" onclick="approveAward(${jsArg(a.id)})">✅ Approve</button>
                <button class="btn bsm" style="background:#fee2e2;color:#dc2626;border:1.5px solid #fca5a5" onclick="rejectAward(${jsArg(a.id)})">❌ Reject</button>
              </div>`:''}
          </div>
        </div>`).join('')
      : '<div style="text-align:center;padding:20px;color:#94a3b8">No awards yet</div>'}
    </div>`;
}

// ── Track monthly earnings ──
// Call this whenever user earns money
async function trackMonthlyEarning(uid, amount){
  // এখন database নিজেই (trigger দিয়ে) প্রতিটি আয় মাসিক হিসাবে যোগ করে।
  // অ্যাপ থেকে monthly_earnings লেখা বন্ধ — তাই এখানে আর কিছু করার নেই।
  return;
}

// ── User Awards page ──
async function loadUserAwards(uid){
  const el = document.getElementById('userAwardsList');
  if(!el) return;
  el.innerHTML = '<div style="text-align:center;padding:20px">⏳ Loading…</div>';
  const snap = await fDB.ref('monthlyAwards').once('value');
  const data = snap.val()||{};
  const myAwards = Object.values(data)
    .filter(a => a.uid===uid)
    .sort((a,b)=>b.createdAt-a.createdAt);
  const rankMedal = ['🥇','🥈','🥉'];
  if(!myAwards.length){
    el.innerHTML = '<div style="text-align:center;padding:20px;color:#94a3b8">No awards yet. Earn $10+ in a month to qualify!</div>';
    return;
  }
  el.innerHTML = myAwards.map(a=>`
    <div class="award-card rank${a.rank}">
      <div class="award-badge">${rankMedal[a.rank-1]||'🏆'}</div>
      <div style="font-weight:700;font-size:15px">${rankMedal[a.rank-1]} Rank #${a.rank}</div>
      <div style="font-size:12px;color:#64748b;margin:4px 0">${monthDisplayName(a.month)}</div>
      <div style="font-size:13px">Earned: <b>$${parseFloat(a.earned).toFixed(2)}</b></div>
      <div style="font-size:13px;color:#059669;font-weight:700">Bonus: +$${parseFloat(a.bonus).toFixed(2)}</div>
      <div class="award-status-${a.status}" style="margin-top:6px">${
        a.status==='approved'?'✅ Paid':
        a.status==='rejected'?'❌ Rejected':
        '⏳ Pending approval'
      }</div>
    </div>`).join('');
}

// EARNOVA v3 — Production Build


// ════════════════════════════════════════════════════════
// 🧠 DAILY QUIZ — প্রতিদিন ১০টা অঙ্কের প্রশ্ন; প্রতিটা উত্তর জমা দেওয়ার আগে
// rewarded ad পুরো দেখতে হয়; উত্তর সঠিক হলে CFG.quizReward পায়, ভুল হলে কিছু না।
// ▸ প্রশ্ন ইউজার+তারিখ দিয়ে seed করা — একই দিনে একই ইউজার সবসময় একই প্রশ্ন পায়
// ▸ অগ্রগতি Supabase users.quiz_progress-এ (quiz_update.sql চালাতে হবে), তাই অ্যাপের ডেটা
//   মুছে বা অন্য ফোনে লগইন করেও একই প্রশ্নে দ্বিতীয়বার রিওয়ার্ড পাওয়া যায় না
// ▸ প্রতিটা প্রশ্নে একবারই চেষ্টা (ভুল হলে আর retry নেই)
// ════════════════════════════════════════════════════════
const QUIZ_COUNT = 10;

function _quizDay(){
  const d = new Date();
  return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
}
function _quizRng(seed){
  let h = 1779033703 ^ seed.length;
  for(let i=0;i<seed.length;i++){ h = Math.imul(h ^ seed.charCodeAt(i), 3432918353); h = (h<<13)|(h>>>19); }
  let a = (h ^ (h>>>16)) >>> 0;
  return function(){ // mulberry32
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t>>>15), t | 1);
    t ^= t + Math.imul(t ^ (t>>>7), t | 61);
    return ((t ^ (t>>>14)) >>> 0) / 4294967296;
  };
}
function quizGenerate(uid, day){
  const r = _quizRng(String(uid)+'|'+day);
  const ri = (a,b)=> a + Math.floor(r()*(b-a+1));
  const qs = [];
  for(let i=0;i<QUIZ_COUNT;i++){
    let t, ans;
    if(i<3){ const a=ri(2,30), b=ri(2,30); t=a+' + '+b; ans=a+b; }
    else if(i<5){ const a=ri(20,90), b=ri(2,a-1); t=a+' − '+b; ans=a-b; }
    else if(i<8){ const a=ri(2,12), b=ri(2,30); t=a+' × '+b; ans=a*b; }
    else if(i===8){ const b=ri(2,12), q=ri(2,20); t=(b*q)+' ÷ '+b; ans=q; }
    else { const a=ri(2,9), b=ri(2,9), c=ri(2,30); t=a+' × '+b+' + '+c; ans=a*b+c; }
    qs.push({t, a:ans});
  }
  return qs;
}

async function quizInit(){
  const day = _quizDay();
  if(S.quiz && S.quiz.day===day) return; // লোড হয়েছে বা হচ্ছে
  const uid = S.user?.uid;
  if(!uid) return;
  S.quiz = { day, qs: quizGenerate(uid, day), prog:{}, loaded:false, busy:false, err:'' };
  try{
    const { data, error } = await sb.from('users').select('quiz_progress').eq('id', uid).maybeSingle();
    if(error) throw error;
    const all = (data && data.quiz_progress) || {};
    const prog = {};
    for(let i=0;i<QUIZ_COUNT;i++){ const v = all[day+'_'+i]; if(v===0||v===1) prog[i]=v; }
    S.quiz.prog = prog;
  }catch(e){
    S.quiz.err = 'setup';
  }
  S.quiz.loaded = true;
  if(S.page==='quiz') render();
}
function quizNextIdx(){
  const q = S.quiz; if(!q) return -1;
  for(let i=0;i<QUIZ_COUNT;i++){ if(q.prog[i]===undefined) return i; }
  return -1;
}
function quizStats(){
  const q = S.quiz || {prog:{}};
  let answered=0, correct=0;
  for(let i=0;i<QUIZ_COUNT;i++){ if(q.prog[i]!==undefined){ answered++; if(q.prog[i]===1) correct++; } }
  return { answered, correct, earned: correct*CFG.quizReward };
}

function quizSubmit(){
  const q = S.quiz; if(!q || !q.loaded || q.busy || q.err) return;
  const idx = quizNextIdx(); if(idx<0) return;
  const inp = document.getElementById('qzIn');
  const raw = inp ? String(inp.value||'').trim() : '';
  if(raw==='' || !isFinite(Number(raw))){ toast(T('qzEnter'),'w'); return; }
  const val = Number(raw);
  q.busy = true; S.adActive = true;
  const btn = document.getElementById('qzBtn'); if(btn) btn.disabled = true;
  showRewardedAd(
    ()=>{ S.adActive = false; quizFinish(idx, val); },
    ()=>{ S.adActive = false; q.busy = false; const b=document.getElementById('qzBtn'); if(b) b.disabled=false; toast(T('qzAdFail'),'w'); }
  );
}
async function quizFinish(idx, val){
  const q = S.quiz; if(!q) return;
  const uid = S.user?.uid;
  const ok = (val === q.qs[idx].a) ? 1 : 0;
  try{
    // প্রতিটা প্রশ্ন একবারই claim হয়, আর সঠিক হলে পুরস্কারের অঙ্ক সার্ভার নিজে দেয়
    const { data: r, error } = await sb.rpc('claim_quiz_reward', { p_day: q.day, p_idx: idx, p_ok: ok });
    if(error){ q.err='setup'; q.busy=false; render(); return; }
    if(!r || !r.claimed){ // অন্য ডিভাইস থেকে আগেই জমা হয়েছে — নতুন করে লোড
      S.quiz = null; q.busy=false; quizInit(); toast(T('qzAlready'),'i'); return;
    }
    q.prog[idx] = ok;
    if(ok){
      const rw = parseFloat(r.reward||0);
      await ezApplyLocalReward(rw);
      toast('✅ '+T('qzRight')+' +'+fmt$(rw),'s',3200);
    } else {
      toast('❌ '+T('qzWrong'),'e',3200);
    }
    try{ trackEvent('quiz_answer', { idx, ok }); }catch(e){}
  }catch(e){
    toast(T('qzLoadFail'),'e');
  }
  q.busy = false;
  render();
}

function buildQuizPage(){
  const q = S.quiz;
  if(!q || !q.loaded){
    return `<div class="hx-qz"><div class="hx-qzhead"><div class="hx-qzt">${T('qzTitle')}</div></div><div style="text-align:center;padding:40px 0"><div class="sp" style="margin:0 auto"></div></div></div>`;
  }
  const st = quizStats();
  const nxt = quizNextIdx();
  const reward = fmt$(CFG.quizReward);
  const dots = Array.from({length:QUIZ_COUNT},(_,i)=>{
    const v = q.prog[i];
    const cls = v===1 ? 'ok' : v===0 ? 'no' : (i===nxt ? 'cur' : '');
    return `<span class="hx-qzd ${cls}">${i+1}</span>`;
  }).join('');
  let body = '';
  if(q.err){
    body = `<div class="hx-qzcard"><div class="hx-qzmsg">${T('qzSetup')}</div></div>`;
  } else if(nxt>=0){
    body = `<div class="hx-qzcard">
      <div class="hx-qzq">${T('qzQ')} ${nxt+1} / ${QUIZ_COUNT}</div>
      <div class="hx-qzx">${q.qs[nxt].t} = ?</div>
      <input id="qzIn" class="hx-qzin" type="number" inputmode="numeric" pattern="[0-9]*" placeholder="${T('qzYourAns')}" autocomplete="off" onkeydown="if(event.key==='Enter')quizSubmit()">
      <button id="qzBtn" class="hx-qzbtn" onclick="quizSubmit()" ${q.busy?'disabled':''}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>${T('qzSubmit')}</button>
      <div class="hx-qznote">${T('qzNote')}</div>
    </div>`;
  } else {
    body = `<div class="hx-qzcard hx-qzdone">
      <div class="hx-qzx" style="font-size:20px">${T('qzDone')}</div>
      <div class="hx-qznote" style="margin-top:6px">${T('qzDoneSub')}</div>
    </div>`;
  }
  const hist = Array.from({length:QUIZ_COUNT},(_,i)=>i).filter(i=>q.prog[i]!==undefined).reverse().map(i=>{
    const good = q.prog[i]===1;
    return `<div class="hx-qzrow ${good?'ok':'no'}">
      <span class="hx-qzri">${good?'✓':'✗'}</span>
      <span class="hx-qzre">${q.qs[i].t} = <b>${q.qs[i].a}</b></span>
      <span class="hx-qzra">${good?'+'+reward:T('qzWrong')}</span>
    </div>`;
  }).join('');
  return `<div class="hx-qz">
    <div class="hx-qzhead">
      <div class="hx-qzt">${T('qzTitle')}</div>
      <div class="hx-qzs">${T('qzSub').replace('{r}',reward)}</div>
      <div class="hx-qzstats">
        <div class="hx-stat"><small>${T('qzAnswered')}</small><b>${st.answered}/${QUIZ_COUNT}</b></div>
        <div class="hx-stat b"><small>${T('qzCorrect')}</small><b>${st.correct}</b></div>
        <div class="hx-stat g"><small>${T('qzEarned')}</small><b>${fmt$(st.earned)}</b></div>
      </div>
    </div>
    <div class="hx-qzdots">${dots}</div>
    ${body}
    ${hist?`<div class="hx-qzhist">${hist}</div>`:''}
  </div>`;
}

// Home পেজের ছোট কার্ড
function buildQuizHomeCard(){
  return `<button class="hx-qzhome" data-page="quiz">
    <span class="hx-qzhi"><img class="hx-qzimg" src="icons/home-quiz.png" alt="" onload="this.parentNode.classList.add('hasimg')" onerror="this.remove()"><b class="hx-qzemo">🧠</b></span>
    <span class="hx-qzht"><b>${T('qzTitle')}</b><small>${T('qzHomeSub').replace('{r}',fmt$(CFG.quizReward))}</small></span>
    <span class="hx-qzhg">›</span>
  </button>`;
}


// ═══════════════════════════════════════════════════════════════════════
// 🌐 IN-APP OFFERWALL (iframe) + 🚀 BOOST SITE CARD   (update 16)
// ───────────────────────────────────────────────────────────────────────
// • config.js-এ দুটো সেটিং লাগে (নিচে দেখুন) — না থাকলেও অ্যাপ ভাঙবে না:
//     CFG.boostSiteLink : 'https://…'   → খালি হলে Boost কার্ড লুকানো থাকে
//     CFG.wallIframeLinks : {w20:'https://…'} → যে wall-এর iframe লিংক বসাবেন সেটা অ্যাপের ভেতরে
//                          দেখাবে; খালি থাকলে আগের মতো ব্রাউজারে (wallLinks)
// • কার্ডের ছবি নিজে বানাতে চাইলে: icons/boost-card.png (1200×300 PNG) — থাকলে সেটাই
//   কার্ডে বসবে, না থাকলে সুন্দর ডিফল্ট কার্ড দেখাবে।
// • এই অংশ আগের কোনো ফাংশন মুছে না — শুধু wrap/override করে।
// ═══════════════════════════════════════════════════════════════════════
const BX_STR = {
  en:{title:'Boost Followers & Likes', shortTitle:'Boost', sub:'Grow your social accounts — visit BoostBD', go:'Open',
      open:'Open in browser ↗', loading:'Loading offers…',
      hint:'Offers not showing? Tap “Open in browser” above.',
      note:'Complete offers below — your reward is credited automatically.'},
  bn:{title:'ফলোয়ার ও লাইক বুস্ট করুন', shortTitle:'বুস্ট', sub:'আপনার সোশ্যাল অ্যাকাউন্ট বাড়ান — BoostBD', go:'খুলুন',
      open:'ব্রাউজারে খুলুন ↗', loading:'অফার লোড হচ্ছে…',
      hint:'অফার না দেখালে উপরের “ব্রাউজারে খুলুন” চাপুন।',
      note:'নিচের অফারগুলো সম্পন্ন করুন — রিওয়ার্ড নিজে থেকেই জমা হবে।'},
};
function bxT(k){ const l = BX_STR[S.lang] || BX_STR.en; return l[k] || BX_STR.en[k] || k; }

(function injectBoostCss(){
  if(document.getElementById('bxCss')) return;
  const st = document.createElement('style'); st.id = 'bxCss';
  st.textContent = `
.bx-card{position:relative;width:100%;display:flex;align-items:center;gap:12px;padding:12px 14px;margin:0 0 12px;border-radius:16px;cursor:pointer;text-align:left;border:none;overflow:hidden;
  background:radial-gradient(ellipse at 88% 0%,rgba(139,92,246,.35),transparent 56%),linear-gradient(180deg,#1b1450 0%,#0b0a2e 100%);
  box-shadow:0 0 0 1.5px rgba(167,139,250,.55),0 6px 16px rgba(5,5,30,.3),inset 0 1px 0 rgba(255,255,255,.1);-webkit-tap-highlight-color:transparent}
.bx-card:active{transform:scale(.99)}
.bx-in{display:flex;align-items:center;gap:12px;width:100%}
.bx-ic{font-size:22px;width:40px;height:40px;border-radius:12px;display:flex;align-items:center;justify-content:center;flex-shrink:0;background:linear-gradient(135deg,#8b5cf6,#22d3ee);box-shadow:inset 0 1px 0 rgba(255,255,255,.5)}
.bx-tx{flex:1;display:flex;flex-direction:column;gap:2px;min-width:0}
.bx-tx b{font-family:'Syne',sans-serif;font-size:14px;color:#fff}
.bx-tx small{font-size:11px;color:#b4bdd6}
.bx-go{font-size:11px;font-weight:800;color:#0b0a2e;background:linear-gradient(135deg,#a78bfa,#22d3ee);padding:7px 12px;border-radius:999px;flex-shrink:0}
.bx-img{display:none;width:100%;height:auto;border-radius:16px}
.bx-card.hasimg{padding:0;background:none;box-shadow:none}
.bx-card.hasimg .bx-in{display:none}
.bx-card.hasimg .bx-img{display:block}
.bx-pad{padding:0 16px}
.bx-wallbar{display:flex;align-items:center;gap:8px;margin:0 16px 10px}
.bx-wallbar .bx-t{flex:1;min-width:0;font-weight:800;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.bx-open{border:none;border-radius:12px;padding:10px 14px;font-size:12px;font-weight:800;cursor:pointer;color:#fff;background:linear-gradient(135deg,#2563eb,#7c3aed);flex-shrink:0}
.bx-frame-wrap{position:relative;margin:0 12px 12px;border-radius:16px;overflow:hidden;border:1.5px solid rgba(120,130,160,.35);background:#fff;min-height:70vh}
.bx-frame{display:block;width:100%;height:calc(100vh - 230px);min-height:70vh;border:0;background:#fff}
.bx-load{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:13px;color:#64748b;pointer-events:none;transition:opacity .3s}
.bx-hint{margin:0 16px 14px;font-size:11.5px;line-height:1.6;opacity:.75;text-align:center}`;
  document.head.appendChild(st);
})();

// ── Boost কার্ড (লিংক না থাকলে খালি string) ──
function buildBoostCard(){
  const link = String((CFG && CFG.boostSiteLink) || '').trim();
  if(!link) return '';
  return `<button class="bx-card" type="button" onclick="openLink(${jsArg(link)})">
    <img class="bx-img" src="icons/boost-card.png" alt="" onload="this.parentNode.classList.add('hasimg')" onerror="this.remove()">
    <span class="bx-in">
      <span class="bx-ic"><img src="icons/home-boost.png" alt="" onload="this.parentNode.classList.add('hasimg')" onerror="this.remove()"><b class="bx-emo">🚀</b></span>
      <span class="bx-tx"><b>${bxT('title')}</b><small>${bxT('sub')}</small></span>
      <span class="bx-go">${bxT('go')} ›</span>
    </span>
  </button>`;
}

// ── Home: Daily Quiz কার্ডের নিচে Boost কার্ড ──
(function(){
  const _quizCard = buildQuizHomeCard;
  window.buildQuizHomeCard = function(){ return (typeof ezBonusCard==='function'?ezBonusCard():_quizCard()) + buildBoostCard(); };
})();

// ── Wall ট্যাব ও Offers ট্যাব: হেডারের ঠিক নিচে কার্ড ──
function bxInsertAfterHeader(html){
  const card = buildBoostCard();
  if(!card) return html;
  const wrapped = `<div class="bx-pad">${card}</div>`;
  const m = html.match(/<div class="ph">[\s\S]*?<\/div>\s*<\/div>/);
  return m ? html.replace(m[0], m[0] + wrapped) : wrapped + html;
}
(function(){
  const _wall = buildOfferwallPage, _offers = buildOffers;
  window.buildOfferwallPage = function(){ return bxInsertAfterHeader(_wall()); };
  window.buildOffers        = function(){ return bxInsertAfterHeader(_offers()); };
})();

// ── Wall frame: অফার অ্যাপের ভেতরেই (iframe); উপরে "ব্রাউজারে খুলুন" বাটন ──
// iframe-only wall হলেও Wall ট্যাবে কার্ড দেখাতে wallLinks-এ বসিয়ে দেওয়া (খালি থাকলে)
(function bxSyncIframeLinks(){
  const m = CFG && CFG.wallIframeLinks;
  if(!m || !CFG.wallLinks) return;
  Object.keys(m).forEach(id => {
    if(String(m[id]||'').trim() && !String(CFG.wallLinks[id]||'').trim()) CFG.wallLinks[id] = m[id];
  });
})();
function bxIframeLink(wid){ return String((CFG.wallIframeLinks && CFG.wallIframeLinks[wid]) || '').trim(); }
(function(){
  const _frame = buildWallFramePage;
  window.buildWallFramePage = function(){
    const wid = S.activeWallId;
    const rawLink = bxIframeLink(wid);
    if(!rawLink) return _frame();       // iframe লিংক নেই → আগের আচরণ (বড় কার্ড + Open Full)
    const w = CFG.walls.find(x=>x.id===wid) || {};
    const uid = S.user?.uid || 'guest';
    const param = (CFG.wallSubidParam && CFG.wallSubidParam[wid]) || 'subid';
    const link = rawLink + (rawLink.includes('?') ? '&' : '?') + param + '=' + encodeURIComponent(uid);
    // শুধু http(s) লিংক iframe-এ
    if(!/^https?:\/\//i.test(link)) return _frame();
    return `<div class="ph">
      <button class="btn bh bau bsm mb12" data-page="offerwall">← ${T('back')}</button>
    </div>
    <div class="bx-wallbar">
      <div class="bx-t">${w.icon||'🌐'} ${escapeHtml(w.name||'Offerwall')}</div>
      <button class="bx-open" type="button" onclick="openLink(${jsArg(link)})">${bxT('open')}</button>
    </div>
    <div class="bx-hint" style="margin-bottom:8px">${bxT('note')}</div>
    <div class="bx-frame-wrap">
      <div class="bx-load" id="bxLoad">${bxT('loading')}</div>
      <iframe class="bx-frame" src="${escapeHtml(link)}" title="${escapeHtml(w.name||'Offerwall')}"
        loading="eager" referrerpolicy="no-referrer-when-downgrade"
        sandbox="allow-scripts allow-forms allow-same-origin allow-popups allow-popups-to-escape-sandbox"
        onload="var l=document.getElementById('bxLoad');if(l)l.style.opacity=0"></iframe>
    </div>
    <div class="bx-hint">${bxT('hint')}</div>`;
  };
})();


// ═══════════════════════════════════════════════════════════════════════
// 🖼️ SOCIAL TASK আইকন (update 20): বক্স ছাড়া বড় ছবি + ফাইলের নামে ভুল থাকলেও কাজ করে
//   config.js-এ 'facebook.png' / 'instagram.png' লেখা, কিন্তু repo-তে ফাইল 'fecbook.png' /
//   'instragram.png' — তাই প্রথমে config-এর নাম, না পেলে এই বিকল্প নাম চেষ্টা করে।
// ═══════════════════════════════════════════════════════════════════════
window.stIconHtml = function(t, size){
  const logo = CFG.socialLogo && CFG.socialLogo[t.platform];
  const fb = escapeHtml(t.icon||'📱');
  if(!logo) return fb;
  const alt = ({facebook:'fecbook.png', instagram:'instragram.png'})[t.platform] || '';
  return `<img src="${escapeHtml(logo)}" alt="" ${alt?`data-alt="${alt}"`:''} style="width:${size}px;height:${size}px;object-fit:contain"
    onload="this.parentNode.classList.add('hasimg')"
    onerror="if(this.dataset.alt){var a=this.dataset.alt;this.dataset.alt='';this.src=a;}else{this.parentNode.classList.remove('hasimg');this.parentNode.textContent='📱';}">`;
};


// ═══════════════════════════════════════════════════════════════════════
// 🖼️ SKIN SYSTEM (update 22) — প্রতিটা পেজের ব্যাকগ্রাউন্ড ও প্রতিটা কার্ডে নিজের ছবি
// ───────────────────────────────────────────────────────────────────────
// • ছবি রাখুন:  icons/skins/<নাম>.webp  (বা .png)      — নামের তালিকা: SKIN_GUIDE.txt
// • ডার্ক মোডে আলাদা ছবি:  <নাম>-dark.webp   (না থাকলে লাইটের ছবিই চলে)
// • ছবি না থাকলে কার্ড/পেজ ঠিক আগের মতোই থাকে — কিছু ভাঙে না।
// • পেজ ব্যাকগ্রাউন্ড:  page-home, page-wallet … ; সব পেজের জন্য একটাই:  page-all
// • config.js-এ লাগলে বদলানো যায় (না থাকলেও চলে):
//     skins:{ dir:'icons/skins/', ext:['webp','png'], enabled:true }
// ═══════════════════════════════════════════════════════════════════════
const EZ_SK = (function(){
  const cfg = (typeof CFG!=='undefined' && CFG.skins) || {};
  return {
    on:  cfg.enabled !== false,
    dir: cfg.dir || 'icons/skins/',
    ext: Array.isArray(cfg.ext) && cfg.ext.length ? cfg.ext : ['webp','png'],
  };
})();
const _ezSkCache = {};   // url → true/false/'pending'
function ezSkProbe(url, cb){
  const c = _ezSkCache[url];
  if(c === true || c === false){ cb(c); return; }
  if(c && c.length !== undefined){ c.push(cb); return; }       // pending list
  _ezSkCache[url] = [cb];
  const im = new Image();
  const done = ok => { const l = _ezSkCache[url]; _ezSkCache[url] = ok; l.forEach(f=>{ try{f(ok)}catch(e){} }); };
  im.onload  = () => done(true);
  im.onerror = () => done(false);
  im.src = url;
}
// নামের জন্য প্রথম যে ছবিটা পাওয়া যায় (dark হলে আগে -dark, তারপর সাধারণ; ext একে একে)
function ezSkResolve(key, cb){
  const dark = document.body.classList.contains('dark');
  const names = dark ? [key+'-dark', key] : [key];
  const urls = []; names.forEach(n => EZ_SK.ext.forEach(e => urls.push(EZ_SK.dir + n + '.' + e)));
  let i = 0;
  (function next(){
    if(i >= urls.length){ if(EZ_SK_HDR.has(key)) ezSkResolve('header', cb); else cb(null); return; }   // (update32) আলাদা ছবি না থাকলে সাধারণ header ছবি
    const u = urls[i++];
    ezSkProbe(u, ok => ok ? cb(u) : next());
  })();
}

// (update32) যেসব নাম আলাদা ছবি না পেলে 'header' ছবিতে ফিরে যায়
const EZ_SK_HDR = new Set(['home-header','profile-top','page-header']);
// কোন কার্ড কোন নামে — [নাম, পেজ, CSS selector, ঐচ্ছিক ফিল্টার]
const EZ_SK_RULES = [
  ['top-nav',        '*',          '.hx-nav'],
  ['bottom-nav',     '*',          '.bnav'],
  // Home
  ['home-header',    'home',       '.home-top-glow'],
  ['page-header',    '*',          '#pgContent > .ph:first-child'],   // (update32) ভেতরের সব পেজের টাইটেল-হেডার
  ['home-hero',      'home',       '.hx-sv'],
  ['home-quick',     'home',       '.card.mb12', el => !!el.querySelector('.qa-grid')],
  ['home-quiz',      'home',       '.hx-qzhome'],
  ['home-boost',     'home',       '.bx-card'],
  ['home-level',     'home',       '.card.mb12', el => !!el.querySelector('.lvl-bar-wrap')],
  // Wallet / Referral / Spin / Quiz
  ['wallet-balance', 'wallet',     '.hx-plate'],
  ['wallet-form',    'wallet',     '.card'],
  ['ref-code',       'referral',   '.hx-plate'],
  ['ref-stat',       'referral',   '.hx-stat'],
  ['ref-how',        'referral',   '.card.mb12'],
  ['spin-card',      'spin',       '.hx-plate'],
  ['quiz-head',      'quiz',       '.hx-qzhead'],
  ['quiz-card',      'quiz',       '.hx-qzcard'],
  // Offers / Wall
  ['offers-hero',    'offers',     '.uof-hero'],
  ['offers-search',  'offers',     '.uof-search-wrap'],
  ['offers-item',    'offers',     '.uof-card'],
  ['wall-card',      'offerwall',  '.ofc'],
  ['unlock-ad',      'unlock',     '.card', (el,i)=> i===0],
  ['unlock-how',     'unlock',     '.card.mt12'],
  ['wallview-card',  'wallview',   '.card'],
  ['wallframe-card', 'wallframe',  '#pgContent > div:nth-child(2) > div:nth-child(1)'],
  // Social
  ['social-search',  'social',     '.tk-searchbox'],
  ['social-task',    'social',     '.tk-row'],
  ['social-hero',    'social',     '.tk-hero'],
  ['social-mine',    'social',     '.card.mt12'],
  // Profile
  ['profile-top',    'profile',    '.profile-top-glow'],
  ['profile-avatar', 'profile',    '.profile-avatar-card'],
  ['profile-stat',   'profile',    '.hx-stat'],
  // FAQ / Leaderboard
  ['faq-item',       'faq',        '.card'],
  ['leaders-card',   'leaderboard','.card.mb12'],
];
// ক্রমানুযায়ী (order) কার্ড — সংখ্যা মিললে তবেই নাম বসে, না মিললে কিছু করে না (নিরাপদ)
const EZ_SK_ORDERED = [
  { page:'home',    sel:'.card.mb12', skip:el=>el.querySelector('.qa-grid')||el.querySelector('.lvl-bar-wrap'),
    names:['home-recent','home-news','home-leaders','home-live'] },
  { page:'profile', sel:'.card.mb12', skip:el=>el.classList.contains('profile-avatar-card'),
    names:['profile-level','profile-settings','profile-language','profile-identity','profile-notify'] },
];
// শুধু shadow (ভাসা ভাব) — লিস্টের আইটেম; বাকিগুলো খুব হালকা ভাসে
const EZ_SK_LIFT_ONLY = new Set(['offers-item','social-task','faq-item','wall-card','profile-stat','ref-stat','top-nav','bottom-nav','home-header','profile-top','page-header']);

function ezSkSet(el, key){
  if(!el || !key) return;
  if(el.getAttribute('data-ezkey') === key + (document.body.classList.contains('dark')?'~d':'~l') && el.classList.contains('ez-sk')) return;
  ezSkResolve(key, url => {
    const tag = key + (document.body.classList.contains('dark')?'~d':'~l');
    if(!url){ if(el.classList.contains('ez-sk') && (el.getAttribute('data-ezkey')||'').split('~')[0]===key){
        el.classList.remove('ez-sk','ez-float','ez-lift'); el.style.removeProperty('--ez-sk'); el.removeAttribute('data-ezkey'); }
      return; }
    el.style.setProperty('--ez-sk', 'url("' + url + '")');
    el.setAttribute('data-ezkey', tag);
    el.classList.add('ez-sk');
    const lift = EZ_SK_LIFT_ONLY.has(key) || key.indexOf('wall-w')===0;
    el.classList.toggle('ez-lift', lift);
    el.classList.toggle('ez-float', !lift);
    if(!lift && !el.style.animationDelay) el.style.animationDelay = (-Math.random()*5).toFixed(2) + 's';
  });
}

let _ezSkTimer = null;
function ezSkApply(){
  if(!EZ_SK.on) return;
  const root = document.getElementById('app'); if(!root) return;
  const pg = (typeof S!=='undefined' && S.page) || 'home';
  // 1) পেজ ব্যাকগ্রাউন্ড (পুরো স্ক্রিন, স্ক্রল করলেও স্থির)
  const bd = document.body;
  const setPg = u => { if(u){ bd.style.setProperty('--ez-pg','url("'+u+'")'); bd.classList.add('ez-pgbg'); }
                       else { bd.classList.remove('ez-pgbg'); bd.style.removeProperty('--ez-pg'); } };
  ezSkResolve('page-' + (pg==='welcome' && document.querySelector('.ezw-lang') ? 'lang' : pg), u1 => { if(u1) setPg(u1); else ezSkResolve('page-all', setPg); });
  // 2) কার্ড
  EZ_SK_RULES.forEach(r => {
    const key = r[0], page = r[1], sel = r[2], flt = r[3];
    if(page !== '*' && page !== pg) return;
    let i = 0;
    root.querySelectorAll(sel).forEach(el => {
      const idx = i++;
      if(flt && !flt(el, idx)) return;
      if(key === 'wall-card'){
        const wid = el.getAttribute('data-goto-wall');
        // নির্দিষ্ট wall-এর ছবি থাকলে সেটা, না থাকলে সাধারণ wall-card
        ezSkResolve('wall-' + wid, u => { if(u) ezSkSet(el, 'wall-' + wid); else ezSkSet(el, 'wall-card'); });
        return;
      }
      ezSkSet(el, key);
    });
  });
  EZ_SK_ORDERED.forEach(g => {
    if(g.page !== pg) return;
    const list = Array.prototype.filter.call(root.querySelectorAll(g.sel), el => !g.skip(el));
    if(list.length === g.names.length) list.forEach((el,i) => ezSkSet(el, g.names[i]));
  });
}
function ezSkSchedule(){ clearTimeout(_ezSkTimer); _ezSkTimer = setTimeout(ezSkApply, 60); }

(function ezSkBoot(){
  if(!EZ_SK.on) return;
  const start = () => {
    const app = document.getElementById('app');
    if(!app){ setTimeout(start, 200); return; }
    new MutationObserver(ezSkSchedule).observe(app, {childList:true, subtree:true});       // রেন্ডার/লিস্ট লোড
    new MutationObserver(() => {                                                          // লাইট/ডার্ক বদল
      document.querySelectorAll('.ez-sk').forEach(e => e.removeAttribute('data-ezkey'));
      ezSkSchedule();
    }).observe(document.body, {attributes:true, attributeFilter:['class']});
    ezSkSchedule();
  };
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();

/* ══════════════════════════════════════════════════════════
   update23 — CPAGrip wall পেজে অ্যাপের ভাষা + থিম পাঠানো
   (শুধু cpagrip-wall.html লিংকে &lang=…&theme=… জুড়ে দেয়; বাকি সব লিংক আগের মতো)
   ══════════════════════════════════════════════════════════ */
(function(){
  if(window.__ezWallLT) return; window.__ezWallLT = true;
  const _open = window.openLink;
  if(typeof _open !== 'function') return;
  window.openLink = function(url){
    try{
      let u = String(url||'');
      const w1 = String((typeof CFG !== 'undefined' && CFG && CFG.wallLinks && CFG.wallLinks.w1) || '').split('?')[0];
      const isCpa = /cpagrip-wall\.html|\/cpagrip-offar-wall/i.test(u) || (w1 && u.indexOf(w1) === 0);
      if(isCpa && !/[?&]lang=/.test(u)){
        const lang  = (typeof S !== 'undefined' && S && S.lang) || 'en';
        const dark  = document.body.classList.contains('dark');
        u += (u.includes('?')?'&':'?') + 'lang=' + encodeURIComponent(lang) + '&theme=' + (dark?'dark':'light');
      }
      return _open.call(this, u);
    }catch(e){ return _open.call(this, url); }
  };
})();

/* ══════════════════════════════════════════════════════════
   update25 ① — লগইন / রেজিস্টার চাপলে পুরো পর্দা জুড়ে লোডিং
   (হোম পেজ আঁকা না হওয়া পর্যন্ত থাকে; ভুল হলে সঙ্গে সঙ্গে সরে যায়)
   আগের doLogin / doRegister / signInWithGoogle যেমন ছিল তেমনই চলে — শুধু বাইরে থেকে মোড়া।
   ══════════════════════════════════════════════════════════ */
(function(){
  if(window.__ezAuthLd) return; window.__ezAuthLd = true;
  const L = {
    en:{w:'Please wait…',li:'Signing you in…',rg:'Creating your account…'},
    bn:{w:'অনুগ্রহ করে অপেক্ষা করুন…',li:'আপনাকে লগইন করানো হচ্ছে…',rg:'আপনার অ্যাকাউন্ট তৈরি হচ্ছে…'},
    ur:{w:'براہ کرم انتظار کریں…',li:'آپ کو لاگ اِن کیا جا رہا ہے…',rg:'آپ کا اکاؤنٹ بن رہا ہے…'},
    hi:{w:'कृपया प्रतीक्षा करें…',li:'आपको लॉग इन किया जा रहा है…',rg:'आपका अकाउंट बन रहा है…'},
    ar:{w:'يرجى الانتظار…',li:'جارٍ تسجيل دخولك…',rg:'جارٍ إنشاء حسابك…'},
    fr:{w:'Veuillez patienter…',li:'Connexion en cours…',rg:'Création de votre compte…'},
    es:{w:'Por favor espera…',li:'Iniciando sesión…',rg:'Creando tu cuenta…'},
    id:{w:'Mohon tunggu…',li:'Sedang masuk…',rg:'Membuat akun Anda…'},
    tr:{w:'Lütfen bekleyin…',li:'Giriş yapılıyor…',rg:'Hesabınız oluşturuluyor…'},
    pt:{w:'Aguarde…',li:'Entrando…',rg:'Criando sua conta…'}
  };
  let timer = null;
  const lang = ()=>{ try{ return (typeof S!=='undefined' && S && L[S.lang]) ? S.lang : 'en'; }catch(e){ return 'en'; } };
  function box(){
    let e = document.getElementById('ezAuthLd');
    if(!e){
      e = document.createElement('div'); e.id = 'ezAuthLd';
      e.innerHTML = '<div class="ez-ring"></div><div class="ez-lt"></div><div class="ez-ls"></div>';
      document.body.appendChild(e);
    }
    return e;
  }
  function show(kind){
    const e = box(), t = L[lang()];
    e.querySelector('.ez-lt').textContent = t.w;
    e.querySelector('.ez-ls').textContent = t[kind] || '';
    e.classList.add('on');
    clearTimeout(timer); timer = setTimeout(hide, 25000);       // নিরাপত্তা: ২৫ সেকেন্ডে নিজে বন্ধ
  }
  function hide(){
    const e = document.getElementById('ezAuthLd'); if(e) e.classList.remove('on');
    clearTimeout(timer);
  }
  function settle(){
    const t0 = Date.now();
    (function chk(){
      let done = false, failed = false;
      try{
        const pg = (typeof S!=='undefined' && S) ? S.page : '';
        done   = !!document.querySelector('.bnav') || (pg && ['login','register','forgot'].indexOf(pg) < 0);
        failed = !(typeof S!=='undefined' && S && S.user);
      }catch(e){}
      if(done || failed || Date.now() - t0 > 10000) hide(); else setTimeout(chk, 150);
    })();
  }
  function wrap(name, kind){
    const o = window[name]; if(typeof o !== 'function') return;
    window[name] = async function(){
      show(kind);
      try{ return await o.apply(this, arguments); }
      finally{ settle(); }
    };
  }
  wrap('doLogin','li'); wrap('doRegister','rg'); wrap('signInWithGoogle','li');
})();

/* ══════════════════════════════════════════════════════════
   update25 ② — ওয়ালেট ট্যাবে আয়-ব্যয়ের সারাংশ ও তালিকা
   • আয়: অফারওয়াল (postback_logs) + অনুমোদিত সোশ্যাল টাস্ক (submissions)
   • ব্যয়: উইথড্র (withdrawals) — আগের "উইথড্র ইতিহাস" যেমন ছিল তেমনই নিচে থাকে
   ══════════════════════════════════════════════════════════ */
(function(){
  if(window.__ezWalletTx) return; window.__ezWalletTx = true;
  const L = {
    en:{t:'Income & Withdrawals',o:'Offers done',i:'Total income',w:'Withdrawn',off:'Offer reward',soc:'Social task reward',wd:'Withdrawal',more:'Show more',none:'No activity yet',rev:'Reversed',rj:'Rejected'},
    bn:{t:'আয় ও উইথড্র',o:'সম্পন্ন অফার',i:'মোট আয়',w:'উইথড্র করা',off:'অফারের রিওয়ার্ড',soc:'সোশ্যাল টাস্কের রিওয়ার্ড',wd:'উইথড্র',more:'আরও দেখুন',none:'এখনো কোনো লেনদেন নেই',rev:'বাতিল',rj:'প্রত্যাখ্যাত'},
    ur:{t:'آمدنی اور نکاسی',o:'مکمل آفرز',i:'کل آمدنی',w:'نکالی گئی رقم',off:'آفر کا انعام',soc:'سوشل ٹاسک کا انعام',wd:'نکاسی',more:'مزید دیکھیں',none:'ابھی کوئی سرگرمی نہیں',rev:'منسوخ',rj:'مسترد'},
    hi:{t:'आय और निकासी',o:'पूरे ऑफ़र',i:'कुल आय',w:'निकाली गई',off:'ऑफ़र का इनाम',soc:'सोशल टास्क का इनाम',wd:'निकासी',more:'और देखें',none:'अभी कोई गतिविधि नहीं',rev:'रद्द',rj:'अस्वीकृत'},
    ar:{t:'الأرباح والسحوبات',o:'العروض المكتملة',i:'إجمالي الأرباح',w:'المسحوب',off:'مكافأة عرض',soc:'مكافأة مهمة اجتماعية',wd:'سحب',more:'عرض المزيد',none:'لا يوجد نشاط بعد',rev:'ملغى',rj:'مرفوض'},
    fr:{t:'Gains et retraits',o:'Offres terminées',i:'Gains totaux',w:'Retiré',off:'Récompense d’offre',soc:'Récompense de tâche sociale',wd:'Retrait',more:'Voir plus',none:'Aucune activité',rev:'Annulé',rj:'Refusé'},
    es:{t:'Ingresos y retiros',o:'Ofertas hechas',i:'Ingresos totales',w:'Retirado',off:'Recompensa de oferta',soc:'Recompensa de tarea social',wd:'Retiro',more:'Ver más',none:'Aún sin actividad',rev:'Revertido',rj:'Rechazado'},
    id:{t:'Pendapatan & Penarikan',o:'Penawaran selesai',i:'Total pendapatan',w:'Ditarik',off:'Hadiah penawaran',soc:'Hadiah tugas sosial',wd:'Penarikan',more:'Lihat lagi',none:'Belum ada aktivitas',rev:'Dibatalkan',rj:'Ditolak'},
    tr:{t:'Kazanç ve Çekimler',o:'Tamamlanan teklif',i:'Toplam kazanç',w:'Çekilen',off:'Teklif ödülü',soc:'Sosyal görev ödülü',wd:'Çekim',more:'Daha fazla',none:'Henüz hareket yok',rev:'İptal',rj:'Reddedildi'},
    pt:{t:'Ganhos e Saques',o:'Ofertas feitas',i:'Ganhos totais',w:'Sacado',off:'Recompensa de oferta',soc:'Recompensa de tarefa social',wd:'Saque',more:'Ver mais',none:'Nenhuma atividade',rev:'Revertido',rj:'Rejeitado'}
  };
  const tx = k => { try{ return (L[S.lang]||L.en)[k] || L.en[k]; }catch(e){ return L.en[k]; } };
  const esc = s => (typeof escapeHtml === 'function') ? escapeHtml(String(s==null?'':s)) : String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const money = n => (typeof fmt$ === 'function') ? fmt$(n) : '$' + (Number(n)||0).toFixed(2);
  const toMs = v => { if(v==null) return 0; if(typeof v==='number') return v; if(/^\d+$/.test(String(v))) return Number(v); const t = Date.parse(v); return isNaN(t) ? 0 : t; };
  const dstr = v => { const m = toMs(v); return m ? new Date(m).toLocaleDateString() : '—'; };
  const pretty = s => { s = String(s||'').trim(); return s ? s.charAt(0).toUpperCase() + s.slice(1) : tx('off'); };
  const isRev = s => /revers|charge|reject|fail|cancel|fraud/i.test(String(s||''));

  // বাক্স বসানো: "উইথড্র ইতিহাস" শিরোনামের ঠিক আগে
  const _bw = window.buildWallet;
  if(typeof _bw === 'function'){
    window.buildWallet = function(){
      const h = _bw.apply(this, arguments);
      const box = '<div class="sl">' + esc(tx('t')) + '</div><div class="ez-wsum" id="ezWSum"></div><div id="ezTx"></div>';
      const k = '<div class="sl">', i = h.indexOf(k);
      return i < 0 ? h + box : h.slice(0, i) + box + h.slice(i);
    };
  }

  let ITEMS = [], SHOWN = 0;
  function paint(){
    const list = document.getElementById('ezTx'); if(!list) return;
    const part = ITEMS.slice(0, SHOWN);
    list.innerHTML = part.map(it => {
      let cls = 'ez-amt-in', sign = '+', st = '';
      if(it.dir === 'out'){ cls = it.rj ? 'ez-amt-rev' : 'ez-amt-out'; sign = it.rj ? '' : '−'; }
      if(it.rev){ cls = 'ez-amt-rev'; sign = ''; st = ' · ' + esc(tx('rev')); }
      if(it.rj){ st = ' · ' + esc(tx('rj')); }
      return '<div class="arow"><div class="arow-l">'
        + '<div class="fw6 sm dfc" style="gap:7px"><span>' + it.ic + '</span><span>' + esc(it.label) + '</span></div>'
        + '<div class="xs mu mt8">🗓 ' + esc(dstr(it.ts)) + st + '</div></div>'
        + '<span class="' + cls + '">' + sign + money(it.amt) + '</span></div>';
    }).join('');
    if(!ITEMS.length){
      list.innerHTML = '<div class="empty"><div class="ein">📭</div><div class="etx">' + esc(tx('none')) + '</div></div>';
    } else if(SHOWN < ITEMS.length){
      list.innerHTML += '<button class="ez-tx-more" id="ezTxMore">' + esc(tx('more')) + '</button>';
      const b = document.getElementById('ezTxMore');
      if(b) b.onclick = () => { SHOWN += 20; paint(); };
    }
  }
  async function loadTx(){
    const list = document.getElementById('ezTx'), sum = document.getElementById('ezWSum');
    if(!list || typeof S === 'undefined' || !S.user || typeof sb === 'undefined') return;
    list.innerHTML = '<div style="text-align:center;padding:14px;color:#64748b;font-size:13px">⏳</div>';
    const uid = S.user.uid;
    const q = async fn => { try{ const r = await fn(); return (r && !r.error && r.data) ? r.data : []; }catch(e){ return []; } };
    const [pb, sub, wd] = await Promise.all([
      q(() => sb.from('postback_logs').select('platform,amount,status,created_at').eq('uid', uid).order('created_at', {ascending:false}).limit(200)),
      q(() => sb.from('submissions').select('task_title,reward,status,created_at').eq('uid', uid).eq('status', 'approved').order('created_at', {ascending:false}).limit(100)),
      q(() => sb.from('withdrawals').select('amount,method,status,created_at').eq('uid', uid).order('created_at', {ascending:false}).limit(100))
    ]);
    ITEMS = [];
    let income = 0, offers = 0, out = 0;
    pb.forEach(r => {
      const a = parseFloat(r.amount) || 0; if(a <= 0) return;
      const rev = isRev(r.status);
      if(!rev){ income += a; offers++; }
      ITEMS.push({dir:'in', ic:'🎯', label: pretty(r.platform) + ' · ' + tx('off'), amt:a, ts:r.created_at, rev});
    });
    sub.forEach(r => {
      const a = parseFloat(r.reward) || 0; if(a <= 0) return;
      income += a;
      ITEMS.push({dir:'in', ic:'👍', label: (r.task_title ? r.task_title + ' · ' : '') + tx('soc'), amt:a, ts:r.created_at});
    });
    wd.forEach(r => {
      const a = parseFloat(r.amount) || 0; if(a <= 0) return;
      const rj = String(r.status||'') === 'rejected';
      if(!rj) out += a;
      let m = r.method || ''; try{ if(typeof CFG !== 'undefined' && CFG.methodEmoji && CFG.methodEmoji[m]) m = CFG.methodEmoji[m]; }catch(e){}
      ITEMS.push({dir:'out', ic:'💸', label: tx('wd') + (m ? ' · ' + m : ''), amt:a, ts:r.created_at, rj});
    });
    ITEMS.sort((a, b) => toMs(b.ts) - toMs(a.ts));
    SHOWN = 20;
    if(sum) sum.innerHTML =
        '<div><b>' + offers + '</b><span>' + esc(tx('o')) + '</span></div>'
      + '<div><b>' + money(income) + '</b><span>' + esc(tx('i')) + '</span></div>'
      + '<div><b>' + money(out) + '</b><span>' + esc(tx('w')) + '</span></div>';
    paint();
  }
  const _lh = window.loadWithdrawHistory;
  if(typeof _lh === 'function'){
    window.loadWithdrawHistory = function(){
      const r = _lh.apply(this, arguments);
      try{ loadTx(); }catch(e){}
      return r;
    };
  }
})();


/* ═══ UPDATE 27: Daily Bonus কার্ড (Rewarded Ad) + নেভ Quiz লেবেল ═══ */
(function(){
  if(window.__ezU27) return; window.__ezU27=true;
  const D={
    en:{navQuiz:'Quiz',bT:'Daily Bonus',bS:'Watch a short ad to support us',bC:'Today: {n} ad(s) counted',ok:'✅ Thank you for watching!',fail:'Ad not available right now. Try again.'},
    bn:{navQuiz:'কুইজ',bT:'ডেইলি বোনাস',bS:'ছোট একটা অ্যাড দেখে আমাদের সাপোর্ট করুন',bC:'আজ: {n}টি অ্যাড কাউন্ট হয়েছে',ok:'✅ অ্যাড দেখার জন্য ধন্যবাদ!',fail:'এখন অ্যাড পাওয়া যাচ্ছে না। আবার চেষ্টা করুন।'},
    ur:{navQuiz:'کوئز',bT:'ڈیلی بونس',bS:'اشتہار دیکھیں اور آج کا بونس شمار کروائیں',bC:'آج: {n} اشتہار شمار ہوئے',ok:'✅ اشتہار شمار ہو گیا! شکریہ۔',fail:'اشتہار ابھی دستیاب نہیں۔ دوبارہ کوشش کریں۔'},
    hi:{navQuiz:'क्विज़',bT:'डेली बोनस',bS:'विज्ञापन देखें और आज का बोनस गिनवाएँ',bC:'आज: {n} विज्ञापन गिने गए',ok:'✅ विज्ञापन गिना गया! धन्यवाद।',fail:'अभी विज्ञापन उपलब्ध नहीं। फिर कोशिश करें।'},
    ar:{navQuiz:'اختبار',bT:'المكافأة اليومية',bS:'شاهد إعلانًا لاحتساب مكافأة اليوم',bC:'اليوم: تم احتساب {n} إعلان',ok:'✅ تم احتساب الإعلان! شكرًا.',fail:'الإعلان غير متاح الآن. حاول مجددًا.'},
    fr:{navQuiz:'Quiz',bT:'Bonus quotidien',bS:'Regardez une pub pour compter le bonus du jour',bC:'Aujourd\'hui : {n} pub(s) comptée(s)',ok:'✅ Pub comptée ! Merci.',fail:'Pub indisponible pour le moment. Réessayez.'},
    es:{navQuiz:'Quiz',bT:'Bono diario',bS:'Mira un anuncio para contar el bono de hoy',bC:'Hoy: {n} anuncio(s) contado(s)',ok:'✅ ¡Anuncio contado! Gracias.',fail:'Anuncio no disponible ahora. Inténtalo de nuevo.'},
    id:{navQuiz:'Kuis',bT:'Bonus Harian',bS:'Tonton iklan untuk menghitung bonus hari ini',bC:'Hari ini: {n} iklan dihitung',ok:'✅ Iklan dihitung! Terima kasih.',fail:'Iklan belum tersedia. Coba lagi.'},
    tr:{navQuiz:'Test',bT:'Günlük Bonus',bS:'Bugünün bonusu için reklam izleyin',bC:'Bugün: {n} reklam sayıldı',ok:'✅ Reklam sayıldı! Teşekkürler.',fail:'Reklam şu an yok. Tekrar deneyin.'},
    pt:{navQuiz:'Quiz',bT:'Bônus diário',bS:'Veja um anúncio para contar o bônus de hoje',bC:'Hoje: {n} anúncio(s) contado(s)',ok:'✅ Anúncio contado! Obrigado.',fail:'Anúncio indisponível agora. Tente de novo.'}
  };
  window.ezTx=function(k){
    let l='en'; try{ if(typeof S!=='undefined'&&S.lang) l=S.lang; }catch(e){}
    return (D[l]&&D[l][k])||D.en[k]||k;
  };
  const key=()=>{ let u='x'; try{ u=(S.user&&S.user.uid)||'x'; }catch(e){} return 'ezDB_'+u+'_'+new Date().toISOString().slice(0,10); };
  const cnt=()=>{ try{ return parseInt(localStorage.getItem(key())||'0',10)||0; }catch(e){ return 0; } };
  window.ezBonusCard=function(){
    return `<button class="hx-qzhome ez-bonus" data-ezbonus="1">
      <span class="hx-qzhi"><img class="hx-qzimg" src="icons/qa-bonus.png" alt="" onload="this.parentNode.classList.add('hasimg')" onerror="this.remove()"><b class="hx-qzemo">🎁</b></span>
      <span class="hx-qzht"><b>${ezTx('bT')}</b><small>${ezTx('bS')}</small></span>
      <span class="hx-qzhg">›</span>
    </button>`;
  };
  document.addEventListener('click',function(ev){
    const b=ev.target.closest&&ev.target.closest('[data-ezbonus]'); if(!b) return;
    ev.preventDefault(); ev.stopPropagation();
    if(b.dataset.busy) return; b.dataset.busy='1';
    try{ S.adActive=true; }catch(e){}
    showRewardedAd(function(){
      try{ S.adActive=false; }catch(e){}
      try{ trackEvent('daily_bonus_ad',{}); }catch(e){}
      toast(ezTx('ok'),'s',3200);
      delete b.dataset.busy;
    },function(){
      try{ S.adActive=false; }catch(e){}
      delete b.dataset.busy;
      toast(ezTx('fail'),'w');
    });
  },true);
})();


/* ═══ UPDATE 29: লগইন/রেজিস্টার/পাসওয়ার্ড-ভোলা পেজ সবসময় নাইট লুক + রিসেটের পর নিজে লগইনে যাওয়া ═══ */
(function(){
  if(window.__ezU29) return; window.__ezU29=true;
  const AUTH=['welcome','login','register','verify','forgot','resetOtp'];
  function isAuthPage(){ try{ return AUTH.indexOf(S.page)>=0 && !S.user; }catch(e){ return false; } }
  // থিম বসানোর সময় — অথ পেজ হলে সবসময় dark ক্লাস; ইউজারের নিজের থিম পছন্দ (system/light/dark) বদলায় না
  const _apply = window.hxApplyTheme;
  window.hxApplyTheme = function(){
    try{
      S.darkMode = hxResolveDark(S.themeMode);
      document.body.classList.toggle('dark', S.darkMode || isAuthPage());
    }catch(e){ if(_apply) _apply(); }
  };
  const _render = window.render;
  window.render = function(){
    try{ document.body.classList.toggle('dark', hxResolveDark(S.themeMode) || isAuthPage()); }catch(e){}
    const r=_render.apply(this,arguments);
    try{ document.body.classList.toggle('dark', hxResolveDark(S.themeMode) || isAuthPage()); }catch(e){}
    return r;
  };
  // পাসওয়ার্ড রিসেট সফল হলে ওই পেজে না থেকে নিশ্চিতভাবে লগইন পেজে যাবে (ইমেইল আগে থেকে বসানো)
  const _conf = window.confirmPasswordResetOtp;
  if(typeof _conf==='function'){
    window.confirmPasswordResetOtp = async function(email,token,pw){
      const before = (typeof S!=='undefined') ? S.resetEmail : '';
      await _conf.apply(this,arguments);
      try{
        // সফল হলে মূল ফাংশন S.resetEmail ফাঁকা করে ও page='login' দেয়
        if(S.resetEmail==='' && before){
          S.page='login'; render();
          const fill=()=>{ const el=document.getElementById('lgEm'); if(el && !el.value) el.value=email; };
          setTimeout(fill,60);
          [250,900].forEach(ms=>setTimeout(()=>{ if(!S.user && (S.page==='resetOtp'||S.page==='forgot')){ S.page='login'; render(); setTimeout(fill,60); } },ms));
        }
      }catch(e){}
    };
  }
})();


/* ═══ UPDATE 30: স্বাগত + ভাষা স্ক্রিন — ছবি থাকলে ছবির গড় রং থেকে বক্স/লেখার রং নিজে হিসাব ═══ */
(function(){
  if(window.__ezU30) return; window.__ezU30=true;
  const cache={};
  function calc(url, cb){
    if(cache[url]){ cb(cache[url]); return; }
    const im=new Image();
    im.onload=function(){
      try{
        const c=document.createElement('canvas'); c.width=c.height=16;
        const x=c.getContext('2d'); x.drawImage(im,0,0,16,16);
        const d=x.getImageData(0,0,16,16).data; let r=0,g=0,b=0,n=0;
        for(let i=0;i<d.length;i+=4){ r+=d[i]; g+=d[i+1]; b+=d[i+2]; n++; }
        r/=n; g/=n; b/=n;
        const L=(0.2126*r+0.7152*g+0.0722*b)/255;
        const mix=(v,w)=>Math.round(v*(1-w)+255*w);
        const v={ zt:mix(r,.62)+','+mix(g,.62)+','+mix(b,.62),
                  zb:Math.round(r*.6)+','+Math.round(g*.6)+','+Math.round(b*.6),
                  zfg:L<0.55?'#ffffff':'#0b1b12',
                  zsh:L<0.55?'rgba(0,0,0,.7)':'rgba(255,255,255,.75)',
                  zacc:L<0.55?'#4ade80':'#0b6b34' };
        cache[url]=v; cb(v);
      }catch(e){}
    };
    im.src=url;
  }
  function apply(){
    const w=document.querySelector('.ezw'); if(!w) return;
    const bd=document.body;
    if(!bd.classList.contains('ez-pgbg')){
      ['--zt','--zb','--zfg','--zsh','--zacc'].forEach(k=>w.style.removeProperty(k)); delete w.dataset.ztu; return;
    }
    const m=(bd.style.getPropertyValue('--ez-pg')||'').match(/url\(["']?([^"')]+)["']?\)/);
    if(!m) return;
    const url=m[1]; if(w.dataset.ztu===url) return;
    w.dataset.ztu=url;
    calc(url,v=>{ w.style.setProperty('--zt',v.zt); w.style.setProperty('--zb',v.zb); w.style.setProperty('--zfg',v.zfg); w.style.setProperty('--zsh',v.zsh); w.style.setProperty('--zacc',v.zacc); });
  }
  function boot(){
    const app=document.getElementById('app'); if(!app){ setTimeout(boot,200); return; }
    new MutationObserver(apply).observe(app,{childList:true,subtree:true});
    new MutationObserver(apply).observe(document.body,{attributes:true,attributeFilter:['class','style']});
    apply();
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',boot); else boot();
})();

/* ═══════════════════════════════════════════════════════════
   UPDATE 31 — ফোনের Back বাটন: আগের পেজে ফেরা, Home-এ double-back-exit
   (পুরনো কোড অপরিবর্তিত; app-events.js এই হ্যান্ডলারকে আগে ডাকে)
   ═══════════════════════════════════════════════════════════ */
(function(){
  var AUTH=['welcome','login','register','verify','forgot','resetOtp'];
  var AUTH_BACK={register:'login',login:'welcome',forgot:'login',resetOtp:'forgot'};
  var MAX=20, stack=[], cur=null, going=false, lastPress=0;

  function st(){ try{ return (typeof S!=='undefined')?S:null; }catch(e){ return null; } }
  function inApp(s){ return !!(s && s.user && AUTH.indexOf(s.page)<0); }

  function track(){
    var s=st(); if(!s) return;
    var p=s.page;
    if(p===cur) return;
    var prev=cur; cur=p;
    if(going) return;
    if(!inApp(s)){ stack=[]; return; }          // লগইন/auth পেজে হিস্টরি থাকে না
    if(p==='home'){ stack=[]; return; }          // Home-ই শেষ ধাপ
    var i=stack.lastIndexOf(p);
    if(i>=0){ stack=stack.slice(0,i); return; }  // আগের পেজে ফিরলে তার পরের ধাপ বাদ
    if(prev && AUTH.indexOf(prev)<0 && prev!==stack[stack.length-1]){
      stack.push(prev);
      if(stack.length>MAX) stack.shift();
    }
  }

  var _r=window.render;
  if(typeof _r==='function'){
    window.render=function(){
      var out=_r.apply(this,arguments);
      try{ track(); }catch(e){}
      return out;
    };
  }

  function goBackTo(p){
    var s=st(); going=true;
    try{
      s.page=p;
      if(typeof render==='function') render();
      window.scrollTo(0,0);
    } finally { going=false; cur=p; }
  }

  function exitOrWarn(CapApp){
    var now=Date.now();
    if(now-lastPress<2000){ try{ CapApp.exitApp(); }catch(e){} }
    else {
      lastPress=now;
      try{ toast((typeof T==='function'&&T('pressBackAgainExit'))||'Press Back again to exit','w',2000); }catch(e){}
    }
  }

  window.ezBackStack=function(){ return stack.slice(); };

  window.ezBackHandler=function(CapApp){
    var s=st(); if(!s) return false;

    // ১) খোলা modal / sheet আগে বন্ধ
    var m=document.querySelector('.modal-ov.show, .sheet-ov.show, .lightbox.show');
    if(m){ m.classList.remove('show'); return true; }
    // ২) sidebar খোলা থাকলে বন্ধ
    if(s.sidebarOpen || document.querySelector('.sov')){
      try{ closeSidebar(); }catch(e){ var o=document.querySelector('.sov'); if(o) o.remove(); s.sidebarOpen=false; }
      return true;
    }
    // ৩) rewarded/অ্যাড চলার সময় Back বন্ধ
    if(s.adActive) return true;
    // ৪) Social Task-এর ভেতরে থাকলে list-এ ফেরা
    if(s.page==='social' && s.socialView){ try{ closeSocialTask(); }catch(e){} return true; }

    // ৫) লগইন করা অবস্থা: আগের পেজে ফেরা
    if(inApp(s)){
      if(stack.length){ goBackTo(stack.pop()); return true; }
      if(s.page!=='home'){ goBackTo('home'); return true; }
      exitOrWarn(CapApp); return true;   // Home-এ → double-back-exit
    }
    // ৬) লগইনের আগের পেজ
    var to=AUTH_BACK[s.page];
    if(to && !s.user){ goBackTo(to); return true; }
    exitOrWarn(CapApp); return true;
  };

  try{ cur=st()&&st().page; }catch(e){}
})();


/* ═══════════════════════════════════════════════════════════
   UPDATE 33 — 🎮 GAMES
   • Home কার্ড + সাইডবার আইটেম + "Games" পেজ (গেমের তালিকা)
   • গেম চলে অ্যাপের ভেতরেই (iframe overlay) — render() হলেও গেম রিসেট হয় না
   • রিওয়ার্ড/লেভেল-নিয়ম/লক সব সার্ভারে (09_games.sql); এখানে শুধু বার্তা আদান-প্রদান
   • অ্যাড: রিওয়ার্ডেড (হিন্ট/আনডু/৩-ভুলে চালিয়ে যাওয়া) + জেতার পর ইন্টারস্টিশিয়াল
   • নতুন গেম যোগ করতে: নিচের EZ_GAMES-এ একটা লাইন + games/ ফোল্ডারে HTML
   ═══════════════════════════════════════════════════════════ */
(function(){
  'use strict';
  // কার্ডের রঙ ও ব্যাজ (অফারওয়াল কার্ডের মতো)
  const GM_DECOR = {
    lineflow:{grad:'linear-gradient(135deg,#14b8a6 0%,#0f766e 100%)',shadow:'rgba(20,184,166,.35)',badge:'hot'},
    arrow:   {grad:'linear-gradient(135deg,#f97316 0%,#9a3412 100%)',shadow:'rgba(249,115,22,.35)',badge:'top'},
    tile:    {grad:'linear-gradient(135deg,#10b981 0%,#065f46 100%)',shadow:'rgba(16,185,129,.35)',badge:'new'},
    blocks:  {grad:'linear-gradient(135deg,#3b82f6 0%,#1e3a8a 100%)',shadow:'rgba(59,130,246,.35)',badge:'new'},
    jigsaw:  {grad:'linear-gradient(135deg,#a855f7 0%,#581c87 100%)',shadow:'rgba(168,85,247,.35)',badge:'new'}
  };
  const EZ_GAMES = [
    { id:'lineflow', emoji:'🧩', title:'LineFlow', src:'games/lineflow.html', img:'icons/game-lineflow.png', how:'howlf' },
    { id:'arrow',    emoji:'🏹', title:'Arrow Masters', src:'games/arrow.html', img:'icons/game-arrow.png', how:'howar' },
    { id:'tile',     emoji:'🀄', title:'Tile Royale', src:'games/tile.html', img:'icons/game-tile.png', how:'howtile' },
    { id:'blocks',   emoji:'🟦', title:'Block Puzzle 3D', src:'games/blocks.html', img:'icons/game-blocks.png', how:'howblocks' },
    { id:'jigsaw',   emoji:'🖼️', title:'Puzzle World', src:'games/jigsaw.html', img:'icons/game-jigsaw.png', how:'howjig' }
  ];
  const D = {
    en:{title:'Games',sub:'Play, clear levels and earn real money',play:'Play',cont:'Continue',cleared:'Cleared {n} of {m} levels',
        earn:'{r} per level',daily:'Up to {d} new levels a day',today:'Today: {n}/{d} levels',
        rulesT:'How it works',r1:'Clear a level to earn. Each level pays only once.',r2:'Levels open one after another.',
        r3:'When you fail (3 mistakes, full tray or no space), watch an ad to continue. If you leave, the level stays locked.',howlf:'LineFlow: removing part of your line counts as a mistake.',howar:'Arrow Masters: tapping an arrow that is blocked counts as a mistake.',r5:'Restart: every restart needs a short ad.',howtile:'Tile Royale: if the 7-slot tray fills up, you fail.',howblocks:'Block Puzzle 3D: if none of your blocks fit, you fail.',howjig:'Puzzle World: no failing. Hint needs an ad. Your own photos give no reward.',r4:'Hint and Undo: one ad each, once per level.',
        setup:'Games are not ready yet. Please try again later.',retry:'Retry',homeSub:'Earn {r} per level',earned:'Game reward'},
    bn:{title:'গেমস',sub:'খেলুন, লেভেল পার করুন, আসল টাকা আয় করুন',play:'খেলুন',cont:'চালিয়ে যান',cleared:'{m}টির মধ্যে {n}টি লেভেল পার',
        earn:'প্রতি লেভেলে {r}',daily:'দিনে সর্বোচ্চ {d}টি নতুন লেভেল',today:'আজ: {n}/{d} লেভেল',
        rulesT:'কীভাবে কাজ করে',r1:'লেভেল পার করলে আয়। প্রতিটি লেভেলে একবারই রিওয়ার্ড।',r2:'লেভেল একটার পর একটা খোলে।',
        r3:'ব্যর্থ হলে (৩টি ভুল, ট্রে ভরা বা জায়গা শেষ) চালিয়ে যেতে অ্যাড দেখুন। বেরিয়ে গেলে লেভেল লক থাকে।',howlf:'লাইনফ্লো: আঁকা লাইনের অংশ মুছলে একটি ভুল গোনা হয়।',howar:'অ্যারো মাস্টার্স: আটকে থাকা তীরে ট্যাপ করলে একটি ভুল গোনা হয়।',r5:'রিস্টার্ট: প্রতিবার রিস্টার্টে একটি ছোট অ্যাড দেখতে হয়।',howtile:'টাইল রয়্যাল: ৭ ঘরের ট্রে ভরে গেলে ব্যর্থ হবেন।',howblocks:'ব্লক পাজল 3D: কোনো ব্লক বসানোর জায়গা না থাকলে ব্যর্থ হবেন।',howjig:'পাজল ওয়ার্ল্ড: ব্যর্থ হওয়ার নিয়ম নেই। হিন্টে অ্যাড লাগে। নিজের ছবিতে রিওয়ার্ড নেই।',r4:'হিন্ট ও আনডু: প্রতিটির জন্য একটি অ্যাড, প্রতি লেভেলে একবার।',
        setup:'গেমস এখনো প্রস্তুত নয়। একটু পরে আবার চেষ্টা করুন।',retry:'আবার চেষ্টা',homeSub:'প্রতি লেভেলে {r} আয়',earned:'গেম রিওয়ার্ড'},
    hi:{title:'गेम्स',sub:'खेलें, लेवल पार करें और असली पैसे कमाएँ',play:'खेलें',cont:'जारी रखें',cleared:'{m} में से {n} लेवल पूरे',
        earn:'प्रति लेवल {r}',daily:'रोज़ अधिकतम {d} नए लेवल',today:'आज: {n}/{d} लेवल',
        rulesT:'यह कैसे काम करता है',r1:'लेवल पूरा करने पर कमाई। हर लेवल का इनाम सिर्फ एक बार।',r2:'लेवल एक के बाद एक खुलते हैं।',
        r3:'असफल होने पर (3 गलतियाँ, ट्रे भरना या जगह खत्म) जारी रखने के लिए विज्ञापन देखें। छोड़ देने पर लेवल लॉक रहता है।',howlf:'LineFlow: बनाई लाइन का हिस्सा हटाना एक गलती गिना जाता है।',howar:'Arrow Masters: रुके हुए तीर पर टैप करना एक गलती गिना जाता है।',r5:'रीस्टार्ट: हर रीस्टार्ट पर एक छोटा विज्ञापन देखना होगा।',howtile:'Tile Royale: 7 खानों की ट्रे भर जाए तो आप हार जाते हैं।',howblocks:'Block Puzzle 3D: कोई ब्लॉक न बैठे तो आप हार जाते हैं।',howjig:'Puzzle World: हारने का नियम नहीं। हिंट के लिए विज्ञापन चाहिए। अपनी फ़ोटो पर इनाम नहीं।',r4:'हिंट और अनडू: हर एक के लिए एक विज्ञापन, हर लेवल में एक बार।',
        setup:'गेम्स अभी तैयार नहीं हैं। कृपया बाद में कोशिश करें।',retry:'फिर कोशिश करें',homeSub:'प्रति लेवल {r} कमाएँ',earned:'गेम इनाम'},
    ur:{title:'گیمز',sub:'کھیلیں، لیول پار کریں اور اصل پیسے کمائیں',play:'کھیلیں',cont:'جاری رکھیں',cleared:'{m} میں سے {n} لیول مکمل',
        earn:'فی لیول {r}',daily:'روزانہ زیادہ سے زیادہ {d} نئے لیول',today:'آج: {n}/{d} لیول',
        rulesT:'یہ کیسے کام کرتا ہے',r1:'لیول مکمل کریں اور کمائیں۔ ہر لیول کا انعام صرف ایک بار۔',r2:'لیول ایک کے بعد ایک کھلتے ہیں۔',
        r3:'ناکام ہونے پر (3 غلطیاں، ٹرے بھرنا یا جگہ ختم) جاری رکھنے کے لیے اشتہار دیکھیں۔ چھوڑنے پر لیول لاک رہتا ہے۔',howlf:'LineFlow: بنائی ہوئی لائن کا حصہ ہٹانا ایک غلطی شمار ہوتا ہے۔',howar:'Arrow Masters: رکے ہوئے تیر پر ٹیپ کرنا ایک غلطی شمار ہوتا ہے۔',r5:'ری اسٹارٹ: ہر ری اسٹارٹ پر ایک مختصر اشتہار دیکھنا ہوگا۔',howtile:'Tile Royale: 7 خانوں کی ٹرے بھر جائے تو آپ ہار جاتے ہیں۔',howblocks:'Block Puzzle 3D: کوئی بلاک نہ بیٹھے تو آپ ہار جاتے ہیں۔',howjig:'Puzzle World: ہارنے کا اصول نہیں۔ ہنٹ کے لیے اشتہار چاہیے۔ اپنی تصویر پر انعام نہیں۔',r4:'اشارہ اور انڈو: ہر ایک کے لیے ایک اشتہار، ہر لیول میں ایک بار۔',
        setup:'گیمز ابھی تیار نہیں۔ بعد میں کوشش کریں۔',retry:'دوبارہ کوشش',homeSub:'فی لیول {r} کمائیں',earned:'گیم انعام'},
    ar:{title:'الألعاب',sub:'العب واجتز المستويات واكسب مالًا حقيقيًا',play:'العب',cont:'متابعة',cleared:'تم اجتياز {n} من {m} مستوى',
        earn:'{r} لكل مستوى',daily:'حتى {d} مستوى جديد يوميًا',today:'اليوم: {n}/{d} مستوى',
        rulesT:'كيف تعمل',r1:'أنهِ المستوى لتربح. كل مستوى يُكافأ مرة واحدة فقط.',r2:'تُفتح المستويات واحدًا تلو الآخر.',
        r3:'عند الفشل (3 أخطاء أو امتلاء الصينية أو نفاد المساحة) شاهد إعلانًا للمتابعة. إذا غادرت يبقى المستوى مقفلًا.',howlf:'LineFlow: إزالة جزء من خطك تُحتسب خطأً.',howar:'Arrow Masters: الضغط على سهم محجوب يُحتسب خطأً.',r5:'إعادة البدء: كل إعادة تحتاج إلى إعلان قصير.',howtile:'Tile Royale: إذا امتلأت الصينية ذات 7 خانات فإنك تخسر.',howblocks:'Block Puzzle 3D: إذا لم تتسع أي كتلة فإنك تخسر.',howjig:'Puzzle World: لا خسارة. التلميح يحتاج إعلانًا. صورك الخاصة لا تمنح مكافأة.',r4:'التلميح والتراجع: إعلان لكل منهما، مرة واحدة لكل مستوى.',
        setup:'الألعاب غير جاهزة بعد. حاول لاحقًا.',retry:'إعادة المحاولة',homeSub:'اكسب {r} لكل مستوى',earned:'مكافأة اللعبة'},
    fr:{title:'Jeux',sub:'Jouez, passez des niveaux et gagnez de l\'argent réel',play:'Jouer',cont:'Continuer',cleared:'{n} niveaux sur {m} terminés',
        earn:'{r} par niveau',daily:'Jusqu\'à {d} nouveaux niveaux par jour',today:'Aujourd\'hui : {n}/{d} niveaux',
        rulesT:'Comment ça marche',r1:'Terminez un niveau pour gagner. Chaque niveau ne paie qu\'une fois.',r2:'Les niveaux s\'ouvrent l\'un après l\'autre.',
        r3:'En cas d\'échec (3 erreurs, plateau plein ou plus de place), regardez une pub pour continuer. Si vous quittez, le niveau reste verrouillé.',howlf:'LineFlow : effacer une partie de votre ligne compte comme une erreur.',howar:'Arrow Masters : toucher une flèche bloquée compte comme une erreur.',r5:'Recommencer : chaque redémarrage demande une courte pub.',howtile:'Tile Royale : si le plateau de 7 cases est plein, vous échouez.',howblocks:'Block Puzzle 3D : si aucun bloc ne rentre, vous échouez.',howjig:'Puzzle World : pas d\'échec. L\'indice demande une pub. Vos photos ne rapportent rien.',r4:'Indice et Annuler : une pub chacun, une fois par niveau.',
        setup:'Les jeux ne sont pas encore prêts. Réessayez plus tard.',retry:'Réessayer',homeSub:'Gagnez {r} par niveau',earned:'Récompense de jeu'},
    es:{title:'Juegos',sub:'Juega, supera niveles y gana dinero real',play:'Jugar',cont:'Continuar',cleared:'{n} de {m} niveles superados',
        earn:'{r} por nivel',daily:'Hasta {d} niveles nuevos al día',today:'Hoy: {n}/{d} niveles',
        rulesT:'Cómo funciona',r1:'Supera un nivel para ganar. Cada nivel paga una sola vez.',r2:'Los niveles se abren uno tras otro.',
        r3:'Si fallas (3 errores, bandeja llena o sin espacio), mira un anuncio para continuar. Si sales, el nivel queda bloqueado.',howlf:'LineFlow: quitar parte de tu línea cuenta como un error.',howar:'Arrow Masters: tocar una flecha bloqueada cuenta como un error.',r5:'Reiniciar: cada reinicio requiere un anuncio corto.',howtile:'Tile Royale: si la bandeja de 7 huecos se llena, fallas.',howblocks:'Block Puzzle 3D: si ningún bloque cabe, fallas.',howjig:'Puzzle World: no se falla. La pista necesita un anuncio. Tus fotos no dan recompensa.',r4:'Pista y Deshacer: un anuncio cada uno, una vez por nivel.',
        setup:'Los juegos aún no están listos. Inténtalo más tarde.',retry:'Reintentar',homeSub:'Gana {r} por nivel',earned:'Recompensa de juego'},
    id:{title:'Game',sub:'Main, selesaikan level, dan dapatkan uang sungguhan',play:'Main',cont:'Lanjutkan',cleared:'{n} dari {m} level selesai',
        earn:'{r} per level',daily:'Maksimal {d} level baru per hari',today:'Hari ini: {n}/{d} level',
        rulesT:'Cara kerja',r1:'Selesaikan level untuk dapat penghasilan. Tiap level hanya dibayar sekali.',r2:'Level terbuka satu per satu.',
        r3:'Jika gagal (3 kesalahan, baki penuh, atau tak ada ruang), tonton iklan untuk melanjutkan. Jika keluar, level tetap terkunci.',howlf:'LineFlow: menghapus bagian garis dihitung sebagai kesalahan.',howar:'Arrow Masters: mengetuk panah yang terhalang dihitung sebagai kesalahan.',r5:'Ulangi: setiap pengulangan perlu iklan singkat.',howtile:'Tile Royale: jika baki 7 slot penuh, Anda gagal.',howblocks:'Block Puzzle 3D: jika tidak ada blok yang muat, Anda gagal.',howjig:'Puzzle World: tidak ada kegagalan. Petunjuk perlu iklan. Foto sendiri tidak memberi hadiah.',r4:'Petunjuk dan Urungkan: satu iklan untuk masing-masing, sekali per level.',
        setup:'Game belum siap. Coba lagi nanti.',retry:'Coba lagi',homeSub:'Dapatkan {r} per level',earned:'Hadiah game'},
    tr:{title:'Oyunlar',sub:'Oyna, seviyeleri geç, gerçek para kazan',play:'Oyna',cont:'Devam et',cleared:'{m} seviyeden {n} tanesi tamam',
        earn:'Seviye başına {r}',daily:'Günde en fazla {d} yeni seviye',today:'Bugün: {n}/{d} seviye',
        rulesT:'Nasıl çalışır',r1:'Kazanmak için seviyeyi geç. Her seviye yalnızca bir kez ödenir.',r2:'Seviyeler birbiri ardına açılır.',
        r3:'Başarısız olunca (3 hata, dolu tepsi veya yer kalmaması) devam etmek için reklam izleyin. Çıkarsanız seviye kilitli kalır.',howlf:'LineFlow: çizginin bir kısmını silmek hata sayılır.',howar:'Arrow Masters: engellenmiş bir oka dokunmak hata sayılır.',r5:'Yeniden başlat: her yeniden başlatma kısa bir reklam gerektirir.',howtile:'Tile Royale: 7 gözlü tepsi dolarsa kaybedersiniz.',howblocks:'Block Puzzle 3D: hiçbir blok sığmazsa kaybedersiniz.',howjig:'Puzzle World: kaybetme yok. İpucu reklam ister. Kendi fotoğraflarınız ödül vermez.',r4:'İpucu ve Geri al: her biri için bir reklam, seviye başına bir kez.',
        setup:'Oyunlar henüz hazır değil. Lütfen sonra tekrar deneyin.',retry:'Tekrar dene',homeSub:'Seviye başına {r} kazan',earned:'Oyun ödülü'},
    pt:{title:'Jogos',sub:'Jogue, passe de nível e ganhe dinheiro real',play:'Jogar',cont:'Continuar',cleared:'{n} de {m} níveis concluídos',
        earn:'{r} por nível',daily:'Até {d} níveis novos por dia',today:'Hoje: {n}/{d} níveis',
        rulesT:'Como funciona',r1:'Conclua um nível para ganhar. Cada nível paga apenas uma vez.',r2:'Os níveis abrem um após o outro.',
        r3:'Se falhar (3 erros, bandeja cheia ou sem espaço), assista a um anúncio para continuar. Se sair, o nível fica bloqueado.',howlf:'LineFlow: remover parte da linha conta como erro.',howar:'Arrow Masters: tocar numa seta bloqueada conta como erro.',r5:'Reiniciar: cada reinício precisa de um anúncio curto.',howtile:'Tile Royale: se a bandeja de 7 espaços encher, você falha.',howblocks:'Block Puzzle 3D: se nenhum bloco couber, você falha.',howjig:'Puzzle World: não há falha. A dica precisa de anúncio. Fotos próprias não dão recompensa.',r4:'Dica e Desfazer: um anúncio para cada, uma vez por nível.',
        setup:'Os jogos ainda não estão prontos. Tente mais tarde.',retry:'Tentar de novo',homeSub:'Ganhe {r} por nível',earned:'Recompensa do jogo'}
  };
  const lang = ()=>{ try{ return D[S.lang] ? S.lang : 'en'; }catch(e){ return 'en'; } };
  function gt(k,v){
    let s=(D[lang()]||D.en)[k]; if(s==null) s=D.en[k]; if(s==null) return k;
    if(v) for(const x in v) s=s.split('{'+x+'}').join(v[x]);
    return s;
  }
  const money = n => '$'+(+n||0).toFixed(3).replace(/0+$/,'').replace(/\.$/,'.0');
  const esc = s => String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const ICON = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="6" width="20" height="12" rx="4"/><path d="M6 12h4M8 10v4"/><circle cx="15.5" cy="11" r=".9" fill="currentColor"/><circle cx="18" cy="13" r=".9" fill="currentColor"/></svg>';
  try{ if(typeof NAV_ICONS==='object') NAV_ICONS.games = ICON; }catch(e){}
  window.ezGamesT = gt;

  const st = id => (S.games && S.games[id]) || null;

  // ── Home কার্ড ──
  window.gamesHomeCard = function(){
    const g = st('lineflow');
    const r = g && g.ok ? g.reward : 0.002;
    return `<button class="hx-qzhome" data-page="games">
      <span class="hx-qzhi"><b class="hx-qzemo">🎮</b></span>
      <span class="hx-qzht"><b>${esc(gt('title'))}</b><small>${esc(gt('homeSub',{r:money(r)}))}</small></span>
      <span class="hx-qzhg">›</span>
    </button>`;
  };

  // ── Games পেজ (তালিকা) ──
  window.buildGamesPage = function(){
    if(S.page==='gameplay'){
      return `<div class="hx-qz"><div style="text-align:center;padding:40px 0"><div class="sp" style="margin:0 auto"></div></div></div>`;
    }
    // কার্ডগুলো অফারওয়াল (CPA wall) কার্ডের মতো: রঙিন গ্রেডিয়েন্ট, ব্যাজ, লোগো, নাম, আয়, তীর। ক্লিক করলে গেম অ্যাপের ভেতরেই খোলে
    const cards = EZ_GAMES.map((gm,idx)=>{
      const s = st(gm.id), ds = GM_DECOR[gm.id]||GM_DECOR.lineflow;
      const badge = ds.badge ? `<div class="gmc-badge gmc-b-${ds.badge}">${ds.badge==='hot'?'🔥 HOT':ds.badge==='new'?'✨ NEW':'⭐ TOP'}</div>` : '';
      let info, click;
      if(!s){
        info = `<div class="gmc-sp"><div class="sp" style="margin:0"></div></div>`; click = '';
      } else if(!s.ok){
        info = `<div class="gmc-lv">${esc(gt('setup'))}</div><div class="gmc-retry">${esc(gt('retry'))}</div>`; click = `gamesReload()`;
      } else {
        const pct = Math.min(100, Math.round((s.cleared||0)/(s.max_level||1)*100));
        info = `<div class="gmc-lv">${esc(gt('cleared',{n:s.cleared||0,m:s.max_level}))}</div>
          <div class="gmc-prog"><i style="width:${pct}%"></i></div>
          <div class="gmc-earn">💰 ${esc(gt('earn',{r:'§'})).replace('§','<span>'+esc(money(s.reward))+'</span>')}</div>
          <div class="gmc-today">📅 ${esc(gt('today',{n:(s.daily_max-s.daily_left),d:s.daily_max}))}</div>`;
        click = `gamesOpen('${gm.id}')`;
      }
      return `<div class="gmc" ${click?`onclick="${click}"`:''} role="button" style="--gmc-grad:${ds.grad};--gmc-shadow:${ds.shadow}">
        <div class="gmc-glow"></div>${badge}
        <div class="gmc-icon"><img src="${esc(gm.img)}" alt="" onload="this.parentNode.classList.add('hasimg')" onerror="this.remove()"><b>${gm.emoji}</b></div>
        <div class="gmc-body"><div class="gmc-name">${esc(gm.title)}</div>${info}</div>
        <div class="gmc-arrow">›</div></div>`;
    }).join('');
    const hows = EZ_GAMES.map(gm=>`<li>${esc(gt(gm.how))}</li>`).join('');
    return `<div class="hx-qz">
      <div class="hx-qzhead"><div class="hx-qzt">🎮 ${esc(gt('title'))}</div><div class="hx-qzs">${esc(gt('sub'))}</div></div>
      <div class="gmc-grid">${cards}</div>
      <div class="hx-qzcard gm-rules"><div class="gm-rt">${esc(gt('rulesT'))}</div>
        <ul><li>${esc(gt('r1'))}</li><li>${esc(gt('r2'))}</li><li>${esc(gt('r3'))}</li><li>${esc(gt('r4'))}</li><li>${esc(gt('r5'))}</li></ul>
        <ul class="gm-hows">${hows}</ul></div>
    </div>`;
  };

  // ── অবস্থা লোড (সার্ভার থেকে) ──
  let loading=false, loadedAt=0;
  async function loadStates(force){
    if(!S.user || loading) return;
    if(!force && S.games && Date.now()-loadedAt<20000) return;
    loading=true;
    S.games = S.games || {};
    try{
      for(const gm of EZ_GAMES){
        try{
          const {data,error} = await sb.rpc('game_state',{p_game:gm.id});
          S.games[gm.id] = (error||!data||data.ok!==true) ? {ok:false} : data;
        }catch(e){ S.games[gm.id] = {ok:false}; }
      }
    } finally { loading=false; loadedAt=Date.now(); }
    if(S.page==='games') render();
  }
  window.gamesInit = function(){ loadStates(false); };
  window.gamesReload = function(){ S.games=null; loadedAt=0; render(); loadStates(true); };
  window.gamesOpen = function(id){
    const s = st(id);
    if(!s || !s.ok){ toast(gt('setup'),'w'); return; }
    S.gameId = id; S.page='gameplay'; render(); window.scrollTo(0,0);
    try{ trackEvent('game_open',{game:id}); }catch(e){}
  };

  // ── গেম overlay (render() হলেও টিকে থাকে) ──
  function syncOverlay(){
    const open = !!(S.user && S.page==='gameplay' && S.gameId);
    let ov = document.getElementById('gmOv');
    if(!open){ if(ov) ov.remove(); document.body.classList.remove('gm-open'); return; }
    if(ov && ov.dataset.g===S.gameId) return;
    if(ov) ov.remove();
    const gm = EZ_GAMES.find(x=>x.id===S.gameId);
    if(!gm){ S.page='games'; return; }
    ov = document.createElement('div');
    ov.id='gmOv'; ov.dataset.g=gm.id;
    ov.innerHTML = `<div class="gm-bar"><button class="gm-back" id="gmBack" aria-label="Back">‹</button><span class="gm-tt">${gm.emoji} ${esc(gm.title)}</span></div>
      <div class="gm-ldr"><div class="sp" style="margin:0"></div></div>
      <iframe id="gmFrame" class="gm-frame" src="${esc(gm.src)}?lang=${encodeURIComponent(lang())}&v=37" allow="autoplay" title="${esc(gm.title)}"></iframe>`;
    document.body.appendChild(ov);
    document.body.classList.add('gm-open');
    document.getElementById('gmBack').onclick = ()=>{ S.page='games'; render(); window.scrollTo(0,0); };
  }
  (function hookRender(){
    const _r = window.render;
    if(typeof _r!=='function') return;
    window.render = function(){
      const out = _r.apply(this, arguments);
      try{ syncOverlay(); }catch(e){}
      return out;
    };
  })();

  // ── অ্যাড ──
  let lastInt = 0;
  async function gmInterstitial(){
    const AdMob = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.AdMob;
    if(!AdMob) return;
    if(Date.now()-lastInt < 30000) return;           // দুই অ্যাডের মাঝে ন্যূনতম ৩০ সেকেন্ড
    lastInt = Date.now();
    try{ _lastInterstitialAt = Date.now(); _autoLastAt = Date.now(); }catch(e){}   // অটো-অ্যাড টাইমারও রিসেট
    try{
      await AdMob.prepareInterstitial({ adId: ADMOB_INTERSTITIAL_UNIT_ID });
      await AdMob.showInterstitial();
    }catch(e){ console.warn('game interstitial failed', e); }
  }
  function gmRewarded(){
    return new Promise(res=>{
      S.adActive = true;
      let done=false; const fin=v=>{ if(done) return; done=true; S.adActive=false; res(v); };
      try{ showRewardedAd(()=>fin(true), ()=>fin(false)); }catch(e){ fin(false); }
    });
  }

  // ── গেম ↔ অ্যাপ বার্তা ──
  window.addEventListener('message', async ev=>{
    const fr = document.getElementById('gmFrame');
    if(!fr || ev.source!==fr.contentWindow) return;
    const m = ev.data;
    if(!m || m.lfx!==1 || !m.id) return;
    const gid = S.gameId;
    const reply = o=>{ try{ const f=document.getElementById('gmFrame'); if(f&&f.contentWindow) f.contentWindow.postMessage(Object.assign({lfx:1,re:m.id},o),'*'); }catch(e){} };
    try{
      switch(m.type){
        case 'hello': {
          const {data,error} = await sb.rpc('game_state',{p_game:gid});
          if(error||!data||data.ok!==true) return reply({ok:false,error:'STATE'});
          S.games = S.games||{}; S.games[gid]=data;
          return reply(Object.assign({},data,{lang:lang()}));
        }
        case 'complete': {
          const lv = parseInt(m.level,10);
          const {data,error} = await sb.rpc('game_level_complete',{p_game:gid,p_level:lv});
          if(error||!data) return reply({ok:false,error:'NET'});
          if(data.ok && S.games && S.games[gid]){
            S.games[gid].cleared = Math.max(S.games[gid].cleared||0, data.cleared||0);
            if(typeof data.daily_left==='number') S.games[gid].daily_left = data.daily_left;
          }
          return reply(data);
        }
        case 'lock': case 'unlock': {
          const lv = parseInt(m.level,10);
          const {data,error} = await sb.rpc(m.type==='lock'?'game_lock_level':'game_unlock_level',{p_game:gid,p_level:lv});
          if(error||!data) return reply({ok:false,error:'NET'});
          return reply(data);
        }
        case 'ad': {
          const ok = await gmRewarded();
          return reply({ok});
        }
        case 'interstitial': {
          gmInterstitial();
          return reply({ok:true});
        }
        case 'rewarded_credit': {
          const amt = parseFloat(m.amount)||0;
          if(amt>0){
            await ezApplyLocalReward(amt);
            toast('🎮 '+gt('earned')+' +'+money(amt),'s',2200);
            try{ trackEvent('game_level',{game:gid,level:m.level}); }catch(e){}
          }
          return reply({ok:true});
        }
        default: return reply({ok:false,error:'UNKNOWN'});
      }
    }catch(e){ reply({ok:false,error:'EXC'}); }
  });
})();

