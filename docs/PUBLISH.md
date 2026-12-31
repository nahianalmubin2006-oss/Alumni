# সাইট প্রকাশ

সাইট চলে Firebase Hosting-এ, আলাদা সার্ভার ছাড়া। `main`-এ যা যায়, পরীক্ষায় পাস করলে নিজে থেকেই লাইভ হয় (`.github/workflows/publish.yml`)। দিনে একবার খবরও নতুন করে নেয়।

## একবারের সেটআপ (মালিক করবেন)

1. [Firebase Console](https://console.firebase.google.com/) → **Create a project**, নাম `alumnisphere-bd`। Google Analytics লাগবে না।
2. **Authentication → Get started → Sign-in method**: **Google** আর **Email/Password** চালু করুন।
3. [Cloud Shell](https://shell.cloud.google.com/) খুলে এই দুটো চালান:

   ```bash
   git clone https://github.com/nahianalmubin2006-oss/Alumni.git
   ```

   ```bash
   bash Alumni/scripts/setup-firebase.sh alumnisphere-bd
   ```

4. শেষে ছাপা সেটিংসগুলো `firebase-applet-config.json`-এ বসবে।

অনুমতি ফেরত নিতে চাইলে নির্দেশনা `scripts/setup-firebase.sh`-এর শুরুতে আছে।

## Admin

`/admin/login` → **Super Admin Login** → **Continue with Google**, মালিকের Gmail দিয়ে।

## নিজের সার্ভারে চালাতে চাইলে

`npm run build`, তারপর `npm start`। সেটিংস `.env.example`-এ। তখন Co-admin আর ভার্সিটি-admin-ও ব্যবহার করা যায়।
