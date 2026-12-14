// HRM reports (main menu → Reports): staff & departments, attendance, roster & shifts, leave, tasks — department by department, in the
// department order of HRM → Settings. The day maths are HRM's own (pages/hr/hr.ts dayLine), so the report and the HRM page agree.
import { dayLine, FLAG, hm, hoursText, offDays, rosterOf, saudiNow, setGrace, STATUS, usualHours, type Row, type Shift } from '../hr/hr';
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
    const role = (s: Row) => D.roles.find(r => r.id === s.role_id);
    const nat = new Map<string, number>(); for (const s of list) { const k = s.nationality || '—'; nat.set(k, (nat.get(k) || 0) + 1); }
    return {
        ...b,
        kpis: [{ label: 'Staff', value: n0(list.length), sub: `${G.length} departments` }, { label: 'Face enrolled', value: n0(list.filter(s => s.has_face).length), sub: `${n1((100 * list.filter(s => s.has_face).length) / list.length)}%` },
            { label: 'On the punching machine', value: n0(list.filter(s => s.device_pin).length) }, { label: 'With working hours', value: n0(list.filter(s => usualHours(s)).length) }],
        sections: [
            { title: 'People per department', html: bars(G.map(g => ({ label: g.dept, value: g.items.length })), b.hue) },
            { title: 'Departments', html: table(['Department', 'People', 'Face', 'Machine', 'Hours set', 'Role'], G.map(g => [esc(g.dept), g.items.length, g.items.filter(s => s.has_face).length, g.items.filter(s => s.device_pin).length, g.items.filter(s => usualHours(s)).length, g.items.filter(s => s.role_id).length]),
                ['All', list.length, list.filter(s => s.has_face).length, list.filter(s => s.device_pin).length, list.filter(s => usualHours(s)).length, list.filter(s => s.role_id).length]) },
            { title: 'Nationalities', html: bars([...nat].sort((a, z) => z[1] - a[1]).map(([k, v]) => ({ label: k, value: v })), b.hue) },
            { title: 'Every person, department by department', html: table(['Name', 'Sub-department', 'Emp no.', 'Nationality', 'Hours', 'Role', 'Face', 'Machine no.'],
                G.flatMap(g => [deptRow(g.dept, 8, `${g.items.length} people`), ...g.items.map(s => [esc(s.name), esc(s.sub_dept && s.sub_dept !== s.dept ? s.sub_dept : ''), esc(s.emp_no || ''), esc(s.nationality || ''), esc(hoursText(usualHours(s)) || '—'), esc(role(s)?.title || '—'), s.has_face ? `✓ ${s.face_n || 1}` : '—', esc(s.device_pin || '')])]), undefined, 99) },
        ],
    };
}

/* ---------------- attendance ---------------- */
/** dept: the department picked on the card — the report then also lists every day of every person in it (like HRM → Attendance) */
export function hrmAttendanceDoc(b: Base, D: HrmData, dept = ''): Doc {
    setGrace(D.settings?.graceMin);
    const list = active(D), now = saudiNow(), days = daysOf(b.from, b.to).filter(d => d <= now.slice(0, 10));
    const roster = rosterOf(D.entries);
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
            { title: 'Departments', html: table(['Department', 'People', 'Days worked', 'Absent', 'Late (times)', 'Late (min)', 'Worked', 'Overtime', 'Leave days'],
                G.map(g => { const x = per(g.items); return [esc(g.dept), new Set(g.items.map(l => l.staff.id)).size, x.came, x.absent, x.late, x.lateMin, hm(x.worked), hm(x.ot), x.leave]; }),
                ['All', list.length, all.came, all.absent, all.late, all.lateMin, hm(all.worked), hm(all.ot), all.leave]) },
            { title: 'How they checked in', html: bars([...src].map(([k, v]) => ({ label: k, value: v })), b.hue) + (refused.length ? `<p class="note">${refused.length} check-ins refused (face, location) — kept with the selfie in HRM.</p>` : '') },
            { title: 'Every person, department by department', html: table(['Name', 'Days', 'Absent', 'Late (times)', 'Late (min)', 'Worked', 'Overtime', 'Leave'],
                deptGroups(D, [...people.values()], ls => ls[0].staff).flatMap(g => [deptRow(g.dept, 8), ...g.items.map(ls => { const x = per(ls); return [esc(ls[0].staff.name), x.came, x.absent, x.late || '', x.late ? x.lateMin : '', hm(x.worked), x.ot ? hm(x.ot) : '', x.leave || '']; })]), undefined, 1) },
            { title: 'Absences', note: 'Shift days with no check-in and no approved leave.', html: (() => { const a = lines.filter(l => l.status === 'absent'); return a.length ? table(['Day', 'Department', 'Name', 'Shift'], a.map(l => [fmtDay(l.day), esc(deptOf(l.staff)), esc(l.staff.name), esc(l.shift ? `${l.shift.name} ${l.shift.start}` : '')]), undefined, 99) : '<p>None.</p>'; })() },
            // a department picked: then a page for each person in it — their own numbers first, then every day (newest first); a long list runs on to the next page
            ...(dept ? [...people.values()].sort((x, y) => String(x[0].staff.name).localeCompare(String(y[0].staff.name))).map(ls => {
                const s = ls[0].staff, x = per(ls), shiftDays = ls.filter(l => l.shift).length, early = ls.filter(l => l.early);
                const card = (label: string, value: string | number) => `<div><b>${esc(typeof value === 'number' ? n0(value) : value)}</b><span>${esc(label)}</span></div>`;
                const who = [deptOf(s), s.sub_dept && s.sub_dept !== s.dept ? s.sub_dept : '', s.emp_no ? `Emp no. ${s.emp_no}` : '', hoursText(usualHours(s)) ? `Hours ${hoursText(usualHours(s))}` : ''].filter(Boolean).map(t => esc(String(t))).join(', ');
                return { title: String(s.name), newPage: true, html: `<p class="who">${who}</p><div class="pk">${card('Days worked', x.came)}${card('Shift days', shiftDays)}${card('Absent', x.absent)}${card('Leave days', x.leave)}${card('Late (times)', x.late)}${card('Late (min)', x.lateMin)}${card('Left early (times)', early.length)}${card('Left early (min)', sum(early.map(l => l.early)))}${card('Worked', hm(x.worked))}${card('Overtime', hm(x.ot))}</div>`
                    + `<p class="note">Day by day, newest first. Late and early are in minutes.</p>` + table(['Day', 'Shift', 'In', 'Out', 'Worked', 'Late (min)', 'Early (min)', 'Overtime', 'Status', 'Checks'],
                        [...ls].sort((a, z) => z.day.localeCompare(a.day)).map(l => [esc(fmtDay(l.day)), esc(l.shift ? `${l.shift.start}–${l.shift.end}` : '—'), esc(l.first || '—'), esc(l.last || '—'), hm(l.worked), l.late || '', l.early || '', l.ot ? hm(l.ot) : '',
                            esc(STATUS[l.status][0]), [...l.flags.map(f => FLAG[f] || f), l.refused ? `❌ ${l.refused} refused` : ''].filter(Boolean).map(t => `<span style="display:block;color:#b91c1c;font-size:7pt">${esc(t)}</span>`).join('')]), undefined, 4) };
            }) : []),
        ],
    };
}

/* ---------------- roster: working hours ---------------- */
export function hrmRosterDoc(b: Base, D: HrmData): Doc {
    const list = active(D), days = daysOf(b.from, b.to);
    if (!list.length) return { ...b, kpis: [], sections: [], empty: 'No staff in HRM yet.' };
    const roster = rosterOf(D.entries);
    const lines = days.flatMap(d => list.map(s => dayLine(s, d, [], roster, null, D.leaves, `${b.from}T00:00`)));
    const work = (ls: typeof lines) => ls.filter(l => l.shift && l.status !== 'leave').length;
    const G = deptGroups(D, list, s => s);
    const changed = D.entries.filter(e => e.day >= b.from && e.day <= b.to).length;
    const hours = new Map<string, number>(); for (const l of lines) if (l.shift && l.status !== 'leave') { const h = `${l.shift.start}–${l.shift.end}`; hours.set(h, (hours.get(h) || 0) + 1); }
    return {
        ...b,
        kpis: [{ label: 'Working days planned', value: n0(work(lines)) }, { label: 'Days off', value: n0(lines.filter(l => !l.shift).length) }, { label: 'Leave days', value: n0(lines.filter(l => l.status === 'leave').length) }, { label: 'Days changed on the roster', value: n0(changed) }],
        sections: [
            { title: 'People working, per day', html: columns(days, days.map(d => work(lines.filter(l => l.day === d))), b.hue, undefined, ['Working']) },
            { title: 'Working hours used', note: 'From – To, counted in days.', html: bars([...hours].sort((a, z) => z[1] - a[1]).map(([h, n]) => ({ label: h, value: n })), b.hue) },
            { title: 'Departments', html: table(['Department', 'People', 'Working days', 'Days off', 'Leave days'], G.map(g => { const ls = lines.filter(l => g.items.some(s => s.id === l.staff.id)); return [esc(g.dept), g.items.length, work(ls), ls.filter(l => !l.shift).length, ls.filter(l => l.status === 'leave').length]; }),
                ['All', list.length, work(lines), lines.filter(l => !l.shift).length, lines.filter(l => l.status === 'leave').length]) },
            ...(days.length <= 14 ? [{ title: 'Day by day, department by department', html: table(['Name', ...days.map(d => fmtDay(d).replace(',', ''))],
                G.flatMap(g => [deptRow(g.dept, days.length + 1), ...g.items.map(s => [esc(s.name), ...days.map(d => { const l = lines.find(x => x.staff.id === s.id && x.day === d)!; return l.status === 'leave' ? '🤒' : l.shift ? `${esc(l.shift.start)}<br><small>${esc(l.shift.end)}</small>` : '<span style="color:#a8a29e">off</span>'; })])]), undefined, 99) }] : []),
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
