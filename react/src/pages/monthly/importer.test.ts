import { describe, expect, it } from 'vitest';
import { formsFor } from './monthly';
import { dayOf, formOf, mergeInto, monthOf, parseSheet, siteOf, tidyMenu } from './importer';

const iso = (d: number) => `2026-11-${String(21 + d).padStart(2, '0')}`;   // day 1 = 22 Nov (only for the tests)
const isoToDay = (s: string) => { for (let d = 1; d <= 30; d++) if (iso(d) === s) return d; return null; };
const opt = { fallbackSite: 'makkah', isoToDay, nDays: 30 };
const E = '';

describe('monthly report forms ← Excel', () => {
    it('tells the site, the form and the month from a sheet', () => {
        expect(siteOf('Namaz_Makkah')).toBe('makkah');
        expect(siteOf('Venue: المدينة المنورة')).toBe('medina');
        expect(siteOf('Arkaan_Madina (2) مدينو')).toBe('medina');
        expect(formOf('Arkaan_Madina (2) مدينو')).toBe('madino');
        expect(formOf('ThaalCount_Makkah موائد / جمن - تهال ني ككنتي')).toBe('thaal');
        expect(formOf('Menu_Makkah موائد / جمن - Daily Menu')).toBe('menu');
        expect(formOf('MajlisDarees_Makkah مجلس/  دريس /  شتابي تهئي اهني ككنتي')).toBe('majlis');
        expect(formOf('Navigate Monthly Report Forms Sno. Form Name')).toBe(null);
        expect(monthOf('Month:  جمادى الاخرى  Venue:')).toEqual({ m: 5, y: null });
        expect(monthOf('Faiz e Hashemi · Makkah · Jumada al-Ukhra 1448H · جمادى الأخرى 1448')).toEqual({ m: 5, y: 1448 });
        expect(dayOf('12 · Sat 03 Dec', isoToDay, 30)).toBe(12);
        expect(dayOf('2026-11-23', isoToDay, 30)).toBe(2);
        expect(dayOf('2026-10-01', isoToDay, 30)).toBe(null);
    });
    it('reads the workbook Namaz (five rows a day)', () => {
        const p = parseSheet({ name: 'Namaz_Makkah', rows: [
            ['تولي الصلوة في الحرم'], ['Month: ', 'جمادى الاخرى ', E, 'Venue:', 'مكة المكرة'], ['Sno.', 'Date', 'Namaz', 'Name', E],
            ['1', '1', '1) Fajar', 'Zaid', E], ['2', E, '2) Zohar', E, E], ['3', E, '3) Asar', 'Ali', E], ['4', E, '4) Maghrib', E, E], ['5', E, '5) Isha', E, E],
            ['6', '2', '1) Fajar', 'Hasan', E],
        ] }, opt);
        expect([p.site, p.form, p.month]).toEqual(['makkah', 'namaz', 5]);
        expect(p.data.days).toEqual({ 1: { fajr: 'Zaid', asr: 'Ali' }, 2: { fajr: 'Hasan' } });
    });
    it('reads the workbook Menu (a meal over three columns, a day over two rows) and Thaal', () => {
        const m = parseSheet({ name: 'Menu_Madina', rows: [
            ['موائد / جمن - Daily Menu'], ['Month:', 'رمضان'], ['Date', 'Breakfast', E, E, 'Lunch', E, E, 'Dinner', E, E],
            ['1', 'Tea', 'Khaman', E, 'Biryani', E, E, 'Daal', 'Chawal', E], [E, E, E, E, 'Salad', E, E, E, E, E], ['2', E, E, E, 'Kheer'],
        ] }, opt);
        expect([m.site, m.form, m.month]).toEqual(['medina', 'menu', 8]);
        expect(m.data.days).toEqual({ 1: { b: 'Tea\nKhaman', l: 'Biryani\nSalad', d: 'Daal\nChawal' }, 2: { l: 'Kheer' } });
        const t = parseSheet({ name: 'ThaalCount_Makkah', rows: [['موائد / جمن - تهال ني ككنتي'], [], ['Date', 'Breakfast', 'Luch', 'Dinner'], ['1', '40', '120', '110'], ['2', E, '95', E]] }, opt);
        expect(t.data.days).toEqual({ 1: { b: '40', l: '120', d: '110' }, 2: { l: '95' } });
    });
    it('reads Arkaan rows per day and the lists, and a downloaded sheet', () => {
        const a = parseSheet({ name: 'Arkaan_Madina', rows: [['بلاغ / زيارة'], [], ['Sno.', 'Date', 'ITS Id', 'Name', E, 'Group Count for Madina Arkaan', E],
            ['1', '1', '3040', 'Ali', E, '2', E], ['2', E, E, 'Zaid', E, '1', E], ['3', E, E, E, E, E, E], ['4', '2', E, E]] }, opt);
        expect([a.site, a.form]).toEqual(['medina', 'arkaan']);
        expect(a.data.days).toEqual({ 1: [{ its: '3040', name: 'Ali', groups: '2' }, { name: 'Zaid', groups: '1' }] });
        const c = parseSheet({ name: 'Challenges_Makkah', rows: [['تحديات (Challenges) '], [], ['Sno.', 'Department', 'Challenges', 'Resolution'],
            ['1', 'HK', 'Lifts slow', 'Called'], [E, E, 'Water', E], ['2', E, E, E], ['3', 'Kitchen', 'Gas', 'Fixed']] }, opt);
        expect(c.data.items).toEqual([{ dept: 'HK', challenge: 'Lifts slow\nWater', resolution: 'Called' }, { dept: 'Kitchen', challenge: 'Gas', resolution: 'Fixed' }]);
        const n = parseSheet({ name: 'NonRegular_Makkah', rows: [['غير دائمي (Non-Regular) كامو'], [], ['Sno.', 'Department', 'Work Started on (Date)', 'Expected End Date', 'اْ مهينة ما سوطط كام تهيو ؟'], ['1', 'Maint', '2026-11-01', '2026-12-30', 'Paint']] }, opt);
        expect(n.data.items).toEqual([{ dept: 'Maint', start: '2026-11-01', end: '2026-12-30', work: 'Paint' }]);
        const d = parseSheet({ name: 'Makkah Thaal count', rows: [['Thaal count'], ['موائد / جمن - تهال ني ككنتي'], ['Faiz e Hashemi · Makkah · Jumada al-Ukhra 1448H · جمادى الأخرى 1448'], [],
            ['Date', 'Breakfast', 'Lunch', 'Dinner'], ['1 · Sun 22 Nov', '10', '20', '30'], [], ['60 Breakfast thaals   ·   20 Lunch thaals']] }, opt);
        expect([d.site, d.form, d.month, d.year]).toEqual(['makkah', 'thaal', 5, 1448]);
        expect(d.data.days).toEqual({ 1: { b: '10', l: '20', d: '30' } });
    });
    it('says nothing of the empty day 30 of a 29-day month, nor of numbered empty Elaqaat blocks', () => {
        const t = parseSheet({ name: 'ThaalCount_Makkah', rows: [['تهال'], [], ['Date', 'Breakfast', 'Lunch', 'Dinner'], ['29', '1'], ['30', E, E, E]] }, { ...opt, nDays: 29 });
        expect(t.note).toEqual([]);
        const t2 = parseSheet({ name: 'ThaalCount_Makkah', rows: [['تهال'], [], ['Date', 'Breakfast', 'Lunch', 'Dinner'], ['30', '5']] }, { ...opt, nDays: 29 });
        expect(t2.note).toEqual(['1 date not in this month — skipped.']);
        const e = parseSheet({ name: 'ElaqaatAmmat_Makkah', rows: [['علاقات عامة'], [], ['Date', 'Agenda', 'اشخاص', 'نتيجة'], ['1', 'Visit', 'P1', 'Good'], [E, E, 'P2', E], ['2'], ['3']] }, opt);
        expect(e.data.items).toEqual([{ agenda: 'Visit', people: 'P1\nP2', result: 'Good' }]);
    });
    it('tidies a menu typed in capitals', () => {
        expect(tidyMenu("ICE CREAM - MUTTON BHUNA - HUMOOS/SHATTA - VEG. KOHLAPURI - MALA'S SHARBAT.")).toBe("Ice Cream\nMutton Bhuna\nHumoos/Shatta\nVeg. Kohlapuri\nMala's Sharbat");
        expect(tidyMenu('PAYA\nHARIROE')).toBe('Paya\nHariroe');
        expect(tidyMenu('Egg Curry/ Bread\nTea & Toast')).toBe('Egg Curry/ Bread\nTea & Toast');
    });
    it('puts what was read over what is saved', () => {
        const thaal = formsFor('makkah').find(f => f.id === 'thaal')!;
        expect(mergeInto({ days: { 1: { b: '5', l: '6' } }, auto: { 1: { b: '9' } } }, { days: { 1: { l: '7' }, 2: { d: '1' } } }, thaal))
            .toEqual({ days: { 1: { b: '5', l: '7' }, 2: { d: '1' } }, auto: { 1: { b: '9' } } });
    });
});
