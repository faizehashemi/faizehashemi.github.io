import { describe, expect, it } from 'vitest';
import { summary } from './sheets';

const L: any = { sheetDate: () => '29-11-2026', time12: () => '08:00 AM', vehicleWord: () => 'BUS',
    tripRows: (buses: any[]) => buses.flatMap(b => b.rows.map((r: any) => ({ r, b, rider: false }))), ziyaratSummary: () => ({ html: '', rest: [] }) };
const groups = [{ dest: { id: 'madina', label: 'MADINA' }, buses: [{ bus: 7, at: '2026-11-29T08:00', pax: 12, building: 'MOHAMMEDI', transporter: 'SAPTCO', vehicle: 'bus',
    rows: [{ operator: 'OP ONE', leader: 'LEADER', ref: 'S44001', pax: 12, building: 'MOHAMMEDI', transporter: 'SAPTCO' }] }] }];

describe('bus summary: Umrah normal', () => {
    it('drops bus no, building, transporter and vehicle', () => {
        const h = summary(L, '2026-11-29', groups, false, true);
        for (const c of ['BUS NO', 'BUILDING', 'TRANSPORTER', 'VEHICLE', 'MOHAMMEDI', 'SAPTCO']) expect(h).not.toContain(c);
        for (const c of ['GROUP', 'GROUP LEADER', 'SH REF', 'PAX', 'TIME', 'OP ONE', 'S44001', '08:00 AM']) expect(h).toContain(c);
    });
    it('the normal summary keeps them', () => expect(summary(L, '2026-11-29', groups)).toContain('TRANSPORTER'));
});
