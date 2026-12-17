import { describe, expect, it } from 'vitest';
import { arrange, bundle, fullSizes, groupOf, layout, linesOf, partOf, paxOf, splitInto, textW, textsOf, tidy, type SheetOpts } from './groups';
import { pageSvg } from './sheets';

const a = (tour_name: string, total: number, group_leader = '') => ({ tour_name, group_leader, sh_no: '1', total });
const opts: SheetOpts = { landscape: true, perPage: 1, leader: true, brackets: true, showCount: true, number: false };
const sizes = (gs: any[]) => gs.map(paxOf);

describe('umrah groups by the group pax limit', () => {
    it('cleans names', () => expect([tidy('-'), tidy('Alzahra- '), tidy('FAYZ-E-HUSAYNI')]).toEqual(['', 'ALZAHRA', 'FAYZ-E-HUSAYNI']));
    const said = (gs: any[]) => gs.map(x => linesOf(x, { leader: true }).map(l => `${l.name} (${l.pax})`).join(' + '));
    it('52 pax at 20: full groups, and the rest merged with others', () => {
        const g = arrange([a('BIG', 52), a('B', 5), a('C', 4), a('D', 3)], 20);
        expect(said(g)).toEqual(['BIG (20)', 'BIG (20)', 'BIG (12) + B (5) + D (3)', 'C (4)']);
        expect(fullSizes(52, 20)).toEqual([20, 20, 12]); expect(fullSizes(40, 20)).toEqual([20, 20]);
    });
    it('puts small groups together up to the limit, whole, and nobody is lost', () => {
        const g = arrange([a('A', 20), a('B', 25), a('C', 90), a('D', 5), a('E', 10)], 50);
        expect(said(g)).toEqual(['A (20) + B (25) + D (5)', 'C (50)', 'C (40) + E (10)']);
        expect(sizes(g).reduce((x, y) => x + y)).toBe(150);
        expect(said(arrange([a('A', 20), a('B', 90)], 0))).toEqual(['A (20) + B (90)']);
    });
    it('splits and bundles by hand', () => {
        const g = bundle([groupOf([partOf(a('A', 30))]), groupOf([partOf(a('B', 30))])]);
        expect(splitInto(g, [40, 20]).map(x => x.parts.map(p => p.pax))).toEqual([[30, 10], [20]]);
    });
});

describe('the sheet', () => {
    const names = ['FAIZ E HUSAINI (MUMBAI)', 'Shaikh Mohammed bhai Shaikh Mohammedulbaqir bhai Maimoon', 'GOLDEN TOURS', 'AL SAUTI TOURS-YEMEN', 'FAYZ-E-HUSAYNI INTERNATIONAL TRUST UK'];
    const inside = (n: number, o: Partial<SheetOpts> = {}) => {
        const g = groupOf(Array.from({ length: n }, (_, i) => partOf(a(`${names[i % 5]} ${i}`, 5 + i, 'HUSAMUDDIN BHAI MOHAMMED BHAI ALZAHRA-'))));
        const p = layout([g], { ...opts, ...o })[0], s = p.sheets[0];
        for (const c of s.cells) for (const t of textsOf(c)) {
            const w = textW(t.t) * t.size;
            expect(t.x - w / 2).toBeGreaterThanOrEqual(c.x - 0.01); expect(t.x + w / 2).toBeLessThanOrEqual(c.x + c.w + 0.01);
            expect(t.y - t.size * 0.75).toBeGreaterThanOrEqual(c.y - 0.01); expect(t.y).toBeLessThanOrEqual(c.y + c.h);
        }
        return { p, s };
    };
    it('fills the page with equal fields and keeps every word inside its own', () => {
        for (const n of [1, 2, 3, 4, 5, 6, 7, 11, 25]) for (const landscape of [true, false]) {
            const { s } = inside(n, { landscape });
            expect(s.cells.length).toBe(n);
            expect(s.cells.reduce((t, c) => t + c.w * c.h, 0)).toBeCloseTo(s.w * (s.band!.y - s.y), 0);
            expect(new Set(s.cells.map(c => c.h.toFixed(2))).size).toBe(1);
        }
    });
    it('shows the allotted pax in brackets and the pax count of the sheet', () => {
        const g = arrange([a('BIG', 52), a('B', 5)], 20), svg = pageSvg(layout(g, opts)[2]);
        expect(svg).toContain('(12)'); expect(svg).toContain('(5)'); expect(svg).toContain('PAX COUNT: 17'); expect(svg).not.toContain('52'); expect(svg).not.toContain('LIMIT');
        expect(pageSvg(layout(g, { ...opts, showCount: false })[0])).not.toContain('COUNT');
        expect(pageSvg(layout(g, { ...opts, number: true })[1])).toContain('GROUP 2');
    });
    it('shares a page equally between the groups that are on it', () => {
        const gs = Array.from({ length: 5 }, (_, i) => groupOf([partOf(a(`T${i}`, 5))]));
        const [p, q] = layout(gs, { ...opts, perPage: 4 });
        expect(p.sheets.map(s => `${s.w.toFixed(1)}x${s.h.toFixed(1)}`)).toEqual(Array(4).fill('137.5x94.0'));
        expect(q.sheets[0].w).toBe(281);
    });
});
