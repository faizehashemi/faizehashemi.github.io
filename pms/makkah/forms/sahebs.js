// The names for "for which saheb" on the Taabbudaat form (forms/2.html), English and Arabic, in order: the Du'at Mutlaqeen first, then the
// Mazooneen, Mukasireen and Hudood Kiraam. Read from the Fateha pages of the Du'at al-Mutlaqeen (1–51) and of the Mazooneen, Mukasireen and
// Hudood; 52 and 53 added. Honorifics: the late Du'at RA (رضي الله عنه), the 53rd Dai TUS (طال عمره الشريف), the Hudood QR (قدس الله سره).
// The id ("dai-9", "had-23") is what the PMS counts by — some names come more than once (Syedna Ali, Syedi Qazi Khan …), so never count by name.
const DAI = [
    ['Zoeb', 'ذؤيب'], ['Ibrahim', 'إبراهيم'], ['Hatim', 'حاتم'], ['Ali bin Hatim', 'علي بن حاتم'],
    ['Ali bin Moula Mohammed bin al-Waleed', 'علي بن المولى محمد بن الوليد'], ['Ali bin Hanzala', 'علي بن حنظلة'], ['Ahmed bin al-Mubarak', 'أحمد بن المبارك'],
    ['al-Husain', 'الحسين'], ['Ali', 'علي'], ['Ali', 'علي'], ['Ibrahim', 'إبراهيم'], ['Mohammed', 'محمد'], ['Ali', 'علي'],
    ['Abdul Muttalib', 'عبد المطلب'], ['al-Abbas', 'العباس'], ['Abdullah', 'عبد الله'], ['al-Hasan', 'الحسن'], ['Ali', 'علي'], ['Idris', 'إدريس'],
    ['al-Hasan', 'الحسن'], ['al-Husain', 'الحسين'], ['Ali', 'علي'], ['Mohammed', 'محمد'], ['Yusuf Najmuddin', 'يوسف نجم الدين'], ['Jalal Shamsuddin', 'جلال شمس الدين'],
    ['Dawood bin Ajabshah Burhanuddin', 'داود بن عجب شاه برهان الدين'], ['Dawood bin Qutubshah Burhanuddin', 'داود بن قطب شاه برهان الدين'],
    ['al-Shaikh Adam Safiyuddin', 'الشيخ آدم صفي الدين'], ['Abdut Tayyeb Zakiyuddin', 'عبد الطيب زكي الدين'], ['Ali Shamsuddin', 'علي شمس الدين'],
    ['Qasim Khan Zainuddin', 'قاسم خان زين الدين'], ['Qutub Khan Qutbuddin', 'قطب خان قطب الدين'], ['Feer Khan Shujauddin', 'فير خان شجاع الدين'],
    ['Ismail Badruddin', 'إسماعيل بدر الدين'], ['Abdut Tayyeb Zakiyuddin', 'عبد الطيب زكي الدين'], ['Moosa Kalimuddin', 'موسى كليم الدين'],
    ['Noor Mohammed Nooruddin', 'نور محمد نور الدين'], ['Ismail Badruddin', 'إسماعيل بدر الدين'], ['Ibrahim Wajihuddin', 'إبراهيم وجيه الدين'],
    ['Hebatullah al-Moayyad fid-Deen', 'هبة الله المؤيد في الدين'], ['Abdut Tayyeb Zakiyuddin', 'عبد الطيب زكي الدين'], ['Yusuf Najmuddin', 'يوسف نجم الدين'],
    ['Abde Ali Saifuddin', 'عبد علي سيف الدين'], ['Mohammed Ezzuddin', 'محمد عز الدين'], ['Tayyeb Zainuddin', 'طيب زين الدين'], ['Mohammed Badruddin', 'محمد بدر الدين'],
    ['Abdul Qadir Najmuddin', 'عبد القادر نجم الدين'], ['Abdul Husain Husamuddin', 'عبد الحسين حسام الدين'], ['Mohammed Burhanuddin', 'محمد برهان الدين'],
    ['Abdullah Badruddin', 'عبد الله بدر الدين'], ['Taher Saifuddin', 'طاهر سيف الدين'], ['Mohammed Burhanuddin', 'محمد برهان الدين'],
    ['Aali Qadr Mufaddal Saifuddin', 'عالي قدر مفضل سيف الدين'],
];
const HAD = [
    ['Maulana al-Khattab', 'مولانا الخطاب'], ['Maulana Ali bin al-Husain bin al-Waleed', 'مولانا علي بن الحسين بن الوليد'], ['Maulana Mohammed bin Taher', 'مولانا محمد بن طاهر'],
    ['Moulai Abdullah', 'مولاي عبد الله'], ['Moulai Ahmed', 'مولاي أحمد'], ['Moulai Nooruddin', 'مولاي نور الدين'], ['Moulai Yaqoob', 'مولاي يعقوب'], ['Moulai Ishaq', 'مولاي إسحاق'],
    ['Moulai Ali', 'مولاي علي'], ['Syedi Hasan Feer', 'سيدي حسن فير'], ['Syedi Fakhruddin', 'سيدي فخر الدين'], ['Moulai Adam', 'مولاي آدم'], ['Moulai Hasan', 'مولاي حسن'],
    ['Moulai Raaj', 'مولاي راج'], ['Syedi Ameenji bin Jalal', 'سيدي أمين جي بن جلال'], ['Syedi Qazi Khan', 'سيدي قاضي خان'], ['Syedi Luqmanji', 'سيدي لقمانجي'],
    ['Syedi Khanji Feer', 'سيدي خانجي فير'], ['Syedi Bawa Mulla Khan', 'سيدي باوا ملا خان'], ['Syedi Abdul Qadir Hakimuddin', 'سيدي عبد القادر حكيم الدين'],
    ['Syedi Shams Khan', 'سيدي شمس خان'], ['Syedi Najam Khan', 'سيدي نجم خان'], ['Syedi Qazi Khan', 'سيدي قاضي خان'], ['Syedi Qasim Khan', 'سيدي قاسم خان'],
    ['Syedi Hamza Bhai', 'سيدي حمزة بهائي'], ['Syedi Dawood Bhai', 'سيدي داود بهائي'], ['Syedi Hasanji', 'سيدي حسن جي'], ['Syedi Jivanji', 'سيدي جيونجي'],
    ['Syedi Luqmanji', 'سيدي لقمان جي'], ['Syedi Abdul Qadir Hakimuddin', 'سيدي عبد القادر حكيم الدين'], ['Syedi Hebatullah Jamaluddin', 'سيدي هبة الله جمال الدين'],
    ['Syedi Abde Ali Imaduddin', 'سيدي عبد علي عماد الدين'], ['Syedi Abde Ali Mohyuddin', 'سيدي عبد علي محيي الدين'], ['Syedi Tayyeb Zainuddin', 'سيدي طيب زين الدين'],
    ['Syedi Dawood Shahabuddin', 'سيدي داود شهاب الدين'],
];
const ord = (n) => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
const AR_DIGITS = (n) => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);

/** [{ id, group: 'dai'|'had', n, en, ar, sub, subAr }] — en / ar carry the honorific; sub says which (9th Dai al-Mutlaq …) */
export const SAHEBS = [
    ...DAI.map(([en, ar], i) => {
        const n = i + 1, living = n === 53;
        return { id: `dai-${n}`, group: 'dai', n, en: `Syedna ${en} ${living ? 'TUS' : 'RA'}`, ar: `سيدنا ${ar} ${living ? 'طال عمره الشريف' : 'رضي الله عنه'}`,
            sub: `${ord(n)} Dai al-Mutlaq`, subAr: `الداعي المطلق ${AR_DIGITS(n)}` };
    }),
    ...HAD.map(([en, ar], i) => ({ id: `had-${i + 1}`, group: 'had', n: i + 1, en: `${en} QR`, ar: `${ar} قدس الله سره`, sub: 'Mazoon · Mukasir · Hadd', subAr: 'من الحدود الكرام' })),
];
/** what is kept on the entry: the English name, with the Dai's number so the nine "Syedna Ali RA" stay apart */
export const sahebLabel = (s) => (s.group === 'dai' ? `${s.en} (${s.sub})` : s.en);
