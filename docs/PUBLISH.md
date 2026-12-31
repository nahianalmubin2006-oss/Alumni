# সাইট পাবলিশ করার আগে

## ১. Firebase Console-এ (একবারই লাগবে)

[Firebase Console](https://console.firebase.google.com/) → প্রজেক্ট `ultra-wall-9smzh`

1. **Firestore Database → Rules**: এই ফোল্ডারের `firestore.rules` ফাইলের পুরো লেখা কপি করে বসান → **Publish**।
   উপরে ডেটাবেস বাছার জায়গা থাকলে `ai-studio-alumnisphereuniv-…` নামেরটা বাছবেন।
2. **Storage → Rules**: `storage.rules` ফাইলের পুরো লেখা বসান → **Publish**।
3. **Authentication → Settings → Authorized domains**: সাইটের ঠিকানাটা যোগ করুন, নাহলে Google লগইন চলবে না।
4. **Authentication → Settings → Password policy**: কমপক্ষে ৮ অক্ষর দিন।

> ধাপ ১ না করলে ডেটাবেসের নতুন সুরক্ষা চালু হবে না।

## ২. সার্ভারে

- Node.js 20 বা নতুন
- Build command: `npm install && npm run build`
- Start command: `npm start`
- একটা **persistent disk** যোগ করে তার পথ `DATA_DIR`-এ দিন। না দিলে সার্ভার বন্ধ হলে admin-দের তালিকা মুছে যেতে পারে।
- অন্য সেটিংগুলো `.env.example` ফাইলে লেখা আছে।

`npm run dev` শুধু নিজের কম্পিউটারের জন্য। সেটা দিয়ে কখনো পাবলিশ করবেন না।

## ৩. প্রথমবার admin প্যানেলে ঢোকা

`/admin/login` → **Super Admin Login** → **Continue with Google** → মালিকের Gmail।

## পরীক্ষা

- `npm run test:security`: সার্ভারে আক্রমণ চালিয়ে দেখে
- `npm run test:rules`: ডেটাবেসের নিয়ম পরীক্ষা করে (Firestore emulator লাগে)
