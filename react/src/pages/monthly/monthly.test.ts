import { describe, expect, it } from 'vitest';
import { dutiesFor } from '../kg/kg';
import { KG_FORM_DUTIES, cell, dayGroup, dayRows, feGroups, formsFor, kgAuto, summarize } from './monthly';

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
        expect(summarize(def('medina', 'arkaan'), { days: { 3: [{ name: 'B', groups: '4' }] } }, auto, 30)).toEqual({ entries: 2, groups: 6 });
        // Makkah: one group count a day — typed, else the Fakkul Ehraam groups (morning + evening)
        expect(summarize(def('makkah', 'arkaan'), { days: { 3: [{ name: 'B' }] }, gc: { 2: '7' }, fe: { 2: { m: 1, e: 1 }, 3: { m: 4, e: 2 } } }, auto, 30)).toEqual({ entries: 2, groups: 13 });
        expect(dayGroup({ fe: { 3: { m: 4, e: 2 } } }, 3)).toEqual({ v: '6', auto: true, fe: { m: 4, e: 2 } });
    });
    it('counts Fakkul Ehraam duties (FE1 + FE2, not Atraaf) per person per day', () => {
        const log = [
            { ts: '2026-12-01T10:00:00', person: 'Zaid', type: 'FE1' }, { ts: '2026-12-01T22:00:00', person: 'Zaid', type: 'FE2' },
            { ts: '2026-12-01T11:00:00', person: 'Ali', type: 'FE1' }, { ts: '2026-12-01T12:00:00', person: 'Ali', type: 'Atraaf' },
            { ts: '2026-12-02T09:00:00', person: 'Ali', type: 'FE2' },
        ];
        const a = kgAuto(log, d => `2026-12-${String(d).padStart(2, '0')}`, 30);
        expect(a[1]).toEqual([{ name: 'Ali' }, { name: 'Zaid' }]);
        expect(a[2]).toEqual([{ name: 'Ali' }]);
        expect(a[3]).toBeUndefined();
    });
    it('fills the Madina reports from the Madina duties, each name once a day', () => {
        const e = (person: string, type: string) => ({ ts: '2026-12-01T10:00:00', person, type });
        const log = [e('A', 'Istiqbaal'), e('B', 'Balagh'), e('B', 'Ziyarat'), e('C', 'Ziyarat'), e('C', 'Wada'), e('D', 'Wada Masjidul Shajara')], iso = (d: number) => `2026-12-${String(d).padStart(2, '0')}`;
        const M = KG_FORM_DUTIES.medina;
        expect(kgAuto(log, iso, 30, M.arkaan)).toEqual({ 1: [{ name: 'B' }] });
        expect(kgAuto(log, iso, 30, M.madino)).toEqual({ 1: [{ name: 'B' }, { name: 'C' }] });
        expect(kgAuto(log, iso, 30, M.istiqbaal)).toEqual({ 1: [{ name: 'A' }] }); expect(kgAuto(log, iso, 30, M.wada)).toEqual({ 1: [{ name: 'C' }, { name: 'D' }] });
        expect(Object.values(M).flat().sort()).toEqual(dutiesFor('medina').map(d => d.key).sort());   // every duty goes to exactly one form
    });
    it('counts the Fakkul Ehraam guests of a day like the Home cards', () => {
        const mk = { site: 'makkah' };
        const s = [{ ...mk, checkin_date: '2026-12-01', checkin_time: '21:00', total: 10 }, { ...mk, checkin_date: '2026-12-02', checkin_time: '06:59', gents: 3, ladies: 2 },
            { ...mk, checkin_date: '2026-12-02', checkin_time: '07:00', total: 7 }, { checkin_date: '2026-12-02', checkin_time: '19:00', site: 'medina', total: 40 },
            { ...mk, checkin_date: '2026-12-02', checkin_time: '20:00', total: 9 }];
        expect(feGroups(s, '2026-12-02', { morning_from: '20:00', split: '07:00', night_to: '20:00' })).toEqual({ m: 15, e: 7 });
    });
    it('sums the lists', () => {
        expect(summarize(def('makkah', 'challenges'), { items: [{ dept: 'HK', challenge: 'x', resolution: 'y' }, { challenge: 'z' }, {}] }, undefined, 30)).toEqual({ challenges: 2, resolved: 1 });
        expect(summarize(def('makkah', 'elaqaat'), { items: [{ agenda: 'a', people: 'P1\nP2, P3' }] }, undefined, 30)).toEqual({ meetings: 1, people: 3 });
        expect(summarize(def('makkah', 'namaz'), { days: { 1: { fajr: 'X', isha: 'Y' } } }, undefined, 29)).toEqual({ filled: 2, of: 145 });
    });
});
