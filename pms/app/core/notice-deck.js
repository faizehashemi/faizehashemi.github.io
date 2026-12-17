// The slides of the two notice screens (/makkah/signage1 and /signage2), started afresh on 2026-12-17 in the look the client chose: brown header, cream page,
// gold tables, one topic a page, no emojis. The facts come from the old notice screens; where the floor screen (core/floor.js) says otherwise, the floor
// screen is right. Both screens play all of them; screen 2 starts half way, so the two TVs show different pages side by side.
// Each is a free design slide, so a desk can change it in Transport → Notice screens. Pictures: pms/assets/signage/notice/ (icons and QR codes).
const BROWN = '#8a6a1f', CREAM = '#fbf4e4', SAND = '#f5e6c0', PALE = '#fbf0d4', INK = '#3b2a08', SOFT = '#5a4a26', RED = '#b3101f', GOLD = '#d9b45a';
const HEAD = 'Playfair Display', BODY = 'Poppins';
const asset = (f) => `asset:signage/notice/${f}.svg`;

const text = (t, x, y, w, h, size, more = {}) => ({ type: 'text', text: t, x, y, w, h, size, font: BODY, color: INK, align: 'center', valign: 'middle', pad: 0, lh: 1.3, ...more });
const box = (x, y, w, h, fill, more = {}) => ({ type: 'shape', shape: 'rect', x, y, w, h, fill, ...more });
const pic = (src, x, y, w, h, more = {}) => ({ type: 'image', src, fit: 'contain', x, y, w, h, ...more });
const table = (cells, y, h, more = {}) => ({ type: 'table', cells, x: 70, y, w: 940, h, head: true, font: BODY, size: 50, line: '#ffffff', lineW: 4, headBg: BROWN, headColor: '#ffffff', cellBg: SAND, altBg: PALE, color: INK, bold: true, ...more });
const pill = (t, w = 620) => text(t, 540 - w / 2, 490, w, 104, 50, { bold: true, color: BROWN, bg: SAND, radius: 52 });
const bar = (t, y) => text(t, 70, y, 940, 96, 48, { bold: true, color: '#ffffff', bg: BROWN });
/** a panel: gold edge, heading, text */
const panel = (y, h, head, body, more = {}) => {
    const dark = more.dark, x = more.x ?? 70, w = more.w ?? 940, hh = more.headH ?? 100;
    return [box(x, y, w, h, dark ? BROWN : SAND), box(x, y, 14, h, GOLD),
        text(head, x + 60, y + 40, w - 110, hh, more.headSize ?? 60, { bold: true, font: HEAD, align: 'left', color: dark ? '#ffffff' : BROWN }),
        text(body, x + 60, y + 50 + hh, w - 110, h - hh - 90, more.size ?? 46, { align: 'left', valign: 'top', color: dark ? '#ffffff' : INK, lh: 1.35 })];
};

function page(id, name, icon, title, seconds, elements) {
    const all = [box(0, 0, 1080, 420, BROWN), pic(asset(icon), 470, 60, 140, 140), text(title, 40, 215, 1000, 150, title.length > 20 ? 72 : title.length > 16 ? 88 : 100, { font: HEAD, color: '#ffffff', bold: true, lh: 1.15 }),
        box(0, 420, 1080, 10, GOLD), ...elements, box(0, 1830, 1080, 90, BROWN), text('Faiz e Hashemi, Makkah Mukarramah', 40, 1830, 1000, 90, 34, { color: '#ffffff' })];
    return { id, kind: 'design', name, on: true, seconds, fit: 'contain', bg: '#000000', media: [], sched: { on: false }, design: { bg: CREAM, elements: all.map((e, i) => ({ id: `${id}${i}`, ...e })) } };
}

const pages = () => [
    page('wifi', 'Wi-Fi', 'wifi', 'Wi-Fi Information', 18, [
        table([['Network', 'MH'], ['User ID', '1448'], ['Password', 'm5253']], 520, 480, { head: false, size: 64 }),
        pic(asset('qr-wifi'), 320, 1070, 440, 440),
        text('Scan to connect to MH, then enter the user ID and password on the page that opens.', 90, 1550, 900, 210, 46, { color: SOFT }),
    ]),
    page('mawaid', 'Mawaid timings', 'meals', 'Mawaid Timings', 18, [
        pill('PR Floor', 500),
        table([['Meal', 'Time'], ['Breakfast', '7:30 – 9:00 AM'], ['Lunch', '1:30 – 2:30 PM'], ['Tea', '3:30 – 5:30 PM'], ['Dinner', '7:00 – 8:15 PM'], ['Night Tea\nUG Floor', '11:30 PM –\n1:30 AM']], 650, 810, { size: 52 }),
        text('Thursday & Friday lunch: 1:00 PM', 70, 1510, 940, 100, 50, { bold: true, color: RED }),
        text('Please be punctual and attend on time.', 70, 1640, 940, 100, 44, { color: SOFT }),
    ]),
    page('shuttle', 'Shuttle bus, daily', 'bus', 'Shuttle Bus Timings', 20, [
        pill('Daily, except Friday', 680),
        bar('Mohammedi Makan to Haram', 650),
        table([['Morning', '8:00 – 9:30 AM'], ['Night', '8:00 – 9:00 PM']], 746, 290, { head: false, size: 54 }),
        bar('Haram to Mohammedi Makan', 1080),
        table([['Day', '12:30, 1:00,\n1:15 PM'], ['Night', '11:00, 11:30 PM\n12:00, 12:30,\n1:00 AM']], 1176, 430, { head: false, size: 50 }),
        text('Shuttle queries: 0546356413, 052689883', 70, 1660, 940, 110, 44, { bold: true, color: BROWN }),
    ]),
    page('friday', 'Shuttle bus, Thursday and Friday', 'calendar', 'Thursday & Friday Shuttle', 16, [
        bar('Mohammedi Makan to Haram', 540),
        table([['Friday', '7:30 – 8:30 AM']], 636, 230, { head: false, size: 58 }),
        bar('Haram to Mohammedi Makan', 950),
        table([['Thursday\nand Friday', '2:30 PM\nafter namaz']], 1046, 320, { head: false, size: 58 }),
        text('Night timings are the same as on other days.', 90, 1440, 900, 160, 48, { bold: true, color: RED }),
        text('Shuttle queries: 0546356413, 052689883', 70, 1640, 940, 110, 44, { bold: true, color: BROWN }),
    ]),
    page('clothes', 'Haram clothes', 'shirt', 'Haram Clothes', 18, [
        box(70, 510, 440, 590, '#ffffff'), pic('asset:signage/floor/ehraam.jpg', 80, 520, 420, 570),
        box(70, 1170, 440, 590, '#ffffff'), pic('asset:signage/floor/rida.jpg', 80, 1180, 420, 570, { fit: 'cover' }),
        text('Men', 560, 520, 450, 100, 76, { font: HEAD, bold: true, color: BROWN, align: 'left' }),
        text('Only Ehraam clothes in the Haram', 560, 640, 460, 220, 52, { bold: true, align: 'left', valign: 'top' }),
        text('Saya kurta is not allowed.', 560, 890, 460, 150, 48, { bold: true, color: RED, align: 'left', valign: 'top' }),
        text('Women', 560, 1180, 450, 100, 76, { font: HEAD, bold: true, color: BROWN, align: 'left' }),
        text('Plain rida of a single colour in the Haram', 560, 1300, 460, 230, 52, { bold: true, align: 'left', valign: 'top' }),
        text('No lace and no designs.', 560, 1560, 460, 150, 48, { bold: true, color: RED, align: 'left', valign: 'top' }),
    ]),
    page('general', 'General instructions', 'list', 'General Instructions', 16, [
        ...panel(520, 380, 'No Qasar Namaz in Makkah', 'Please pray your namaz in full.', { dark: true, size: 54, headSize: 62 }),
        ...panel(950, 380, 'Atraf Ziyarat', 'Carry your Makkah Mukarramah mansak.', { size: 54, headSize: 62 }),
        ...panel(1380, 380, 'Queries and Services', 'Scan the QR code provided in your room.', { size: 54, headSize: 62 }),
    ]),
    page('sabaq', 'Sabaq timings', 'book', 'Sabaq Timings', 16, [
        pill('MP Floor', 500),
        table([['Sabaq', 'Day', 'Time'], ['Tawaf Ahkaam', 'One day after arrival', '10:00 AM'], ['Wadaa Amal', 'One day before departure', '4:00 PM']], 680, 1030, { size: 52 }),
    ]),
    page('laundry', 'Laundry', 'laundry', 'Laundry', 14, [
        ...panel(530, 680, 'Self Laundry', '**17th floor, on the terrace**\nWashing machines are available. Please bring your own detergent.', { headSize: 84, headH: 130, size: 60 }),
        ...panel(1300, 420, 'Paid Laundry', '**LG floor**', { headSize: 84, headH: 130, size: 60 }),
    ]),
    page('sim', 'SIM card', 'sim', 'SIM Card', 14, [
        pill('LG Floor, Mohammedi', 720),
        text('3:00 – 6:00 PM', 70, 690, 940, 360, 106, { bold: true, color: '#ffffff', bg: BROWN }),
        ...panel(1150, 560, 'Please carry', 'A photocopy of your passport and visa.', { headSize: 84, headH: 130, size: 66 }),
    ]),
    page('whatsapp', 'WhatsApp community', 'chat', 'WhatsApp Community', 18, [
        text('Join our WhatsApp community to get important announcements.', 60, 470, 960, 220, 50, { bold: true }),
        box(190, 720, 700, 700, BROWN), pic(asset('qr-whatsapp'), 204, 734, 672, 672),
        text('Scan with your phone camera', 90, 1480, 900, 100, 48, { color: SOFT }),
    ]),
];

/** The slides of screen 1 or 2, in playing order */
export function noticeDeck(n) {
    const p = pages(), half = n === 2 ? p.length / 2 : 0;
    return [...p.slice(half), ...p.slice(0, half)];
}
