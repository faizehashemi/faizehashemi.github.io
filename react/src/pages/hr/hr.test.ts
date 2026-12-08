import { describe, expect, it } from 'vitest';
import { dayLine, setGrace } from './hr';

const staff = { id: 72, work_start: '00:01', work_end: '08:00', off_days: '[3]', week_hours: '{}' };
const P = (kind: string, at: string, day: string) => ({ staff_id: 72, kind, at, day });

describe('HRM late / early', () => {
    setGrace(15);
    it('a check-in the night before a 00:01 shift is early, not a day late', () => {
        const l = dayLine(staff, '2026-12-08', [P('in', '2026-12-07T23:57', '2026-12-08'), P('out', '2026-12-08T08:19', '2026-12-08')], new Map(), null, [], '2026-12-08T12:00');
        expect([l.late, l.early, l.status]).toEqual([0, 0, 'present']);
    });
    it('late only after the 15 minutes; early by the minute', () => {
        const ok = dayLine(staff, '2026-12-07', [P('in', '2026-12-07T00:16', '2026-12-07'), P('out', '2026-12-07T07:50', '2026-12-07')], new Map(), null, [], '2026-12-07T12:00');
        expect([ok.late, ok.early, ok.status]).toEqual([0, 10, 'present']);
        const late = dayLine(staff, '2026-12-05', [P('in', '2026-12-05T00:19', '2026-12-05')], new Map(), null, [], '2026-12-06T12:00');
        expect([late.late, late.status]).toEqual([18, 'late']);
    });
});
