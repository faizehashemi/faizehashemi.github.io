import { describe, expect, it } from 'vitest';
import { arrange, bundle, evenSizes, groupOf, layout, linesOf, partOf, paxOf, splitInto, textW, textsOf, tidy, type SheetOpts } from './groups';
import { pageSvg } from './sheets';

const a = (tour_name: string, total: number, group_leader = '') => ({ tour_name, group_leader, sh_no: '1', total });
const opts: SheetOpts = { landscape: true, perPage: 1, leader: true, brackets: true, showLimit: true, part: false, limit: 50 };
const sizes = (gs: any[]) => gs.map(paxOf);

describe('umrah groups by the group pax limit', () => {
    it('cleans names', () => expect([tidy('-'), tidy('Alzahra- '), tidy('FAYZ-E-HUSAYNI')]).toEqual(['', 'ALZAHRA', 'FAYZ-E-HUSAYNI']));
    it('splits a big group evenly and keeps its real total', () => {
        const g = arrange([a('BIG', 120)], 50);
        expect(sizes(g)).toEqual([40, 40, 40]);
        expect(g.map(x => linesOf(x, { leader: true })[0].total)).toEqual([120, 120, 120]);
        expect(evenSizes(101, 50)).toEqual([34, 34, 33]);
    });
    it('puts small groups together in order up to the limit, nobody is lost', () => {
        const g = arrange([a('A', 20), a('B', 25), a('C', 90), a('D', 5), a('E', 10)], 50);
        expect(g.map(x => x.parts.map(p => `${p.tour}${p.pax}`).join('+'))).toEqual(['A20+B25+D5', 'C45', 'C45', 'E10']);
        expect(sizes(g).reduce((x, y) => x + y)).toBe(150);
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
    it('shows the total in brackets and the limit apart from it', () => {
        const g = arrange([a('BIG', 120)], 50), svg = pageSvg(layout(g, opts)[0]);
        expect(svg).toContain('(120)'); expect(svg).toContain('PAX LIMIT: 50'); expect(svg).not.toContain('40');
        expect(pageSvg(layout(g, { ...opts, showLimit: false })[0])).not.toContain('LIMIT');
    });
    it('shares a page equally between the groups that are on it', () => {
        const gs = Array.from({ length: 5 }, (_, i) => groupOf([partOf(a(`T${i}`, 5))]));
        const [p, q] = layout(gs, { ...opts, perPage: 4 });
        expect(p.sheets.map(s => `${s.w.toFixed(1)}x${s.h.toFixed(1)}`)).toEqual(Array(4).fill('137.5x94.0'));
        expect(q.sheets[0].w).toBe(281);
    });
});
