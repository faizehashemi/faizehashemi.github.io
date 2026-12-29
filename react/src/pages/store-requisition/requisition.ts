// Groups & meals → Store requisition: turns a day's planned menu into the items each meal needs from the store. A dish is found in the recipe book by its
// name or one of its other names; the recipe's quantities (per thaal) times the thaal count are added up under the rows of the kitchen's own sheet.

import { BULK, clean, estimate, plainRice, share, type Course } from './estimate';

export type Item = { n: string; u: string; q: number };
export type Recipe = { id: number; name: string; aka: string; items: Item[]; basis: number; est: boolean; note: string; updated_at: string; updated_by: string | null };
export type SectionId = 'breakfast' | 'lunch' | 'dinner' | 'tea_morning' | 'tea_evening' | 'tea_night' | 'madina' | 'labour_lunch' | 'labour_dinner' | 'tosha' | 'air_am' | 'air_pm';
export type Saved = { count?: number | null; menu?: string; qty?: Record<string, string>; extra?: { n: string; q: string }[] };
export const PER_THAAL = 8;
export const UNITS = ['kg', 'g', 'ltr', 'pcs', 'pkt', 'box', 'bag', 'tin', 'btl', 'dabba', 'tray', 'jodi', 'dozen', 'jar'];

/* ---------------- the rows printed on the sheet ---------------- */
const COOKED = ['MUTTON', 'CHICKEN', 'BORN LESS CHICKEN', 'KEEMA', 'RICE', 'TOOR DAL', 'MASOOR DAL', 'AKHKHA MASOOR', 'GREEN CHILLI', 'ONION', 'POTATO', 'OIL', 'GHEE', 'MILK', 'KOTHMEER', 'PUDINA', 'LEMON', 'SUGAR', 'SALT'];
const TEA = ['MILK', 'TEA', 'SUGAR'], LABOURERS = ['RICE', 'DAL', 'OIL', 'CHICKEN', 'POTATO', 'MUTTON'];
export const ROWS: Record<SectionId, string[]> = {
    breakfast: ['EGGS', 'MILK', 'C.FLAKS', 'BREAD', 'JAM', 'HONEY', 'TOAST', 'TEA', 'SUGAR', 'PAYA', 'CREAM', 'CHEES', 'KHAJOOR', 'KEEMA', 'OLIVE', 'BANANA', 'KALONJI', 'SALT'],
    lunch: COOKED, dinner: COOKED, tea_morning: TEA, tea_evening: TEA, tea_night: TEA, madina: [], labour_lunch: LABOURERS, labour_dinner: LABOURERS, tosha: [], air_am: [], air_pm: [],
};
/** the item of a recipe → its row on the sheet; any other item is written under the rows by its own name */
const ROW_OF: Record<string, string> = Object.fromEntries(Object.entries({
    EGGS: ['Egg', 'Eggs'], MILK: ['Milk (loose)', 'Milk (packet)', 'Milk'], 'C.FLAKS': ['Corn flakes', 'Cornflakes'], TEA: ['Chai patti', 'Tea'], PAYA: ['Mutton paya', 'Paya'], CREAM: ['Fresh cream', 'Cream'], OLIVE: ['Olives', 'Olive'], CHEES: ['Cheese', 'Chees'],
    KEEMA: ['Mutton kheema', 'Keema'], KALONJI: ['Kalonji cube', 'Kalonji'], HONEY: ['Honey', 'Honey cube'], SALT: ['Namak (salt)', 'Salt', 'Namak'], MUTTON: ['Mutton boti', 'Mutton'], CHICKEN: ['Chicken boti', 'Chicken'],
    'BORN LESS CHICKEN': ['Chicken boneless', 'Boneless chicken'], RICE: ['Chawal (rice)', 'Rice'], 'TOOR DAL': ['Tuwer daal', 'Toor dal'], 'MASOOR DAL': ['Masoor daal (lal)', 'Masoor dal'], 'AKHKHA MASOOR': ['Akha masoor'],
    'GREEN CHILLI': ['Hari mirchi', 'Green chilli'], ONION: ['Piyaz (onion)', 'Onion'], POTATO: ['Batata (potato)', 'Potato'], KOTHMEER: ['Kothmir (coriander)', 'Kothmeer'], PUDINA: ['Pudina (mint)'], LEMON: ['Nimboo (lemon)', 'Lemon'],
}).flatMap(([row, names]) => names.map(n => [n.toLowerCase(), row])));
export const rowOf = (item: string, section: SectionId) => {
    const row = ROW_OF[item.trim().toLowerCase()] ?? item.trim().toUpperCase();
    return (section === 'labour_lunch' || section === 'labour_dinner') && /^(TOOR DAL|MASOOR DAL|AKHKHA MASOOR|MOONG DAAL|URAD DAAL|CHANA DAAL)$/.test(row) ? 'DAL' : row;
};

/* ---------------- finding a dish's recipe ---------------- */
// one spelling for the words the two kitchens write in many ways
const W: Record<string, string> = Object.fromEntries(Object.entries({
    PULAO: 'PULAW PULAV PULAU POLAV', GOSHT: 'GOSH GHOST GOST GHOSH', DAAL: 'DAL', TUWER: 'TUVAR TOOR TUOR TUWAR TUVER TOVER TOOVER', MASOOR: 'MASUR MASOR MASOOOR', MUTTON: 'MT MUTON MUTTUN MOTTON', CHICKEN: 'CH CHICEKEN CHCKEN CHKEN CHICEKN', SOUFFLE: 'SUFFLE SUFLE', KABAB: 'KEBAB KABBAB', CHAWAL: 'CHAWEL CAWAL',
    PALIDA: 'PALIDO PALIDU PLAIDU', MALIDA: 'MALIDO', HALWA: 'HALWO HALAWA', KHURMA: 'KHURMO', MATTHA: 'MATHO MATTHO MATHA MATHTHO MATHTHA MAHTHTHA', NAAN: 'NAN', PARATHA: 'PRATHA PARATHE', SHAKRANU: 'SHAKRANA', LASAN: 'LASSAN', TAMEEZ: 'TAMEES TAMIS', SOUP: 'SUPE SUAPE SOUPE', ARVI: 'ARBI ARWI', CURRANT: 'CURRENT', SORBET: 'SHORBET', PURI: 'PORI POORI', AKHA: 'KHADA AKHKHA', KHICHDI: 'KHICADI KHICDI KHICHRI', JALEBI: 'JELEBI',
    CHILLY: 'CHILLI', MANCHURIAN: 'MACHURAIN MANCHURIYAN', CHINESE: 'CHINES CHAINISE CHINIES', BIRYANI: 'BIRIYANI BIRIYAN', CHIKOO: 'CHICKOO', GUAVA: 'PERU', SITAFAL: 'SITAPHAL', KHEEMA: 'KHEMA KHIMA KIMA KEEMA KEEMO KEEMOI KEMA', OMELETTE: 'OMLET OMLETE OMLETTE', COFFEE: 'COFFE', SUJI: 'SOJI SOOJI RAVA', PAYA: 'PAAYA', CHOCOLATE: 'CHOCOLET CHOCLETE',
    MOUSSE: 'MOOSE', PUDDING: 'PUDING', SEEKH: 'SEEK SIKH', DUDHI: 'DOODHI DOODI DOODE', PAV: 'PAW', BHINDI: 'BHENDI BHINDA', KADHI: 'KADI', FALOODA: 'FALUDA', SAAK: 'SHAK', THULI: 'THOOLI', SALAD: 'SALET SALAT', CURRY: 'KARI KAARI CRRY', OATS: 'OAST', CHOPSUEY: 'CHOPSI', SABZI: 'SABJI', BBQ: 'BARBEQUE', SHAWARMA: 'SHAWERMA', LASAGNA: 'LASAGNE',
    JEERA: 'JIRA', ALOO: 'AALOO ALU', KHICHDA: 'KHICHDO KHICHRO', CUSTARD: 'CASTARD', GAJAR: 'GAJER', WATANA: 'VATANA', MALAI: 'MALAE', CHEESE: 'CHEES', BAINGAN: 'BENGAN', MOGLAI: 'MUGLAI MUGHLAI', ACHAR: 'ACHAAR ICHAR', CHAAT: 'CHAT', HAREERA: 'HAREERO HARERA', KOTHMEER: 'KOTHMIR', FRUIT: 'FRUITS', ZARDA: 'ZARDO JARDA', SAMOSA: 'SAMOSAS', DO: '',
}).flatMap(([to, from]) => from.split(' ').filter(Boolean).map(f => [f, to])));
export const key = (s: string) => s.toUpperCase().replace(/\bCHOP SUEY\b/g, 'CHOPSUEY').replace(/[^A-Z0-9]+/g, ' ').trim().split(' ').map(w => W[w] ?? w).filter(Boolean).join(' ');
const sorted = (k: string) => k.split(' ').sort().join(' ');
export const NOTHING = 'Nothing needed';
export type Book = { exact: Map<string, Recipe>; loose: Map<string, Recipe>; all: Recipe[] };
export function bookOf(recipes: Recipe[]): Book {
    const exact = new Map<string, Recipe>(), loose = new Map<string, Recipe>();
    const put = (r: Recipe, n: string) => { const k = key(n); if (!k) return; if (!exact.has(k)) exact.set(k, r); if (!loose.has(sorted(k))) loose.set(sorted(k), r); };
    for (const r of recipes) for (const n of r.aka.split('\n')) put(r, n);   // a name a desk linked counts before a recipe's own name
    for (const r of recipes) put(r, r.name);
    return { exact, loose, all: recipes };
}
/** the dish's recipe: the book's by its name, then by the name without "no", "ni", the cook or the pieces, then the estimate by what the name says (id 0) */
export function find(b: Book, dish: string): Recipe | undefined {
    const k = key(dish); if (!k) return undefined;
    const c = clean(k).toUpperCase(), r = b.exact.get(k) ?? b.loose.get(sorted(k)) ?? b.exact.get(c) ?? b.loose.get(sorted(c)); if (r) return r;
    const e = estimate(k); if (!e) return undefined;
    return { id: 0, name: dish, aka: '', items: e.items, basis: 1, est: true, note: '', updated_at: '', updated_by: null };
}
export type Dish = { text: string; recipe?: Recipe };
/** The dishes of a menu: "Paya /Roti", "Aloo Gobhi, Roti", "Cream & Jam" and "Dal Tadka. Birasta Rice" are two each */
export function dishesOf(b: Book, menu: string): Dish[] {
    const out: Dish[] = [], seen = new Set<string>();
    for (const l of (menu || '').split('\n')) for (const p of l.split(/[,/&+]|\.\s/)) {
        const text = p.replace(/\s+/g, ' ').trim(); if (!key(text)) continue;
        const recipe = find(b, text), id = recipe?.id ? `r${recipe.id}` : key(text);
        if (!seen.has(id)) { seen.add(id); out.push({ text, recipe }); }
    }
    return out;
}
/** recipes whose names share the most words with a dish, to choose from */
export function suggest(b: Book, dish: string, n = 5): Recipe[] {
    const w = new Set(key(dish).split(' ')), score = (name: string) => { const k = key(name).split(' '); const same = k.filter(x => w.has(x)).length; return same ? same / Math.max(k.length, w.size) : 0; };
    return b.all.filter(r => r.name !== NOTHING).map(r => [Math.max(score(r.name), ...r.aka.split('\n').map(score)), r] as const).filter(x => x[0] >= 0.33).sort((x, y) => y[0] - x[0]).slice(0, n).map(x => x[1]);
}

/* ---------------- quantities ---------------- */
const WHOLE = new Set(['pcs', 'pkt', 'box', 'bag', 'tin', 'btl', 'dabba', 'tray', 'jodi', 'dozen', 'jar']);
const up = (q: number, step: number) => +(Math.ceil(q / step - 1e-6) * step).toFixed(3);
/** what to write on the sheet: rounded up to an amount the store can weigh or count */
export function qtyText(q: number, u: string): string {
    if (!(q > 1e-9)) return '';
    if (u === 'g' && q >= 1000) return qtyText(q / 1000, 'kg');
    if (WHOLE.has(u)) return `${up(q, 1)} ${u}`;
    if (u === 'kg' || u === 'ltr') { const s = u === 'kg' ? 'g' : 'ml', m = q * 1000; if (m > 995) return `${q >= 10 ? up(q, 0.5) : up(q, 0.1)} ${u}`; return `${m >= 100 ? up(m, 10) : m >= 10 ? up(m, 5) : up(m, 1)} ${s}`; }
    return `${up(q, u === 'g' ? 1 : 0.1)} ${u}`;
}
export type Line = { row: string; auto: string; from: string[]; printed: boolean; bulk: boolean };
const courseOf = (d: Dish): Course => estimate(key(d.recipe?.name || d.text))?.course ?? estimate(key(d.text))?.course ?? 'x';
/** the labour menu is one rice with one dal or tarkari, the whole meal of a man: on the sheets 20 kg of rice, 8 kg of dal and 16 kg of chicken, against a thaal of seven dishes */
// rice raised 4 → 5 on 29 Dec 2026: the kitchen added ~2 kg per 50 labourers to the labour rice on 27–29 Dec (8.3 → ~10.3 kg)
const WHOLE_MEAL: Partial<Record<Course, number>> = { r: 5, d: 3.5, t: 2.2, b: 1.5, s: 1.5 };
// the kitchen bulks up the cauliflower in the LABOUR mix vegetable: on 28–29 Dec it ran 7.6 and 11.6 kg / 50 against a 1.6 kg base, so ~6.35× the recipe's gobi — labour
// mix vegetable only (not Aloo Gobi, Gobhi Tarkari, korma, biryani, pulao; and only an estimated recipe, never one a desk wrote). 0.11 × 6.35 × (50/8) × 2.2 ≈ 9.6 kg / 50
const LABOUR_GOBI = 6.35;
// the mix vegetable dish, in the spellings used (recipe book "Mix Veg" / "Mix Vegetable [Tarkari]" and the sheet's "MIX VEGITABLE"); not the pulao or biryani versions
const MIX_VEG = /^mix veg(etable|itable)?( tarkari| trakari)?$/i;   // key() upper-cases, so match case-insensitively
/** what each dish gets of its full recipe. An estimated recipe is one tarkari, one kharaas or one rice of a thaal: with two of them in a meal each is less.
 *  A recipe a desk wrote is used as it is written. */
export function sharesOf(section: SectionId, dishes: Dish[]): number[] {
    if (section === 'madina') return dishes.map(d => (d.recipe?.est ? 1.4 : 1));   // a packed dish is the whole meal of a person: 87 g of chicken and 54 g of rice each on the sheets
    if (section.startsWith('labour')) return dishes.map(d => (d.recipe?.est ? WHOLE_MEAL[courseOf(d)] ?? 1 : 1));
    if (section !== 'lunch' && section !== 'dinner') return dishes.map(() => 1);   // the breakfast sheets have a full recipe of each dish
    const c = dishes.map(d => (d.recipe?.items.length ? courseOf(d) : 'x'));
    return dishes.map((d, i) => (d.recipe?.est ? share(c[i], c.filter(x => x === c[i]).length) * (section === 'dinner' && plainRice(key(d.text)) ? 0.75 : 1) : 1));
}
/** the lines of a section: the sheet's own rows first (also those not needed), then the other items */
export function linesOf(section: SectionId, dishes: Dish[], thaal: number): Line[] {
    const part = sharesOf(section, dishes), withRice = dishes.some(d => courseOf(d) === 'r');
    const sum = new Map<string, { units: Map<string, number>; from: string[] }>();
    for (const [n, d] of dishes.entries()) {
        if (!d.recipe) continue;
        // the cauliflower bump applies only to the labour mix vegetable, and only when it is an estimated recipe (a desk's own recipe is used as written)
        const labourMixVeg = section.startsWith('labour') && !!d.recipe.est && (MIX_VEG.test(key(d.recipe.name)) || MIX_VEG.test(key(d.text)));
        for (const i of d.recipe.items) {
            if (withRice && d.recipe.est && i.n === 'Chawal (rice)' && courseOf(d) === 'd') continue;   // Hashmo brings its own rice, unless the menu names one
            const row = rowOf(i.n, section), s = sum.get(row) ?? { units: new Map<string, number>(), from: [] };
            const [u, q] = i.u === 'g' ? ['kg', i.q / 1000] : [i.u, i.q];
            const bump = labourMixVeg && i.n === 'Phool gobi' ? LABOUR_GOBI : 1;   // see LABOUR_GOBI / MIX_VEG
            s.units.set(u, (s.units.get(u) || 0) + q * thaal * part[n] * bump); if (!s.from.includes(d.recipe.name)) s.from.push(d.recipe.name); sum.set(row, s);
        }
    }
    const line = (row: string, printed: boolean): Line => { const s = sum.get(row); return { row, printed, bulk: !printed && BULK.has(row), from: s?.from ?? [], auto: s ? [...s.units].map(([u, q]) => qtyText(q, u)).filter(Boolean).join(' + ') : '' }; };
    const own = ROWS[section];
    return [...own.map(r => line(r, true)), ...[...sum.keys()].filter(r => !own.includes(r)).sort((a, b) => +BULK.has(a) - +BULK.has(b) || a.localeCompare(b)).map(r => line(r, false))];
}
/** the quantity that goes on the sheet: what a desk wrote, else the calculated one ("0" leaves the item empty) */
export const shownQty = (l: Line, s?: Saved) => { const v = s?.qty?.[l.row]; return v === undefined || v === '' ? l.auto : /^0+$/.test(v.trim()) ? '' : v; };

/* ---------------- a day ---------------- */
export type SecView = Sec & { id: SectionId; dishes: Dish[]; auto: number };
export type DayData = { menu: { breakfast?: string; lunch?: string; dinner?: string; counts?: Record<string, number> } | null; data: Partial<Record<SectionId, Saved>> };
export const MEALS = [['breakfast', 'Breakfast', 'b'], ['lunch', 'Lunch', 'l'], ['dinner', 'Dinner', 'd']] as const;
export const TEAS = [['tea_morning', 'Morning tea', 'breakfast'], ['tea_evening', 'Evening tea', 'lunch'], ['tea_night', 'Night tea', 'dinner']] as const;
export const LABOUR = [['madina', 'Madina 5:30 AM'], ['labour_lunch', 'Labour lunch'], ['labour_dinner', 'Labour dinner']] as const;
export const FREE = [['tosha', 'Departures tosha'], ['air_am', 'Air port AM'], ['air_pm', 'Air port PM']] as const;
/** every section of a day's sheet: the planned menu, the PMS thaals (or what a desk wrote) and the items */
export function sectionsOf(d: DayData, book: Book, pms: { breakfast: number; lunch: number; dinner: number } | null | undefined): Record<SectionId, SecView> {
    const out = {} as Record<SectionId, SecView>;
    const put = (id: SectionId, menu: string, dishes: Dish[], auto: number, thaal: (count: number) => number) => {
        const saved = d.data[id], count = saved?.count ?? auto;
        out[id] = { id, menu, dishes, auto, saved, count, lines: linesOf(id, dishes, thaal(count)) };
    };
    for (const [id, , k] of MEALS) { const menu = d.menu?.[id] || ''; put(id, menu, dishesOf(book, menu), pms?.[id] || d.menu?.counts?.[k] || 0, n => n); }
    for (const [id, name, meal] of TEAS) put(id, name, dishesOf(book, name), out[meal].count, n => n);
    for (const [id] of LABOUR) { const menu = d.data[id]?.menu || ''; put(id, menu, dishesOf(book, menu), 0, n => n / PER_THAAL); }
    for (const [id] of FREE) put(id, d.data[id]?.menu || '', [], 0, n => n);
    return out;
}

/* ---------------- the sheet ---------------- */
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
export type Sec = { lines: Line[]; saved?: Saved; menu: string; count: number };
/** The requisition on one A4 page, in the layout of the kitchen's printed form. Only what has a quantity is printed, as large as the page allows */
export function sheetHtml({ day, year, secs }: { day: string; year: number; secs: Record<SectionId, Sec> }): string {
    const [y, m, d] = day.split('-');
    const items = (id: SectionId) => {
        const s = secs[id], a = s.lines.filter(l => !l.bulk && shownQty(l, s.saved)).map(l => [l.row, shownQty(l, s.saved)]), x = (s.saved?.extra ?? []).filter(e => e.n.trim() && e.q.trim()).map(e => [e.n.toUpperCase(), e.q]);
        return [...a, ...x];
    };
    const menu = (s: string) => s.split('\n').map(l => l.trim()).filter(Boolean).map(esc).join('<br>');
    const meals: SectionId[] = ['breakfast', 'lunch', 'dinner'], teas: SectionId[] = ['tea_morning', 'tea_evening', 'tea_night'], labour: SectionId[] = ['madina', 'labour_lunch', 'labour_dinner'], free: SectionId[] = ['tosha', 'air_am', 'air_pm'];
    const used = (ids: SectionId[]) => ids.some(id => items(id).length || (!id.startsWith('tea') && secs[id].menu.trim()));   // a part of the form with nothing in it is left out
    // three sections side by side; "wide" says over how many item columns each one runs, so that a long list leaves no empty places beside it
    const block = (ids: SectionId[], wide: number[], heads: (id: SectionId, i: number) => string[], cols = false) => {
        const all = wide.reduce((a, b) => a + b), per = Math.max(0, ...ids.map((id, i) => Math.ceil(items(id).length / wide[i])));
        const row = (cls: string, cell: (id: SectionId, i: number) => string) => `<tr class="${cls}">${ids.map((id, i) => `<td colspan="${2 * wide[i]}">${cell(id, i)}</td>`).join('')}</tr>`;
        const parts = ids.map((id, i) => { const l = items(id), n = Math.ceil(l.length / wide[i]); return Array.from({ length: wide[i] }, (_, k) => l.slice(k * n, (k + 1) * n)); }).flat(), heading = ids.map(heads);
        // the masalas are given in bulk: they stand together in one cell under the items of the meal
        const bulk = ids.map(id => secs[id].lines.filter(l => l.bulk && shownQty(l, secs[id].saved)).map(l => `<span>${esc(l.row.replace(/ POWDER$/, ''))} <b>${esc(shownQty(l, secs[id].saved))}</b></span>`).join(', '));
        return `<table><colgroup>${`<col style="width:${61 / all}%"><col style="width:${39 / all}%">`.repeat(all)}</colgroup>${heading[0].map((_, r) => row(r === 1 ? 'm' : 'h', (_id, i) => heading[i][r])).join('')}
${cols ? `<tr class="h">${'<td>ITEM NAME</td><td>KG/PIECES</td>'.repeat(all)}</tr>` : ''}${Array.from({ length: per }, (_, r) => `<tr class="i">${parts.map(p => `<td class="n">${esc(p[r]?.[0])}</td><td class="q">${esc(p[r]?.[1])}</td>`).join('')}</tr>`).join('')}
${bulk.some(Boolean) ? row('b', (_id, i) => (bulk[i] ? `<b>MASALA:</b> ${bulk[i]}` : '')) : ''}</table>`;
    };
    const three = [1, 1, 1], names: Record<string, string> = { breakfast: 'BREAKFAST', lunch: 'LUNCH', dinner: 'DINNER', tea_morning: 'MORNING TEA', tea_evening: 'EVENING TEA', tea_night: 'NIGHT TEA', tosha: 'DEPARTURES TOSHA', air_am: 'AIR PORT AM', air_pm: 'AIR PORT PM' };
    const mealBlock = (wide: number[]) => `<div class="v">${block(meals, wide, id => [names[id], menu(secs[id].menu), `THAAL COUNTS: ${secs[id].count || ''}`], true)}</div>`;
    return `<!doctype html><html><head><meta charset="utf-8"><title>Store requisition ${d}-${m}-${y}</title><style>
@page{size:A4 portrait;margin:5mm}*{box-sizing:border-box}body{margin:0;font-family:Calibri,Arial,sans-serif;color:#000;font-size:10pt;--p:.8pt}
.bar{padding:8px;display:flex;gap:12px;align-items:center;font-size:11pt}.bar button{padding:6px 16px;font:inherit}@media print{.bar{display:none}}
table{width:100%;border-collapse:collapse;table-layout:fixed}#s>*+*{margin-top:-1.4pt}td{padding:var(--p) 3pt;vertical-align:middle;line-height:1.15}
.top td{font-weight:700;font-size:12pt;border:1.4pt solid #000;text-align:center}.top .t td{font-size:14pt}
.h td{font-weight:700;text-align:center;border:1.4pt solid #000}.m td{text-align:center;border:1.4pt solid #000}.i td{border-bottom:.6pt dotted #000}.i .n{border-left:1.4pt solid #000;border-right:.6pt dotted #000}.i .q{border-right:1.4pt solid #000;font-weight:700}
.b td{border:1.4pt solid #000;line-height:1.25}.b span{white-space:nowrap}tr{break-inside:avoid}
</style></head><body><div class="bar"><button type="button" onclick="window.print()">Print / Save as PDF</button><span>A4 portrait</span></div>
<div id="s"><table class="top"><tr><td colspan="2">UMRA ${year}</td><td>DATE ${d}-${m}-${y}</td></tr><tr class="t"><td colspan="3">ZAEREEN MENU</td></tr></table>
${[three, [1, 1, 2], [1, 2, 1], [2, 1, 1], [1, 2, 2], [2, 1, 2], [2, 2, 1]].map(mealBlock).join('\n')}
${used(teas) ? block(teas, three, id => [names[id]]) : ''}
${used(labour) ? `<table><tr class="h"><td>LABOUR MENU</td></tr></table>${block(labour, three, id => [`${secs[id].count || ''}${id === 'madina' ? ' MADINA 5:30 AM' : ''}`, menu(secs[id].menu)])}` : ''}
${used(free) ? block(free, three, id => [names[id], menu(secs[id].menu)]) : ''}
</div><script>window.addEventListener('load',function(){var s=document.getElementById('s'),p=document.createElement('div'),v=[].slice.call(document.querySelectorAll('.v')),best=0,keep=v[0];p.style.cssText='position:absolute;height:285mm;width:200mm;visibility:hidden';document.body.appendChild(p);var W=p.offsetWidth,H=p.offsetHeight;p.remove();
function fits(z){s.style.zoom=z;s.style.width=W/z+'px';return s.getBoundingClientRect().height<=H&&![].some.call(s.querySelectorAll('td'),function(c){return c.offsetParent&&c.scrollWidth>c.clientWidth+1})}
function only(x){v.forEach(function(e){e.style.display=e===x?'':'none'})}
v.forEach(function(x){only(x);for(var z=1.7;z>best+.01&&z>.4;z-=.02)if(fits(z)){best=z;keep=x;break}});
v.forEach(function(e){if(e!==keep)e.remove()});keep.style.display='';
for(var q=.8;q<4&&(document.body.style.setProperty('--p',q+.1+'pt'),fits(best));q+=.1);document.body.style.setProperty('--p',q+'pt');fits(best);
setTimeout(function(){window.focus();window.print()},250)})</script></body></html>`;
}
