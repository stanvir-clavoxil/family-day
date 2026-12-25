import { createContext, useContext, useEffect, useState } from 'react';
const T = {
  en: {
    title: 'Family Member Registration', sub: 'It takes less than 30 seconds.', code: 'Employee code', codeHint: 'Example: RF1234', find: 'Find', finding: 'Checking…', change: 'Change',
    verified: 'Employee found', relation: 'Relationship with employee', name: 'Family member full name', nameHint: 'Write the full name', photo: 'Family member photo', take: 'Take photo', choose: 'Choose from gallery',
    replace: 'Replace photo', edit: 'Adjust', rotate: 'Rotate', zoom: 'Zoom', use: 'Use this photo', cancel: 'Cancel', drag: 'Drag the photo to place the face in the middle.',
    consent: 'I agree that Renata PLC may keep this photo and name for Family Day.', consentChild: 'I agree that Renata PLC may keep this photo and name for Family Day. If this person is under 18, I am their parent or guardian.',
    display: 'The photo and name may be shown on the big screen if this person wins the raffle. (Optional)', submit: 'Submit Registration', sending: 'Submitting…',
    success: 'Registration successful', employee: 'Employee', region: 'Region', id: 'Family Member ID', jpg: 'Save as JPG', pdf: 'Save as PDF', add: 'Add Another Family Member', finish: 'Finish Registration',
    thanks: 'Thank you!', thanksSub: 'We look forward to seeing your family at Renata Family Day.', registered: 'Registered now', privacy: 'We use this information only for Family Day. Contact the organisers to correct or remove it.',
    e_name: 'Write the full name.', e_relation: 'Choose the relationship.', e_photo: 'Add a photo.', e_consent: 'Tick the box to agree.', e_code: 'Enter the employee code first.',
    not_found: 'We could not find this employee code. Check it and try again.', bad_link: 'This registration link is not valid. Please ask the organisers for the latest link or QR code.', no_link: 'Please open this page with the Family Day link or QR code sent to you.',
    rate_limited: 'Too many attempts. Please wait 10 minutes and try again.', closed: 'Registration is closed. Please contact the organisers.', network: 'No connection. Check your internet and try again. Your information is still here.',
    session_expired: 'Please find the employee code again, then submit.', photo_bad: 'This photo could not be opened. Try another photo or take a new one.', generic: 'Something went wrong. Please try again.', not_connected: 'Registration will open soon.',
    frame: 'Profile picture frame', frameSub: 'Put your photo in your region\'s Family Day frame for Facebook or WhatsApp.', pickRegion: 'Choose your region', pickPhoto: 'Add your photo', framePrivate: 'Your photo stays on this phone. It is not sent to us.', makeFrame: 'Make my picture', savePic: 'Save picture', share: 'Share', back: 'Home',
    home: 'Family Day home page', homeLead: 'A day of fun and prizes for your whole family.', homeCta: 'Register Family Member', homeReg: 'Register your family', start: 'Start registration', date: 'Date', venue: 'Venue', tba: 'To be announced',
    steps: ['Enter the employee code.', 'Choose the relationship and write the full name.', 'Add a photo and submit.'],
    raffle: 'Family Raffle', soon: 'Coming soon', raffleText: '50 prizes, drawn live at Family Day.',
    countdown: 'Family Day starts in', days: 'Days', hours: 'Hours', minutes: 'Minutes', seconds: 'Seconds', today: 'It is Family Day!', over: 'Thank you for celebrating with us!',
    r: { wife: 'Wife', husband: 'Husband', son: 'Son', daughter: 'Daughter', father: 'Father', mother: 'Mother', other: 'Other' },
  },
  bn: {
    title: 'পরিবারের সদস্য নিবন্ধন', sub: '৩০ সেকেন্ডেরও কম সময় লাগবে।', code: 'কর্মীর কোড', codeHint: 'যেমন: RF1234', find: 'খুঁজুন', finding: 'দেখা হচ্ছে…', change: 'বদলান',
    verified: 'কর্মী পাওয়া গেছে', relation: 'কর্মীর সাথে সম্পর্ক', name: 'পরিবারের সদস্যের পুরো নাম', nameHint: 'পুরো নাম লিখুন', photo: 'পরিবারের সদস্যের ছবি', take: 'ছবি তুলুন', choose: 'গ্যালারি থেকে নিন',
    replace: 'ছবি বদলান', edit: 'ঠিক করুন', rotate: 'ঘোরান', zoom: 'বড় করুন', use: 'এই ছবি ব্যবহার করুন', cancel: 'বাতিল', drag: 'ছবি টেনে মুখ মাঝখানে আনুন।',
    consent: 'ফ্যামিলি ডে-র জন্য রেনাটা পিএলসি এই ছবি ও নাম সংরক্ষণ করতে পারবে, এতে আমি সম্মত।', consentChild: 'ফ্যামিলি ডে-র জন্য রেনাটা পিএলসি এই ছবি ও নাম সংরক্ষণ করতে পারবে, এতে আমি সম্মত। সদস্যের বয়স ১৮-এর কম হলে আমি তার বাবা, মা বা অভিভাবক।',
    display: 'র‍্যাফেলে জিতলে ছবি ও নাম বড় পর্দায় দেখানো যাবে। (ঐচ্ছিক)', submit: 'নিবন্ধন জমা দিন', sending: 'জমা হচ্ছে…',
    success: 'নিবন্ধন সফল হয়েছে', employee: 'কর্মী', region: 'রিজিয়ন', id: 'সদস্য আইডি', jpg: 'JPG সেভ করুন', pdf: 'PDF সেভ করুন', add: 'আরেকজন সদস্য যোগ করুন', finish: 'নিবন্ধন শেষ করুন',
    thanks: 'ধন্যবাদ!', thanksSub: 'রেনাটা ফ্যামিলি ডে-তে আপনার পরিবারের সাথে দেখা হবে।', registered: 'এখন নিবন্ধিত', privacy: 'এই তথ্য শুধু ফ্যামিলি ডে-র জন্য ব্যবহার করা হবে। সংশোধন বা মুছতে আয়োজকদের জানান।',
    e_name: 'পুরো নাম লিখুন।', e_relation: 'সম্পর্ক বেছে নিন।', e_photo: 'একটি ছবি দিন।', e_consent: 'সম্মতি দিতে টিক দিন।', e_code: 'আগে কর্মীর কোড দিন।',
    not_found: 'এই কর্মীর কোড পাওয়া যায়নি। দেখে আবার চেষ্টা করুন।', bad_link: 'এই নিবন্ধন লিংকটি সঠিক নয়। আয়োজকদের কাছ থেকে নতুন লিংক বা QR কোড নিন।', no_link: 'আপনাকে পাঠানো ফ্যামিলি ডে লিংক বা QR কোড দিয়ে এই পেজ খুলুন।',
    rate_limited: 'অনেকবার চেষ্টা হয়েছে। ১০ মিনিট পর আবার চেষ্টা করুন।', closed: 'নিবন্ধন বন্ধ আছে। আয়োজকদের সাথে যোগাযোগ করুন।', network: 'ইন্টারনেট সংযোগ নেই। সংযোগ দেখে আবার চেষ্টা করুন। আপনার তথ্য এখানেই আছে।',
    session_expired: 'কর্মীর কোড আবার খুঁজে জমা দিন।', photo_bad: 'ছবিটি খোলা যায়নি। অন্য ছবি দিন বা নতুন ছবি তুলুন।', generic: 'সমস্যা হয়েছে। আবার চেষ্টা করুন।', not_connected: 'নিবন্ধন শিগগিরই শুরু হবে।',
    frame: 'প্রোফাইল ছবির ফ্রেম', frameSub: 'ফেসবুক বা হোয়াটসঅ্যাপের জন্য আপনার রিজিয়নের ফ্যামিলি ডে ফ্রেমে ছবি বসান।', pickRegion: 'আপনার রিজিয়ন বেছে নিন', pickPhoto: 'আপনার ছবি দিন', framePrivate: 'আপনার ছবি এই ফোনেই থাকবে। আমাদের কাছে পাঠানো হবে না।', makeFrame: 'আমার ছবি তৈরি করুন', savePic: 'ছবি সেভ করুন', share: 'শেয়ার করুন', back: 'হোম',
    home: 'ফ্যামিলি ডে হোম পেজ', homeLead: 'পুরো পরিবার নিয়ে আনন্দ আর পুরস্কারের একটি দিন।', homeCta: 'পরিবারের সদস্য নিবন্ধন করুন', homeReg: 'আপনার পরিবারকে নিবন্ধন করুন', start: 'নিবন্ধন শুরু করুন', date: 'তারিখ', venue: 'স্থান', tba: 'পরে জানানো হবে',
    steps: ['কর্মীর কোড দিন।', 'সম্পর্ক বেছে নিন ও পুরো নাম লিখুন।', 'একটি ছবি দিয়ে জমা দিন।'],
    raffle: 'ফ্যামিলি র‍্যাফেল', soon: 'শিগগিরই আসছে', raffleText: '৫০টি পুরস্কার, ফ্যামিলি ডে-তে সরাসরি ড্র হবে।',
    countdown: 'ফ্যামিলি ডে শুরু হতে বাকি', days: 'দিন', hours: 'ঘণ্টা', minutes: 'মিনিট', seconds: 'সেকেন্ড', today: 'আজ ফ্যামিলি ডে!', over: 'আমাদের সাথে উদযাপনের জন্য ধন্যবাদ!',
    r: { wife: 'স্ত্রী', husband: 'স্বামী', son: 'ছেলে', daughter: 'মেয়ে', father: 'বাবা', mother: 'মা', other: 'অন্যান্য' },
  },
};
export const REL = Object.keys(T.en.r); export const relName = (k) => T.en.r[k] || k;
const Ctx = createContext();
export function LangProvider({ children }) {
  const [lang, setLang] = useState(() => { try { return localStorage.getItem('fd-lang') || 'en'; } catch { return 'en'; } });
  useEffect(() => { document.documentElement.lang = lang; try { localStorage.setItem('fd-lang', lang); } catch { /* private mode */ } }, [lang]);
  return <Ctx.Provider value={{ lang, setLang, t: T[lang] }}>{children}</Ctx.Provider>;
}
export const useLang = () => useContext(Ctx);
