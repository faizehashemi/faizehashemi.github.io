import { describe, expect, it } from 'vitest';
import { cell, dayRows, formsFor, kgAuto, summarize } from './monthly';

const def = (site: string, id: string) => formsFor(site).find(f => f.id === id)!;

describe('monthly report forms', () => {
    it('has Madino only in Madina, and the Makkah Arkaan is Fakkul Ehraam', () => {
        expect(formsFor('makkah').some(f => f.id === 'madino')).toBe(false);
        expect(formsFor('medina').some(f => f.id === 'madino')).toBe(true);
        expect(def('makkah', 'arkaan').ar).toBe('فك الاحرام خدمة');
        expect(def('medina', 'arkaan').cols.map(c => c.key)).toEqual(['its', 'name', 'groups']);
    });
    it('puts what was typed before the automatic value', () => {
        const auto = { 1: { b: '10', l: '20', d: '30' } };
        const data = { days: { 1: { l: '25' } } };
        expect(cell(data, auto, 1, 'b')).toEqual({ v: '10', auto: true });
        expect(cell(data, auto, 1, 'l')).toEqual({ v: '25', auto: false });
        expect(summarize(def('makkah', 'thaal'), data, auto, 30)).toEqual({ b: 10, l: 25, d: 30, all: 65 });
    });
    it('keeps typed day rows, even emptied, over the KG rows', () => {
        const auto = { 2: [{ name: 'A', groups: '2' }] };
        expect(dayRows({}, auto, 2)).toEqual({ rows: [{ name: 'A', groups: '2' }], auto: true });
        expect(dayRows({ days: { 2: [] } }, auto, 2)).toEqual({ rows: [], auto: false });
        expect(summarize(def('makkah', 'arkaan'), { days: { 3: [{ name: 'B', groups: '4' }] } }, auto, 30)).toEqual({ entries: 2, groups: 6 });
    });
    it('counts Fakkul Ehraam duties (FE1 + FE2, not Atraaf) per person per day', () => {
        const log = [
            { ts: '2026-12-01T10:00:00', person: 'Zaid', type: 'FE1' }, { ts: '2026-12-01T22:00:00', person: 'Zaid', type: 'FE2' },
            { ts: '2026-12-01T11:00:00', person: 'Ali', type: 'FE1' }, { ts: '2026-12-01T12:00:00', person: 'Ali', type: 'Atraaf' },
            { ts: '2026-12-02T09:00:00', person: 'Ali', type: 'FE2' },
        ];
        const a = kgAuto(log, d => `2026-12-${String(d).padStart(2, '0')}`, 30);
        expect(a[1]).toEqual([{ name: 'Ali', groups: '1' }, { name: 'Zaid', groups: '2' }]);
        expect(a[2]).toEqual([{ name: 'Ali', groups: '1' }]);
        expect(a[3]).toBeUndefined();
    });
    it('sums the lists', () => {
        expect(summarize(def('makkah', 'challenges'), { items: [{ dept: 'HK', challenge: 'x', resolution: 'y' }, { challenge: 'z' }, {}] }, undefined, 30)).toEqual({ challenges: 2, resolved: 1 });
        expect(summarize(def('makkah', 'elaqaat'), { items: [{ agenda: 'a', people: 'P1\nP2, P3' }] }, undefined, 30)).toEqual({ meetings: 1, people: 3 });
        expect(summarize(def('makkah', 'namaz'), { days: { 1: { fajr: 'X', isha: 'Y' } } }, undefined, 29)).toEqual({ filled: 2, of: 145 });
    });
});
