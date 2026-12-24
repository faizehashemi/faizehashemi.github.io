import { describe, expect, it } from 'vitest';
import { BUS_FIELDS, DEFAULT_FORMATS, FIELDS, choiceOf, hotelsFor, messagesOf, reportOf, summaryOf, tripsOf, unknownFields, vehicleFor, type Saved } from './vehicles';

const byRoad = (l: any) => /^(CAR|BUS|TRAIN)\b/i.test(String(l?.flight || ''));
const slip = (o: any) => ({ id: 1, sh_no: '43199', tour_name: 'TEST TOURS', gents: 1, ladies: 0, children: 0, infants: 0, total: 1, checkin_date: '2026-07-18', checkin_time: '05:00', checkout_date: '2026-07-25', checkout_time: '10:00',
    ums: { operator: 'TEST TOURS (USA)', phone: '15550000000', country: 'USA', arrival: { date: '2026-07-18', time: '01:40', flight: 'QATAR AIRWAYS-QR1182', port: 'JEDDAH' }, departure: { date: '2026-07-29', time: '22:00', flight: 'QATAR AIRWAYS-QR1193', port: 'JEDDAH' } }, ...o });
const sv = (o: Partial<Saved>): Saved => ({ id: 1, site: 'makkah', kind: 'arr', sh: '43199', day: '2026-07-18', driver_id: null, vehicle: '', terminal: '', note: '', deleted: 0, time: '', payment: '', info: null, updated_at: '', updated_by: null, ...o });
const LINE = '-'.repeat(60);

describe('vehicles', () => {
    it('the sheet’s vehicle rule', () => expect([1, 2, 3, 6, 7, 9, 10, 40].map(vehicleFor)).toEqual(['CAR', 'CAR', 'H1', 'H1', 'HIACE', 'HIACE', 'BUS', 'BUS']));
    it('arrivals: every group landing that day whose stay here starts then; not by road', () => {
        const slips = [slip({}), slip({ id: 2, sh_no: '2', checkin_date: '2026-07-25' }), slip({ id: 3, sh_no: '3', ums: { ...slip({}).ums, arrival: { date: '2026-07-18', time: '09:00', flight: 'BUS', port: '' } } })];
        const t = tripsOf({ kind: 'arr', day: '2026-07-18', site: 'makkah', slips, saved: [], byRoad });
        expect(t.map(x => [x.sh, x.dest, x.contact, x.pax, x.time])).toEqual([['43199', 'JEDDAH AIRPORT TO MAKKAH', '+15550000000', 1, '01:40']]);
        expect(choiceOf(t[0])).toMatchObject({ vehicle: 'CAR', terminal: '1', deleted: false });
    });
    it('a changed time is used in the trip and its messages', () => {
        const [t] = tripsOf({ kind: 'arr', day: '2026-07-18', site: 'makkah', slips: [slip({})], saved: [sv({ time: '03:30' })], byRoad });
        expect(t.time).toBe('03:30'); expect(t.baseTime).toBe('01:40');
        expect(messagesOf(t, undefined, hotelsFor('makkah')).driverMsg).toContain('Arrival date & time: *18-07-2026 03:30*');
    });
    it('departures: the desks’ format only, pick-up at the checkout', () => {
        const [t] = tripsOf({ kind: 'dep', day: '2026-07-29', site: 'makkah', slips: [slip({ checkout_date: '2026-07-29', checkout_time: '17:00', total: 2, gents: 2 })], saved: [], byRoad });
        const m = messagesOf(t, { id: 1, name: 'DRIVER A', phone: '966500000001', active: 1 }, hotelsFor('makkah'));
        expect(m.driverMsg).toBe(`Name: TEST TOURS (USA)\nSH No.: 43199\n${LINE}\n\nTerminal: 1\nPax: 2\nPick-up date and time: 29-07-2026 17:00\n${LINE}\nVehicle type: CAR\nDestination: MAKKAH TO JEDDAH AIRPORT\n${LINE}`);
        expect([m.guestMsg, m.bulk, m.bus]).toEqual(['', '', '']);
        expect(tripsOf({ kind: 'dep', day: '2026-07-29', site: 'makkah', slips: [slip({})], saved: [], byRoad })).toEqual([]);   // the stay here ends days before
        // a flight after midnight is picked up the evening before, and listed on that day
        const late = slip({ checkout_date: '2026-07-28', checkout_time: '21:45', ums: { ...slip({}).ums, departure: { date: '2026-07-29', time: '02:30', flight: 'X-1', port: 'JEDDAH' } } });
        expect(tripsOf({ kind: 'dep', day: '2026-07-28', site: 'makkah', slips: [late], saved: [], byRoad })[0]).toMatchObject({ time: '21:45', flightTime: '02:30' });
        expect(tripsOf({ kind: 'dep', day: '2026-07-29', site: 'makkah', slips: [late], saved: [], byRoad })).toEqual([]);
    });
    it('arrival messages without a REF number', () => {
        const [t] = tripsOf({ kind: 'arr', day: '2026-07-18', site: 'makkah', slips: [slip({ total: 12, gents: 12 })], saved: [], byRoad });
        const m = messagesOf(t, { id: 1, name: 'DRIVER A', phone: '966500000001', active: 1 }, hotelsFor('makkah'));
        expect(m.driverMsg).toMatch(/^Name: \*TEST TOURS \(USA\)\*\nSH No\.: \*43199\*/);
        expect(m.driverMsg).not.toContain('REF');
        expect(m.driverMsg).toContain('Driver no.: *+966500000001*\nVehicle type: *BUS*\nDestination: *JEDDAH AIRPORT TO MAKKAH*');
        expect(m.guestMsg).toMatch(/^Afzal Us Salam,\nKem Cho\?/);
        expect(m.bus).toContain('NO OF PAX : 12');
    });
    it('deleted trips stay listed but are not counted, nor in the hisaab', () => {
        const slips = [slip({}), slip({ id: 2, sh_no: '2', total: 4, gents: 4 })];
        const saved = [sv({ sh: '2', deleted: 1, driver_id: 1 }), sv({ driver_id: 1, info: { name: 'X', contact: '', when: '18-07-2026 01:40', flight: '', pax: 1, dest: '' } })];
        const arr = tripsOf({ kind: 'arr', day: '2026-07-18', site: 'makkah', slips, saved, byRoad });
        expect(arr.length).toBe(2);
        const s = summaryOf(arr, [], () => 'DRIVER A');
        expect(s.arr).toMatchObject({ groups: 1, pax: 1, deleted: 1, noDriver: 0, drivers: [['DRIVER A', 1]] });
        const r = reportOf([...saved, sv({ sh: '9', kind: 'dep', day: '2026-07-20' })], [{ id: 1, name: 'DRIVER A', phone: '', active: 1 }]);
        expect(r.rows.map(x => [x.driver, x.trips.length])).toEqual([['DRIVER A', 1]]);
        expect(r.noDriver).toBe(1);
    });
    it('a trip of the old sheet stays on its day', () => {
        const s = sv({ sh: 'H380', day: '2025-02-26', driver_id: 2, vehicle: 'CAR', info: { name: 'X', contact: '+91', when: '26-02-2025 17:10', flight: 'OMAN AIR -WY673 @ JEDDAH', pax: 2, dest: 'JEDDAH AIRPORT TO MAKKAH' } });
        expect(tripsOf({ kind: 'arr', day: '2025-02-26', site: 'makkah', slips: [], saved: [s], byRoad })[0]).toMatchObject({ sh: 'H380', time: '17:10', pax: 2 });
    });
    it('a site’s own format; the defaults use only known fields', () => {
        const [t] = tripsOf({ kind: 'arr', day: '2026-07-18', site: 'makkah', slips: [slip({})], saved: [], byRoad });
        expect(messagesOf(t, undefined, hotelsFor('makkah'), { driver: 'SH {sh}, {Pax} pax\n{when}' }).driverMsg).toBe('SH 43199, 1 pax\n18-07-2026 01:40');
        for (const f of Object.values(DEFAULT_FORMATS)) expect(unknownFields(f)).toEqual([]);
        expect(unknownFields('{nmae} {name} {payment}')).toEqual(['{nmae}', '{payment}']);
    });
    it('voucher or cash is in the report and never in a message', () => {
        const info = { name: 'X', contact: '', when: '', flight: '', pax: 1, dest: '' }, saved = [sv({ driver_id: 1, payment: 'Voucher', vehicle: 'BUS', info }), sv({ sh: '2', driver_id: 1, payment: 'Cash', info }), sv({ sh: '3', driver_id: 1, info })];
        expect(reportOf(saved, []).rows[0]).toMatchObject({ voucher: 1, cash: 1, notChosen: 1 });
        const [t] = tripsOf({ kind: 'arr', day: '2026-07-18', site: 'makkah', slips: [slip({})], saved, byRoad });
        const every = [...FIELDS, ...BUS_FIELDS].map(([k]) => `{${k}}`).join(' ');
        expect(JSON.stringify(messagesOf(t, undefined, hotelsFor('makkah'), { driver: every, guest: every, bus: every }))).not.toMatch(/voucher|cash/i);
    });
});
