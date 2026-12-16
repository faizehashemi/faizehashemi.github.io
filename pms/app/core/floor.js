// The floor screen of Makkah: /makkah/floor (public, no login), a landscape TV on the hotel floors. Built from the client's "Makkah PPT.pptx" (2026-12-16),
// redesigned: navy, cream and gold, square corners, no emojis. The slides' wording is plain data, so a desk edits it in Transport → Notice screens → Floor
// screen (FloorPanel.tsx); it is kept like Screens 1 and 2 (signage_config, screen 3). This file holds the default slides and draws one; the page
// makkah/floor.html plays them, and the editor shows its preview through that same page.
// slide { id, kind, name, on, seconds, title, text, lines, note, link, from, to } — lines: one per line, parts split by "|"; "# …" starts a group.
// from / to ("HH:MM", Saudi time): shown only in those hours. The menu comes from the Menu Card and runs from 9 PM to 9 PM: from 21:00 the next day's
// menu plays (menuDay), until 21:00 on that day. It is left out when none is written.
import { toHijri, formatHijri } from './hijri.js';
import { TAABBUDAAT_URL } from './forms-qr.js';
import qrcode from './qrcode.js';

export const FLOOR_SCREEN = 3, FLOOR_W = 1920, FLOOR_H = 1080;
export const defaultFloor = () => ({ rotate: 0, fade: 0.8, slides: [
    { id: 'welcome', kind: 'cover', name: 'Welcome', seconds: 10, title: 'Welcome to Makkah Mukarramah', text: 'A few simple reminders for a peaceful stay' },
    { id: 'men', kind: 'photo', photo: 'ehraam', name: 'Men: Ehraam clothes', seconds: 12, title: 'Men wear Ehraam clothes in the Haram', text: 'Please wear only Ehraam clothes when you go to the Haram.', note: 'Saya kurta is not allowed in the Haram.' },
    { id: 'women', kind: 'photo', photo: 'rida', name: 'Women: plain rida', seconds: 12, title: 'Women wear a plain rida in the Haram', text: 'Please wear a plain rida when you go to the Haram.', note: 'No lace and no designs.' },
    { id: 'qasar', kind: 'statement', name: 'No Qasar Namaz', seconds: 10, title: 'No Qasar Namaz in Makkah', text: 'Please pray your namaz in full.' },
    { id: 'menu', kind: 'menu', name: "Today's menu", seconds: 20, title: "Today's Menu", text: 'Breakfast | 7:30 AM to 9:00 AM\nLunch | 1:30 PM to 2:30 PM\nDinner | 7:00 PM to 8:15 PM' },
    { id: 'mawaid', kind: 'times', name: 'Mawaid timings', seconds: 15, title: 'Mawaid Timings', lines: 'Breakfast | 7:30 AM to 9:00 AM\nLunch | 1:30 PM to 2:30 PM\nTea | 3:30 PM to 5:30 PM | PR floor\nDinner | 7:00 PM to 8:15 PM\nNight tea | 11:30 PM to 1:30 AM | UG floor' },
    { id: 'shuttle', kind: 'groups', name: 'Shuttle bus', seconds: 18, title: 'Shuttle Bus Timings', lines: '# Mohammedi Makan to Haram\nMorning | 7:30 AM to 9:30 AM\nNight | 8:00 PM to 9:30 PM\n# Haram to Mohammedi Makan\nDay | 10:30 AM to 1:30 PM\nNight | 10:30 PM to 1:30 AM', note: 'Thursday and Friday: the day bus from the Haram leaves after namaz, 2:30 PM.' },
    { id: 'board', kind: 'board', name: 'Transport list (live)', seconds: 40, title: 'Transport' },
    { id: 'atraf', kind: 'steps', photo: 'bus', name: 'Atraf ziyarat', seconds: 16, title: 'Atraf Ziyarat', lines: 'Your ziyarat is most probably on the day after you arrive.\nCheck your name on the notice screen on the UG floor.\nCarry your Makkah Mukarramah mansak.\nBe at the bus 15 minutes before it leaves.' },
    { id: 'sabaq', kind: 'times', name: 'Sabaq timings', seconds: 12, title: 'Sabaq Timings', lines: 'Tawaf Ahkaam | 10:00 AM | MP floor\nWadaa Amal | 4:00 PM | MP floor' },
    { id: 'taabbudaat', kind: 'taabbudaat', name: 'Taabbudaat QR', seconds: 18, title: 'Taabbudaat', text: 'for araz in Huzurala TUS', link: TAABBUDAAT_URL },
    { id: 'whatsapp', kind: 'qr', name: 'WhatsApp community', seconds: 15, title: 'Join our WhatsApp community', text: 'All important announcements and daily updates reach you there.', link: 'https://chat.whatsapp.com/GRBw3xuLSl4DRMkxineifc' },
    { id: 'corridor', kind: 'photo', photo: 'corridor', name: 'Kurta and topi', seconds: 12, title: 'Kurta and topi in the corridors', text: 'Please wear your kurta and topi whenever you are in the hotel corridors.', note: 'Especially on the PR, DH and MP floors.' },
    { id: 'wifi', kind: 'wifi', name: 'Wi-Fi', seconds: 15, title: 'Free Wi-Fi', lines: 'Network | MH\nUser ID | 1448\nPassword | m5253', text: 'Connect to the network, then enter the user ID and password on the page that opens.' },
    { id: 'calls', kind: 'cards', name: 'Calling home', seconds: 12, title: 'Calling home', text: 'WhatsApp calls do not work in Saudi Arabia. You can use these apps instead.', lines: 'chat | IMO\nphone | Botim\nvideo | Google Meet (Duo)' },
    { id: 'services', kind: 'cards', name: 'Laundry, SIM, currency, Zamzam', seconds: 20, title: 'Good to know', lines: 'laundry | Laundry | Washing machines are on the terrace, 17th floor. Paid laundry is on the LG floor.\nsim | SIM cards | LG floor, Mohammedi, 3:00 PM to 6:00 PM. Carry a photocopy of your passport and visa.\nmoney | Currency | You can exchange currency near the Haram.\nwater | Zamzam | Sold only at the airport: 12.5 riyals for 5 litres.' },
    { id: 'medical', kind: 'medical', name: 'Medical help', seconds: 15, title: 'For medical assistance', lines: 'hospital | Al Noor Hospital\nazizia | Asian Azizia Medical Centre Co. | Private hospital' },
    { id: 'checkout', kind: 'steps', photo: 'checkout', name: 'Checking out', seconds: 15, title: 'Before you check out', lines: 'Collect your passport.\nHand in your room keys at the reception.\nSwitch off all electrical appliances in your room.' },
].map(s => ({ on: true, ...s })) });

const PHOTOS = ['kaaba', 'ehraam', 'rida', 'bus', 'corridor', 'hospital', 'azizia', 'checkout'];
const ICONS = {   // lucide icons (ISC)
    laundry: '<path d="M3 6h3"/><path d="M17 6h.01"/><rect width="18" height="20" x="3" y="2" rx="2"/><circle cx="12" cy="13" r="5"/><path d="M12 18a2.5 2.5 0 0 0 0-5 2.5 2.5 0 0 1 0-5"/>',
    money: '<rect width="20" height="12" x="2" y="6" rx="2"/><circle cx="12" cy="12" r="2"/><path d="M6 12h.01M18 12h.01"/>',
    sim: '<path d="M12 14v4"/><path d="M14.172 2a2 2 0 0 1 1.414.586l3.828 3.828A2 2 0 0 1 20 7.828V20a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z"/><path d="M8 14h8"/><rect x="8" y="10" width="8" height="8" rx="2"/>',
    water: '<path d="M8 2h8"/><path d="M9 2v2.789a4 4 0 0 1-.672 2.219l-.656.984A4 4 0 0 0 7 10.212V20a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2v-9.789a4 4 0 0 0-.672-2.219l-.656-.984A4 4 0 0 1 15 4.788V2"/><path d="M7 15a6.472 6.472 0 0 1 5 0 6.47 6.47 0 0 0 5 0"/>',
    video: '<path d="m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5"/><rect x="2" y="6" width="14" height="12" rx="2"/>',
    chat: '<path d="M2.992 16.342a2 2 0 0 1 .094 1.167l-1.065 3.29a1 1 0 0 0 1.236 1.168l3.413-.998a2 2 0 0 1 1.099.092 10 10 0 1 0-4.777-4.719"/>',
    phone: '<path d="M13.832 16.568a1 1 0 0 0 1.213-.303l.355-.465A2 2 0 0 1 17 15h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2A18 18 0 0 1 2 4a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v3a2 2 0 0 1-.8 1.6l-.468.351a1 1 0 0 0-.292 1.233 14 14 0 0 0 6.392 6.384"/>',
};
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
const rows = (s) => String(s || '').split(/\r?\n/).map(x => x.trim()).filter(Boolean).map(x => x.split('|').map(p => p.trim()));
const icon = (k) => `<svg class="fl-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="square" aria-hidden="true">${ICONS[k] || ''}</svg>`;
/** a QR code as an <svg> (error correction M, with its white margin) */
export function qrSvg(link, size) {
    const q = qrcode(0, 'M'); q.addData(String(link)); q.make();
    const n = q.getModuleCount(); let d = '';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) { let w = 1; while (x + w < n && q.isDark(y, x + w)) w++; d += `M${x + 4} ${y + 4}h${w}v1h-${w}z`; x += w - 1; }
    return `<svg class="fl-qr" viewBox="0 0 ${n + 8} ${n + 8}" width="${size}" height="${size}" shape-rendering="crispEdges" role="img" aria-label="QR code"><path fill="#fff" d="M0 0h${n + 8}v${n + 8}H0z"/><path d="${d}"/></svg>`;
}
export const menuDishes = (t) => String(t || '').split(/\r?\n/).map(s => s.trim().replace(/\s+,/g, ',').replace(/,(?=\S)/g, ', ')).filter(Boolean);

/** Saudi date and time of a moment: { day, hm } */
const saudiOf = (ms) => { const s = new Date(ms + 3 * 3600e3).toISOString(); return { day: s.slice(0, 10), hm: s.slice(11, 16) }; };
/** the footer's date and time */
export function floorClock(ms) {
    const t = saudiOf(ms), d = new Date(`${t.day}T12:00:00`), h = Number(t.hm.slice(0, 2));
    return { date: `${d.toLocaleDateString('en-GB', { weekday: 'long' })}, ${formatHijri(toHijri(d))}`, time: `${h % 12 || 12}:${t.hm.slice(3)} ${h < 12 ? 'AM' : 'PM'}` };
}
/** the day whose menu is on at a moment: from 21:00 Saudi time it is the next day's */
export const menuDay = (ms) => saudiOf(ms + 3 * 3600e3).day;
/** a screen saved before the menu had breakfast (2026-12-16): its menu slide gets the breakfast time and loses the old standard hours, 9 AM to 9 PM */
export function upgradeFloor(cfg) {
    return { ...cfg, slides: (cfg.slides || []).map(s => {
        if (s.kind !== 'menu' || /^\s*breakfast\b/im.test(s.text || '')) return s;
        const n = { ...s, text: `Breakfast | 7:30 AM to 9:00 AM\n${s.text || ''}`.trim() };
        if (s.from === '09:00' && s.to === '21:00') n.from = n.to = '';
        return n;
    }) };
}
/** the slides to play now. ctx: { now (ms), menu: { day, breakfast, lunch, dinner } | null, trips: true when the transport list has trips } */
export function floorPlaying(cfg, ctx) {
    const t = saudiOf(ctx.now);
    return (cfg.slides || []).filter(s => {
        if (s.on === false) return false;
        const a = s.from || '', b = s.to || '';
        if (a && b && a !== b && !(b > a ? t.hm >= a && t.hm < b : t.hm >= a || t.hm < b)) return false;
        if (s.kind === 'menu') return !!ctx.menu && ctx.menu.day === menuDay(ctx.now) && (menuDishes(ctx.menu.breakfast).length + menuDishes(ctx.menu.lunch).length + menuDishes(ctx.menu.dinner).length) > 0;
        if (s.kind === 'board') return !!ctx.trips;
        return true;
    });
}

/** one slide as HTML (inside the 1920 × 1080 stage). assets: the address of pms/assets/ */
export function floorHtml(s, { assets, menu, now = Date.now() }) {
    const img = (k) => (PHOTOS.includes(k) ? `${assets}signage/floor/${k}.jpg` : '');
    const title = `<h1>${esc(s.title)}</h1>`, text = s.text ? `<p class="fl-text">${esc(s.text)}</p>` : '', note = s.note ? `<p class="fl-note">${esc(s.note)}</p>` : '';
    const L = rows(s.lines);
    const side = (inner, k, cls = '') => `<div class="fl-split ${cls}"><div class="fl-main">${inner}</div><div class="fl-photo"><img src="${img(k)}" alt=""></div></div>`;
    const band = (inner) => `<div class="fl-band">${title}${s.text ? `<p>${esc(s.text)}</p>` : ''}</div><div class="fl-body">${inner}</div>`;
    const scan = () => `<div class="fl-qrside">${qrSvg(s.link, 600)}<p>Scan with your phone camera</p></div>`;
    switch (s.kind) {
        case 'cover': return `<div class="fl-dark">${side(`${title}<i class="fl-rule"></i>${text}`, 'kaaba')}</div>`;
        case 'photo': return side(`${title}<i class="fl-rule"></i>${text}${note}`, s.photo, `fl-${esc(s.photo)}`);
        case 'steps': return side(`${title}<i class="fl-rule"></i><ol class="fl-steps">${L.map(r => `<li>${esc(r.join(' | '))}</li>`).join('')}</ol>`, s.photo, `fl-${esc(s.photo)}`);
        case 'statement': return `<div class="fl-dark fl-centre">${title}<i class="fl-rule"></i>${text}</div>`;
        case 'times': {
            const place = L.some(r => r[2]);
            return band(`<table class="fl-times ${L.length > 3 ? 'many' : ''}">${L.map(r => `<tr><th>${esc(r[0])}</th><td>${esc(r[1])}</td>${place ? `<td class="pl">${esc(r[2])}</td>` : ''}</tr>`).join('')}</table>${note}`);
        }
        case 'groups': {
            const g = [];
            for (const r of L) {
                if (r[0].startsWith('#')) { g.push({ head: r[0].replace(/^#\s*/, ''), rows: [] }); continue; }
                if (!g.length) g.push({ head: '', rows: [] });
                g[g.length - 1].rows.push(r);
            }
            return band(`<div class="fl-cols">${g.map(x => `<section><h2>${esc(x.head)}</h2>${x.rows.map(r => `<div class="fl-slot"><span>${esc(r[0])}</span><b>${esc(r[1])}</b></div>`).join('')}</section>`).join('')}</div>${note}`);
        }
        case 'cards': {
            const long = L.some(r => r[2]);
            return band(`<div class="fl-cards ${long ? 'long' : ''}" style="grid-template-columns:repeat(${long && L.length > 3 ? 2 : Math.max(1, L.length)},1fr)">${L.map(r => `<section>${icon(r[0])}<div><h2>${esc(r[1])}</h2>${r[2] ? `<p>${esc(r[2])}</p>` : ''}</div></section>`).join('')}</div>`);
        }
        case 'medical': return band(`<div class="fl-cols fl-places">${L.map(r => `<section>${img(r[0]) ? `<img src="${img(r[0])}" alt="">` : ''}<h2>${esc(r[1])}</h2>${r[2] ? `<p>${esc(r[2])}</p>` : ''}</section>`).join('')}</div>`);
        case 'wifi': return `<div class="fl-split fl-wifi"><div class="fl-main">${title}<i class="fl-rule"></i>${text}</div><div class="fl-codes">${L.map(r => `<div><span>${esc(r[0])}</span><b>${esc(r[1])}</b></div>`).join('')}</div></div>`;
        case 'qr': return `<div class="fl-split fl-scan"><div class="fl-main">${title}<i class="fl-rule"></i>${text}</div>${scan()}</div>`;
        case 'taabbudaat': return `<div class="fl-dark"><div class="fl-split fl-scan"><div class="fl-main"><div class="fl-ar" lang="ar">تعبدات</div>${title}<p class="fl-sub">${esc(s.text)}</p>
            <div class="fl-kinds">${[['طواف', 'Tawaf'], ['بلاغ', 'Balagh'], ['عمرة مفردة', 'Umra Mufradah'], ['ختم القرآن', 'Khatmul Quran']].map(([a, e]) => `<div><b lang="ar">${a}</b>${e}</div>`).join('')}</div>
            <p class="fl-text">Enter your ITS number, choose what you have done, and send.</p></div>${scan()}</div></div>`;
        case 'menu': {
            const time = Object.fromEntries(rows(s.text).map(r => [r[0].toLowerCase(), r[1] || '']));
            const meals = [['Breakfast', 'الفطور', menuDishes(menu?.breakfast), time.breakfast], ['Lunch', 'الغداء', menuDishes(menu?.lunch), time.lunch], ['Dinner', 'العشاء', menuDishes(menu?.dinner), time.dinner]].filter(m => m[2].length);
            const wide = meals.length > 2 ? 48 : 58, ch = meals.length > 2 ? 24 : 32;   // three meals: narrower columns, so long dishes count as two lines
            const most = Math.max(1, ...meals.map(m => m[2].reduce((n, d) => n + Math.max(1, Math.ceil(d.length / ch)), 0))), size = Math.max(26, Math.min(wide, Math.floor(590 / most / 1.28)));
            const day = menu?.day ? new Date(`${menu.day}T12:00:00`) : null;   // before midnight the menu is already tomorrow's
            const head = day && menu.day > saudiOf(now).day ? String(s.title || '').replace(/^today/i, 'Tomorrow') : s.title;
            return `<div class="fl-band"><h1>${esc(head)}</h1>${day ? `<p>${day.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}, ${formatHijri(toHijri(day))}</p>` : ''}</div><div class="fl-body fl-top"><div class="fl-cols fl-menu ${meals.length > 2 ? 'three' : ''}" style="--dish:${size}px">${meals.map(([en, ar, d, t]) => `<section><h2><span>${en}</span><em>${esc(t)}</em><b lang="ar">${ar}</b></h2><ul>${d.map(x => `<li dir="auto">${esc(x)}</li>`).join('')}</ul></section>`).join('') || '<p class="fl-text">No menu is written for today yet.</p>'}</div></div>`;
        }
        default: return `<div class="fl-dark fl-centre">${title}${text}</div>`;
    }
}

export const floorCss = (assets) => `
@font-face { font-family: "FloorArabic"; src: local("AL-KANZ"), url("${assets}fonts/AlKanz.ttf") format("truetype"); unicode-range: U+0600-06FF, U+0750-077F, U+08A0-08FF, U+FB50-FDFF, U+FE70-FEFF; }
@font-face { font-family: "FloorSerif"; src: url("${assets}fonts/EBGaramond-Variable.ttf") format("truetype"); font-weight: 400 800; }
#stage { --navy: #0f1830; --paper: #fbf8f1; --gold: #8f6c1c; --gold-l: #d9bf7a; --line: #d8ccb2; --ink: #1d1a14; font-family: "FloorArabic", "FloorSerif", Garamond, Georgia, serif; font-variant-numeric: lining-nums; color: var(--ink); background: var(--navy); }
.fl { position: absolute; inset: 0 0 78px; background: var(--paper); overflow: hidden; display: flex; flex-direction: column; }
.fl * { box-sizing: border-box; margin: 0; }
.fl h1 { font-size: 112px; line-height: 1.04; font-weight: 600; color: var(--navy); text-wrap: balance; }
.fl .fl-rule { display: block; width: 150px; height: 5px; background: var(--gold-l); margin: 42px 0; flex: none; }
.fl-text { font-size: 54px; line-height: 1.3; max-width: 24em; text-wrap: pretty; }
.fl .fl-note { font-size: 50px; line-height: 1.25; font-weight: 600; color: var(--navy); background: #f1e7cf; padding: 24px 34px; margin-top: 46px; align-self: flex-start; }
.fl-split { flex: 1; display: grid; grid-template-columns: 1fr 720px; min-height: 0; }
.fl-main { padding: 60px 80px 60px 110px; display: flex; flex-direction: column; justify-content: center; min-width: 0; }
.fl-photo { min-height: 0; overflow: hidden; } .fl-photo img { width: 100%; height: 100%; object-fit: cover; display: block; }
.fl-ehraam .fl-photo, .fl-checkout .fl-photo { background: #fff; } .fl-ehraam .fl-photo img, .fl-checkout .fl-photo img { object-fit: contain; }
.fl-dark { flex: 1; display: flex; flex-direction: column; background: var(--navy); min-height: 0; }
.fl-dark h1 { color: #fbf6e8; } .fl-dark .fl-text { color: #ded5bf; } .fl-dark .fl-main h1 { font-size: 128px; }
.fl-centre { align-items: center; justify-content: center; text-align: center; padding: 0 140px; } .fl-centre h1 { font-size: 168px; } .fl-centre .fl-text { font-size: 66px; }
.fl-steps { list-style: none; padding: 0; counter-reset: n; display: grid; gap: 34px; }
.fl-steps li { counter-increment: n; display: grid; grid-template-columns: 84px 1fr; gap: 30px; align-items: center; font-size: 52px; line-height: 1.2; }
.fl-steps li::before { content: counter(n); width: 84px; height: 84px; display: grid; place-items: center; background: var(--navy); color: var(--gold-l); font-size: 50px; font-weight: 600; }
.fl-band { background: var(--navy); padding: 38px 110px 42px; border-bottom: 5px solid var(--gold-l); flex: none; }
.fl-band h1 { color: #fbf6e8; font-size: 100px; } .fl .fl-band p { color: #ded5bf; font-size: 46px; line-height: 1.25; margin-top: 10px; }
.fl-body { flex: 1; min-height: 0; padding: 46px 110px; display: flex; flex-direction: column; justify-content: center; } .fl-top { justify-content: flex-start; }
.fl .fl-body .fl-note { margin-top: 36px; font-size: 46px; }
.fl-times { width: 100%; border-collapse: collapse; } .fl-times th, .fl-times td { text-align: left; padding: 44px 0; border-bottom: 2px solid var(--line); font-size: 84px; line-height: 1.1; font-weight: 500; }
.fl-times tr:last-child > * { border-bottom: 0; } .fl-times th { font-weight: 600; color: var(--navy); } .fl-times .pl { text-align: right; color: var(--gold); font-size: 60px; }
.fl-times.many th, .fl-times.many td { padding: 24px 0; font-size: 70px; } .fl-times.many .pl { font-size: 54px; }
.fl-cols { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; gap: 70px; min-height: 0; }
.fl-cols h2 { font-size: 58px; line-height: 1.15; font-weight: 600; color: var(--navy); border-bottom: 4px solid var(--navy); padding-bottom: 18px; }
.fl-slot { padding: 24px 0; border-bottom: 2px solid var(--line); } .fl-slot span { display: block; font-size: 44px; color: var(--gold); font-weight: 600; line-height: 1.1; } .fl-slot b { font-size: 74px; font-weight: 500; line-height: 1.15; white-space: nowrap; }
.fl-cards { display: grid; gap: 34px; } .fl-cards section { border: 2px solid var(--line); background: #fff; padding: 60px 40px; text-align: center; }
.fl-ic { width: 150px; height: 150px; color: var(--gold); } .fl .fl-cards h2 { font-size: 64px; font-weight: 600; color: var(--navy); line-height: 1.1; margin-top: 24px; }
.fl-cards.long section { padding: 36px 40px; text-align: left; display: grid; grid-template-columns: 120px 1fr; gap: 36px; align-items: center; } .fl-cards.long .fl-ic { width: 120px; height: 120px; }
.fl .fl-cards.long h2 { margin: 0 0 10px; font-size: 60px; } .fl-cards p { font-size: 43px; line-height: 1.25; }
.fl-places img { width: 100%; height: 440px; object-fit: cover; object-position: 50% 30%; display: block; } .fl .fl-places h2 { border: 0; margin-top: 26px; padding: 0; } .fl .fl-places p { font-size: 46px; line-height: 1.25; margin-top: 8px; }
.fl-wifi { grid-template-columns: 1fr 860px; } .fl-codes { background: var(--navy); display: flex; flex-direction: column; justify-content: center; gap: 46px; padding: 0 90px; }
.fl-codes span { display: block; font-size: 46px; color: var(--gold-l); line-height: 1.1; } .fl-codes b { display: block; font-size: 138px; line-height: 1.1; font-weight: 600; color: #fff; letter-spacing: .02em; }
.fl-scan { grid-template-columns: 1fr 760px; } .fl-qrside { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 34px; background: #f1e7cf; } .fl-qrside p { font-size: 46px; font-weight: 600; color: var(--navy); } .fl-qr { display: block; }
.fl-ar { font-size: 96px; line-height: 1.2; color: var(--gold-l); } .fl .fl-sub { font-size: 54px; font-style: italic; color: var(--gold-l); margin-top: 8px; }
.fl .fl-kinds { display: grid; grid-template-columns: 1fr 1fr; gap: 18px; margin: 36px 0; } .fl-kinds div { border: 2px solid #6d6447; padding: 10px 24px 14px; font-size: 44px; color: #fbf6e8; line-height: 1.2; } .fl-kinds b { display: block; font-size: 52px; line-height: 1.3; font-weight: 400; color: var(--gold-l); }
.fl-menu h2 { display: flex; align-items: baseline; gap: 26px; } .fl-menu h2 span { font-size: 66px; } .fl-menu h2 em { font-style: normal; font-size: 40px; font-weight: 500; color: var(--gold); flex: 1; } .fl-menu h2 b { font-size: 62px; font-weight: 400; color: var(--gold); line-height: 1; }
.fl-menu.three { gap: 56px; } .fl-menu.three h2 { flex-wrap: wrap; gap: 0 20px; } .fl-menu.three h2 span { flex: 1; font-size: 58px; } .fl-menu.three h2 b { font-size: 56px; } .fl-menu.three h2 em { order: 3; flex: 0 0 100%; font-size: 36px; margin-top: 6px; }
.fl-menu ul { list-style: none; padding: 22px 0 0; } .fl-menu li { font-size: var(--dish); line-height: 1.28; overflow-wrap: anywhere; }
.fl-foot { position: absolute; left: 0; right: 0; bottom: 0; height: 78px; background: #0a1124; color: #cfc6b1; display: flex; align-items: center; gap: 40px; padding: 0 110px; font-size: 36px; } .fl-foot span:nth-child(1) { color: var(--gold-l); } .fl-foot span:nth-child(2) { margin-left: auto; } .fl-foot span:nth-child(3) { color: #fff; font-weight: 600; min-width: 170px; text-align: right; }
.fl-frame { position: absolute; left: 0; top: 0; width: 1920px; height: 1002px; border: 0; background: #fff; }
`;
