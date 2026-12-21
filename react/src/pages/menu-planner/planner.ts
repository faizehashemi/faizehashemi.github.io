// Menu planner: the kitchen's menu sheets (one block per day: date cell, then breakfast, lunch, dinner and tea beside it, thaal counts in the first
// column) ↔ the menus saved per date (menu_days). Pure, so that the tests and the one-time load of the past sheets use the same reader as the page.

export type Counts = { b?: number; l?: number; d?: number };
export type MenuDay = { day: string; breakfast: string; lunch: string; dinner: string; tea: string; counts: Counts };
export type Meal = 'breakfast' | 'lunch' | 'dinner';
export const MEALS: Meal[] = ['breakfast', 'lunch', 'dinner'];
export type HijriLib = { toHijri: (d: Date) => { year: number; month: number; day: number }; fromHijri: (y: number, m: number, d: number) => Date; HIJRI_MONTHS: string[] };
export type ReadDay = MenuDay & { text: string; unsure: boolean };   // text: the date as written on the sheet; unsure: its parts do not agree

const pad = (n: number) => String(n).padStart(2, '0');
export const isoOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const dateOf = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (iso: string, n: number) => { const d = dateOf(iso); return isoOf(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)); };
const apart = (a: string, b: string) => Math.round((Date.UTC(+b.slice(0, 4), +b.slice(5, 7) - 1, +b.slice(8)) - Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1, +a.slice(8))) / 864e5);
/** the Sunday of a date's week */
export const weekStart = (iso: string) => addDays(iso, -dateOf(iso).getDay());

/** Ramadaan: the first meal is Sihori, the second Iftari */
export const mealLabels = (hijriMonth: number): Record<Meal, string> => (hijriMonth === 8 ? { breakfast: 'Sihori', lunch: 'Iftari', dinner: 'Dinner' } : { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner' });

/* ------------------------------------------------ dishes ------------------------------------------------ */
// words the sheets spell in more than one way → the spelling kept
const SPELLINGS = `Aaloo: aalo aalu aloo alu balu | Achar: achaar achsr ahcar ichar | Akhkha: akha akhakha akhkah akkha alkhkha | Almond: almaond | Apple: appele
Bharela: bhareala | Bhaji: bhajee bhajhiya | Bhajiya: bhaijya bhjiya | Bhartu: bahrtu bharatu | Bhel: bhhel | Bhurji: bhurjee | Bateta: batetea bteta btetea | Began: bengan
Birasta: brista | Biryani: biryan | Biscuit: buiscuit | Boiled: boilsd | Boneless: bornless | Bread: brerad | Roll: rol | Broccoli: broccli brocli brocly brooccli | Brownie: browni | Butter: buter butterr buttr
Capsicum: capcicum | Caramel: caramal icaramel | Cauliflower: caulifower | Celery: cellery selery | Chaas: cahhas chas chass chhas | Chatni: chatny | Chawal: cahwal chaval chwal | Cheese: chees cheez chheez
Chicken: chciken chcken chiaken chicekn chickern chiicekn chikcen chikcken chiken chkn chlicken | Chickoli: chikoli | Chilli: chili | Chinese: chaines chinees chines chinies | Chana: chna | Chocolate: choclate
Chopsuey: chopsi chopsy | Chowder: chawder | Cocoa: cococa | Coffee: coffe | Cornflakes: conflaks conflex cornflacks cornflaks cornflax cornflex | Coriander: coriender | Cucumber: cucmber cucucmber cucum cucumbar
Curry: cury | Custard: custerd | Cutlet: cutletts | Cutlets: cuttlets | Dahi: dahee tahee | Dal: daal ddal | Dairy: dairi | Dhungar: dhungaar dungar | Doodh: dooh | Dragon: dragen | Doritos: doritoss dortos
Doodi: doodhi dudee dudhi dudi | Faludo: faloodo | Falooda: flooda | Flakes: faks flaks flx | Fries: frits | Fry: fryl | Gadeer: gadeeer | Gajar: gajer | Gakhar: gakhad | Garlic: garlick | Gobhi: gobi kobhi kobi
Gosht: ghost goasht gohst goht gosdht gosh gost | Ghotala: gotala | Grapes: graps | Gravy: garavy gravi graviy | Green: greeen vgreen | Guava: guvava | Gurda: gurada gurdai gurgda | Gavar: gaavar gawar guvar guwar
Halwa: halva | Halwan: alvan alwaan halvan halwaan | Halwo: halvo | Hareero: hariro | Hareera: harira | Horlicks: horlick horliks horloks | Hyderabadi: hydrabadi | Iftari: iftaree | Italian: italiyan
Jangbahari: jangbhari jungbahari | Jeera: jeea jeear jeer zeera | Kabab: kbab | Kabeer: kabir | Kachumer: kachmer kachumar kachumber khachumer | Kadai: kadaee karai | Kadi: kaadi | Kasak: kassak
Kaju: kaaju | Kaleji: kalegi | Kalamro: kalamra kalmro | Kalingar: kalngar | Kari: kaari kaaree karee | Keema: keem kemma kheema | Keemo: kemo | Keri: keru | Kevti: kevtin kewti | Kheer: khheer kheeam | Khichdi: khidri kichda khichri khicheree khichree
Khichdo: kichdo kichro khchro khichro khichra | Kothmeer: kotmir | Khubz: khubuz | Lachko: lachka | Lagan: laagan | Laganya: laganiya | Lawabdar: lavabdaar lavabdar lawabdaar lawadar luvabdaar luwadar | Lazeez: laziz lazzez lazeea
Lemon: lemaon | Litchi: lichi | Lobiya: lobia | Lolly: loly | Macaroni: macroni mecroni | Majestic: magestic mejestick | Makhni: malkhni | Malai: malaee malae | Maleedo: malido mlido malee | Malpuwa: malpoha malpuva
Manchow: manchav manchaw | Manchurian: manchiriyan manchrian manchuiran manchuriyan | Manda: mnda | Masala: maala | Masoor: massor msoor | Maththo: matho mathto mattho mitthu miththto mththo mitho miththo mittho mithhu miththu mithu | Maththa: mattha
Mayonnaise: mayonees mayonies | Melon: mrlon | Muglai: muglaee | Mutton: matton muton muttton | Mushroom: mashroom | Mumtaz: mumtaaz | Nargis: nargees | Navratan: navratn navrtan | Nihari: niharee | Noodles: noodel noodels | Nuggets: nugets
Olive: oliv | Olives: olivs | Omelette: omelete omlet omlett omlette | Orange: orang | Pak: paak | Pani: paani | Paneer: panneer panco | Palidu: paledu paleedu palida plidu | Papad: papar papd | Paratha: parata paratah parataha
Pav: oav paav | Petis: paeties perties petes peties pery | Pie: paee | Pineapple: pineaaple pinepple | Pieces: pices piecse | Pcs: psc | Poori: puri | Pudina: pudeena | Pudding: puding | Pulav: pualv pula puvva | Radish: reddish
Rajma: rajam | Readymade: readymad readymaid | Russian: rasisan rassian rusian | Roti: rori | Salad: asalad saald sald slad | Samuli: samuly | Sambar: samber | Sauce: saus sause sos suace suase | Saag: saak sag sak | Scramble: scrambl sramble
Seekh: seek | Shakranu: sahkranu shakrnu | Shawarma: shavarma | Schezwan: sezvan sezwan shezvan shezwan | Sahwaq: sahawaq | Sharbat: sharabat shartbat sherbat sherbet shrabat shrbat | Shehad: shaehad shehed | Shireen: shiren shirin shreen | Sheer: shher isheer
Sizzler: sizler | Souffle: sauffle suffle sufle | Soup: oup saoup | Spinach: spinatch | Spring: sprin | Strawberry: starwberry stawbery straberi straberry strawberri strawbery | Surprise: surprize | Suji: sooji sauji
Tadka: tadaka tarka | Tahina: taheena | Tandoori: tandori tanduri | Tarkari: arkari takaree takari tarakri tarkaaree tarkaari tarkare tarkaree trakari | Tikka: tikhkha tikkha | Tiramisu: teramesu teramisu | Tomato: tamato tomet tometo | Topping: toping | Trifle: tryfal
Tukda: tukra | Tuver: toovvar toovver toor tovver tuvar tuvvar tuvver tuwer tuwwar tuwwer | Vahanvati: vahanvaty | Vanilla: vanila venila venilla | Vatana: vatam vatan | Vegetable: vegitable | Veggies: withveggies | Wafer: waffer | Wagharela: vagharela | Waghareli: vaghareli | Wagar: wagaar wagahr
Yemeni: yameni yamani yamni yemani | Zarda: zarada | With: wirh witth`;
const SPELL: Record<string, string> = { icecream: 'Ice Cream', icream: 'Ice Cream', dalgosht: 'Dal Gosht', golpani: 'Gol Pani', gulabjamoon: 'Gulab Jamoon', khoprapaak: 'Khopra Pak', khoprapak: 'Khopra Pak', sheerkhurma: 'Sheer Khurma', sheerkhurmo: 'Sheer Khurmo', sheerkurmo: 'Sheer Khurmo', shirkhurmo: 'Sheer Khurmo',
    alkabeer: 'Al Kabeer', albaik: 'Al Baik', hongkong: 'Hong Kong', chickentarkari: 'Chicken Tarkari', chickenpuav: 'Chicken Pulav', chawalpalidu: 'Chawal, Palidu', bhindamanda: 'Bhinda, Manda', kalejibread: 'Kaleji, Bread', lawabdartarkari: 'Lawabdar Tarkari', muttonbiryani: 'Mutton Biryani', jameshireen: 'Jam e Shireen', salang: 'Salan', salag: 'Salan', bbq: 'BBQ', kfc: 'KFC', kfs: 'KFC', fmb: 'FMB', tus: 'TUS' };
for (const e of SPELLINGS.split(/[|\n]/)) { const [to, from] = e.split(':'); for (const f of from.trim().split(/\s+/)) SPELL[f] = to.trim(); }

const SMALL = new Set(['with', 'in', 'and', 'of', 'the', 'na', 'ni', 'no', 'nu', 'e', 'on', 'per', 'for']);
const word = (w: string, i: number) => {
    const k = w.toLowerCase(), fixed = SPELL[k];
    if (fixed) return fixed;
    if (i > 0 && SMALL.has(k)) return k;
    return k.charAt(0).toUpperCase() + k.slice(1);
};
/** one line of a menu: single spaces, "A/B" and "A , B" → "A, B", Title Case, one spelling */
export function tidyLine(s: string) {
    const parts = String(s ?? '').replace(/[`\u00a0]/g, ' ').replace(/(^|[^\d])\.(?=\s|$)/g, '$1 ').split(/\s*[/\\,]\s*/).map(x => x.replace(/\s+/g, ' ').trim()).filter(Boolean);
    return parts.map(p => { let i = 0; return p.replace(/[A-Za-z][A-Za-z']*/g, w => word(w, i++)).replace(/Corn Flakes/g, 'Cornflakes'); }).join(', ');
}
/** a meal's cells → its dishes, one per line. "NAMAK/ICE CREAM" is two dishes; a line written twice is kept once */
export function tidyMeal(cells: string[]) {
    const out: string[] = [];
    for (const c of cells) for (const l of String(c ?? '').split(/\n/)) {
        let t = tidyLine(l);
        if (!t || /^(?:(?:breakfast|lunch|dinner)\s*:\s*)?\d+$/i.test(t)) continue;   // "Lunch: 28", "70": a thaal count among the dishes
        const m = /^Namak,? (.+)$/.exec(t);
        if (m) { if (!out.includes('Namak')) out.push('Namak'); t = m[1]; }
        if (!out.includes(t)) out.push(t);
    }
    return out.join('\n');
}
export const lines = (s: string | null | undefined) => String(s ?? '').split('\n').map(x => x.trim()).filter(Boolean);
export const isEmpty = (m: Partial<MenuDay> | undefined | null) => !m || !MEALS.some(k => lines(m[k]).length);
/** the same menu, whatever the spacing and capitals */
export const sameMenu = (a: Partial<MenuDay>, b: Partial<MenuDay>) => MEALS.every(k => tidyMeal(lines(a[k])) === tidyMeal(lines(b[k])));

/* ------------------------------------------------- dates ------------------------------------------------ */
const GREG = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const WEEK = ['su', 'mo', 'tu', 'we', 'th', 'fr', 'sa'];
const GREG_RX = /(\d{1,2})\s*(?:st|nd|rd|th)?[\s,.-]*(jan|feb|mar|apr|may|jun|jul|uly|aug|sep|oct|nov|dec)[a-z]*[\s,.-]*(\d{4})?/i;
const MONTH_FIRST = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(\d{1,2})\s+(\d{4})/i;
const DAY_RX = /^[\s`]*(su|mon|tu|we|th|fr|sat)[a-z]*\W*(day)?\W*\d/i;
const HIJRI_RX = /(\d{1,2})\s*([a-z][a-z .'-]*?)[\s,.]*(1[34]\d\d|$|(?=\n|\d))/i;
export function hijriMonth(name: string): number | null {
    const t = name.toLowerCase().replace(/[^a-z]/g, ''), second = /a+k+h|uk+h|s[ae]+n|th?an/.test(t.replace(/^(rabi|jam|jum)[a-z]{0,3}?/, ''));
    if (/^m[ou]h/.test(t)) return 0;
    if (/^saf/.test(t)) return 1;
    if (/^rab/.test(t)) return second ? 3 : 2;
    if (/^j[aou]+m/.test(t)) return second ? 5 : 4;
    if (/^raj/.test(t)) return 6;
    if (/^s[h]?[ae]*[hb]*a?b/.test(t)) return 7;
    if (/^ram/.test(t)) return 8;
    if (/^shaw|^shav/.test(t)) return 9;
    if (/^z[iu]l?q|^z[iu]lk/.test(t)) return 10;
    if (/^z[iu]l/.test(t)) return 11;
    return null;
}
/** the ways a sheet writes a date: "FEB 27 2019", "11 /09/2023", "10 0CT 2022", "1 DE 2025" → day, month, year */
const straight = (s: string) => s.replace(MONTH_FIRST, '$2 $1 $3').replace(/(\d)\s*0ct\b/i, '$1 oct').replace(/(\d)\s*de\s+(\d{4})/i, '$1 dec $2')
    .replace(/(\d{1,2})\s*\/\s*(\d{1,2})\s*\/\s*(\d{4})/, (m, d, mo, y) => (GREG[+mo - 1] ? `${d} ${GREG[+mo - 1]} ${y}` : m));
/** "MONDAY 08 JULY 2024 / 2 MOHARRAM 1446 H.": the weekday, then the Gregorian date */
export const isDateCell = (s: string) => s.length < 90 && DAY_RX.test(s) && (GREG_RX.test(straight(s)) || /\d\s*[a-z][a-z .'-]*1[34]\d\d/i.test(s));
/** The date a cell means. A sheet's date has the weekday, the Gregorian and the Misri date, and any of them may be mistyped: the date that most of
 * them agree on wins, then the one that follows the day before it on the sheet. */
export function readDate(raw: string, prev: string | null, H: HijriLib): { day: string; unsure: boolean } | null {
    const cell = straight(raw), g = GREG_RX.exec(cell) ?? /(\d{1,2})()\s*(\d{4})?/.exec(cell); if (!g) return null;
    const rest = cell.slice(g.index + g[0].length), h = HIJRI_RX.exec(rest), hm = h ? hijriMonth(h[2]) : null;
    const wd = WEEK.findIndex(w => cell.slice(0, g.index).toLowerCase().replace(/[^a-z]/g, '').startsWith(w));
    const gd = +g[1], gm = g[2] ? GREG.indexOf(g[2].toLowerCase().replace('uly', 'jul')) : -1, gy = g[3] ? +g[3] : null, hy = h && +h[3] ? +h[3] : null, hd = h ? +h[1] : null;
    const cand = new Map<string, number>();
    const add = (d: Date) => cand.set(isoOf(d), 0);
    const years = new Set<number>();
    if (gy) for (const y of [gy, gy - 1, gy + 1]) years.add(y);
    if (hy && hm !== null && hd) for (const y of [hy, hy - 1, hy + 1]) { const d = H.fromHijri(y, hm, Math.min(hd, 30)); add(d); if (!gy) years.add(d.getFullYear()); }
    if (gm >= 0) for (const y of years) add(new Date(y, gm, gd));
    if (prev) add(dateOf(addDays(prev, 1)));
    let best = '', top = -1;
    for (const iso of cand.keys()) {
        const d = dateOf(iso), x = H.toHijri(d);
        let s = 0;
        if (d.getDate() === gd && d.getMonth() === gm) s += 3; else if (d.getDate() === gd || d.getMonth() === gm) s += 1;
        if (gy && d.getFullYear() === gy) s += 1;
        if (hd !== null && x.day === hd && x.month === hm) s += 3;
        if (hy && x.year === hy) s += 1;
        if (wd >= 0 && d.getDay() === wd) s += 2;
        if (prev) { const n = apart(prev, iso); s += n === 1 ? 4 : n > 1 && n < 8 ? 1 : 0; }
        if (s > top) { top = s; best = iso; }
    }
    const max = 3 + (gy ? 1 : 0) + (h ? 4 : 0) + (wd >= 0 ? 2 : 0);
    const follows = prev && apart(prev, best) === 1;
    return { day: best, unsure: top - (follows ? 4 : 0) < max - (follows ? 5 : 3) };
}

/* ------------------------------------------------ Excel → days ------------------------------------------ */
const HEAD = /^(br?e+a?k+\s*fast|brekfast|bekfast|lunch|din+er|di+ner|sihori|iftari|day|date|pehli raat.*)$/i;
const LABEL = /^(breakfast|lunch|dinner|sihori|iftari)\s*:\s*(\d*)$/i;   // "Breakfast: 27" written under the dishes
const clean = (s: unknown) => String(s ?? '').replace(/\s+/g, ' ').trim();
/** what stands beside a count label: "14", "100 THAAL", "BREK FAST 24", or one number per building (added up) */
function countIn(rows: string[][], r: number, last: number, dateCol: number, label: string): number | undefined {
    const inLabel = /(\d+)\s*$/.exec(label.trim()); if (inLabel) return +inLabel[1];
    const nums = (a: string[]) => a.map(x => /^\s*(\d{1,4})\s*(thaal?s?|thal)?\s*$/i.exec(x ?? '')?.[1]).filter(Boolean).map(Number);
    const here = nums(rows[r].slice(1, dateCol)); if (here.length) return here.reduce((a, b) => a + b, 0);
    if (r < last) { const below = nums([rows[r + 1][0]]); if (below.length) return below[0]; }
    return undefined;
}
/** The days of one worksheet (rows of cells; a merged cell has its value in the top-left one). Anything that is not a day block is passed over. */
export function readMenus(sheet: string[][], H: HijriLib): ReadDay[] {
    const rows = sheet.map(r => [...r]);
    // a sheet with the Misri date in the row under the Gregorian one: the two read as one date
    rows.forEach((row, r) => row.forEach((x, c) => { const below = rows[r + 1]?.[c]; if (x && below && isDateCell(x) && !/1[34]\d\d/.test(x) && GREG_RX.test(straight(x)) && HIJRI_RX.test(below) && /1[34]\d\d/.test(below) && !GREG_RX.test(below)) row[c] = `${x}\n${below}`; }));
    const at: { r: number; c: number }[] = [];
    rows.forEach((row, r) => { const c = row.findIndex(x => x && isDateCell(x)); if (c >= 0 && c < 9) at.push({ r, c }); });
    const isHead = (r: number) => (rows[r] || []).filter(x => HEAD.test(clean(x))).length >= 2 && !(rows[r] || []).some(x => x && isDateCell(x));
    const out: ReadDay[] = [];
    let prev: string | null = null;
    at.forEach(({ r, c }, i) => {
        const before = i ? at[i - 1].r : -1, next = at[i + 1]?.r ?? rows.length;
        let top = r, end = next - 1, head = -1;
        for (let k = r - 1; k > before; k--) if (isHead(k)) { top = k + 1; head = k; break; }
        for (let k = r + 1; k < next; k++) if (isHead(k)) { end = k - 1; break; }
        const d = readDate(rows[r][c], prev, H); if (!d) return;
        prev = d.day;
        // the columns: beside the date, unless the header says otherwise (a first night has only its dinner, in the lunch column)
        const col = { breakfast: c + 1, lunch: c + 2, dinner: c + 3, tea: c + 4 };
        if (head >= 0) { const h = rows[head].map(clean); if (!h.some(x => /^lunch$/i.test(x)) && /^din+er/i.test(h[c + 2] || '') && !h[c + 3]) { col.dinner = c + 2; col.lunch = -1; } }
        const pick = (k: number) => (k < 0 ? [] : rows.slice(top, end + 1).map(x => x[k] ?? '').filter(x => !HEAD.test(clean(x)) && !LABEL.test(clean(x))));
        const tea = head >= 0 ? clean(rows[head][col.tea]) : '';
        const counts: Counts = {};
        for (let k = Math.max(0, head >= 0 ? head : top); k <= end; k++) {
            const l = clean(rows[k]?.[0]);
            const key = /^(br[a-z]*\s*f|sihori)/i.test(l) ? 'b' : /^(lunch|iftari)/i.test(l) ? 'l' : /^dinner/i.test(l) ? 'd' : null;
            if (key && c > 0) { const n = countIn(rows, k, end, c, String(rows[k][0])); if (n !== undefined && counts[key] === undefined) counts[key] = n; }
        }
        for (const x of rows.slice(top, end + 1).flat()) { const l = LABEL.exec(clean(x)); if (l?.[2]) { const key = /^[bs]/i.test(l[1]) ? 'b' : /^[li]/i.test(l[1]) ? 'l' : 'd'; counts[key] ??= +l[2]; } }
        const m: ReadDay = { day: d.day, unsure: d.unsure, text: clean(rows[r][c]), breakfast: tidyMeal(pick(col.breakfast)), lunch: tidyMeal(pick(col.lunch)), dinner: tidyMeal(pick(col.dinner)), tea: /\btea\b/i.test(tea.replace(/t\s+ea/i, 'tea')) ? tidyLine(tea.replace(/t\s+ea/i, 'tea')) : '', counts };
        if (!isEmpty(m)) out.push(m);
    });
    return out;
}

/* ----------------------------------------------- past menus -------------------------------------------- */
export const FIRST_YEAR = 1439;   // the oldest menu sheet (14 Zilqadah 1439, 26 July 2018)
/** the earlier dates a date is planned from: the same Misri day of each earlier year, and the same Gregorian day */
export function pastDates(iso: string, H: HijriLib): { day: string; by: 'misri' | 'greg' }[] {
    const d = dateOf(iso), h = H.toHijri(d), out: { day: string; by: 'misri' | 'greg' }[] = [];
    for (let y = h.year - 1; y >= FIRST_YEAR; y--) { const x = H.fromHijri(y, h.month, h.day); if (H.toHijri(x).month === h.month) out.push({ day: isoOf(x), by: 'misri' }); }
    for (let y = d.getFullYear() - 1; y >= 2018; y--) { const x = new Date(y, d.getMonth(), d.getDate()); if (x.getMonth() === d.getMonth()) out.push({ day: isoOf(x), by: 'greg' }); }
    return out;
}

export type Season = 'haj' | 'miqaat' | 'shehrullah' | '';
export const SEASONS: [Season, string][] = [['haj', 'Haj menu'], ['miqaat', 'Miqaat menu'], ['shehrullah', 'Shehrullah menu']];
export const seasonLabel = (s: string | null | undefined) => SEASONS.find(x => x[0] === s)?.[1] ?? '';
/** what a menu file is for, from its name */
export const seasonOfFile = (name: string): Season => (/\bhaj|mash?a?h?ai?r|mashaer/i.test(name) ? 'haj' : /miq?aa?t/i.test(name) ? 'miqaat' : /sh?eh?rulla|ramad|ramaz/i.test(name) ? 'shehrullah' : '');
export type Span = { season: Season; year: number; from: string; to: string; days: number };
/** the marked days → one line per season and Misri year, from its first to its last date (the days of Mina and Arafa have their own menus) */
export function spansOf(days: { day: string; season: string }[], H: HijriLib): Span[] {
    const out: Span[] = [];
    for (const x of [...days].sort((a, b) => a.day.localeCompare(b.day))) {
        if (!x.season) continue;
        const y = H.toHijri(dateOf(x.day)).year, s = out.find(o => o.season === x.season && o.year === y);
        if (s) { if (x.day !== s.to) s.days++; s.to = x.day; } else out.push({ season: x.season as Season, year: y, from: x.day, to: x.day, days: 1 });
    }
    return out;
}
/** the seasons a date fell in by its Misri date in earlier years: "Haj menu" with the years */
export function seasonsOn(iso: string, spans: Span[], H: HijriLib): { season: Season; years: number[] }[] {
    const h = H.toHijri(dateOf(iso)), key = h.month * 100 + h.day, out: { season: Season; years: number[] }[] = [];
    for (const s of spans) {
        if (s.year >= h.year) continue;
        const a = H.toHijri(dateOf(s.from)), b = H.toHijri(dateOf(s.to));
        if (key < a.month * 100 + a.day || key > b.month * 100 + b.day) continue;
        const o = out.find(x => x.season === s.season); if (o) o.years.unshift(s.year); else out.push({ season: s.season, years: [s.year] });
    }
    return out;
}

/* -------------------------------------------- days by the Gregorian date -------------------------------- */
export const EVENTS: [string, string][] = [
    ['01-01', 'New Year’s Day'], ['01-26', 'India Republic Day'], ['02-04', 'Sri Lanka Independence Day'], ['02-22', 'Saudi Founding Day'], ['02-25', 'Kuwait National Day'],
    ['03-11', 'Saudi Flag Day'], ['03-23', 'Pakistan Day'], ['03-26', 'Bangladesh Independence Day'], ['07-04', 'USA Independence Day'], ['08-14', 'Pakistan Independence Day'],
    ['08-15', 'India Independence Day'], ['09-23', 'Saudi National Day'], ['10-02', 'Gandhi Jayanti (India)'], ['12-02', 'UAE National Day'], ['12-09', 'Tanzania Independence Day'],
    ['12-12', 'Kenya Jamhuri Day'], ['12-16', 'Bahrain National Day'],
];
export const eventsOn = (iso: string) => EVENTS.filter(([d]) => d === iso.slice(5)).map(([, t]) => t);

/* ------------------------------------------------ days → Excel ------------------------------------------ */
const WEEKDAY = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
const MONTH = ['JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE', 'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER'];
export const dateCell = (iso: string, H: HijriLib) => {
    const d = dateOf(iso), h = H.toHijri(d);
    return `${WEEKDAY[d.getDay()]} ${pad(d.getDate())} ${MONTH[d.getMonth()]} ${d.getFullYear()}\n${h.day} ${H.HIJRI_MONTHS[h.month].toUpperCase()} ${h.year}H`;
};
/** one day in the layout of the kitchen's sheets: a header row, then the date with the meals beside it and the thaal counts in the first column */
export function dayBlock(m: MenuDay, H: HijriLib, miqaat = ''): string[][] {
    const L = mealLabels(H.toHijri(dateOf(m.day)).month), b = lines(m.breakfast), l = lines(m.lunch), d = lines(m.dinner), n = Math.max(6, b.length, l.length, d.length);
    const left = [`${L.breakfast.toUpperCase()} COUNTS`, m.counts.b ?? '', `${L.lunch.toUpperCase()} COUNTS`, m.counts.l ?? '', 'DINNER COUNTS', m.counts.d ?? ''].map(String);
    return [['', 'DAY', L.breakfast.toUpperCase(), L.lunch.toUpperCase(), 'DINNER', m.tea.toUpperCase(), 'MIQAAT'],
        ...Array.from({ length: n }, (_, i) => [left[i] ?? '', i ? '' : dateCell(m.day, H), b[i] ?? '', l[i] ?? '', d[i] ?? '', '', i ? '' : miqaat])];
}
