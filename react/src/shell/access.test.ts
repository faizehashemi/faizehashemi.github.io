import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { accessGroups, giving, names, toSend, toggle, type ADesk } from './access';

const VIEWS = [{ id: 'home', label: 'Home', hidden: true }, { id: 'slip', label: 'Slip' }, { id: 'slip-builder', label: 'Slip builder', sites: ['medina'] }, { id: 'reports', label: 'Reports' }, { id: 'backups', label: 'Backups' }];
const NAV = [{ label: 'Front desk', views: ['slip', 'slip-builder'] }, { label: 'Reports', views: ['reports'] }, { label: 'Data', views: ['backups'] }];
const cards = [{ id: 'mawaid', title: 'Mawaid stats', blurb: '' }, { id: 'kg', title: 'KG', blurb: '' }];
const canOpen = (id: string, d: ADesk) => d.role === 'admin' || !d.pages || d.pages.includes(id);
const canReport = (id: string, d: ADesk) => d.role === 'admin' || !d.pages || !d.pages.some(p => p.startsWith('rep-')) || d.pages.includes(`rep-${id}`);
const of = (pages: string[] | null, more: Partial<ADesk> = {}) => accessGroups({ NAV, VIEWS, cards, canOpen, canReport, desk: { id: 1, name: 'x', site: 'makkah', role: 'desk', pages, ...more } }).flatMap(g => g.items);
const has = (pages: string[] | null, more?: Partial<ADesk>) => of(pages, more).filter(i => i.has).map(i => i.id);

// the server's own rules, taken out of the Worker (skipped where the repository holds an older copy of it)
const src = readFileSync('../worker/worker.js', 'utf8').replace(/\r\n/g, '\n'), inWorker = src.includes('function addPages(');
const take = (start: string, end: string, name: string) => { const at = src.indexOf(start); return new Function(`${src.slice(at, src.indexOf(end, at) + end.length)} return ${name};`)(); };

describe('request access', () => {
    it('lists every page of the site, with what the login has', () => {
        expect(of(['slip']).map(i => i.id)).toEqual(['home', 'slip', 'reports', 'rep-mawaid', 'rep-kg', 'backups']);
        expect(has(['slip'])).toEqual(['slip']); expect(has([])).toEqual([]);
        expect(has(['reports', 'rep-kg'])).toEqual(['reports', 'rep-kg']); expect(has(['reports'])).toEqual(['reports', 'rep-mawaid', 'rep-kg']);
        expect(of([], { site: 'medina' }).map(i => i.id)).toContain('slip-builder'); expect(of(null).find(i => i.id === 'backups')).toMatchObject({ has: false, adminOnly: true });
        expect(of(null, { role: 'admin' }).every(i => i.has)).toBe(true);
    });
    it('Reports and its cards are ticked together, and saved as the page access keeps them', () => {
        const it0 = of([]); let s = toggle(new Set(), 'reports', true, it0); expect([...s]).toEqual(['reports', 'rep-mawaid', 'rep-kg']); expect(toSend(s, it0)).toEqual(['reports']);
        s = toggle(new Set(), 'rep-kg', true, it0); expect(toSend(s, it0)).toEqual(['reports', 'rep-kg']);
        const it1 = of(['reports', 'rep-kg']); expect(toSend(toggle(new Set(), 'rep-mawaid', true, it1), it1)).toEqual(['reports']);
        expect(names(['slip', 'reports', 'rep-kg'], VIEWS, cards).map(x => x.label)).toEqual(['Slip', 'Reports: KG']); expect(names(['reports'], VIEWS, cards)[0].label).toBe('Reports, every card');
    });
    it.skipIf(!inWorker)('an admin may give a part: without any of the asked cards, no Reports', () => {
        const server = take('const pagesToGive =', '\n};', 'pagesToGive') as (q: { pages: string[] }, l?: string[]) => string[];
        for (const [pages, off, want] of [[['slip', 'reports', 'rep-kg'], ['rep-kg'], ['slip']], [['slip', 'reports', 'rep-kg'], ['slip'], ['reports', 'rep-kg']], [['reports', 'rep-none'], [], ['reports', 'rep-none']], [['reports', 'rep-none'], ['reports'], []], [['slip', 'reports'], [], ['slip', 'reports']]]) {
            const g = giving(pages, off); expect(g).toEqual(want); expect(server({ pages }, g)).toEqual(want);
        }
    });
    it.skipIf(!inWorker)('giving pages never takes any away', () => {
        const addPages = take('function addPages(', '\n}', 'addPages') as (a: string[], b: string[]) => string[];
        const a = (h: string[], m: string[]) => addPages(h, m).sort();
        expect(a(['slip'], ['home'])).toEqual(['home', 'slip']); expect(a([], ['reports'])).toEqual(['reports']); expect(a([], ['reports', 'rep-kg'])).toEqual(['rep-kg', 'reports']); expect(a([], ['rep-kg'])).toEqual(['rep-kg', 'reports']);
        expect(a(['reports'], ['rep-kg'])).toEqual(['reports']); expect(a(['reports'], ['slip'])).toEqual(['reports', 'slip']); expect(a(['reports', 'rep-kg'], ['slip'])).toEqual(['rep-kg', 'reports', 'slip']);
        expect(a(['reports', 'rep-kg'], ['reports'])).toEqual(['reports']); expect(a(['reports', 'rep-none'], ['rep-kg'])).toEqual(['rep-kg', 'reports']); expect(a([], ['reports', 'rep-none'])).toEqual(['rep-none', 'reports']);
    });
});
