import type React from 'react';
import type { KindArt } from '../components/community/KindArt';

export type Reader = 'graduate' | 'student' | 'leader';
export type WhyLanguage = 'en' | 'bn';
type Art = React.ComponentProps<typeof KindArt>['kind'];

interface Words {
  title: string; intro: string; who: string; join: string; open: string; share: string; copied: string; shareText: string; terms: string;
  readers: Record<Reader, { label: string; heading: string; reasons: Array<{ art: Art; title: string; text: string }> }>;
  group: { title: string; text: string; need: string; there: string; here: string; rows: Array<[need: string, there: string, here: string]> };
  doubts: { title: string; list: Array<[question: string, answer: string]> };
}

/** Only what the site really does today. Nothing here may promise more. */
export const WHY: Record<WhyLanguage, Words> = {
  en: {
    title: 'Why should I join?',
    intro: 'Because somebody from your campus is looking for you, or for someone exactly like you.',
    who: 'Which one are you?',
    join: 'Join my batch', open: 'Open my profile', share: 'Send this to a friend', copied: 'Copied', terms: 'Read the terms and privacy page',
    shareText: 'Why graduates of universities in Bangladesh are getting together on AlumniSphere:',
    readers: {
      graduate: { label: 'I graduated', heading: 'For you who graduated', reasons: [
        { art: 'memories', title: 'Find the friends you lost', text: 'Look up your own department and year, connect, and put old campus photos on a wall only members see.' },
        { art: 'nearby', title: 'Know who lives in your city', text: 'In Sylhet or in Sydney, see who from your university is close. The city on your profile is enough.' },
        { art: 'jobs', title: 'Open a door for someone', text: 'Share an opening at your office, or answer one question. Five minutes of yours can save a junior a year.' },
      ] },
      student: { label: 'I still study', heading: 'For you who still study', reasons: [
        { art: 'questions', title: 'Ask someone who did it', text: 'BCS, a first job, a master’s abroad: put your question to people who have been through it.' },
        { art: 'network', title: 'Find your own mentor', text: 'Graduates can say on their profile that they are open to mentoring. Those are the ones to ask, without feeling awkward.' },
        { art: 'jobs', title: 'See where your subject leads', text: 'Which jobs, which companies, which countries. Look at real people before you choose.' },
      ] },
      leader: { label: 'I lead a batch or club', heading: 'For you who keep people together', reasons: [
        { art: 'network', title: 'One link for the whole batch', text: 'You send it, the university, department and year are already filled in, and the seats fill up in front of you.' },
        { art: 'events', title: 'Plan the reunion here', text: 'Put up the date and the place, and see who is coming.' },
        { art: 'memories', title: 'Keep what the group chat loses', text: 'Photos and names stay with the batch, also when a phone is lost or a chat is cleared.' },
      ] },
    },
    group: {
      title: 'We already have a Facebook group',
      text: 'Keep it. It is good for talking. This is for finding.',
      need: 'When you want to', there: 'In a group', here: 'Here',
      rows: [
        ['Find someone by year or job', 'Scroll, or post and wait', 'Search by department, year, job and city'],
        ['Read an answer again next year', 'It has sunk below newer posts', 'The question and its answers stay together'],
        ['Meet other batches', 'Mostly your own circle', 'Every year and every university'],
        ['Know who you are talking to', 'A profile name', 'University, department, year and work'],
      ],
    },
    doubts: { title: 'Before you decide', list: [
      ['Does it cost anything?', 'No. Joining, searching, asking and writing are free.'],
      ['Who sees my email and phone number?', 'Your email address and student ID are not shown in the directory. Your name, university, year and work are. Add other contacts only if you want them seen.'],
      ['Can I hide myself later?', 'Yes. You can take your profile out of the public directory in your account, and change it at any time. To have it removed completely, write to us.'],
      ['There is hardly anyone from my batch.', 'That is true for many batches. This is new. Somebody has to be the first, and the first one is who everybody else finds.'],
      ['How long does it take?', 'About two minutes. Name, university, department and year are enough to begin.'],
      ['Who is behind it?', 'Nahian Al Mubin, a computer science student in Bangladesh. It does not belong to any university, company or party.'],
    ] },
  },
  bn: {
    title: 'আমি কেন যোগ দেব?',
    intro: 'কারণ আপনার ক্যাম্পাসের কেউ একজন আপনাকে খুঁজছে, কিংবা ঠিক আপনার মতো কাউকে।',
    who: 'আপনি কোনজন?',
    join: 'আমার ব্যাচে যোগ দিই', open: 'আমার প্রোফাইল খুলি', share: 'বন্ধুকে পাঠাই', copied: 'কপি হয়েছে', terms: 'শর্ত ও গোপনীয়তার পাতা পড়ুন',
    shareText: 'বাংলাদেশের বিশ্ববিদ্যালয়গুলোর গ্র্যাজুয়েটরা কেন AlumniSphere-এ এক হচ্ছেন, দেখুন:',
    readers: {
      graduate: { label: 'পাশ করেছি', heading: 'যারা পাশ করেছেন', reasons: [
        { art: 'memories', title: 'হারানো বন্ধুদের খুঁজে পান', text: 'নিজের বিভাগ আর সাল ধরে খুঁজুন, যুক্ত হোন। ক্যাম্পাসের পুরোনো ছবি রাখুন এমন দেয়ালে, যা শুধু সদস্যরা দেখেন।' },
        { art: 'nearby', title: 'আপনার শহরে কে আছে, জানুন', text: 'সিলেট হোক বা সিডনি, আপনার বিশ্ববিদ্যালয়ের কে কাছে আছেন দেখুন। প্রোফাইলে শহরের নাম দিলেই হয়।' },
        { art: 'jobs', title: 'কারও জন্য একটা দরজা খুলুন', text: 'অফিসে লোক নিচ্ছে? জানিয়ে দিন। কিংবা একটা প্রশ্নের উত্তর দিন। আপনার পাঁচ মিনিটে একজন জুনিয়রের এক বছর বাঁচতে পারে।' },
      ] },
      student: { label: 'এখনো পড়ছি', heading: 'যারা এখনো পড়ছেন', reasons: [
        { art: 'questions', title: 'যিনি করেছেন, তাঁকেই জিজ্ঞেস করুন', text: 'বিসিএস, প্রথম চাকরি, বিদেশে মাস্টার্স: যাঁরা এই পথ পেরিয়েছেন, প্রশ্নটা তাঁদের কাছেই রাখুন।' },
        { art: 'network', title: 'নিজের একজন মেন্টর খুঁজে নিন', text: 'গ্র্যাজুয়েটরা প্রোফাইলে জানাতে পারেন যে তাঁরা পথ দেখাতে রাজি। তাঁদের অনুরোধ পাঠাতে সংকোচের কিছু নেই।' },
        { art: 'jobs', title: 'আপনার বিষয় পড়ে কোথায় যাওয়া যায়', text: 'কোন চাকরি, কোন প্রতিষ্ঠান, কোন দেশ। সিদ্ধান্ত নেওয়ার আগে সত্যিকারের মানুষদের দেখুন।' },
      ] },
      leader: { label: 'ব্যাচ বা ক্লাব চালাই', heading: 'যারা সবাইকে এক রাখেন', reasons: [
        { art: 'network', title: 'পুরো ব্যাচের জন্য একটাই লিংক', text: 'লিংকে বিশ্ববিদ্যালয়, বিভাগ আর সাল আগেই বসানো থাকে। আপনি পাঠাবেন, আর চোখের সামনে আসনগুলো ভরবে।' },
        { art: 'events', title: 'রিইউনিয়নের আয়োজন এখানেই', text: 'তারিখ আর জায়গা জানিয়ে দিন, কে কে আসছেন দেখে নিন।' },
        { art: 'memories', title: 'গ্রুপ চ্যাটে যা হারায়, এখানে থাকে', text: 'ফোন হারালে বা চ্যাট মুছে গেলেও ছবি আর নামগুলো ব্যাচের সঙ্গে থেকে যায়।' },
      ] },
    },
    group: {
      title: 'আমাদের তো ফেসবুক গ্রুপ আছে',
      text: 'থাকুক। গল্প করার জন্য গ্রুপ ভালো। এটা খুঁজে পাওয়ার জন্য।',
      need: 'যখন চান', there: 'গ্রুপে', here: 'এখানে',
      rows: [
        ['সাল বা পেশা ধরে কাউকে খুঁজতে', 'স্ক্রল করা, নয়তো পোস্ট দিয়ে অপেক্ষা', 'বিভাগ, সাল, পেশা আর শহর ধরে খোঁজা'],
        ['একটা উত্তর পরের বছর আবার পড়তে', 'নতুন পোস্টের নিচে চলে গেছে', 'প্রশ্ন আর উত্তর একসঙ্গেই থাকে'],
        ['অন্য ব্যাচের মানুষের দেখা পেতে', 'বেশির ভাগ নিজের চেনা গণ্ডি', 'সব সাল, সব বিশ্ববিদ্যালয়'],
        ['কার সঙ্গে কথা হচ্ছে জানতে', 'শুধু প্রোফাইলের নাম', 'বিশ্ববিদ্যালয়, বিভাগ, সাল আর কাজ'],
      ],
    },
    doubts: { title: 'সিদ্ধান্ত নেওয়ার আগে', list: [
      ['টাকা লাগে?', 'না। যোগ দেওয়া, খোঁজা, প্রশ্ন করা, লেখা, সবই ফ্রি।'],
      ['আমার ইমেইল আর ফোন নম্বর কে দেখবে?', 'তালিকায় আপনার ইমেইল আর স্টুডেন্ট আইডি দেখানো হয় না। নাম, বিশ্ববিদ্যালয়, সাল আর কাজ দেখানো হয়। অন্য যোগাযোগের তথ্য তখনই দিন, যখন সবাইকে দেখাতে চান।'],
      ['পরে নিজেকে লুকাতে পারব?', 'পারবেন। নিজের অ্যাকাউন্ট থেকে প্রোফাইলটা সবার তালিকা থেকে সরাতে পারবেন, যখন খুশি বদলাতেও পারবেন। পুরোপুরি মুছতে চাইলে আমাদের লিখুন।'],
      ['আমার ব্যাচের তো প্রায় কেউ নেই।', 'অনেক ব্যাচের বেলাতেই কথাটা সত্যি। এটা নতুন। কাউকে না কাউকে প্রথম হতে হয়, আর বাকিরা এসে সেই প্রথমজনকেই খুঁজে পায়।'],
      ['কত সময় লাগে?', 'মিনিট দুয়েক। নাম, বিশ্ববিদ্যালয়, বিভাগ আর সাল দিলেই শুরু করা যায়।'],
      ['এর পেছনে কে?', 'নাহিয়ান আল মুবিন, বাংলাদেশের একজন কম্পিউটার সায়েন্সের শিক্ষার্থী। এটা কোনো বিশ্ববিদ্যালয়, কোম্পানি বা দলের নয়।'],
    ] },
  },
};
