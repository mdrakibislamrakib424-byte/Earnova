/* ═══════════════════════════════════════════════════════════════
   Cash Dollar — গেমের সাধারণ ব্রিজ (games/common.js)
   গেম HTML গুলো iframe-এ চলে। রিওয়ার্ড/অ্যাড/লক সব অ্যাপ+সার্ভার করে; গেম শুধু বার্তা পাঠায়।
   অ্যাপ ছাড়া সরাসরি খুললে ডেমো মোড (রিওয়ার্ড নেই, নকল অ্যাড)।
   ব্যবহার: GM.init('gameId', totalLevels, {extra i18n}) → await GM.hello() → ...
   ═══════════════════════════════════════════════════════════════ */
(function(){
const COMMON={"en":{"lvl":"Level","today":"Today","undo":"Undo","hint":"Hint","levels":"Levels","restart":"Restart","close":"Close","sel":"Select level","cleared":"Level cleared","saving":"Saving…","earned":"+{r} added to your balance.","replay":"You already got the reward for this level.","retry":"Retry","next":"Next","last":"All {n} levels done! You are a legend!","dlT":"Daily limit reached","dlD":"You have played {n} new levels today. Come back tomorrow for more, or replay earlier levels (no reward).","failD":"Watch a short ad to continue from where you stopped. If you leave, this level stays locked.","failBtn":"▶ Watch ad & continue","leave":"Leave","lockT":"Level locked","lockD":"Watch a short ad to unlock this level. It will restart from the beginning.","lockBtn":"▶ Watch ad & unlock","watch":"▶ Watch ad","cancel":"Cancel","adFail":"Ad is not available right now. Please try again.","used":"Already used on this level","first":"Finish the earlier levels first","dayDone":"Daily limit reached — come back tomorrow","saveFail":"Could not save your progress. Check your connection and retry.","initFail":"Could not load the game. Check your connection and retry.","noHint":"No hint available right now","demo":"Demo ad…","settings":"Settings","home":"Home","askToolT":"Use {x}","askToolD":"Watch a short ad to use {x}. One per level.","hammer":"Hammer","shuffle":"Shuffle"},"bn":{"lvl":"লেভেল","today":"আজ","undo":"আনডু","hint":"হিন্ট","levels":"লেভেল","restart":"রিস্টার্ট","close":"বন্ধ","sel":"লেভেল বাছুন","cleared":"লেভেল পার","saving":"সেভ হচ্ছে…","earned":"+{r} আপনার ব্যালেন্সে যোগ হয়েছে।","replay":"এই লেভেলের রিওয়ার্ড আপনি আগেই পেয়েছেন।","retry":"আবার চেষ্টা","next":"পরের","last":"সব {n}টি লেভেল শেষ! আপনি একজন কিংবদন্তি!","dlT":"দৈনিক সীমা শেষ","dlD":"আজ আপনি {n}টি নতুন লেভেল খেলেছেন। আরও খেলতে কাল আসুন, অথবা আগের লেভেল আবার খেলুন (রিওয়ার্ড নেই)।","failD":"যেখানে থেমেছিলেন সেখান থেকে চালাতে একটি ছোট অ্যাড দেখুন। চলে গেলে এই লেভেল লক থাকবে।","failBtn":"▶ অ্যাড দেখে চালিয়ে যান","leave":"বেরিয়ে যান","lockT":"লেভেল লক","lockD":"এই লেভেল খুলতে একটি ছোট অ্যাড দেখুন। এটি শুরু থেকে আবার চলবে।","lockBtn":"▶ অ্যাড দেখে আনলক করুন","watch":"▶ অ্যাড দেখুন","cancel":"বাতিল","adFail":"এখন অ্যাড পাওয়া যাচ্ছে না। আবার চেষ্টা করুন।","used":"এই লেভেলে আগেই ব্যবহার হয়েছে","first":"আগে আগের লেভেলগুলো শেষ করুন","dayDone":"দৈনিক সীমা শেষ — কাল আবার আসুন","saveFail":"অগ্রগতি সেভ করা যায়নি। ইন্টারনেট দেখে আবার চেষ্টা করুন।","initFail":"গেম লোড করা যায়নি। ইন্টারনেট দেখে আবার চেষ্টা করুন।","noHint":"এখন কোনো হিন্ট নেই","demo":"ডেমো অ্যাড…","settings":"সেটিংস","home":"হোম","askToolT":"{x} ব্যবহার করুন","askToolD":"{x} ব্যবহার করতে একটি ছোট অ্যাড দেখুন। প্রতি লেভেলে একবার।","hammer":"হ্যামার","shuffle":"শাফল"},"hi":{"lvl":"लेवल","today":"आज","undo":"अनडू","hint":"हिंट","levels":"लेवल","restart":"रीस्टार्ट","close":"बंद","sel":"लेवल चुनें","cleared":"लेवल पूरा","saving":"सेव हो रहा है…","earned":"+{r} आपके बैलेंस में जुड़ गए।","replay":"इस लेवल का इनाम आप पहले ही पा चुके हैं।","retry":"फिर कोशिश करें","next":"अगला","last":"सभी {n} लेवल पूरे! आप लेजेंड हैं!","dlT":"दैनिक सीमा पूरी","dlD":"आज आपने {n} नए लेवल खेले। और खेलने के लिए कल आएँ, या पुराने लेवल दोबारा खेलें (इनाम नहीं)।","failD":"जहाँ रुके थे वहीं से जारी रखने के लिए एक छोटा विज्ञापन देखें। छोड़ने पर यह लेवल लॉक रहेगा।","failBtn":"▶ विज्ञापन देखें और जारी रखें","leave":"छोड़ें","lockT":"लेवल लॉक","lockD":"इस लेवल को खोलने के लिए एक छोटा विज्ञापन देखें। यह शुरू से दोबारा चलेगा।","lockBtn":"▶ विज्ञापन देखें और खोलें","watch":"▶ विज्ञापन देखें","cancel":"रद्द करें","adFail":"अभी विज्ञापन उपलब्ध नहीं है। फिर कोशिश करें।","used":"इस लेवल में पहले ही इस्तेमाल हो चुका","first":"पहले पिछले लेवल पूरे करें","dayDone":"दैनिक सीमा पूरी — कल आएँ","saveFail":"प्रगति सेव नहीं हो सकी। कनेक्शन जाँचकर फिर कोशिश करें।","initFail":"गेम लोड नहीं हो सका। कनेक्शन जाँचकर फिर कोशिश करें।","noHint":"अभी कोई हिंट उपलब्ध नहीं","demo":"डेमो विज्ञापन…","settings":"सेटिंग्स","home":"होम","askToolT":"{x} इस्तेमाल करें","askToolD":"{x} इस्तेमाल करने के लिए एक छोटा विज्ञापन देखें। हर लेवल में एक बार।","hammer":"हथौड़ा","shuffle":"शफ़ल"},"ur":{"lvl":"لیول","today":"آج","undo":"انڈو","hint":"اشارہ","levels":"لیول","restart":"ری اسٹارٹ","close":"بند","sel":"لیول منتخب کریں","cleared":"لیول مکمل","saving":"محفوظ ہو رہا ہے…","earned":"+{r} آپ کے بیلنس میں شامل ہو گئے۔","replay":"اس لیول کا انعام آپ پہلے ہی لے چکے ہیں۔","retry":"دوبارہ کوشش","next":"اگلا","last":"تمام {n} لیول مکمل! آپ لیجنڈ ہیں!","dlT":"روزانہ حد پوری","dlD":"آج آپ نے {n} نئے لیول کھیلے۔ مزید کے لیے کل آئیں، یا پرانے لیول دوبارہ کھیلیں (انعام نہیں)۔","failD":"جہاں رکے تھے وہیں سے جاری رکھنے کے لیے ایک مختصر اشتہار دیکھیں۔ چھوڑنے پر یہ لیول لاک رہے گا۔","failBtn":"▶ اشتہار دیکھیں اور جاری رکھیں","leave":"چھوڑیں","lockT":"لیول لاک","lockD":"اس لیول کو کھولنے کے لیے ایک مختصر اشتہار دیکھیں۔ یہ شروع سے دوبارہ چلے گا۔","lockBtn":"▶ اشتہار دیکھیں اور کھولیں","watch":"▶ اشتہار دیکھیں","cancel":"منسوخ","adFail":"ابھی اشتہار دستیاب نہیں۔ دوبارہ کوشش کریں۔","used":"اس لیول میں پہلے ہی استعمال ہو چکا","first":"پہلے پچھلے لیول مکمل کریں","dayDone":"روزانہ حد پوری — کل آئیں","saveFail":"پیش رفت محفوظ نہیں ہو سکی۔ کنیکشن چیک کر کے دوبارہ کوشش کریں۔","initFail":"گیم لوڈ نہیں ہو سکا۔ کنیکشن چیک کر کے دوبارہ کوشش کریں۔","noHint":"ابھی کوئی اشارہ دستیاب نہیں","demo":"ڈیمو اشتہار…","settings":"سیٹنگز","home":"ہوم","askToolT":"{x} استعمال کریں","askToolD":"{x} استعمال کرنے کے لیے ایک مختصر اشتہار دیکھیں۔ ہر لیول میں ایک بار۔","hammer":"ہتھوڑا","shuffle":"شفل"},"ar":{"lvl":"المستوى","today":"اليوم","undo":"تراجع","hint":"تلميح","levels":"المستويات","restart":"إعادة","close":"إغلاق","sel":"اختر المستوى","cleared":"تم اجتياز المستوى","saving":"جارٍ الحفظ…","earned":"+{r} أُضيفت إلى رصيدك.","replay":"لقد حصلت بالفعل على مكافأة هذا المستوى.","retry":"إعادة المحاولة","next":"التالي","last":"أنهيت كل المستويات ({n})! أنت أسطورة!","dlT":"بلغت الحد اليومي","dlD":"لعبت {n} مستوى جديدًا اليوم. عد غدًا للمزيد، أو أعد لعب مستويات سابقة (بلا مكافأة).","failD":"شاهد إعلانًا قصيرًا للمتابعة من حيث توقفت. إذا غادرت يبقى هذا المستوى مقفلًا.","failBtn":"▶ شاهد إعلانًا وتابع","leave":"مغادرة","lockT":"المستوى مقفل","lockD":"شاهد إعلانًا قصيرًا لفتح هذا المستوى. سيبدأ من جديد.","lockBtn":"▶ شاهد إعلانًا وافتح","watch":"▶ شاهد الإعلان","cancel":"إلغاء","adFail":"الإعلان غير متاح الآن. حاول مجددًا.","used":"استُخدم بالفعل في هذا المستوى","first":"أنهِ المستويات السابقة أولًا","dayDone":"بلغت الحد اليومي — عد غدًا","saveFail":"تعذّر حفظ تقدمك. تحقق من الاتصال وحاول مجددًا.","initFail":"تعذّر تحميل اللعبة. تحقق من الاتصال وحاول مجددًا.","noHint":"لا يوجد تلميح متاح الآن","demo":"إعلان تجريبي…","settings":"الإعدادات","home":"الرئيسية","askToolT":"استخدم {x}","askToolD":"شاهد إعلانًا قصيرًا لاستخدام {x}. مرة واحدة لكل مستوى.","hammer":"المطرقة","shuffle":"خلط"},"fr":{"lvl":"Niveau","today":"Aujourd'hui","undo":"Annuler","hint":"Indice","levels":"Niveaux","restart":"Recommencer","close":"Fermer","sel":"Choisir un niveau","cleared":"Niveau réussi","saving":"Enregistrement…","earned":"+{r} ajoutés à votre solde.","replay":"Vous avez déjà reçu la récompense de ce niveau.","retry":"Réessayer","next":"Suivant","last":"Les {n} niveaux sont terminés ! Vous êtes une légende !","dlT":"Limite du jour atteinte","dlD":"Vous avez joué {n} nouveaux niveaux aujourd'hui. Revenez demain, ou rejouez des niveaux précédents (sans récompense).","failD":"Regardez une courte pub pour continuer là où vous vous êtes arrêté. Si vous partez, ce niveau reste verrouillé.","failBtn":"▶ Voir la pub et continuer","leave":"Quitter","lockT":"Niveau verrouillé","lockD":"Regardez une courte pub pour déverrouiller ce niveau. Il recommencera depuis le début.","lockBtn":"▶ Voir la pub et déverrouiller","watch":"▶ Voir la pub","cancel":"Annuler","adFail":"Pub indisponible pour le moment. Réessayez.","used":"Déjà utilisé sur ce niveau","first":"Terminez d'abord les niveaux précédents","dayDone":"Limite du jour atteinte — revenez demain","saveFail":"Impossible d'enregistrer votre progression. Vérifiez la connexion et réessayez.","initFail":"Impossible de charger le jeu. Vérifiez la connexion et réessayez.","noHint":"Aucun indice disponible pour le moment","demo":"Pub de test…","settings":"Réglages","home":"Accueil","askToolT":"Utiliser : {x}","askToolD":"Regardez une courte pub pour utiliser « {x} ». Une fois par niveau.","hammer":"Marteau","shuffle":"Mélanger"},"es":{"lvl":"Nivel","today":"Hoy","undo":"Deshacer","hint":"Pista","levels":"Niveles","restart":"Reiniciar","close":"Cerrar","sel":"Elegir nivel","cleared":"Nivel superado","saving":"Guardando…","earned":"+{r} añadidos a tu saldo.","replay":"Ya recibiste la recompensa de este nivel.","retry":"Reintentar","next":"Siguiente","last":"¡Los {n} niveles completados! ¡Eres una leyenda!","dlT":"Límite diario alcanzado","dlD":"Hoy jugaste {n} niveles nuevos. Vuelve mañana, o repite niveles anteriores (sin recompensa).","failD":"Mira un anuncio corto para continuar donde lo dejaste. Si sales, este nivel queda bloqueado.","failBtn":"▶ Ver anuncio y continuar","leave":"Salir","lockT":"Nivel bloqueado","lockD":"Mira un anuncio corto para desbloquear este nivel. Empezará desde el principio.","lockBtn":"▶ Ver anuncio y desbloquear","watch":"▶ Ver anuncio","cancel":"Cancelar","adFail":"El anuncio no está disponible ahora. Inténtalo de nuevo.","used":"Ya usado en este nivel","first":"Termina antes los niveles anteriores","dayDone":"Límite diario alcanzado — vuelve mañana","saveFail":"No se pudo guardar tu progreso. Revisa la conexión e inténtalo de nuevo.","initFail":"No se pudo cargar el juego. Revisa la conexión e inténtalo de nuevo.","noHint":"No hay pistas disponibles ahora","demo":"Anuncio de prueba…","settings":"Ajustes","home":"Inicio","askToolT":"Usar {x}","askToolD":"Mira un anuncio corto para usar «{x}». Una vez por nivel.","hammer":"Martillo","shuffle":"Mezclar"},"id":{"lvl":"Level","today":"Hari ini","undo":"Urungkan","hint":"Petunjuk","levels":"Level","restart":"Ulangi","close":"Tutup","sel":"Pilih level","cleared":"Level selesai","saving":"Menyimpan…","earned":"+{r} ditambahkan ke saldo Anda.","replay":"Anda sudah mendapat hadiah level ini.","retry":"Coba lagi","next":"Berikutnya","last":"Semua {n} level selesai! Kamu legenda!","dlT":"Batas harian tercapai","dlD":"Hari ini Anda memainkan {n} level baru. Kembali besok, atau mainkan ulang level sebelumnya (tanpa hadiah).","failD":"Tonton iklan singkat untuk melanjutkan dari tempat Anda berhenti. Jika keluar, level ini tetap terkunci.","failBtn":"▶ Tonton iklan & lanjutkan","leave":"Keluar","lockT":"Level terkunci","lockD":"Tonton iklan singkat untuk membuka level ini. Level akan mulai dari awal.","lockBtn":"▶ Tonton iklan & buka","watch":"▶ Tonton iklan","cancel":"Batal","adFail":"Iklan belum tersedia. Coba lagi.","used":"Sudah dipakai di level ini","first":"Selesaikan level sebelumnya dulu","dayDone":"Batas harian tercapai — kembali besok","saveFail":"Kemajuan tidak bisa disimpan. Periksa koneksi dan coba lagi.","initFail":"Game tidak bisa dimuat. Periksa koneksi dan coba lagi.","noHint":"Belum ada petunjuk saat ini","demo":"Iklan uji…","settings":"Pengaturan","home":"Beranda","askToolT":"Gunakan {x}","askToolD":"Tonton iklan singkat untuk memakai {x}. Sekali per level.","hammer":"Palu","shuffle":"Acak"},"tr":{"lvl":"Seviye","today":"Bugün","undo":"Geri al","hint":"İpucu","levels":"Seviyeler","restart":"Yeniden","close":"Kapat","sel":"Seviye seç","cleared":"Seviye geçildi","saving":"Kaydediliyor…","earned":"+{r} bakiyenize eklendi.","replay":"Bu seviyenin ödülünü zaten aldınız.","retry":"Tekrar dene","next":"Sonraki","last":"{n} seviyenin hepsi bitti! Efsanesin!","dlT":"Günlük sınıra ulaşıldı","dlD":"Bugün {n} yeni seviye oynadınız. Yarın tekrar gelin ya da önceki seviyeleri yeniden oynayın (ödül yok).","failD":"Kaldığınız yerden devam etmek için kısa bir reklam izleyin. Çıkarsanız bu seviye kilitli kalır.","failBtn":"▶ Reklam izle ve devam et","leave":"Çık","lockT":"Seviye kilitli","lockD":"Bu seviyenin kilidini açmak için kısa bir reklam izleyin. Baştan başlayacak.","lockBtn":"▶ Reklam izle ve aç","watch":"▶ Reklam izle","cancel":"İptal","adFail":"Reklam şu an kullanılamıyor. Tekrar deneyin.","used":"Bu seviyede zaten kullanıldı","first":"Önce önceki seviyeleri bitirin","dayDone":"Günlük sınıra ulaşıldı — yarın gelin","saveFail":"İlerleme kaydedilemedi. Bağlantıyı kontrol edip tekrar deneyin.","initFail":"Oyun yüklenemedi. Bağlantıyı kontrol edip tekrar deneyin.","noHint":"Şu an ipucu yok","demo":"Deneme reklamı…","settings":"Ayarlar","home":"Ana sayfa","askToolT":"{x} kullan","askToolD":"{x} kullanmak için kısa bir reklam izleyin. Seviye başına bir kez.","hammer":"Çekiç","shuffle":"Karıştır"},"pt":{"lvl":"Nível","today":"Hoje","undo":"Desfazer","hint":"Dica","levels":"Níveis","restart":"Reiniciar","close":"Fechar","sel":"Escolher nível","cleared":"Nível concluído","saving":"Salvando…","earned":"+{r} adicionados ao seu saldo.","replay":"Você já recebeu a recompensa deste nível.","retry":"Tentar de novo","next":"Próximo","last":"Todos os {n} níveis concluídos! Você é uma lenda!","dlT":"Limite diário atingido","dlD":"Hoje você jogou {n} níveis novos. Volte amanhã ou jogue níveis anteriores de novo (sem recompensa).","failD":"Assista a um anúncio curto para continuar de onde parou. Se sair, este nível fica bloqueado.","failBtn":"▶ Ver anúncio e continuar","leave":"Sair","lockT":"Nível bloqueado","lockD":"Assista a um anúncio curto para desbloquear este nível. Ele recomeça do início.","lockBtn":"▶ Ver anúncio e desbloquear","watch":"▶ Ver anúncio","cancel":"Cancelar","adFail":"Anúncio indisponível agora. Tente novamente.","used":"Já usado neste nível","first":"Termine antes os níveis anteriores","dayDone":"Limite diário atingido — volte amanhã","saveFail":"Não foi possível salvar seu progresso. Verifique a conexão e tente novamente.","initFail":"Não foi possível carregar o jogo. Verifique a conexão e tente novamente.","noHint":"Nenhuma dica disponível agora","demo":"Anúncio de teste…","settings":"Ajustes","home":"Início","askToolT":"Usar {x}","askToolD":"Assista a um anúncio curto para usar {x}. Uma vez por nível.","hammer":"Martelo","shuffle":"Embaralhar"}};
const Q=new URLSearchParams(location.search);
const LANG=COMMON[Q.get('lang')]?Q.get('lang'):'en';
document.documentElement.lang=LANG;if(['ar','ur'].includes(LANG))document.documentElement.dir='rtl';
const EXTRA={};
const GM={LANG,game:'',total:0,standalone:window.parent===window,
  st:{cleared:0,locked:new Set(),dailyLeft:25,dailyMax:25,reward:0,max:0,ready:false}};
GM.addI18N=d=>{for(const l in d){EXTRA[l]=Object.assign(EXTRA[l]||{},d[l])}};
GM.t=(k,v)=>{let s=(EXTRA[LANG]&&EXTRA[LANG][k])??COMMON[LANG][k]??(EXTRA.en&&EXTRA.en[k])??COMMON.en[k]??k;
  if(v)for(const x in v)s=s.split('{'+x+'}').join(v[x]);return s};
GM.UP=s=>String(s).toLocaleUpperCase(LANG);
GM.sleep=ms=>new Promise(r=>setTimeout(r,ms));
GM.money=r=>'$'+(+r||0).toFixed(3).replace(/0+$/,'').replace(/\.$/,'.0');
const t=GM.t;
/* ── স্টাইল (প্রতিটি গেম CSS ভ্যারিয়েবল দিয়ে রঙ বদলাতে পারে) ── */
const css=document.createElement('style');
css.textContent=`.gm-md{position:fixed;inset:0;z-index:60;background:#000b;display:none;place-items:center;padding:18px}.gm-md.on{display:grid}
.gm-card{width:min(100%,360px);max-height:88vh;overflow:auto;text-align:center;background:var(--gm-card,#1d2350);color:var(--gm-fg,#fff);border:2px solid var(--gm-bd,#6f7fe0);border-radius:22px;padding:20px;box-shadow:0 16px 40px #000a;font-family:inherit}
.gm-card h2{margin:0 0 8px;font-size:22px;color:var(--gm-ac,#ffe071)}.gm-card p{margin:6px 0;font-size:15px;line-height:1.5;opacity:.92}
.gm-card .gm-err{color:#ff8fa3;min-height:1.2em;font-size:13px}.gm-card .gm-b{display:flex;flex-wrap:wrap;gap:10px;justify-content:center;margin-top:12px}
.gm-card button{font:inherit;font-weight:700;color:var(--gm-btnfg,#fff);border:0;border-radius:14px;padding:12px 16px;min-width:110px;background:var(--gm-btn,#3b4aa8);box-shadow:0 4px 0 #0006;cursor:pointer}
.gm-card button.p{background:var(--gm-pri,#ffc857);color:var(--gm-prifg,#12152e)}.gm-card button:disabled{opacity:.5}
.gm-toast{position:fixed;left:50%;bottom:90px;transform:translateX(-50%);background:#000d;color:#fff;padding:12px 20px;border-radius:24px;font:600 14px system-ui,sans-serif;z-index:70;pointer-events:none;max-width:88vw;text-align:center}
.gm-adb{font-size:10px;font-weight:800;background:#ffc857;color:#12152e;border-radius:6px;padding:1px 5px;margin-inline-start:5px;vertical-align:middle;line-height:1.3}`;
document.head.appendChild(css);
const md=document.createElement('div');md.className='gm-md';
md.innerHTML='<div class="gm-card"><h2></h2><p class="gm-d"></p><p class="gm-err"></p><div class="gm-b"></div></div>';
const mount=()=>document.body.appendChild(md);
if(document.body)mount();else addEventListener('DOMContentLoaded',mount);
const q=s=>md.querySelector(s);
GM.toast=m=>{const o=document.querySelector('.gm-toast');if(o)o.remove();const d=document.createElement('div');d.className='gm-toast';d.textContent=m;document.body.appendChild(d);setTimeout(()=>d.remove(),2400)};
GM.modal=o=>{q('h2').textContent=o.title||'';q('.gm-d').textContent=o.text||'';q('.gm-err').textContent='';
  const b=q('.gm-b');b.innerHTML='';
  (o.btns||[]).forEach(x=>{const el=document.createElement('button');el.textContent=x.t;if(x.pri)el.className='p';
    el.onclick=async()=>{if(x.keep){[...b.children].forEach(c=>c.disabled=true);await x.fn();[...b.children].forEach(c=>c.disabled=false)}else await x.fn()};b.appendChild(el)});
  md.classList.add('on')};
GM.closeModal=()=>md.classList.remove('on');
GM.modalOpen=()=>md.classList.contains('on');
GM.modalErr=m=>{q('.gm-err').textContent=m};
/* ── অ্যাপের সাথে বার্তা ── */
let rid=0;const pend=new Map();
addEventListener('message',e=>{if(e.source!==window.parent)return;const m=e.data;if(!m||m.lfx!==1||!m.re)return;
  const p=pend.get(m.re);if(p){pend.delete(m.re);clearTimeout(p.t);p.res(m)}});
function local(type,d){
  const k='gm_'+GM.game+'_',g=(a,def)=>{try{return JSON.parse(localStorage.getItem(k+a))??def}catch(e){return def}},s=(a,v)=>{try{localStorage.setItem(k+a,JSON.stringify(v))}catch(e){}};
  if(type==='hello')return Promise.resolve({ok:true,cleared:g('cl',0),locked:g('lk',[]),daily_max:25,daily_left:25,reward:0,max_level:GM.total});
  if(type==='complete'){const c=Math.max(g('cl',0),d.level);s('cl',c);return Promise.resolve({ok:true,rewarded:false,reward:0,cleared:c,daily_left:25})}
  if(type==='lock'){const a=g('lk',[]);if(!a.includes(d.level))a.push(d.level);s('lk',a);return Promise.resolve({ok:true})}
  if(type==='unlock'){s('lk',g('lk',[]).filter(x=>x!==d.level));return Promise.resolve({ok:true})}
  if(type==='ad')return new Promise(r=>{GM.toast(t('demo'));setTimeout(()=>r({ok:true}),1600)});
  return Promise.resolve({ok:true});
}
GM.call=(type,data,timeout)=>{
  if(GM.standalone)return local(type,data||{});
  return new Promise(res=>{const id=++rid,tm=setTimeout(()=>{pend.delete(id);res({ok:false,error:'TIMEOUT'})},timeout||20000);
    pend.set(id,{res,t:tm});
    try{window.parent.postMessage(Object.assign({lfx:1,id,type},data||{}),'*')}catch(e){clearTimeout(tm);pend.delete(id);res({ok:false,error:'POST'})}})};
GM.init=(game,total,extra)=>{GM.game=game;GM.total=total;if(extra)GM.addI18N(extra);return GM};
/* সার্ভার থেকে অবস্থা আনা */
GM.hello=async()=>{const r=await GM.call('hello',{});const s=GM.st;
  if(!r||r.ok!==true)return false;
  s.cleared=+r.cleared||0;s.locked=new Set((r.locked||[]).map(Number));
  s.dailyLeft=typeof r.daily_left==='number'?r.daily_left:25;s.dailyMax=+r.daily_max||25;s.reward=+r.reward||0;
  s.max=Math.min(+r.max_level||GM.total,GM.total);s.ready=true;return true};
GM.initFailModal=retry=>GM.modal({title:document.title,text:t('initFail'),btns:[{t:t('retry'),pri:1,fn:()=>{GM.closeModal();retry()}}]});
/* কোন লেভেল শুরু করা যাবে: 'ok' | 'bad' | 'first' | 'daily' */
GM.canOpen=n=>{const s=GM.st;if(n<1||n>s.max)return 'bad';if(n>s.cleared+1)return 'first';
  if(n===s.cleared+1&&s.dailyLeft<=0&&!s.locked.has(n))return 'daily';return 'ok'};
GM.dailyModal=onLevels=>GM.modal({title:t('dlT'),text:t('dlD',{n:GM.st.dailyMax}),btns:[{t:t('levels'),pri:1,fn:()=>{GM.closeModal();onLevels&&onLevels()}}]});
/* খেলা শুরুর লেভেল বেছে নেওয়া */
GM.pickStart=saved=>{const s=GM.st;let cur=+saved||s.cleared+1;if(cur>s.cleared+1)cur=s.cleared+1;
  if(cur===s.cleared+1&&s.dailyLeft<=0&&!s.locked.has(cur))cur=Math.max(1,s.cleared);
  return Math.min(Math.max(1,cur),s.max)};
/* রিওয়ার্ডেড অ্যাড */
GM.rewarded=async()=>{const r=await GM.call('ad',{kind:'rewarded'},120000);return !!(r&&r.ok)};
GM.askAd=(titleK,descK,vars)=>new Promise(res=>{GM.modal({title:t(titleK,vars),text:t(descK,vars),btns:[
  {t:t('watch'),pri:1,keep:1,fn:async()=>{if(await GM.rewarded()){GM.closeModal();res(true)}else GM.modalErr(t('adFail'))}},
  {t:t('cancel'),fn:()=>{GM.closeModal();res(false)}}]})});
/* টুল (হিন্ট/আনডু/হ্যামার/শাফল): প্রতি লেভেলে একবার, অ্যাড দেখে */
let used={};try{used=JSON.parse(localStorage.getItem('gm_used')||'{}')||{}}catch(e){}
const key=(n,tool)=>GM.game+':'+n+':'+tool;
GM.toolUsed=(n,tool)=>!!used[key(n,tool)];
GM.toolAsk=async(n,tool)=>{if(used[key(n,tool)]){GM.toast(t('used'));return false}
  const ok=await GM.askAd('askToolT','askToolD',{x:t(tool)});
  if(ok){used[key(n,tool)]=1;try{localStorage.setItem('gm_used',JSON.stringify(used))}catch(e){}}return ok};
GM.toolClear=n=>{for(const k in used)if(k.startsWith(GM.game+':'+n+':'))delete used[k];try{localStorage.setItem('gm_used',JSON.stringify(used))}catch(e){}};
/* জেতার পর সার্ভারে জমা → রিওয়ার্ড + ইন্টারস্টিশিয়াল অ্যাড। ui(msg,{canNext,retry}) দিয়ে স্ক্রিন বদলায় */
GM.settle=async(n,ui,tries)=>{tries=tries||0;const s=GM.st;ui(t('saving'),{canNext:false});
  const r=await GM.call('complete',{level:n});
  if(r&&r.error==='TOO_FAST'&&tries<3){await GM.sleep(3200);return GM.settle(n,ui,tries+1)}
  if(!r||r.ok!==true){const dl=r&&r.error==='DAILY_LIMIT';if(dl)s.dailyLeft=0;
    ui(dl?t('dlD',{n:s.dailyMax}):t('saveFail'),{canNext:false,retry:dl?null:()=>GM.settle(n,ui,0)});return null}
  s.cleared=Math.max(s.cleared,r.cleared||n);if(typeof r.daily_left==='number')s.dailyLeft=r.daily_left;
  GM.toolClear(n);
  const last=n>=s.max;
  ui(last?t('last',{n:s.max}):r.rewarded?t('earned',{r:GM.money(r.reward)}):(r.replay&&!GM.standalone?t('replay'):''),{canNext:!last});
  if(r.rewarded)GM.call('rewarded_credit',{amount:r.reward,level:n});
  setTimeout(()=>GM.call('interstitial',{}),900);
  return r};
/* ব্যর্থ হলে: লেভেল লক করে অ্যাড দেখিয়ে চালিয়ে যাওয়ার সুযোগ */
GM.fail=o=>{const n=o.level,s=GM.st;GM.call('lock',{level:n});s.locked.add(n);
  GM.modal({title:o.title,text:o.text||t('failD'),btns:[
    {t:t('failBtn'),pri:1,keep:1,fn:async()=>{if(!await GM.rewarded()){GM.modalErr(t('adFail'));return}
      const r=await GM.call('unlock',{level:n});if(r&&r.ok===false){GM.modalErr(t('saveFail'));return}
      s.locked.delete(n);GM.closeModal();o.onContinue()}},
    {t:t('leave'),fn:()=>{GM.closeModal();o.onLeave&&o.onLeave()}}]})};
/* লক করা লেভেল খুলতে গেলে: অ্যাড দেখলে আনলক, শুরু থেকে */
GM.lockedModal=o=>{const n=o.level,s=GM.st;
  GM.modal({title:t('lockT'),text:t('lockD'),btns:[
    {t:t('lockBtn'),pri:1,keep:1,fn:async()=>{if(!await GM.rewarded()){GM.modalErr(t('adFail'));return}
      const r=await GM.call('unlock',{level:n});if(r&&r.ok===false){GM.modalErr(t('saveFail'));return}
      s.locked.delete(n);GM.closeModal();o.onUnlock()}},
    {t:t('levels'),fn:()=>{GM.closeModal();o.onLeave&&o.onLeave()}}]})};
window.GM=GM;
})();
