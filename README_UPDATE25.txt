UPDATE 25 — Cash Dollar (সব ফাইল এক জায়গায়)
════════════════════════════════════════════
প্রতিটা ফাইল তোমার GitHub repo-তে একই নামের পুরোনো ফাইলের জায়গায় বসবে (replace)।

ROOT (repo-র সবচেয়ে বাইরের ফোল্ডার)
  style.css                 → নেভ বার, লোডিং ছবি, লগইন লোডিং, ওয়ালেট তালিকা (১৫৮৭ লাইন)
  index.html                → নাম Cash Dollar
  capacitor.config.json     → ফোনের আইকনের নিচের নাম "Cash Dollar" (appId বদলায়নি!)
  firebase-messaging-sw.js  → নোটিফিকেশনের নাম
  about.html contact.html privacy.html terms.html services.html support.html → নাম

js/ ফোল্ডার
  js/features.js     (১৩৩৩ লাইন) → লগইন লোডিং + ওয়ালেট আয়-ব্যয় তালিকা
  js/pages-core.js   (১৪২৯ লাইন) → নেভে ওয়ালেট ট্যাব + নাম
  js/lang.js         → ১০ ভাষায় নাম
  js/pages-other.js  → FAQ-তে নাম
  js/app-events.js   → স্বাগত বার্তায় নাম
  js/push.js         → নোটিফিকেশনে নাম

js/config.js → বদলাতে হবে না (তোমারটাই থাকবে)।

SQL (Supabase → SQL Editor-এ একবার Run)
  earnova_wallet_history.sql → ওয়ালেটে অফারের আয় দেখানোর অনুমতি

ঐচ্ছিক ছবি (না দিলে আগের রূপ থাকবে)
  icons/nav-wallet.png          512×512 স্বচ্ছ PNG  (নেভের ওয়ালেট আইকন)
  icons/nav-home.png, nav-spin.png, nav-social.png, nav-profile.png → ৫১২×৫১২ স্বচ্ছ
  icons/skins/loading-bg.webp   1080×2160 (ভেতরে লেখা নয়)  (অ্যাপ খোলার লোডিং ব্যাকগ্রাউন্ড)

যা বদলায়নি (ইচ্ছাকৃত): appId com.earnova.app, Firebase প্রজেক্ট নাম, earnova:// লিংক, ইমেইল ঠিকানা (@earnova.app)।
লোগো ছবির ভেতরের লেখা (icons/hx-logo.png ইত্যাদি) কোডে বদলানো যায় না — নতুন ছবি দিতে হবে।
