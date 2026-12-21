import { describe, expect, it } from 'vitest';
import * as H from '@core/hijri.js';
import { addDays, dayBlock, eventsOn, hijriMonth, isDateCell, pastDates, readDate, readMenus, sameMenu, seasonOfFile, seasonsOn, spansOf, tidyLine, tidyMeal, weekStart, type MenuDay } from './planner';

const head = ['', 'DAY ', 'BREKFAST      ', 'LUNCH    ', 'DINNER     ', 'PUDINA TEA'];
const E = '';

describe('menu sheets → days', () => {
    it('reads a day block: dishes, tea and thaal counts', () => {
        const [m] = readMenus([head, ['BREAKFAST COUNTS', 'TUESDAY 14 NOV 2023\n2 JAMAD AL AWWAL 1445H', 'KEEMA/BREAD', 'NAMAK /ICE CREAM', 'NAMAK/PINEAPPLE HALWA', E],
            ['104 THAAL', E, 'Honey , Kalonji,Khajoor', 'AALOO GOSHT/MANDA', 'CHICKEN  MANCHURIAN DRY', E], ['LUNCH COUNTS', E, 'Honey , Kalonji,Khajoor', E, E, E], ['130 THAAL', E, E, E, E, E]], H as any);
        expect(m).toMatchObject({ day: '2023-11-14', breakfast: 'Keema, Bread\nHoney, Kalonji, Khajoor', lunch: 'Namak\nIce Cream\nAaloo Gosht, Manda', dinner: 'Namak\nPineapple Halwa\nChicken Manchurian Dry', tea: 'Pudina Tea', counts: { b: 104, l: 130 }, unsure: false });
    });
    it('a count label in the first column is not a header, and the date may stand in the middle of its block in two rows', () => {
        const days = readMenus([['', 'DAY', 'BREAKFAST', 'LUNCH', 'DINNER', ''], ['BREAKFAST COUNTS', E, 'Bhurji, Bread', 'Namak, Gajar Doodh', 'Al Baik', E], ['LUNCH', 'Monday, 23 December 2024', 'Butter', 'Mix veg', 'Malvi Gosht', E], ['51', '22 Jumad al Ukhra 1446', 'Tea', 'Salad', 'Soup', E],
            ['', 'DAY', 'BREAKFAST', 'LUNCH', 'DINNER', ''], [E, 'TUESDAY 24/12/2024\n23 Jumad al Ukhra 1446', 'Egg Curry', 'Kadai', 'Fried rice', E]], H as any);
        expect(days.map(x => x.day)).toEqual(['2024-12-23', '2024-12-24']);
        expect(days[0].lunch).toBe('Namak\nGajar Doodh\nMix Veg\nSalad');
        expect(days[1].breakfast).toBe('Egg Curry');
    });
    it('a mistyped part of a date is settled by the others', () => {
        const at = (s: string, prev: string | null = null) => readDate(s, prev, H as any);
        expect(at('Friday 7 May 2026\n22 Zilqadah 1447H.')).toEqual({ day: '2026-05-08', unsure: false });
        expect(at('MONDAY  3JULY 2022\n15 ZILHAJ 1444 H.')?.day).toBe('2023-07-03');
        expect(at('MON DAY 1 SEP \n3 MOHARRAM 1441H.')?.day).toBe('2019-09-02');
        expect(at('SUN DAY 24 SEPT 2025\n1 RABI UL AWWAL 1447H.', '2025-08-23')?.day).toBe('2025-08-24');
        expect(isDateCell('MONDAY 10 0CT 2022\n15 RABIUL AWWAL 1444H.')).toBe(true);
        expect(isDateCell('CHICKEN MARI MASKA 4 PSC')).toBe(false);
    });
    it('knows every Misri month as this page writes it', () => { H.HIJRI_MONTHS.forEach((n: string, i: number) => expect(hijriMonth(n)).toBe(i)); });
});

describe('dishes', () => {
    it('one spelling', () => {
        expect(tidyLine('CHCKEN TARKAAREE/TANDURI ROTI')).toBe('Chicken Tarkari, Tandoori Roti');
        expect(tidyLine('Butter/Chees/Cream & Jam')).toBe('Butter, Cheese, Cream & Jam');
        expect(tidyMeal(['NAMAK ICECREAM', 'RICE', 'Lunch: 28', '70', 'rice '])).toBe('Namak\nIce Cream\nRice');
        expect(sameMenu({ lunch: 'Bhurji / Bread' }, { lunch: 'BHURJI, BREAD' })).toBe(true);
    });
});

describe('planning', () => {
    it('Excel written here reads back the same, all through two years', () => {
        const days: MenuDay[] = Array.from({ length: 709 }, (_, i) => ({ day: addDays('2026-06-16', i), breakfast: 'Bhurji, Bread\nTea & Toast', lunch: 'Namak\nDal Gosht, Rice', dinner: 'Namak\nKhichdi, Kadi\nFruits', tea: i % 2 ? 'Adrak Tea' : '', counts: i % 3 ? { b: 5, l: 6, d: 7 } : {} }));
        const back = readMenus([['TITLE'], ...days.flatMap(d => dayBlock(d, H as any, 'Milad'))], H as any);
        expect(back.map(({ text, unsure, ...m }) => (void text, unsure ? null : m))).toEqual(days);
    });
    it('past dates: the same Misri day and the same Gregorian day', () => {
        const p = pastDates('2026-12-20', H as any), h = H.toHijri(new Date(2026, 11, 20));
        for (const x of p.filter(q => q.by === 'misri')) { const [y, m, d] = x.day.split('-').map(Number), g = H.toHijri(new Date(y, m - 1, d)); expect([g.month, g.day]).toEqual([h.month, h.day]); }
        expect(p.filter(q => q.by === 'greg').map(q => q.day.slice(5))).toEqual(Array(8).fill('12-20'));
        expect(weekStart('2026-12-20')).toBe('2026-12-20');
        expect(weekStart('2026-12-26')).toBe('2026-12-20');
    });
    it('Haj and miqaat periods come back on their Misri dates', () => {
        const day = (y: number, m: number, d: number) => { const x = H.fromHijri(y, m, d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
        const spans = spansOf([{ day: day(1446, 10, 8), season: 'haj' }, { day: day(1446, 11, 29), season: 'haj' }, { day: day(1447, 10, 8), season: 'haj' }, { day: day(1447, 11, 8), season: 'haj' }], H as any);
        expect(spans.map(s => [s.year, s.days])).toEqual([[1446, 2], [1447, 2]]);
        expect(seasonsOn(day(1448, 10, 20), spans, H as any)).toEqual([{ season: 'haj', years: [1447, 1446] }]);
        expect(seasonsOn(day(1448, 11, 20), spans, H as any)).toEqual([{ season: 'haj', years: [1446] }]);
        expect(seasonsOn(day(1448, 10, 1), spans, H as any)).toEqual([]);
        expect([seasonOfFile('HAJ MENU 1447.xlsx'), seasonOfFile('Miqaat_Menu_1446.xlsx'), seasonOfFile('SHEHRULLAH 1447 MENU'), seasonOfFile('UMRA 1446 H MENU')]).toEqual(['haj', 'miqaat', 'shehrullah', '']);
    });
    it('days by the Gregorian date', () => { expect(eventsOn('2027-09-23')).toEqual(['Saudi National Day']); expect(eventsOn('2027-08-15')).toEqual(['India Independence Day']); });
});

describe('nutrition', async () => {
    const { nutritionOf, totalOf, lineKcal } = await import('./nutrition');
    it('salt, water and tissue paper are not food; dishes get their kind', () => {
        expect([nutritionOf('Namak'), nutritionOf('Water'), nutritionOf('Tissue Paper')]).toEqual([null, null, null]);
        expect(nutritionOf('Chicken Biryani')?.tags).toContain('chicken');
        expect(nutritionOf('Dal Gosht')?.tags).toContain('mutton');
        expect(nutritionOf('Gulab Jamoon')?.tags).toEqual(expect.arrayContaining(['sweet', 'fried']));
        expect(nutritionOf('Something New')?.guess).toBe(true);
    });
    it('adds up a meal, a dish per comma', () => {
        expect(lineKcal('Dal Gosht, Jeera Rice')).toBe(nutritionOf('Dal Gosht')!.kcal + nutritionOf('Jeera Rice')!.kcal);
        expect(totalOf('Namak\nDal Gosht, Jeera Rice').dishes).toBe(2);
    });
});
