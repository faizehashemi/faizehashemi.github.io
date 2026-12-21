import { describe, expect, it } from 'vitest';
import { choiceOf, messagesOf, tripsOf, vehicleFor, hotelsFor, type Saved } from './vehicles';

const byRoad = (l: any) => /^(CAR|BUS|TRAIN)\b/i.test(String(l?.flight || ''));
const slip = (o: any) => ({ id: 1, sh_no: '43199', tour_name: 'TEST TOURS', gents: 1, ladies: 0, children: 0, infants: 0, total: 1, checkin_date: '2026-07-18', checkin_time: '05:00', checkout_date: '2026-07-25', checkout_time: '10:00',
    ums: { operator: 'TEST TOURS (USA)', phone: '15550000000', country: 'USA', arrival: { date: '2026-07-18', time: '01:40', flight: 'QATAR AIRWAYS-QR1182', port: 'JEDDAH' }, departure: { date: '2026-07-29', time: '22:00', flight: 'QATAR AIRWAYS-QR1193', port: 'JEDDAH' } }, ...o });

describe('vehicles', () => {
    it('the sheet’s vehicle rule', () => expect([1, 2, 3, 6, 7, 9, 10, 40].map(vehicleFor)).toEqual(['CAR', 'CAR', 'H1', 'H1', 'HIACE', 'HIACE', 'BUS', 'BUS']));
    it('arrivals: the groups landing that day whose stay here starts then; not by road, not the other city’s first', () => {
        const slips = [slip({}), slip({ id: 2, sh_no: '2', checkin_date: '2026-07-25' }), slip({ id: 3, sh_no: '3', ums: { ...slip({}).ums, arrival: { date: '2026-07-18', time: '09:00', flight: 'BUS', port: '' } } })];
        const t = tripsOf({ kind: 'arr', day: '2026-07-18', site: 'makkah', slips, saved: [], byRoad });
        expect(t.map(x => [x.sh, x.dest, x.contact, x.pax])).toEqual([['43199', 'JEDDAH AIRPORT TO MAKKAH', '+15550000000', 1]]);
        expect(choiceOf(t[0])).toMatchObject({ vehicle: 'CAR', terminal: '1', status: 'Not Confirmed' });
    });
    it('departures: from the hotel to the airport, with the pick-up time', () => {
        const t = tripsOf({ kind: 'dep', day: '2026-07-29', site: 'makkah', slips: [slip({ checkout_date: '2026-07-29', checkout_time: '17:00' })], saved: [], byRoad });
        expect(t[0]).toMatchObject({ dest: 'MAKKAH TO JEDDAH AIRPORT', pickup: '29-07-2026 17:00', time: '22:00' });
        expect(tripsOf({ kind: 'dep', day: '2026-07-29', site: 'makkah', slips: [slip({})], saved: [], byRoad })).toEqual([]);   // the stay here ends days before: Madina's to send
    });
    it('the messages as the sheet wrote them', () => {
        const [t] = tripsOf({ kind: 'arr', day: '2026-07-18', site: 'makkah', slips: [slip({ total: 12, gents: 12 })], saved: [], byRoad });
        const m = messagesOf(t, { id: 1, name: 'DRIVER A', phone: '966500000001', active: 1 }, 813, hotelsFor('makkah'));
        expect(m.driverMsg).toContain('_#REF813_\nName: *TEST TOURS (USA)*\nSH No.: *43199*');
        expect(m.driverMsg).toContain('Driver no.: *+966500000001*\nVehicle type: *BUS*\nDestination: *JEDDAH AIRPORT TO MAKKAH*');
        expect(m.guestMsg).toMatch(/^Afzal Us Salam,\nKem Cho\?/);
        expect(m.bus).toContain('NO OF PAX : 12');
    });
    it('a trip of the old sheet stays on its day', () => {
        const s: Saved = { id: 1, site: 'makkah', kind: 'arr', sh: 'H380', day: '2025-02-26', driver_id: 2, vehicle: 'CAR', terminal: '1', status: 'Driver Message sent', ref: 380, note: '', updated_at: '', updated_by: null,
            info: { name: 'X', contact: '+91', when: '26-02-2025 17:10', flight: 'OMAN AIR -WY673 @ JEDDAH', pax: 2, dest: 'JEDDAH AIRPORT TO MAKKAH' } };
        expect(tripsOf({ kind: 'arr', day: '2025-02-26', site: 'makkah', slips: [], saved: [s], byRoad })[0]).toMatchObject({ sh: 'H380', time: '17:10', pax: 2 });
    });
});
