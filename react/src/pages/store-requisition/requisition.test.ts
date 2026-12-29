import { describe, expect, it } from 'vitest';
import { BULK, all, clean, estimate } from './estimate';
import { NOTHING, bookOf, dishesOf, key, linesOf, qtyText, sectionsOf, sheetHtml, shownQty, type Recipe } from './requisition';

const rec = (id: number, name: string, items: Recipe['items'], more: Partial<Recipe> = {}): Recipe => ({ id, name, aka: '', items, basis: 10, est: false, note: '', updated_at: '', updated_by: null, ...more });
const est = (d: string) => estimate(key(d))!;
const q = (d: string, item: string) => est(d)?.items.find(i => i.n === item)?.q;

describe('store requisition', () => {
    it('every estimated recipe is made of known items with quantities', () => {
        const { rules, items, macros } = all(), words = (s: string): void => { const w = s.split(' ').filter(Boolean); for (let i = 0; i < w.length; i++) { if (w[i][0] === '$') { expect(macros[w[i].slice(1)], w[i]).toBeTruthy(); } else { if (w[i] !== 'tea') expect(items[w[i]], `${w[i]} in ${s}`).toBeTruthy(); expect(Number(w[++i]), `${w[i - 1]} in ${s}`).toBeGreaterThan(0); } } };
        for (const r of rules) words(r[2]); for (const m of Object.values(macros)) words(m);
    });
    it('one thaal gets about 240 g of rice, 500 g of tarkari and 500 g of kharaas', () => {
        for (const d of ['Mix Veg Pulao', 'Masoor Pulao', 'Tuwer Pulau', 'Khichdi', 'Fried Rice', 'Dal Chawal Palidu']) { expect(q(d, 'Chawal (rice)'), d).toBeGreaterThanOrEqual(0.23); expect(q(d, 'Chawal (rice)'), d).toBeLessThanOrEqual(0.24); }
        expect(q('Chicken Tarkari', 'Chicken boti')).toBe(0.5); expect(q('Bhinda', 'Bhindi')).toBe(0.5); expect(q('Chapli Kabab', 'Mutton kheema')).toBe(0.5);
    });
    // what the kitchen wrote for that day's thaals, and what the PMS makes of the same menu: within a quarter
    it.each([
        ['lunch', 'Chicken Patiyala, Roti\nDal Fry, Rice\nMoong Dahi Salad', 44, { RICE: 16, 'TOOR DAL': 5, 'MASOOR DAL': 2 }], ['lunch', 'Mix Veg, Roti\nDal Gosht\nVatana Rice\nGreen Salad', 51, { MUTTON: 16, RICE: 18, 'TOOR DAL': 5 }],
        ['lunch', 'Keema Bateta, Roti\nAkhkha Masoor\nButter Rice\nMacaroni Salad', 37, { KEEMA: 15, RICE: 13, 'AKHKHA MASOOR': 5 }], ['lunch', 'Khichdo, Naan\nSooji Halwa', 43, { MUTTON: 20, 'GEHU (WHEAT)': 8.5, 'RAVA / SUJI': 2.5 }],
        ['dinner', 'Chicken Halwan, Naan\nMutton Biryani\nClear Soup', 53, { MUTTON: 25, RICE: 19, MAIDA: 20 }], ['dinner', 'Al Baik\nTuwer Pulau\nPalidu', 58, { MUTTON: 12, RICE: 14, 'TOOR DAL': 3 }], ['dinner', 'Sev Pyaz Tarkari\nKhichdi, Khurdi', 55, { RICE: 13, 'MASOOR DAL': 1.4 }],
    ] as const)('agrees with the kitchen for %s: %s', (sec, menu, n, want) => {
        const l = linesOf(sec, dishesOf(bookOf([]), menu), n), kg = (row: string) => { const t = l.find(x => x.row === row)?.auto ?? ''; return parseFloat(t) / (/ g$/.test(t) ? 1000 : 1); };
        for (const [row, w] of Object.entries(want)) { expect(kg(row) / w, `${row} ${kg(row)} for ${w}`).toBeGreaterThan(0.75); expect(kg(row) / w, `${row} ${kg(row)} for ${w}`).toBeLessThan(1.25); }
    });
    it('gives the sheet of 25 December 2026 as the store department corrected it', () => {
        const of = (sec: 'lunch' | 'dinner', menu: string, n: number) => Object.fromEntries(linesOf(sec, dishesOf(bookOf([]), menu), n).map(l => [l.row, l.auto]));
        expect(of('lunch', 'Aaloo Gosht, Roti\nButter Rice', 58)).toMatchObject({ MUTTON: '31 kg', POTATO: '10.5 kg' });
        expect(of('dinner', 'American Chop suey\nChicken Methi Malae , Roti\nKhichdi , Bhajiya Kadi', 73)).toMatchObject({ CHICKEN: '34 kg', 'BORN LESS CHICKEN': '24 kg', 'MASOOR DAL': '1.8 kg', DAHI: '21 kg', 'BEANS (PHANSI)': '5.5 kg', 'GAJAR (CARROT)': '8.9 kg', 'KASURI METHI': '900 g', 'COOKING CREAM': '5 ltr', NOODLES: '15 kg' });
        expect(q('Chicken Methi Maleedo', 'Cooking cream')).toBeUndefined(); expect(q('Kheema Methi', 'Mutton kheema')).toBe(0.42);
    });
    it('finds dishes by their many spellings and does not mix them up', () => {
        expect(est('Mix Veg').course).toBe('t'); expect(est('Mix Veg Pulav').course).toBe('r'); expect(est('Chicken Halwan').course).toBe('k'); expect(est('Doodi no Halwo').course).toBe('m'); expect(est('Chocolate Ice Cream').items[0].n).toBe('Ice cream');
        expect(est('Keemo Bateta').items.map(i => i.n)).toContain('Batata (potato)'); expect(clean('GAJAR NO HALWA Q')).toBe('gajar halwa'); expect(estimate('FIG SALAN')).toBeNull();
        const p = est('Palak Paneer Roti'); expect(p.course).toBe('t'); expect(p.items.map(i => i.n)).toEqual(expect.arrayContaining(['Paneer', 'Roti']));
    });
    it('splits a menu into its dishes', () => {
        const b = bookOf([]); expect(dishesOf(b, 'Paya /Roti\nButter/Chees/Cream & Jam\nDal Tadka. Birasta Rice').map(d => d.text)).toEqual(['Paya', 'Roti', 'Butter', 'Chees', 'Cream', 'Jam', 'Dal Tadka', 'Birasta Rice']);
    });
    it('a recipe of the book, or a name linked to it, counts before the estimate', () => {
        const b = bookOf([rec(1, 'Paya', [{ n: 'Mutton paya', u: 'kg', q: 0.6 }], { aka: 'Majestic' }), rec(2, NOTHING, [], { aka: 'Hashmo' })]);
        expect(linesOf('breakfast', dishesOf(b, 'Majestic\nHashmo'), 50).filter(l => l.auto)).toMatchObject([{ row: 'PAYA', auto: '30 kg' }]);
    });
    it('two tarkaris of a meal are each less than one, a recipe written by a desk is used as written', () => {
        const mutton = (menu: string, r: Recipe[] = []) => linesOf('dinner', dishesOf(bookOf(r), menu), 100).find(l => l.row === 'MUTTON')!.auto;
        expect(mutton('Malvi Gosht\nRoti')).toBe('44 kg'); expect(mutton('Malvi Gosht\nChicken Tarkari')).toBe('26.5 kg');
        expect(mutton('Malvi Gosht\nChicken Tarkari', [rec(1, 'Malvi Gosht', [{ n: 'Mutton boti', u: 'kg', q: 0.45 }])])).toBe('45 kg');
    });
    it('keeps Chicken 65 apart from chicken, and gives every breakfast dish in full', () => {
        expect(clean('CHICKEN 65')).toBe('chicken 65'); expect(q('Chicken 65', 'Chicken boneless')).toBe(0.39); expect(clean('CHICKEN BIRYANI 65')).toBe('chicken biryani');
        const l = linesOf('breakfast', dishesOf(bookOf([]), 'Poha\nBoiled Egg'), 61); expect(l.find(x => x.row === 'POHA')!.auto).toBe('12 kg'); expect(l.find(x => x.row === 'EGGS')!.auto).toBe('519 pcs');
    });
    it('the labour menu is a whole meal: rice, dal and meat in the proportion of the sheets', () => {
        const l = linesOf('labour_lunch', dishesOf(bookOf([]), 'Rice\nMasoor Dal\nChicken Tarkari'), 120 / 8), kg = (r: string) => parseFloat(l.find(x => x.row === r)!.auto);
        expect(kg('RICE')).toBeGreaterThan(23); expect(kg('RICE')).toBeLessThan(27); expect(kg('DAL')).toBeGreaterThan(5); expect(kg('DAL')).toBeLessThan(9.5); expect(kg('CHICKEN')).toBeGreaterThan(14); expect(kg('CHICKEN')).toBeLessThan(18);   // rice raised to WHOLE_MEAL.r=5 (labour +~2 kg/50, 29 Dec)
    });
    it('bulks up the cauliflower in the labour MIX VEGETABLE only, not other labour gobi dishes, and not the pilgrims\' mix veg (29 Dec)', () => {
        const gobi = (sec: 'labour_lunch' | 'lunch', dish: string) => { const a = linesOf(sec, dishesOf(bookOf([]), dish), 50 / 8).find(x => /GOBI/.test(x.row))!.auto; const m = a.match(/([\d.]+)\s*(kg|g)/)!; return m[2] === 'g' ? parseFloat(m[1]) / 1000 : parseFloat(m[1]); };   // kg
        expect(gobi('labour_lunch', 'Mix Veg')).toBeGreaterThan(8); expect(gobi('labour_lunch', 'Mix Veg')).toBeLessThan(11);   // bumped ~6.35x → ~9.6 kg / 50
        expect(gobi('labour_lunch', 'Aloo Gobi')).toBeLessThan(6);     // other labour gobi dishes are back to normal (~4 kg / 50)
        expect(gobi('lunch', 'Mix Veg')).toBeLessThan(2);              // pilgrims' mix veg unchanged (~0.7 kg at this thaal count)
    });
    it('rounds up to what can be weighed or counted', () => {
        expect([qtyText(11.5, 'kg'), qtyText(11.52, 'kg'), qtyText(0.344, 'kg'), qtyText(2.31, 'ltr'), qtyText(4.1, 'tin'), qtyText(1200, 'g'), qtyText(0, 'kg')]).toEqual(['11.5 kg', '12 kg', '350 g', '2.4 ltr', '5 tin', '1.2 kg', '']);
    });
    it('makes the sheet of a day: PMS thaals, what a desk wrote, and "0" to leave an item empty', () => {
        const d = { menu: { breakfast: 'Paya, Roti', lunch: 'Khichdo', dinner: 'Chicken Biryani' }, data: { dinner: { count: 40, qty: { ONION: '1 bag', OIL: '0' }, extra: [{ n: 'Foil', q: '2 box' }] }, tosha: { menu: 'Bus <1>' } } };
        const s = sectionsOf(d, bookOf([]), { breakfast: 55, lunch: 43, dinner: 50 }), of = (r: string) => shownQty(s.dinner.lines.find(l => l.row === r)!, s.dinner.saved);
        expect([s.breakfast.count, s.dinner.count, s.dinner.auto]).toEqual([55, 40, 50]); expect([of('ONION'), of('OIL'), of('RICE')]).toEqual(['1 bag', '', '14 kg']);
        expect(s.breakfast.lines.find(l => l.row === 'PAYA')!.auto).toBe('30 kg'); expect(s.tea_morning.lines.find(l => l.row === 'MILK')!.auto).toBe('52.5 ltr');
        const h = sheetHtml({ day: '2026-12-18', year: 1448, secs: s }); for (const t of ['ZAEREEN MENU', 'DATE 18-12-2026', 'THAAL COUNTS: 55', 'FOIL', 'Bus &lt;1&gt;']) expect(h).toContain(t);
        for (const t of ['C.FLAKS', 'KHAJOOR', 'LABOUR MENU', 'undefined']) expect(h).not.toContain(t);   // no quantity, not on the paper
    });
    it('counts what is given in bulk too: every cooked dish has its salt, fat, masala and garnish', () => {
        for (const d of ['Malvi Gosht', 'Chicken Tarkari', 'Aloo Gobhi', 'Dal Fry', 'Mutton Biryani', 'Masoor Pulao', 'Khichdi', 'Khichdo', 'Chapli Kabab', 'Bateta Vada', 'Sev Pyaz', 'Lawabdar', 'Kadhi', 'Chinese Soup', 'Upma', 'Bhurji']) {
            const n = estimate(key(d))!.items.map(i => i.n); expect(n, d).toContain('Namak (salt)'); expect(n.some(x => ['Oil', 'Ghee', 'Butter'].includes(x)), d).toBe(true);
            expect(n.some(x => BULK.has(x.toUpperCase()) && x !== 'Namak (salt)'), d).toBe(true); expect(n.some(x => /Kothmir|Pudina|Kaju|Hara piyaz/.test(x)), d).toBe(true); expect(n.length, d).toBeGreaterThan(8);
        }
        expect(estimate(key('Gajar Halwa'))!.items.map(i => i.n)).toEqual(expect.arrayContaining(['Sugar', 'Ghee', 'Badam', 'Pista', 'Elaichi (green)', 'Kesar']));
    });
});
