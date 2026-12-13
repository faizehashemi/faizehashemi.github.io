import { describe, expect, it } from 'vitest';
import { staysOf } from '@core/ums.js';
import { UMS } from '@core/../config.js';

// SH 45144: lands at Jeddah 03:55 and moves to Madina the same day. The Makkah stay used to come out with no length and was dropped.
const cfg = { ...UMS, transferCheckoutTime: '05:00', transferCheckinTime: '12:00', capOf: () => 0 };
const group = (o: Record<string, any> = {}) => ({
    sh: 45144, arrival: { date: '2026-12-14', time: '03:55', flight: 'FLYNAS AIR-0000', port: 'JEDDAH' },
    departure: { date: '2026-12-15', time: '21:50', flight: 'INDIGO AIRLINES -0000', port: 'MADINA' },
    firstArrival: 'MAKKAH', noMadina: false, madinaDate: '2026-12-14', makkahDate: null, depFromMadina: true, ...o,
});
const brief = (g: any) => staysOf(g, cfg).stays.map(s => [s.site, `${s.start.date} ${s.start.time}`, `${s.end.date} ${s.end.time}`]);

describe('same-day arrival and move to Madina', () => {
    it('keeps the Makkah stay, ending at the Madina check-in time', () => expect(brief(group())).toEqual([
        ['makkah', '2026-12-14 06:55', '2026-12-14 12:00'], ['medina', '2026-12-14 12:00', '2026-12-15 15:50']]));
    it('arriving after the Madina check-in time: a 4-hour Makkah stay', () => expect(brief(group({ arrival: { date: '2026-12-14', time: '13:00', flight: 'SV 1', port: 'JEDDAH' } }))[0])
        .toEqual(['makkah', '2026-12-14 16:00', '2026-12-14 20:00']));
    it('a normal trip is unchanged', () => expect(brief(group({ madinaDate: '2026-12-18' }))[0]).toEqual(['makkah', '2026-12-14 06:55', '2026-12-18 05:00']));
});
