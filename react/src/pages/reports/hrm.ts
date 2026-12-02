// HRM reports (main menu → Reports): staff & departments, attendance, roster & shifts, leave, tasks — department by department, in the
// department order of HRM → Settings. The day maths are HRM's own (pages/hr/hr.ts dayLine), so the report and the HRM page agree.
import { dayLine, hm, saudiNow, type Row, type Shift } from '../hr/hr';
import { bars, columns, daysOf, esc, fmtDay, n0, n1, sum, table, type Doc } from './reports';

export type HrmData = { staff: Row[]; shifts: Shift[]; roles: Row[]; settings: Row; punches: Row[]; leaves: Row[]; entries: Row[]; tasks: Row[]; rooms?: Row[] };
type Base = { id: Doc['id']; title: string; icon: string; hue: string; site: string; from: string; to: string };

const deptOf = (s?: Row) => String(s?.dept || '').trim() || 'No department';
/** departments in HRM's order, then the others A–Z */
function deptGroups<T>(D: HrmData, items: T[], who: (x: T) => Row | undefined) {
    const order: string[] = Array.isArray(D.settings?.depts) ? D.settings.depts : [];
    const rank = (d: string) => { const i = order.findIndex(o => o.toLowerCase() === d.toLowerCase()); return i >= 0 ? i : d === 'No department' ? 999 : 500; };
    const m = new Map<string, T[]>();
    for (const x of items) { const d = deptOf(who(x)); if (!m.has(d)) m.set(d, []); m.get(d)!.push(x); }
    return [...m].sort((a, b) => rank(a[0]) - rank(b[0]) || a[0].localeCompare(b[0])).map(([dept, list]) => ({ dept, items: list }));
}
const deptRow = (d: string, cols: number, extra = '') => [`<b style="color:#7c5a1c">${esc(d)}</b>${extra ? ` <small style="color:#78716c">${esc(extra)}</small>` : ''}`, ...Array(cols - 1).fill('')];
const active = (D: HrmData) => D.staff.filter(s => s.active);

/* ---------------- staff & departments ---------------- */
export function hrmStaffDoc(b: Base, D: HrmData): Doc {
    const list = active(D);
    if (!list.length) return { ...b, kpis: [], sections: [], empty: 'No staff in HRM yet.' };
    const G = deptGroups(D, list, s => s);
    const shift = (s: Row) => D.shifts.find(x => x.id === s.shift_id), role = (s: Row) => D.roles.find(r => r.id === s.role_id);
    const nat = new Map<string, number>(); for (const s of list) { const k = s.nationality || '—'; nat.set(k, (nat.get(k) || 0) + 1); }
    return {
        ...b,
        kpis: [{ label: 'Staff', value: n0(list.length), sub: `${G.length} departments` }, { label: 'Face enrolled', value: n0(list.filter(s => s.has_face).length), sub: `${n1((100 * list.filter(s => s.has_face).length) / list.length)}%` },
            { label: 'On the punching machine', value: n0(list.filter(s => s.device_pin).length) }, { label: 'With a shift', value: n0(list.filter(s => s.shift_id).length) }],
        sections: [
            { title: 'People per department', html: bars(G.map(g => ({ label: g.dept, value: g.items.length })), b.hue) },
            { title: 'Departments', html: table(['Department', 'People', 'Face', 'Machine', 'Shift', 'Role'], G.map(g => [esc(g.dept), g.items.length, g.items.filter(s => s.has_face).length, g.items.filter(s => s.device_pin).length, g.items.filter(s => s.shift_id).length, g.items.filter(s => s.role_id).length]),
                ['All', list.length, list.filter(s => s.has_face).length, list.filter(s => s.device_pin).length, list.filter(s => s.shift_id).length, list.filter(s => s.role_id).length]) },
            { title: 'Nationalities', html: bars([...nat].sort((a, z) => z[1] - a[1]).map(([k, v]) => ({ label: k, value: v })), b.hue) },
            { title: 'Every person, department by department', html: table(['Name', 'Emp no.', 'Nationality', 'Shift', 'Role', 'Face', 'Machine no.'],
                G.flatMap(g => [deptRow(g.dept, 7, `${g.items.length} people`), ...g.items.map(s => [esc(s.name), esc(s.emp_no || ''), esc(s.nationality || ''), esc(shift(s) ? `${shift(s)!.name} ${shift(s)!.start}–${shift(s)!.end}` : '—'), esc(role(s)?.title || '—'), s.has_face ? `✓ ${s.face_n || 1}` : '—', esc(s.device_pin || '')])]), undefined, 99) },
        ],
    };
}

/* ---------------- attendance ---------------- */
export function hrmAttendanceDoc(b: Base, D: HrmData): Doc {
    const list = active(D), now = saudiNow(), days = daysOf(b.from, b.to).filter(d => d <= now.slice(0, 10));
    const roster = new Map<string, number | null>(D.entries.map(e => [`${e.day}|${e.staff_id}`, e.shift_id]));
    const lines = days.flatMap(d => list.map(s => dayLine(s, d, D.punches, roster, D.shifts, D.leaves, now)));
    if (!lines.some(l => l.ins.length || l.status === 'absent')) return { ...b, kpis: [], sections: [], empty: 'No attendance in these dates.' };
    const came = (ls: typeof lines) => ls.filter(l => l.ins.length).length;
    const st = (ls: typeof lines, s: string) => ls.filter(l => l.status === s).length;
    const per = (ls: typeof lines) => ({ came: came(ls), absent: st(ls, 'absent'), late: ls.filter(l => l.late).length, lateMin: sum(ls.map(l => l.late)), worked: sum(ls.map(l => l.worked)), ot: sum(ls.map(l => l.ot)), leave: st(ls, 'leave') });
    const all = per(lines), G = deptGroups(D, lines, l => l.staff);
    const planned = lines.filter(l => l.shift).length;
    const src = new Map<string, number>(); for (const p of D.punches) if ((p.kind === 'in' || p.kind === 'out') && p.day >= b.from && p.day <= b.to) { const k = p.source === 'machine' ? 'Punching machine' : p.source === 'manual' ? 'Entered by a manager' : 'Face check-in (phone)'; src.set(k, (src.get(k) || 0) + 1); }
    const refused = D.punches.filter(p => p.kind === 'refused' && p.day >= b.from && p.day <= b.to);
    const people = new Map<number, typeof lines>(); for (const l of lines) { if (!people.has(l.staff.id)) people.set(l.staff.id, []); people.get(l.staff.id)!.push(l); }
    return {
        ...b,
        kpis: [{ label: 'Days worked', value: n0(all.came), sub: planned ? `${n1((100 * all.came) / planned)}% of shift days` : undefined }, { label: 'Absent days', value: n0(all.absent) },
            { label: 'Late arrivals', value: n0(all.late), sub: `${n0(all.lateMin)} min in all` }, { label: 'Overtime', value: hm(all.ot), sub: `worked ${hm(all.worked)}` }],
        sections: [
            { title: 'Came and absent, per day', html: columns(days, days.map(d => came(lines.filter(l => l.day === d))), b.hue, days.map(d => st(lines.filter(l => l.day === d), 'absent')), ['Came', 'Absent']) },
            { title: 'Departments', html: table(['Department', 'People', 'Days worked', 'Absent', 'Late (times · min)', 'Worked', 'Overtime', 'Leave days'],
                G.map(g => { const x = per(g.items); return [esc(g.dept), new Set(g.items.map(l => l.staff.id)).size, x.came, x.absent, `${x.late} · ${x.lateMin}`, hm(x.worked), hm(x.ot), x.leave]; }),
                ['All', list.length, all.came, all.absent, `${all.late} · ${all.lateMin}`, hm(all.worked), hm(all.ot), all.leave]) },
            { title: 'How they checked in', html: bars([...src].map(([k, v]) => ({ label: k, value: v })), b.hue) + (refused.length ? `<p class="note">${refused.length} check-ins refused (face, location) — kept with the selfie in HRM.</p>` : '') },
            { title: 'Every person, department by department', html: table(['Name', 'Days', 'Absent', 'Late', 'Worked', 'Overtime', 'Leave'],
                deptGroups(D, [...people.values()], ls => ls[0].staff).flatMap(g => [deptRow(g.dept, 7), ...g.items.map(ls => { const x = per(ls); return [esc(ls[0].staff.name), x.came, x.absent, x.late ? `${x.late} · ${x.lateMin} min` : '', hm(x.worked), x.ot ? hm(x.ot) : '', x.leave || '']; })]), undefined, 1) },
            { title: 'Absences', note: 'Shift days with no check-in and no approved leave.', html: (() => { const a = lines.filter(l => l.status === 'absent'); return a.length ? table(['Day', 'Department', 'Name', 'Shift'], a.map(l => [fmtDay(l.day), esc(deptOf(l.staff)), esc(l.staff.name), esc(l.shift ? `${l.shift.name} ${l.shift.start}` : '')]), undefined, 99) : '<p>None.</p>'; })() },
        ],
    };
}

/* ---------------- roster & shifts ---------------- */
export function hrmRosterDoc(b: Base, D: HrmData): Doc {
    const list = active(D), days = daysOf(b.from, b.to);
    if (!list.length || !D.shifts.length) return { ...b, kpis: [], sections: [], empty: 'No staff or shifts in HRM yet.' };
    const roster = new Map<string, number | null>(D.entries.map(e => [`${e.day}|${e.staff_id}`, e.shift_id]));
    const lines = days.flatMap(d => list.map(s => dayLine(s, d, [], roster, D.shifts, D.leaves, `${b.from}T00:00`)));
    const on = (ls: typeof lines, sh?: Shift) => ls.filter(l => l.shift && (!sh || l.shift.id === sh.id) && l.status !== 'leave').length;
    const G = deptGroups(D, list, s => s);
    return {
        ...b,
        kpis: [{ label: 'Shifts', value: n0(D.shifts.length) }, { label: 'Shift days planned', value: n0(on(lines)) }, { label: 'Days off', value: n0(lines.filter(l => !l.shift).length) }, { label: 'Leave days', value: n0(lines.filter(l => l.status === 'leave').length) }],
        sections: [
            { title: 'The shifts', html: table(['Shift', 'Hours', 'Break', 'Grace', 'Weekdays', 'People'], D.shifts.map(s => [`<span style="display:inline-block;width:3mm;height:3mm;border-radius:1mm;background:${esc(s.color)}"></span> ${esc(s.name)}`, `${s.start}–${s.end}`, `${s.break_min} min`, `${s.grace_min} min`, s.days.map(d => 'SMTWTFS'[d]).join(' '), list.filter(x => x.shift_id === s.id).length]), undefined, 5) },
            { title: 'People on shift, per day', html: columns(days, days.map(d => on(lines.filter(l => l.day === d))), b.hue, undefined, ['On shift']) },
            { title: 'Departments × shifts', note: 'Shift days planned in these dates (the usual shift, or the roster where changed; leave not counted).', html: table(['Department', ...D.shifts.map(s => s.name), 'Days off'],
                G.map(g => { const ls = lines.filter(l => g.items.some(s => s.id === l.staff.id)); return [esc(g.dept), ...D.shifts.map(s => on(ls, s)), ls.filter(l => !l.shift).length]; }),
                ['All', ...D.shifts.map(s => on(lines, s)), lines.filter(l => !l.shift).length]) },
            ...(days.length <= 14 ? [{ title: 'Day by day, department by department', html: table(['Name', ...days.map(d => fmtDay(d).replace(',', ''))],
                G.flatMap(g => [deptRow(g.dept, days.length + 1), ...g.items.map(s => [esc(s.name), ...days.map(d => { const l = lines.find(x => x.staff.id === s.id && x.day === d)!; return l.status === 'leave' ? '🤒' : l.shift ? esc(l.shift.start) : '<span style="color:#a8a29e">off</span>'; })])]), undefined, 99) }] : []),
        ],
    };
}

/* ---------------- leave ---------------- */
export function hrmLeaveDoc(b: Base, D: HrmData): Doc {
    const name = (id: number) => D.staff.find(s => s.id === id);
    const list = D.leaves.filter(l => l.from_day <= b.to && l.to_day >= b.from).sort((a, z) => a.from_day.localeCompare(z.from_day));
    if (!list.length) return { ...b, kpis: [], sections: [], empty: 'No leave in these dates.' };
    const n = (s: string) => list.filter(l => l.status === s).length;
    const types = new Map<string, number>(); for (const l of list.filter(x => x.status === 'approved')) types.set(l.type, (types.get(l.type) || 0) + l.days);
    const days = daysOf(b.from, b.to), away = days.map(d => list.filter(l => l.status === 'approved' && l.from_day <= d && l.to_day >= d).length);
    return {
        ...b,
        kpis: [{ label: 'Requests', value: n0(list.length) }, { label: 'Approved', value: n0(n('approved')), sub: `${n0(sum(list.filter(l => l.status === 'approved').map(l => l.days)))} days` }, { label: 'Waiting', value: n0(n('pending')) }, { label: 'Refused', value: n0(n('rejected')) }],
        sections: [
            { title: 'People away, per day', html: columns(days, away, b.hue, undefined, ['On leave']) },
            { title: 'Approved days by type', html: bars([...types].map(([k, v]) => ({ label: k, value: v })), b.hue) },
            { title: 'Every request, department by department', html: table(['Name', 'Type', 'Dates', 'Days', 'Status', 'From', 'Reason'],
                deptGroups(D, list, l => name(l.staff_id)).flatMap(g => [deptRow(g.dept, 7), ...g.items.map(l => [esc(name(l.staff_id)?.name || '—'), esc(l.type), `${fmtDay(l.from_day)}${l.to_day !== l.from_day ? ' – ' + fmtDay(l.to_day) : ''}`, l.days, esc(l.status), l.via === 'worker' ? '📱 staff' : 'desk', esc(l.reason || '')])]), undefined, 3) },
        ],
    };
}

/* ---------------- tasks ---------------- */
export function hrmTasksDoc(b: Base, D: HrmData): Doc {
    const list = D.tasks.filter(t => t.day >= b.from && t.day <= b.to);
    if (!list.length) return { ...b, kpis: [], sections: [], empty: 'No tasks in these dates.' };
    const done = (t: Row) => t.status === 'done' || t.status === 'verified';
    const took = (t: Row) => (t.started_at && t.done_at ? Math.max(0, Math.round((Date.parse(t.done_at + ':00Z') - Date.parse(t.started_at + ':00Z')) / 60000)) : null);
    const onTime = list.filter(t => done(t) && t.minutes && took(t) != null && took(t)! <= t.minutes).length, timed = list.filter(t => done(t) && t.minutes && took(t) != null).length;
    const person = (id: number) => D.staff.find(s => s.id === id);
    const pairs = list.flatMap(t => (t.staff_ids || []).map((id: number) => ({ t, s: person(id) })).filter((x: Row) => x.s));
    const days = daysOf(b.from, b.to);
    const per = new Map<number, { s: Row; n: number; done: number; photo: number }>();
    for (const { t, s } of pairs) { const p = per.get(s!.id) || { s: s!, n: 0, done: 0, photo: 0 }; p.n++; if (done(t)) p.done++; if (t.has_photo) p.photo++; per.set(s!.id, p); }
    return {
        ...b,
        kpis: [{ label: 'Tasks', value: n0(list.length) }, { label: 'Done', value: n0(list.filter(done).length), sub: `${n1((100 * list.filter(done).length) / list.length)}%` },
            { label: 'Checked by a manager', value: n0(list.filter(t => t.status === 'verified').length) }, { label: 'In the planned time', value: timed ? `${n1((100 * onTime) / timed)}%` : '—', sub: timed ? `${onTime} of ${timed} timed` : undefined }],
        sections: [
            { title: 'Tasks per day', html: columns(days, days.map(d => list.filter(t => t.day === d && done(t)).length), b.hue, days.map(d => list.filter(t => t.day === d && !done(t)).length), ['Done', 'Not done']) },
            { title: 'Departments', note: 'A task given to several people counts for each of them.', html: table(['Department', 'Tasks', 'Done', 'With photo'],
                deptGroups(D, pairs, x => x.s).map(g => [esc(g.dept), g.items.length, g.items.filter(x => done(x.t)).length, g.items.filter(x => x.t.has_photo).length])) },
            { title: 'Every person, department by department', html: table(['Name', 'Tasks', 'Done', 'With photo'],
                deptGroups(D, [...per.values()], p => p.s).flatMap(g => [deptRow(g.dept, 4), ...g.items.map(p => [esc(p.s.name), p.n, p.done, p.photo])])) },
            { title: 'Not done', html: (() => { const x = list.filter(t => !done(t)); return x.length ? table(['Day', 'Task', 'Who', 'Status'], x.map(t => [fmtDay(t.day), esc(t.title), esc((t.staff_ids || []).map((id: number) => person(id)?.name || '?').join(', ')), esc(t.status)]), undefined, 99) : '<p>Everything was done.</p>'; })() },
        ],
    };
}

/* ---------------- housekeeping: room cleaning ---------------- */
const FACE = ['', '😡', '🙁', '😐', '🙂', '😍'];
export function hrmRoomsDoc(b: Base, D: HrmData): Doc {
    const list = (D.rooms || []).filter(l => l.day >= b.from && l.day <= b.to);
    if (!list.length) return { ...b, kpis: [], sections: [], empty: 'No rooms logged in these dates.' };
    const person = (id: number) => D.staff.find(s => s.id === id);
    const rated = list.filter(l => l.rating), avgR = rated.length ? sum(rated.map(l => l.rating)) / rated.length : 0;
    const days = daysOf(b.from, b.to);
    const per = new Map<number, Row[]>(); for (const l of list) { if (!per.has(l.staff_id)) per.set(l.staff_id, []); per.get(l.staff_id)!.push(l); }
    const bld = new Map<string, number>(); for (const l of list) bld.set(l.building || '—', (bld.get(l.building || '—') || 0) + 1);
    return {
        ...b,
        kpis: [{ label: 'Rooms cleaned', value: n0(list.length) }, { label: 'Guest rating', value: rated.length ? `${n1(avgR)} / 5` : '—', sub: `${rated.length} rated` },
            { label: 'Signed by the guest', value: n0(list.filter(l => l.has_sign).length), sub: `${n1((100 * list.filter(l => l.has_sign).length) / list.length)}%` }, { label: 'Unhappy guests', value: n0(list.filter(l => l.rating && l.rating <= 2).length) }],
        sections: [
            { title: 'Rooms per day', html: columns(days, days.map(d => list.filter(l => l.day === d).length), b.hue, undefined, ['Rooms']) },
            { title: 'Per building', html: bars([...bld].map(([k, v]) => ({ label: k, value: v })), b.hue) },
            { title: 'Every person, department by department', html: table(['Name', 'Rooms', 'Rated', 'Average', 'Signed'], deptGroups(D, [...per.values()], ls => person(ls[0].staff_id)).flatMap(g => [deptRow(g.dept, 5),
                ...g.items.map(ls => { const r = ls.filter(l => l.rating); return [esc(person(ls[0].staff_id)?.name || '?'), ls.length, r.length, r.length ? `${n1(sum(r.map(l => l.rating)) / r.length)} ${FACE[Math.round(sum(r.map(l => l.rating)) / r.length)]}` : '', ls.filter(l => l.has_sign).length]; })]), undefined, 1) },
            { title: 'Guest feedback', html: (() => { const x = list.filter(l => l.rating || l.feedback); return x.length ? table(['When', 'Room', 'By', 'Guest', 'Rating', 'Comment'], x.map(l => [esc(l.at.replace('T', ' ')), esc(`${l.room} ${l.building || ''}`), esc(person(l.staff_id)?.name || '?'), esc(l.guest_name || ''), l.rating ? FACE[l.rating] : '', esc(l.feedback || '')]), undefined, 99) : '<p>No feedback given.</p>'; })() },
        ],
    };
}
