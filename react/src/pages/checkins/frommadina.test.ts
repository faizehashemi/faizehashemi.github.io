import { describe, expect, it } from 'vitest';
// @ts-ignore plain JS core module
import { tripMode } from '../../../../pms/app/core/travel-mode.js';
import { fromMadina, madinaStay, tripsToMakkah } from './checkins';

const base = (s: unknown) => String(s ?? '').trim().toUpperCase().replace(/^S+(?=\d)/, '');
const D = '2026-12-25', Y = '2026-12-24';
const resolve = (rows: any[]) => new Map(rows.map(r => { const p = r.route ? r : rows.find(x => x.vch === r.adj && x.route) || {}; return [r.key, { route: p.route, bus: p.bus, vehicle: p.vehicle || 'bus', vlabel: p.vehicle_label || '' }]; }));
const day = [
    { key: 'a', ref: '45192', day: D, at: `${D}T12:30`, route: 'MADINA-MADINA ZIYARAT', vch: '9', bus: 1 },
    { key: 'b', ref: '45100', day: D, at: `${D}T08:00`, route: 'MADINA-MAKKAH', vch: '7', bus: 3 },
    { key: 'c', ref: 'S45192', day: D, at: `${D}T08:00`, route: '', adj: '7' },
    { key: 'd', ref: '45293', day: D, at: `${D}T21:00`, route: 'MADINA-MAKKAH', vehicle: 'other', vehicle_label: 'Train', bus: 1 },
    { key: 'e', ref: '45300', day: D, at: `${D}T09:00`, route: 'MADINA-MADINA AIRPORT', vehicle: 'car', bus: 2 },
];
const trips = tripsToMakkah([day], resolve, base);
const how = (r: any, stay?: any, t = trips) => fromMadina(r, t, stay, base, tripMode);

describe('Makkah check-ins: how a group comes from Madina', () => {
    it('takes only the trips to Makkah; a grouped trip rides in its main vehicle', () => {
        expect(trips.map(t => t.sh)).toEqual(['45100', '45192', '45293']);
        expect(how({ sh_no: '45192', checkin_date: D })).toEqual([{ mode: 'By bus', detail: 'from Madina 08:00, Bus 3' }]);
        expect(how({ sh_no: '45293', checkin_date: D })).toEqual([{ mode: 'By train', detail: 'from Madina 21:00, Train 1' }]);
    });
    it('shows both vehicles of a split group, and the date when it left the day before', () => {
        const t = [{ sh: '1', day: Y, at: `${Y}T08:00`, bus: 3 }, { sh: '1', day: Y, at: `${Y}T08:00`, bus: 1, vehicle: 'car' }];
        expect(how({ sh_no: 'S1', checkin_date: D }, undefined, t)).toEqual([{ mode: 'By bus', detail: 'from Madina 24 Dec 08:00, Bus 3' }, { mode: 'By car', detail: 'from Madina 24 Dec 08:00, Car 1' }]);
    });
    it('falls back to the slips, and says nothing when nobody knows', () => {
        expect(how({ sh_no: '5', checkin_date: D }, { checkout_date: D, to_place: 'By car' })).toEqual([{ mode: 'By car', detail: 'from the slip' }]);
        expect(how({ sh_no: '45300', checkin_date: D }, { checkout_date: D, to_place: 'Makkah' })).toEqual([]);
        expect(how({ sh_no: '', checkin_date: D })).toEqual([]);
        expect(how({ sh_no: '6', checkin_date: D, from_place: 'By car' })).toEqual([]);   // by car from the airport, no Madina stay
    });
    it('finds the Madina stay that ends that day or the day before', () => {
        const other = [{ sh_no: '7', checkout_date: '2026-12-10' }, { sh_no: '7', checkout_date: Y }, { sh_no: '7', checkout_date: D, deleted: true }];
        expect(madinaStay({ sh_no: 'S7', checkin_date: D }, other, base)).toBe(other[1]);
        expect(madinaStay({ sh_no: 'S7', checkin_date: '2026-12-20' }, other, base)).toBeUndefined();
    });
});
