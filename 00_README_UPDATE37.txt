UPDATE 37 — শুধু পরিবর্তিত ফাইল

কোন ফাইল কোথায় (আগের ফাইল replace করুন):
  js/features.js     -> js/ folder
  js/pages-core.js   -> js/ folder
  js/ads.js          -> js/ folder
  style.css          -> repo root
  games/arrow.html   -> games/ folder

কী বদল হয়েছে:
 1. Arrow Masters: "v0.7.0" লেখা নেই। গেম লোড হওয়া পর্যন্ত spinner, ঢোকার পর আর loading আসে না।
 2. Home: Quick Actions-এর ৪ ট্যাবের নিচে নতুন লাইনে ৩ ট্যাব: Daily Bonus, Games, Boost।
    আগের বড় Daily Bonus / Games / Boost কার্ড Home থেকে সরানো হয়েছে।
    ক্লিক আগের মতোই: Daily Bonus = rewarded ad, Games = games পেজ, Boost = admin লিংক।
    (Wall/Offers পেজের Boost কার্ড আগের মতোই আছে।)
 3. Ads: Games তালিকা পেজেও এখন page-entry interstitial আসবে।

আপনার দেওয়া ছবি (icons/ folder-এ, PNG): 
  icons/qa-bonus.png   (Daily Bonus)
  icons/qa-games.png   (Games)
  icons/qa-boost.png   (Boost)
ছবি না দিলে emoji 🎁 🎮 🚀 দেখাবে, কিছু ভাঙবে না।

Git:
  git add .
  git commit -m "update37 quick actions row, arrow loading, games page ad"
  git push
তারপর APK rebuild করুন।
