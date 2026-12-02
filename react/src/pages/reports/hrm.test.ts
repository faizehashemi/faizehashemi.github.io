import { describe, expect, it } from 'vitest';
import { hrmAttendanceDoc, hrmLeaveDoc, hrmRosterDoc, hrmStaffDoc, hrmTasksDoc, type HrmData } from './hrm';
import { docHtml } from './reports';

const shift = { id: 1, name: 'Day shift', start: '08:00', end: '20:00', break_min: 0, grace_min: 10, days: [0, 1, 2, 3, 4, 5, 6], color: '#f59e0b' };
const D: HrmData = {
    staff: [{ id: 1, name: 'Amin Cook', dept: 'Kitchen Staff', active: true, work_start: '08:00', work_end: '20:00', has_face: true, face_n: 5 }, { id: 2, name: 'Zed Cleaner', dept: 'Housekeeping', active: true, work_start: '08:00', work_end: '20:00' }, { id: 3, name: 'Taher', dept: 'Staff A', active: true }],
    shifts: [shift], roles: [], settings: { depts: ['Staff A', 'Kitchen Staff', 'Housekeeping'] },
    punches: [{ id: 1, staff_id: 1, kind: 'in', at: '2026-11-20T08:25', day: '2026-11-20', source: 'selfie' }, { id: 2, staff_id: 1, kind: 'out', at: '2026-11-20T20:30', day: '2026-11-20', source: 'machine' }],
    leaves: [{ id: 1, staff_id: 2, type: 'sick', from_day: '2026-11-21', to_day: '2026-11-22', days: 2, status: 'approved', via: 'worker' }],
    entries: [], tasks: [{ id: 1, day: '2026-11-20', title: 'Clean lobby', staff_ids: [2], status: 'done', started_at: '2026-11-20T09:00', done_at: '2026-11-20T09:20', minutes: 30, has_photo: 1 }],
};
const b = (id: string) => ({ id: id as any, title: id, icon: '•', hue: '#333', site: 'Makkah', from: '2026-11-20', to: '2026-11-22' });

describe('HRM reports', () => {
    it('staff: departments in HRM order', () => { const h = docHtml(hrmStaffDoc(b('hrm-staff'), D)); expect(h.indexOf('Staff A')).toBeLessThan(h.indexOf('Kitchen Staff')); expect(h).toContain('Zed Cleaner'); });
    it('attendance: late, worked, absent, leave', () => {
        const d = hrmAttendanceDoc(b('hrm-attendance'), D);
        expect(d.kpis.find(k => k.label === 'Late arrivals')?.value).toBe('1');
        expect(d.kpis.find(k => k.label === 'Days worked')?.value).toBe('1');
        expect(docHtml(d)).toContain('Punching machine');
    });
    it('roster, leave and tasks build', () => {
        expect(hrmRosterDoc(b('hrm-roster'), D).empty).toBeUndefined();
        expect(hrmLeaveDoc(b('hrm-leave'), D).kpis[1].value).toBe('1');
        expect(hrmTasksDoc(b('hrm-tasks'), D).kpis[1].value).toBe('1');
    });
});
