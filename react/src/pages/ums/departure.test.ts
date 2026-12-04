import { describe, expect, it } from 'vitest';
import { staysOf } from '@core/ums.js';
import { UMS } from '@core/../config.js';

// Makkah → Madina airport (Setup → Travel times, Makkah only): a group whose last stay is in Makkah but whose flight leaves from
// Madina airport goes from the Makkah hotel straight to Madina — check-out 8 h before the flight instead of the usual 6 h
const cfg = { ...UMS, capOf: () => 0 };
const group = (o: Record<string, any> = {}) => ({
    sh: 60001, operator: { name: 'OP', glName: 'GL', family: false }, country: 'INDIA',
    arrival: { date: '2026-11-01', time: '10:00', flight: 'SV 1', port: 'JEDDAH' }, departure: { date: '2026-11-20', time: '18:00', flight: 'SV 2', port: 'MADINA' },
    firstArrival: 'MAKKAH', noMadina: true, madinaDate: null, makkahDate: null, depFromMadina: false,
    gents: 2, ladies: 2, children: 0, infants: 0, total: 4, depAirport: 'MADINA', status: 'Approved', ...o,
});
const lastOut = (g: any) => { const s = staysOf(g, cfg).stays; const l = s[s.length - 1]; return [l.site, l.end.date, l.end.time]; };

describe('departure: Makkah → Madina airport', () => {
    it('Makkah only, flying from Madina: check-out 8 h before', () => expect(lastOut(group())).toEqual(['makkah', '2026-11-20', '10:00']));
    it('Madina → Makkah, flying from Madina: the Makkah stay ends 8 h before', () => expect(lastOut(group({ firstArrival: 'MADINA', noMadina: false, madinaDate: '2026-11-01', makkahDate: '2026-11-05' }))).toEqual(['makkah', '2026-11-20', '10:00']));
    it('Makkah only, flying from Jeddah: the usual 6 h', () => expect(lastOut(group({ departure: { date: '2026-11-20', time: '18:00', flight: 'SV 2', port: 'JEDDAH' }, depAirport: 'JEDDAH' }))).toEqual(['makkah', '2026-11-20', '12:00']));
    it('ending in Madina, flying from Madina: the usual 6 h (the Madina stay)', () => expect(lastOut(group({ noMadina: false, madinaDate: '2026-11-10', depFromMadina: true }))).toEqual(['medina', '2026-11-20', '12:00']));
    it('by road: the UMS time as it is', () => expect(lastOut(group({ departure: { date: '2026-11-20', time: '18:00', flight: 'BUS-BUS', port: 'MADINA' } }))).toEqual(['makkah', '2026-11-20', '18:00']));
    it('the setting changes it', () => expect(staysOf(group(), { ...cfg, makkahMedinaDepHours: 9 }).stays[0].end).toEqual({ date: '2026-11-20', time: '09:00' }));
});

import { tripOf, itineraryHTML } from '@core/itinerary.js';
describe('itinerary letter follows Setup times', () => {
    const slip = { id: 1, site: 'makkah', checkin_date: '2026-11-01', checkin_time: '13:00', checkout_date: '2026-11-05', checkout_time: '07:00',
        ums: { ref: 'R1', seg: 1, itinerary: 'MAKKAH → MADINA', arrival: { date: '2026-11-01', time: '10:00', port: 'JEDDAH' }, departure: { date: '2026-11-20', time: '18:00', flight: 'SV 2', port: 'JEDDAH' } } };
    it('the other city uses the given transfer time and lead hours', () => {
        const t = tripOf(slip, [slip], { ...UMS, transferCheckinTime: '15:30', departureLeadHours: 5 });
        expect((t.legs[1] as any).in).toEqual({ date: '2026-11-05', time: '15:30' });
        expect((t.legs[1] as any).out).toEqual({ date: '2026-11-20', time: '13:00' });
    });
    it('Wada Sabaq: 4 PM the day before leaving this hotel, MP floor, no Mawaid card', () => {
        const t = tripOf(slip, [slip], UMS);
        expect(t.wada).toEqual({ date: '2026-11-04', time: '16:00' });
        const h = itineraryHTML(t);
        expect(h).toContain('Wada Sabaq'); expect(h).toContain('MP floor'); expect(h).not.toContain('Mawaid');
    });
    it('Wada Sabaq: Madina → Makkah → Jeddah: the day before the Jeddah departure', () => {
        const s2 = { ...slip, checkin_date: '2026-11-10', checkout_date: '2026-11-20', checkout_time: '12:00', ums: { ...slip.ums, itinerary: 'MADINA → MAKKAH' } };
        expect(tripOf(s2, [s2], UMS).wada).toEqual({ date: '2026-11-19', time: '16:00' });
    });
    it('Wada Sabaq: Makkah only: the day before the Jeddah departure', () => {
        const s3 = { ...slip, checkout_date: '2026-11-20', ums: { ...slip.ums, itinerary: 'MAKKAH' } };
        expect(tripOf(s3, [s3], UMS).wada).toEqual({ date: '2026-11-19', time: '16:00' });
    });
});
