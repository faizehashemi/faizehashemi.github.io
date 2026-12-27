import { SkPage, SkLines } from '@/components/Skeleton';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { useConfirm } from '@/components/ConfirmDialog';
import { useCore, useGuard, useLoadCore, useSite } from '@/pms/PmsContext';
import { DEPTS, ROLES, TASKS, type LibRole, type LibTask } from './library';
import { namesOf, startArabic } from './arabic';
import { FLAG, STATUS, addDays, annualLeft, dayLine, daysBetween, dow, hm, hoursText, offDays, rosterOf, usualOn, weekHours, saudiNow, setGrace, shiftOf, usualHours, type DayLine, type Hours, type Roster, type Row, type Shift } from './hr';

// Main menu → HR: staff, faces and PINs, the check-in link, today at a glance, attendance and timesheets, the weekly roster, leave, the day's tasks,
// job roles with their duties, working hours and the workplace circle. Server: worker.js hrRoute; the public check-in page: pms/hr/index.html.

const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const fmtDay = (d: string) => new Date(`${d}T12:00`).toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short' });
const sel = 'h-9 rounded-md border bg-background px-2 text-sm';
const shrink = (file: Blob, max = 360, q = 0.75) => new Promise<string>((res, rej) => { const i = new Image(); i.onload = () => { const k = Math.min(1, max / Math.max(i.width, i.height)), c = document.createElement('canvas'); c.width = Math.round(i.width * k); c.height = Math.round(i.height * k); c.getContext('2d')!.drawImage(i, 0, 0, c.width, c.height); res(c.toDataURL('image/jpeg', q)); }; i.onerror = rej; i.src = URL.createObjectURL(file); });
const readDataUrl = (f: Blob) => new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = rej; r.readAsDataURL(f); });
const csv = (name: string, rows: (string | number)[][]) => { const t = rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n'); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + t], { type: 'text/csv' })); a.download = name; a.click(); };

export default function HrPage() {
    const { cloud } = useCore() as any;
    const guard = useGuard();
    const { site, siteId } = useSite();
    const { ask: confirm, dialog: confirmDialog } = useConfirm();
    const api = (m: string, p: string, b?: unknown) => guard(cloud.request(m, p, b)) as Promise<any>;
    const [D, setD] = useState<Row | null>(null), [err, setErr] = useState('');
    const today = saudiNow().slice(0, 10);
    const [range, setRange] = useState({ from: today, to: today });   // Attendance opens on today
    const [punches, setPunches] = useState<Row[]>([]), [leaves, setLeaves] = useState<Row[]>([]), [roster, setRoster] = useState<Roster>(new Map()), [tasks, setTasks] = useState<Row[]>([]);
    const [tab, setTab] = useState('today');
    // English / Arabic (top right): the whole HRM page — words and staff names — in Arabic, right to left; remembered on this computer
    const [ar, setAr] = useState(() => { try { return localStorage.getItem('pms_hrm_lang') === 'ar'; } catch { return false; } });
    const pickAr = (v: boolean) => { setAr(v); try { localStorage.setItem('pms_hrm_lang', v ? 'ar' : 'en'); } catch { /* not kept */ } };
    const rootRef = useRef<HTMLDivElement>(null);
    const namesKey = (D?.staff || []).map((x: Row) => `${x.name}=${x.name_ar || ''}`).join('|');
    useEffect(() => {
        if (!ar || !rootRef.current || !D) return;
        const layer = startArabic(rootRef.current, namesOf(D.staff || []), api);
        return () => layer.stop();
    }, [ar, namesKey, !!D]);   // eslint-disable-line react-hooks/exhaustive-deps
    const [dept, setDept] = useState(() => { try { return localStorage.getItem(`pms_hrm_dept:${siteId}`) || '*'; } catch { return '*'; } });
    const pickDept = (d: string) => { setDept(d); try { localStorage.setItem(`pms_hrm_dept:${siteId}`, d); } catch { /* not kept */ } };
    const load = async () => { try { setD(await api('GET', `/api/hr/data?site=${siteId}`)); } catch (e: any) { setErr(e.message); } };
    const loadRange = async () => {
        const from = range.from < addDays(today, -1) ? range.from : addDays(today, -1), to = range.to > addDays(today, 13) ? range.to : addDays(today, 13);
        try {
            const [a, l, s, t] = await Promise.all([api('GET', `/api/hr/attendance?site=${siteId}&from=${from}&to=${range.to > today ? range.to : today}`), api('GET', `/api/hr/leaves?site=${siteId}`),
                api('GET', `/api/hr/schedule?site=${siteId}&from=${from}&to=${to}`), api('GET', `/api/hr/tasks?site=${siteId}&from=${from}&to=${to}`)]);
            setPunches(a.punches); setLeaves(l.leaves); setRoster(rosterOf(s.entries as Row[])); setTasks(t.tasks);
        } catch (e: any) { setErr(e.message); }
    };
    useEffect(() => { void load(); }, [siteId]);   // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => { void loadRange(); const t = setInterval(() => { if (document.visibilityState === 'visible') void loadRange(); }, 60000); return () => clearInterval(t); }, [siteId, range.from, range.to]);   // eslint-disable-line react-hooks/exhaustive-deps
    if (!D) return err ? <div className="p-6 text-sm text-destructive">{err}</div> : <SkPage />;
    // departments: in the order of Settings → Departments (the HR list's order), then any others A–Z, then "no department"
    const order: string[] = Array.isArray(D.settings?.depts) ? D.settings.depts : [];
    const rank = (d: string) => { const i = order.findIndex(o => o.toLowerCase() === d.toLowerCase()); return i >= 0 ? i : d ? 500 : 999; };
    const sortS = (a: Row, b: Row) => rank(deptOf(a)) - rank(deptOf(b)) || deptOf(a).localeCompare(deptOf(b)) || String(a.sub_dept || '').localeCompare(String(b.sub_dept || '')) || String(a.name).localeCompare(String(b.name));
    const all: Row[] = [...D.staff].sort(sortS);
    const depts = [...new Set(all.filter(s => s.active).map(deptOf))];
    const cur = dept !== '*' && !depts.includes(dept) ? '*' : dept;
    const staff = cur === '*' ? all : all.filter(s => deptOf(s) === cur);
    const shifts: Shift[] = [], roles: Row[] = D.roles, can = !!D.can_edit;
    setGrace(D.settings?.graceMin);
    const active = staff.filter(s => s.active);
    const ids = new Set(staff.map(s => s.id));
    const groups = <T,>(items: T[], who: (x: T) => Row | undefined) => {
        const m = new Map<string, T[]>();
        for (const x of items) { const d = deptOf(who(x)); if (!m.has(d)) m.set(d, []); m.get(d)!.push(x); }
        return [...m].sort((a, b) => rank(a[0]) - rank(b[0]) || a[0].localeCompare(b[0])).map(([d, list]) => ({ dept: d, items: list }));
    };
    const ctx = { api, siteId, site, staff, active, all, ids, depts, groups, rank, deptSel: cur, goTab: setTab, p: (x: string) => !!D.access?.can?.includes(x), shifts, roles, D, setD, can, punches, leaves, roster, tasks, today, range, setRange, reload: loadRange, reloadAll: async () => { await load(); await loadRange(); }, confirm };
    const pending = leaves.filter(l => l.status === 'pending').length;
    return (
        <div ref={rootRef} className="mx-auto grid max-w-[1800px] gap-4 px-3 pb-12 pt-4 sm:px-5">
            <header className="flex flex-wrap items-end justify-between gap-3">
                <div><h1 className="font-serif text-3xl font-black">HRM</h1><p className="text-sm text-muted-foreground">{site.label} · staff, attendance, roster, leave and tasks — department by department</p></div>
                <span className="flex flex-wrap items-center gap-2">
                    <span data-no-tr className="inline-flex rounded-full border bg-card p-0.5 text-sm shadow-sm" role="group" aria-label="Language">
                        <button type="button" onClick={() => pickAr(false)} className={cn('rounded-full px-3 py-1 font-semibold', !ar ? 'bg-primary text-primary-foreground' : 'text-muted-foreground')}>English</button>
                        <button type="button" onClick={() => pickAr(true)} className={cn('rounded-full px-3 py-1 font-semibold', ar ? 'bg-primary text-primary-foreground' : 'text-muted-foreground')} lang="ar">عربي</button>
                    </span>
                    <PublicLink siteId={siteId} />
                </span>
            </header>
            {depts.length > 1 && <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Department">
                <span className="mr-1 text-xs font-bold uppercase tracking-wider text-muted-foreground">Department</span>
                {['*', ...depts].map(d => { const n = all.filter(s => s.active && (d === '*' || deptOf(s) === d)).length; return <button key={d} type="button" onClick={() => pickDept(d)}
                    className={cn('rounded-full border px-3 py-1 text-sm', cur === d ? 'border-primary bg-primary text-primary-foreground font-semibold' : 'bg-card hover:bg-muted')}>{d === '*' ? 'All' : d || 'No department'} <span className="opacity-70">{n}</span></button>; })}
            </div>}
            {err && <p className="text-sm text-destructive">{err}</p>}
            <Tabs value={tab} onValueChange={setTab}>
                <TabsList variant="underline" className="flex-wrap">
                    {([['today', '📊 Today'], ['staff', `👥 Staff (${active.length})`], ['attendance', '🕒 Attendance', 'attendance.view'], ['roster', '🗓️ Roster'], ['leave', `🤒 Leave${pending ? ` (${pending})` : ''}`], ['tasks', '📋 Tasks'],
                        ['rooms', '🧹 Room cleaning', 'rooms.view'], ['setup', '🧩 Roles'], ['settings', '⚙️ Settings', 'settings'], ['access', '🔐 Access', 'access']] as string[][]).filter(([, , need]) => !need || ctx.p(need)).map(([k, l]) => <TabsTrigger key={k} value={k}>{l}</TabsTrigger>)}
                </TabsList>
                <TabsContent value="today"><Today {...ctx} /></TabsContent>
                <TabsContent value="staff"><Staff {...ctx} /></TabsContent>
                <TabsContent value="attendance"><Attendance {...ctx} /></TabsContent>
                <TabsContent value="roster"><Roster {...ctx} /></TabsContent>
                <TabsContent value="leave"><Leave {...ctx} /></TabsContent>
                <TabsContent value="tasks"><Tasks {...ctx} /></TabsContent>
                <TabsContent value="rooms"><RoomLogs {...ctx} /></TabsContent>
                <TabsContent value="access"><Access {...ctx} /></TabsContent>
                <TabsContent value="setup"><Setup {...ctx} /></TabsContent>
                <TabsContent value="settings"><Settings {...ctx} /><div className="mt-4"><Machines {...ctx} /></div></TabsContent>
            </Tabs>
            {confirmDialog}
        </div>
    );
}
type Group<T> = { dept: string; items: T[] };
type Ctx = Row & { api: (m: string, p: string, b?: unknown) => Promise<any>; staff: Row[]; active: Row[]; all: Row[]; ids: Set<number>; depts: string[]; deptSel: string;
    groups: <T>(items: T[], who: (x: T) => Row | undefined) => Group<T>[]; rank: (d: string) => number;
    shifts: Shift[]; roles: Row[]; punches: Row[]; leaves: Row[]; roster: Roster; tasks: Row[]; can: boolean };
const deptOf = (s?: Row) => String(s?.dept || '').trim();
const DeptHead = ({ d, children }: { d: string; children?: React.ReactNode }) => <div className="mt-2 flex flex-wrap items-baseline gap-x-3 border-b-2 border-primary/30 pb-1">
    <h3 className="font-serif text-lg font-black text-primary">{d || 'No department'}</h3><span className="text-xs text-muted-foreground">{children}</span></div>;
const DeptRow = ({ d, span, children }: { d: string; span: number; children?: React.ReactNode }) => <tr className="bg-primary/10"><td colSpan={span} className="p-2 font-serif font-black text-primary">{d || 'No department'} <span className="ml-2 font-sans text-xs font-normal text-muted-foreground">{children}</span></td></tr>;
/** a person picker grouped by department */
const PersonOpts = ({ c, list }: { c: Ctx; list: Row[] }) => <>{c.groups(list, s => s).map(g => <optgroup key={g.dept} label={g.dept || 'No department'}>{g.items.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</optgroup>)}</>;
const Face = ({ s, cls = 'size-10' }: { s?: Row; cls?: string }) => s?.photo ? <img src={s.photo} alt="" className={cn(cls, 'shrink-0 rounded-full object-cover')} /> : <span className={cn(cls, 'grid shrink-0 place-items-center rounded-full bg-muted')}>👤</span>;
const Kpi = ({ v, l, tone }: { v: React.ReactNode; l: string; tone?: string }) => <div className={cn('min-w-28 rounded-xl border bg-card p-3', tone)}><b className="block font-serif text-3xl">{v}</b><small className="text-xs uppercase tracking-wider text-muted-foreground">{l}</small></div>;
function useSelfie(api: Ctx['api']) {
    const [s, setS] = useState<string | null>(null);
    return { node: s && <Dialog open onOpenChange={() => setS(null)}><DialogContent className="max-w-sm"><DialogHeader><DialogTitle>Selfie</DialogTitle></DialogHeader><img src={s} alt="Selfie" className="w-full rounded-xl" /></DialogContent></Dialog>,
        open: async (id: number) => { const r = await api('GET', `/api/hr/attendance/${id}/selfie`); setS(r.selfie || ''); } };
}

/* ------------------------------ today ------------------------------ */
function Today(c: Ctx) {
    const lines = c.active.map(s => dayLine(s, c.today, c.punches, c.roster, c.shifts, c.leaves));
    const n = (st: string[]) => lines.filter(l => st.includes(l.status)).length;
    const todayTasks = c.tasks.filter(t => t.day === c.today);
    const selfie = useSelfie(c.api);
    const order = ['absent', 'late', 'working', 'present', 'upcoming', 'leave', 'off'];
    const waiting = c.leaves.filter(l => l.status === 'pending' && c.ids.has(l.staff_id));
    return (
        <div className="grid gap-4">
            {waiting.length > 0 && <button type="button" onClick={() => c.goTab('leave')} className="flex flex-wrap items-center gap-3 rounded-xl border-2 border-amber-400 bg-amber-50 p-3 text-left text-amber-950 dark:bg-amber-950/40 dark:text-amber-100">
                <span className="text-3xl">🤒⏳</span><span className="grid"><b>{waiting.length} leave request{waiting.length === 1 ? '' : 's'} waiting for your approval</b>
                <small>{waiting.slice(0, 4).map(l => c.all.find(x => x.id === l.staff_id)?.name || '?').join(', ')}{waiting.length > 4 ? ' …' : ''} — open Leave to approve or refuse</small></span>
                <span className="ml-auto rounded-full bg-amber-500 px-3 py-1 text-sm font-bold text-white">Open Leave →</span></button>}
            <div className="flex flex-wrap gap-2">
                <Kpi v={lines.filter(l => l.shift).length} l="Working today" /><Kpi v={n(['present', 'working', 'late'])} l="Came" tone="border-emerald-300" />
                <Kpi v={n(['late'])} l="Late" tone="border-amber-300" /><Kpi v={n(['absent'])} l="Absent" tone="border-red-300" /><Kpi v={n(['leave'])} l="On leave" />
                <Kpi v={`${todayTasks.filter(t => t.status === 'done' || t.status === 'verified').length}/${todayTasks.length}`} l="Tasks done" />
                <Kpi v={lines.reduce((s, l) => s + l.refused, 0)} l="Refused check-ins" tone="border-red-200" />
            </div>
            {c.groups(lines, l => l.staff).map(g => <div key={g.dept} className="grid gap-2">
            <DeptHead d={g.dept}>{g.items.length} people, came {g.items.filter(l => ['present', 'working', 'late'].includes(l.status)).length}, late {g.items.filter(l => l.status === 'late').length}, absent {g.items.filter(l => l.status === 'absent').length}, leave {g.items.filter(l => l.status === 'leave').length}</DeptHead>
            <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {g.items.sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status)).map(l => (
                    <Card key={l.staff.id} className="flex-row items-center gap-3 p-3">
                        <Face s={l.staff} cls="size-12" />
                        <div className="grid min-w-0 flex-1 gap-0.5">
                            <b className="truncate">{l.staff.name}</b>
                            <small className="text-muted-foreground">{l.shift ? `🕒 ${l.shift.start}–${l.shift.end}` : 'off today'}{l.first ? `, in ${l.first}` : ''}{l.last ? `, out ${l.last}` : ''}{l.late ? `, ${l.late} min late` : ''}</small>
                            {(l.flags.length > 0 || l.refused > 0) && <small className="text-red-700 dark:text-red-400">{[...l.flags.map(f => FLAG[f] || f), l.refused ? `❌ ${l.refused} refused` : ''].filter(Boolean).join(', ')}</small>}
                        </div>
                        <div className="grid justify-items-end gap-1"><span className={cn('rounded-full px-2 py-0.5 text-xs font-semibold', STATUS[l.status][1])}>{STATUS[l.status][0]}</span>
                            {l.ins[0] && <button type="button" className="text-xs text-primary underline" onClick={() => void selfie.open(l.ins[0].id)}>selfie</button>}</div>
                    </Card>))}
            </div></div>)}
            {!c.active.length && <p className="text-sm text-muted-foreground">Add your staff on the Staff tab, enroll their faces (five looks each) — they then check in by scanning their face, no PIN.</p>}
            {selfie.node}
        </div>
    );
}

/* ------------------------------ staff ------------------------------ */
function Staff(c: Ctx) {
    const [edit, setEdit] = useState<Row | null>(null), [enroll, setEnroll] = useState<Row | null>(null), [pin, setPin] = useState<{ s: Row; pin: string } | null>(null), [q, setQ] = useState(''), [showOld, setShowOld] = useState(false);
    const role = (id: number) => c.roles.find(r => r.id === id);
    const list = c.staff.filter(s => (showOld || s.active) && (!q || [s.name, s.name_local, s.emp_no, s.phone].some(v => String(v || '').toLowerCase().includes(q.toLowerCase()))));
    return (
        <div className="grid gap-3">
            <div className="flex flex-wrap items-center gap-2"><Input type="search" className="max-w-xs" placeholder="🔎 Name, number, phone" value={q} onChange={e => setQ(e.target.value)} />
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={showOld} onChange={e => setShowOld(e.target.checked)} />Show inactive</label>
                {c.p('staff.edit') && <Button className="ml-auto" onClick={() => setEdit({ active: true })}>➕ Add staff</Button>}</div>
            {c.groups(list, s => s).map(g => <div key={g.dept} className="grid gap-2"><DeptHead d={g.dept}>{g.items.length} people · {g.items.filter(s => s.has_face).length} with face</DeptHead>
            <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">{g.items.map(s => (
                <Card key={s.id} className={cn('flex-row gap-3 p-3', !s.active && 'opacity-60')}>
                    <Face s={s} cls="size-16" />
                    <div className="grid min-w-0 flex-1 gap-0.5 text-sm">
                        <b className="truncate text-base">{s.name}</b>{s.name_local && <span className="text-muted-foreground">{s.name_local}</span>}{s.sub_dept && s.sub_dept !== s.dept && <span className="w-fit rounded bg-muted px-1.5 text-xs">{s.sub_dept}</span>}
                        <span className="text-muted-foreground">{[s.emp_no && '#' + s.emp_no, role(s.role_id)?.title, usualHours(s) && `🕒 ${hoursText(usualHours(s))}`, s.phone].filter(Boolean).join(' · ') || '—'}</span>
                        <span className="text-muted-foreground">{s.leave_days == null ? 'Annual leave days not set' : `Annual leave: ${annualLeft(c.leaves, s, c.today.slice(0, 4))} left of ${s.leave_days} days`}</span>
                        {s.iqama_expiry && daysBetween(c.today, s.iqama_expiry).length <= 60 && <span className="text-xs font-semibold text-red-700">🪪 Iqama {s.iqama_expiry < c.today ? 'expired' : 'expires'} {fmtDay(s.iqama_expiry)}</span>}
                        <span className="flex flex-wrap gap-1"><Badge variant={s.has_face ? 'default' : 'outline'}>{s.has_face ? `🙂 face · ${s.face_n || 1} angle${(s.face_n || 1) === 1 ? '' : 's'}` : '⚠ no face'}</Badge>{s.app_seen && <Badge variant="secondary" title={`HRM app last seen ${new Date(s.app_seen).toLocaleString()}`}>📱 app{Date.now() - Date.parse(s.app_seen) > 864e5 ? ' · asleep' : ''}</Badge>}</span>
                        {(c.p('staff.edit') || c.p('staff.delete')) && <span className="mt-1 flex flex-wrap gap-1">
                            {c.p('staff.edit') && <Button size="sm" variant="outline" onClick={() => setEdit(s)}>✏️ Edit</Button>}
                            {c.p('staff.edit') && <Button size="sm" variant="outline" onClick={() => setEnroll(s)}>📸 {s.has_face ? 'Re-enroll face' : 'Enroll face'}</Button>}
                            {c.p('staff.delete') && <Button size="sm" variant="ghost" className="text-destructive" title="Delete from HRM" onClick={() => void deleteStaff(c, s)}>🗑</Button>}
                            
                        </span>}
                    </div>
                </Card>))}</div></div>)}
                {!list.length && <p className="text-sm text-muted-foreground">No staff yet.</p>}
            {edit && <StaffForm c={c} s={edit} onClose={() => setEdit(null)} />}
            {enroll && <Enroll c={c} s={enroll} onClose={() => setEnroll(null)} />}
            {pin && <Dialog open onOpenChange={() => setPin(null)}><DialogContent className="max-w-sm text-center">
                <DialogHeader><DialogTitle>PIN for {pin.s.name}</DialogTitle><DialogDescription>Shown only now — write it on their card. They type it on the check-in page.</DialogDescription></DialogHeader>
                <div className="font-mono text-6xl font-black tracking-[0.3em]">{pin.pin}</div>
                <Button variant="outline" onClick={() => { const w = window.open('', '_blank'); if (!w) return; w.document.write(`<html><body style="font-family:PmsIcons,system-ui;text-align:center;padding:30px"><div style="border:3px solid #000;border-radius:16px;padding:20px;display:inline-block;min-width:280px">${pin.s.photo ? `<img src="${pin.s.photo}" style="width:120px;height:120px;border-radius:50%;object-fit:cover">` : ''}<h2>${pin.s.name}</h2>${pin.s.name_local ? `<h3>${pin.s.name_local}</h3>` : ''}<p>হাজিরা নম্বর · Attendance PIN</p><div style="font-size:64px;font-weight:900;letter-spacing:12px">${pin.pin}</div></div><script>print()<\/script></body></html>`); w.document.close(); }}>🖨 Print card</Button>
            </DialogContent></Dialog>}
        </div>
    );
}
/** Delete an employee from HRM: off every list, the check-in, the punching-machine link and the app. Their past attendance, leave and tasks stay in the history. */
async function deleteStaff(c: Ctx, s: Row) {
    if (!(await c.confirm({ title: `Delete ${s.name} from HRM?`, body: 'They disappear from HRM, cannot check in, their machine number and app are unlinked and their face is removed. Past attendance, leave and tasks stay in the history and the reports.', confirmLabel: 'Delete' }))) return false;
    c.setD({ ...c.D, ...(await c.api('DELETE', `/api/hr/staff/${s.id}`)) });
    return true;
}
function StaffForm({ c, s, onClose }: { c: Ctx; s: Row; onClose: () => void }) {
    const [f, setF] = useState<Row>({ ...s }), [err, setErr] = useState('');
    const set = (k: string, v: unknown) => setF(p => ({ ...p, [k]: v }));
    const field = (l: string, k: string, props: Row = {}) => <label className="grid gap-1 text-xs font-semibold">{l}<Input value={f[k] ?? ''} onChange={e => set(k, e.target.value)} {...props} /></label>;
    async function save() {
        try { const b = { site: c.siteId, ...f }; const r = f.id ? await c.api('PUT', `/api/hr/staff/${f.id}`, b) : await c.api('POST', '/api/hr/staff', b); c.setD({ ...c.D, ...r }); onClose(); }
        catch (e: any) { setErr(e.message); }
    }
    return <Dialog open onOpenChange={onClose}><DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto">
        <DialogHeader><DialogTitle>{f.id ? `Edit ${s.name}` : 'Add staff'}</DialogTitle></DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
            {field('Name (English)', 'name')}{field('Name (Bangla / own language)', 'name_local')}{field('Staff number', 'emp_no')}{field('Mobile', 'phone')}
            <label className="grid gap-1 text-xs font-semibold">Job role<select className={sel} value={f.role_id ?? ''} onChange={e => set('role_id', Number(e.target.value) || null)}><option value="">—</option>{c.roles.map(r => <option key={r.id} value={r.id}>{r.title}</option>)}</select></label>
            <div className="grid gap-1 text-xs font-semibold sm:col-span-2">Usual working hours<span className="flex flex-wrap items-center gap-2">From <Input type="time" className="w-32" value={f.work_start ?? ''} onChange={e => set('work_start', e.target.value)} /> To <Input type="time" className="w-32" value={f.work_end ?? ''} onChange={e => set('work_end', e.target.value)} />
                <span className="font-normal text-muted-foreground">Days off:</span>{DOW.map((d, i) => { const on = offDays(f).includes(i); return <button key={d} type="button" onClick={() => set('off_days', on ? offDays(f).filter(x => x !== i) : [...offDays(f), i])} className={cn('rounded border px-2 py-1 text-xs', on && 'border-red-400 bg-red-50 font-bold text-red-800')}>{d}</button>; })}</span>
                <span className="font-normal text-muted-foreground">Ends after midnight? Just put the earlier time in To (e.g. 22:00 → 06:00). Change single dates on the Roster.</span>
                <span className="mt-1 font-semibold">Different hours on a weekday, every week <span className="font-normal text-muted-foreground">(e.g. the night shift every Thursday). A night shift goes on the day it starts — its IN.</span></span>
                <span className="flex flex-wrap gap-1.5">{DOW.map((d, i) => { const w = weekHours(f), on = !!w[i]; return <button key={d} type="button" disabled={offDays(f).includes(i)} title={offDays(f).includes(i) ? 'A day off' : ''} onClick={() => { const n = { ...w }; if (on) delete n[i]; else n[i] = { start: f.work_start || '20:00', end: f.work_end || '08:00' }; set('week_hours', n); }} className={cn('rounded border px-2 py-1 text-xs disabled:opacity-40', on && 'border-indigo-400 bg-indigo-50 font-bold text-indigo-900')}>{d}</button>; })}</span>
                {Object.entries(weekHours(f)).map(([i, h]) => <span key={i} className="flex flex-wrap items-center gap-2 font-normal"><b className="w-10">{DOW[Number(i)]}</b>From <Input type="time" className="w-32" value={h.start} onChange={e => set('week_hours', { ...weekHours(f), [i]: { ...h, start: e.target.value } })} /> To <Input type="time" className="w-32" value={h.end} onChange={e => set('week_hours', { ...weekHours(f), [i]: { ...h, end: e.target.value } })} /></span>)}</div>
            <label className="hidden">Usual shift<select className={sel} value={f.shift_id ?? ''} onChange={e => set('shift_id', Number(e.target.value) || null)}><option value="">—</option>{c.shifts.map(x => <option key={x.id} value={x.id}>{x.name} {x.start}–{x.end}</option>)}</select></label>
            {field('Department', 'dept', { list: 'hrm-depts' })}{field('Sub-department (the original one, kept)', 'sub_dept')}<datalist id="hrm-depts">{[...new Set([...(c.D.settings.depts || []), ...c.depts])].filter(Boolean).map((d: string) => <option key={d} value={d} />)}</datalist>{field('Nationality', 'nationality')}{field('Monthly wage (SAR)', 'wage', { type: 'number', min: 0 })}{field('Joined on', 'joined_on', { type: 'date' })}{field('Annual leave days a year', 'leave_days', { type: 'number', min: 0, max: 365, placeholder: 'Not set' })}
            <label className="grid gap-1 text-xs font-semibold sm:col-span-2">Notes<Textarea value={f.notes ?? ''} onChange={e => set('notes', e.target.value)} /></label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.active !== false} onChange={e => set('active', e.target.checked)} />Active (can check in)</label>
            <label className="text-xs font-semibold">Photo <input type="file" accept="image/*" onChange={async e => { if (e.target.files?.[0]) set('photo', await shrink(e.target.files[0], 360)); }} /></label>
            <label className="grid gap-1 text-xs font-semibold">Language (check-in page / app)<select className={sel} value={f.lang ?? ''} onChange={e => set('lang', e.target.value)}><option value="">HRM default</option><option value="bn">বাংলা Bengali</option><option value="en">English</option><option value="ur">اردو Urdu</option><option value="ar">العربية Arabic</option></select></label>
        </div>
        {c.p('bio.view') ? <div className="grid gap-3 rounded-lg border p-3 sm:grid-cols-2"><b className="text-sm sm:col-span-2">🪪 Biodata <span className="font-normal text-muted-foreground">— the person can also fill it in on the check-in page / app</span></b>
            {field('E-mail', 'email', { type: 'email' })}{field('Iqama number', 'iqama_no', { inputMode: 'numeric' })}{field('Iqama expiry', 'iqama_expiry', { type: 'date' })}{field('Entry date (arrived in KSA)', 'entry_date', { type: 'date' })}{field('Exit date', 'exit_date', { type: 'date' })}
            <div className="grid gap-1 text-xs font-semibold">Iqama photo<span className="flex flex-wrap items-center gap-2">{f.id && s.has_iqama_photo && <Button size="sm" variant="outline" onClick={async () => { const r = await c.api('GET', `/api/hr/staff/${f.id}/bio`); if (r.iqama_photo) { const w = window.open(''); w?.document.write(`<img src="${r.iqama_photo}" style="max-width:100%">`); } }}>👁 View</Button>}
                <input type="file" accept="image/*" onChange={async e => { if (e.target.files?.[0]) set('iqama_photo', await shrink(e.target.files[0], 1300, 0.7)); }} />{f.iqama_photo && '✅'}</span></div>
            {s.bio_at && <p className="text-xs text-muted-foreground sm:col-span-2">Last filled in by the person: {new Date(s.bio_at).toLocaleString()}</p>}</div>
            : <p className="text-xs text-muted-foreground">Biodata (Iqama, e-mail, dates) is hidden — needs the “see biodata” permission in HRM → Access.</p>}
        {err && <p className="text-sm text-destructive">{err}</p>}
        <div className="flex justify-between gap-2">{f.id && c.p('staff.delete') ? <Button variant="ghost" className="text-destructive" onClick={async () => { if (await deleteStaff(c, s)) onClose(); }}>🗑 Delete from HRM</Button> : <span />}
            <span className="flex gap-2"><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={() => void save()}>Save</Button></span></div>
    </DialogContent></Dialog>;
}
/** Face enrollment from several angles — front, left, right, up, down. Each is captured by itself when the head is turned that way
 *  (the oval turns green, then it is taken — no button; an angle can be skipped after a while); the check-in page then knows the face from any of them. Low light: the picture is brightened
 *  for the search (app/core/facescan.js) and the screen around the oval turns white as a light. */
const ANGLES: { id: string; label: string; say: string }[] = [
    { id: 'front', label: 'Front', say: 'Look straight at the camera' },
    { id: 'left', label: 'Left', say: 'Turn your head slowly to the LEFT' },
    { id: 'right', label: 'Right', say: 'Now turn to the RIGHT' },
    { id: 'up', label: 'Up', say: 'Look UP a little' },
    { id: 'down', label: 'Down', say: 'Look DOWN a little' },
];
type Look = { angle: string; descriptor: number[]; photo: string };
function Enroll({ c, s, onClose }: { c: Ctx; s: Row; onClose: () => void }) {
    const loadCore = useLoadCore();
    const v = useRef<HTMLVideoElement>(null), stream = useRef<MediaStream | null>(null), loop = useRef<{ stop: () => void } | null>(null);
    const [msg, setMsg] = useState('Starting the camera…'), [hint, setHint] = useState(''), [step, setStep] = useState(0), [ready, setReady] = useState(false), [busy, setBusy] = useState(false);
    const [got, setGot] = useState<Look[]>([]), [old, setOld] = useState<Row[]>([]), [light, setLight] = useState(false), [placed, setPlaced] = useState(''), [late, setLate] = useState(false);
    const st = useRef({ step: 0, base: 0.58, side: 0, steady: 0, since: Date.now(), got: [] as Look[], profile: '' });
    const [fit, setFit] = useState(false);
    useEffect(() => { void c.api('GET', `/api/hr/staff/${s.id}/face`).then((r: any) => setOld(r.photos || [])).catch(() => { }); }, []);   // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => {
        let off = false;
        void (async () => {
            try {
                const fs = await loadCore('facescan');
                stream.current = await fs.openCamera(v.current!);
                if (off) return;
                setMsg('Loading face models (first time takes a moment)…');
                const m = await fs.loadFace();
                if (off) return;
                setReady(true); setMsg('');
                st.current.since = Date.now();
                loop.current = fs.scanLoop(m, v.current!, async (f: any) => {
                    const x = st.current; if (x.step >= ANGLES.length) return;
                    setLight(f.luma < 70);
                    setPlaced(f.face ? f.place : 'none');
                    if (Date.now() - x.since > 9000) setLate(true);
                    if (!f.face) { x.steady = Math.max(0, x.steady - 1); setFit(false); setHint(fs.HINT[f.luma < 40 && f.missed > 8 ? 'dark' : 'none'][1]); return; }
                    const a = ANGLES[x.step].id;
                    // the longer an angle takes, the less it asks (some people barely turn; cheap cameras wobble)
                    const k = Date.now() - x.since > 8000 ? 0.6 : 1;
                    if (a === 'front' && (f.place === 'far' || f.place === 'near')) { x.steady = 0; setFit(false); setHint(fs.HINT[f.place][1]); return; }
                    const { yaw, pitch } = f.pose;
                    const fits = a === 'front' ? Math.abs(yaw) < 0.22 / k
                        : a === 'left' ? Math.abs(yaw) > 0.17 * k
                        : a === 'right' ? Math.abs(yaw) > 0.17 * k && Math.sign(yaw) === -x.side
                        : a === 'up' ? pitch < x.base - 0.05 * k
                        : pitch > x.base + 0.06 * k;
                    setFit(fits);
                    // one wobbly frame does not start the count again
                    if (!fits) { x.steady = Math.max(0, x.steady - 1); setHint(ANGLES[x.step].say); return; }
                    if (++x.steady < 2) { setHint('Hold still…'); return; }
                    const d = await fs.describe(m, f.canvas);
                    if (!d) return;
                    if (a === 'front') {
                        x.base = pitch;
                        const vv = v.current!, cv = document.createElement('canvas'); cv.width = vv.videoWidth; cv.height = vv.videoHeight; cv.getContext('2d')!.drawImage(vv, 0, 0);
                        x.profile = f.gain > 1.2 ? fs.snap(f.canvas, 360, 0.8) : await shrink(await new Promise<Blob>(r => cv.toBlob(b => r(b!), 'image/jpeg', 0.85)), 360);
                    }
                    if (a === 'left') x.side = Math.sign(yaw) || 1;
                    x.got = [...x.got.filter(g => g.angle !== a), { angle: a, descriptor: d.descriptor, photo: fs.snap(f.canvas, 200, 0.7) }];
                    setGot(x.got); x.steady = 0; setFit(false); x.step++; x.since = Date.now(); setLate(false); setStep(x.step);
                    if (navigator.vibrate) navigator.vibrate(60);
                    setHint(x.step < ANGLES.length ? ANGLES[x.step].say : 'All angles captured — press Save.');
                });
            } catch (e: any) { setMsg('Camera / models not available: ' + (e?.message || e)); }
        })();
        return () => { off = true; loop.current?.stop(); stream.current?.getTracks().forEach(t => t.stop()); };
    }, []);   // eslint-disable-line react-hooks/exhaustive-deps
    const skip = () => { const x = st.current; if (x.step === 0 || x.step >= ANGLES.length) return; x.step++; x.steady = 0; x.since = Date.now(); setLate(false); setStep(x.step); setHint(x.step < ANGLES.length ? ANGLES[x.step].say : 'Press Save.'); };
    const redo = () => { const x = st.current; x.got = []; x.step = 0; x.steady = 0; x.side = 0; x.since = Date.now(); setGot([]); setStep(0); setLate(false); setHint(ANGLES[0].say); };
    async function save() {
        const x = st.current;
        if (!x.got.some(g => g.angle === 'front')) { setMsg('The front look is needed.'); return; }
        setBusy(true);
        try {
            c.setD({ ...c.D, ...(await c.api('POST', `/api/hr/staff/${s.id}/face`, { descriptors: x.got.map(g => g.descriptor), photos: x.got.map(g => ({ angle: g.angle, photo: g.photo })), photo: x.profile })) });
            onClose();
        } catch (e: any) { setMsg(e.message); } finally { setBusy(false); }
    }
    const doneAll = step >= ANGLES.length;
    const ring = fit ? 'border-emerald-400 border-solid border-[8px]' : placed && placed !== 'none' ? 'border-amber-400 border-solid' : 'border-amber-200 border-dashed';
    const icons = ['🙂', '⬅️', '➡️', '⬆️', '⬇️'];
    return <Dialog open onOpenChange={onClose}><DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>📸 Enroll the face of {s.name}</DialogTitle><DialogDescription>Only the person themself, in person. Five looks — front, left, right, up, down — each captured by itself the moment the oval turns green, one after the other. Tell them their photo is kept for attendance only.</DialogDescription></DialogHeader>
        <div className="relative aspect-[3/4] w-full overflow-hidden rounded-xl bg-black">
            <video ref={v} playsInline muted className="absolute inset-0 h-full w-full -scale-x-100 object-cover" />
            <div className={cn('pointer-events-none absolute left-1/2 top-[46%] aspect-[3/4] w-[70%] -translate-x-1/2 -translate-y-1/2 rounded-[50%] border-[5px] transition-colors', ring)}
                style={{ boxShadow: `0 0 0 999px ${light ? '#fffdf5' : 'rgba(8,12,26,.72)'}` }} />
            <div className={cn('absolute inset-x-0 bottom-0 p-3 text-center text-lg font-bold', light ? 'text-slate-900' : 'bg-gradient-to-t from-black/80 text-white')}>{msg || hint || (ready ? ANGLES[step]?.say : '')}</div>
            {light && <div className="absolute left-2 top-2 rounded bg-amber-200 px-2 text-xs font-bold text-slate-900">💡 low light — the screen is the light</div>}
        </div>
        <div className="grid grid-cols-5 gap-1.5">{ANGLES.map((a, i) => {
            const g = got.find(x => x.angle === a.id);
            return <div key={a.id} className={cn('rounded-md border p-1 text-center text-[11px]', i === step && 'border-primary ring-2 ring-primary/40', g && 'border-emerald-500')}>
                {g ? <img src={g.photo} alt="" className="mx-auto aspect-square w-full rounded object-cover" /> : <div className="grid aspect-square place-items-center text-xl">{icons[i]}</div>}{g ? '✓ ' : ''}{a.label}</div>;
        })}</div>
        {old.length > 0 && !got.length && <div className="text-xs text-muted-foreground">Enrolled now: {old.length} angle{old.length === 1 ? '' : 's'} <span className="inline-flex gap-1 align-middle">{old.map((o, i) => <img key={i} src={o.photo} alt={o.angle} title={o.angle} className="size-8 rounded object-cover" />)}</span></div>}
        <div className="flex flex-wrap gap-2">
            {!doneAll && step > 0 && late && <Button variant="outline" onClick={skip}>Skip this angle</Button>}
            {got.length > 0 && <Button variant="ghost" onClick={redo}>↺ Start again</Button>}
            <Button className="ml-auto" disabled={busy || !got.some(g => g.angle === 'front')} onClick={() => void save()}>{busy ? 'Saving…' : `💾 Save (${got.length} angle${got.length === 1 ? '' : 's'})`}</Button>
        </div>
    </DialogContent></Dialog>;
}

/* ------------------------------ attendance / timesheet ------------------------------ */
function Attendance(c: Ctx) {
    const [who, setWho] = useState(0), [add, setAdd] = useState<Row | null>(null), [open, setOpen] = useState<string | null>(null);
    const [lo, setLo] = useState(() => { try { return localStorage.getItem('pms_hrm_lateot') === '1'; } catch { return false; } });   // late & overtime columns: off unless asked for
    const selfie = useSelfie(c.api);
    const days = daysBetween(c.range.from, c.range.to > c.today ? c.today : c.range.to);
    const lines = useMemo(() => days.flatMap(d => c.staff.filter(s => (who ? s.id === who : s.active)).map(s => dayLine(s, d, c.punches, c.roster, c.shifts, c.leaves))).filter(l => l.status !== 'off' || l.ins.length), [days.join(), who, c.punches, c.roster, c.leaves, c.staff]);   // eslint-disable-line react-hooks/exhaustive-deps
    const per = new Map<number, Row>();
    for (const l of lines) { const p = per.get(l.staff.id) || { s: l.staff, days: 0, absent: 0, late: 0, lateMin: 0, worked: 0, ot: 0, leave: 0 }; if (l.ins.length) p.days++; if (l.status === 'absent') p.absent++; if (l.late) { p.late++; p.lateMin += l.late; } p.worked += l.worked; p.ot += l.ot; if (l.status === 'leave') p.leave++; per.set(l.staff.id, p); }
    const ot = c.D.settings.otRate || 1.5, hourly = (s: Row) => (Number(s.wage) || 0) / 30 / 8;
    return (
        <div className="grid gap-3">
            <div className="flex flex-wrap items-end gap-2">
                <label className="grid gap-1 text-xs font-semibold">From<Input type="date" value={c.range.from} onChange={e => c.setRange({ ...c.range, from: e.target.value })} /></label>
                <label className="grid gap-1 text-xs font-semibold">To<Input type="date" value={c.range.to} onChange={e => c.setRange({ ...c.range, to: e.target.value })} /></label>
                <label className="grid gap-1 text-xs font-semibold">Person<select className={sel} value={who} onChange={e => setWho(Number(e.target.value))}><option value={0}>Everyone{c.deptSel !== '*' ? ` in ${c.deptSel || 'no department'}` : ''}</option><PersonOpts c={c} list={c.staff} /></select></label>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={lo} onChange={e => { setLo(e.target.checked); try { localStorage.setItem('pms_hrm_lateot', e.target.checked ? '1' : '0'); } catch { /* not kept */ } }} />Show late &amp; overtime</label>
                <Button variant="outline" onClick={() => csv(`timesheet_${c.range.from}_${c.range.to}.csv`, [['Date', 'Department', 'Name', 'Hours', 'In', 'Out', 'Worked', 'Late min', 'Early min', 'Overtime', 'Status', 'Flags'], ...lines.map(l => [l.day, deptOf(l.staff), l.staff.name, l.shift ? `${l.shift.start}-${l.shift.end}` : 'off', l.first, l.last, hm(l.worked), l.late, l.early, hm(l.ot), STATUS[l.status][0], l.flags.join(' ')])])}>⬇️ CSV</Button>
                {c.p('attendance.edit') && <Button variant="outline" onClick={() => setAdd({ kind: 'in', at: saudiNow() })}>✍️ Add a missed punch</Button>}
            </div>
            <Card className={cn("overflow-x-auto p-0", !lo && "[&_.lo]:hidden")}><table className="w-full text-sm">
                <thead className="bg-muted/60 text-left"><tr><th className="p-2">Person</th><th className="p-2 text-right">Days</th><th className="p-2 text-right">Absent</th><th className="lo p-2 text-right">Late (times)</th><th className="lo p-2 text-right">Late (min)</th><th className="p-2 text-right">Worked</th><th className="lo p-2 text-right">Overtime</th><th className="p-2 text-right">Leave days</th><th className="lo p-2 text-right">Overtime pay (×{ot})</th></tr></thead>
                <tbody>{c.groups([...per.values()], p => p.s).flatMap(g => [<DeptRow key={'d' + g.dept} d={g.dept} span={9}>{g.items.length} people, absent {g.items.reduce((n, p) => n + p.absent, 0)}{lo ? `, late ${g.items.reduce((n, p) => n + p.late, 0)}` : ''}, worked {hm(g.items.reduce((n, p) => n + p.worked, 0))}</DeptRow>, ...g.items.map(p => <tr key={p.s.id} className="border-t"><td className="p-2"><span className="flex items-center gap-2"><Face s={p.s} cls="size-7" />{p.s.name}</span></td><td className="p-2 text-right">{p.days}</td><td className="p-2 text-right">{p.absent}</td><td className="lo p-2 text-right">{p.late}</td><td className="lo p-2 text-right">{p.lateMin}</td><td className="p-2 text-right">{hm(p.worked)}</td><td className="lo p-2 text-right">{hm(p.ot)}</td><td className="p-2 text-right">{p.leave}</td><td className="lo p-2 text-right">{p.s.wage ? `${(hourly(p.s) * ot * p.ot / 60).toFixed(2)} SAR` : '—'}</td></tr>)])}</tbody>
            </table></Card>
            <Card className={cn("overflow-x-auto p-0", !lo && "[&_.lo]:hidden")}><table className="w-full text-sm">
                <thead className="bg-muted/60 text-left"><tr><th className="p-2">Day</th><th className="p-2">Department</th><th className="p-2">Person</th><th className="p-2">Shift</th><th className="p-2">In</th><th className="p-2">Out</th><th className="p-2 text-right">Worked</th><th className="lo p-2 text-right">Late</th><th className="p-2 text-right">Early</th><th className="lo p-2 text-right">OT</th><th className="p-2">Status</th><th className="p-2">Checks</th></tr></thead>
                <tbody>{lines.map((l, i) => ({ l, i })).sort((a, b) => (a.l.day < b.l.day ? 1 : a.l.day > b.l.day ? -1 : a.i - b.i)).map(({ l }) => { const k = `${l.day}|${l.staff.id}`; const all = c.punches.filter(p => p.staff_id === l.staff.id && p.day === l.day); return [
                    <tr key={k} className="cursor-pointer border-t hover:bg-accent/40" onClick={() => setOpen(open === k ? null : k)}>
                        <td className="p-2 whitespace-nowrap">{fmtDay(l.day)}</td><td className="p-2 text-xs text-muted-foreground">{deptOf(l.staff) || '—'}</td><td className="p-2">{l.staff.name}</td><td className="p-2">{l.shift ? `${l.shift.start}–${l.shift.end}` : '—'}</td><td className="p-2">{l.first || '—'}</td><td className="p-2">{l.last || '—'}</td>
                        <td className="p-2 text-right">{hm(l.worked)}</td><td className={cn('lo p-2 text-right', l.late && 'font-semibold text-amber-700')}>{l.late || ''}</td><td className={cn('p-2 text-right', l.early && 'text-amber-700')}>{l.early || ''}</td><td className="lo p-2 text-right">{l.ot ? hm(l.ot) : ''}</td>
                        <td className="p-2"><span className={cn('rounded-full px-2 py-0.5 text-xs font-semibold', STATUS[l.status][1])}>{STATUS[l.status][0]}</span></td>
                        <td className="p-2 text-xs text-red-700">{[...l.flags.map(f => FLAG[f] || f), l.refused ? `❌ ${l.refused} refused` : ''].filter(Boolean).map((t, i) => <span key={i} className="block">{t}</span>)}</td></tr>,
                    open === k && <tr key={k + 'x'} className="bg-muted/30"><td colSpan={12} className="p-2"><div className="flex flex-wrap gap-2">{all.map(p => <span key={p.id} className={cn('flex items-center gap-2 rounded-lg border bg-card px-2 py-1 text-xs', p.kind === 'refused' && 'border-red-300')}>
                        <b>{p.kind.toUpperCase()}</b> {p.at.slice(11, 16)} · {p.source}{p.dist != null ? ` · ${p.dist} m` : ''}{p.face_dist != null ? ` · face ${p.face_dist}` : ''}{p.note ? ` · ${p.note}` : ''}
                        {p.has_selfie ? <button type="button" className="text-primary underline" onClick={() => void selfie.open(p.id)}>selfie</button> : null}
                        {c.p('attendance.edit') && p.source === 'manual' && <button type="button" className="text-destructive" onClick={async () => { await c.api('DELETE', `/api/hr/attendance/${p.id}`); await c.reload(); }}>✕</button>}</span>)}{!all.length && <span className="text-xs text-muted-foreground">No punches.</span>}</div></td></tr>]; })}</tbody>
            </table></Card>
            {add && <Dialog open onOpenChange={() => setAdd(null)}><DialogContent className="max-w-sm"><DialogHeader><DialogTitle>Add a missed punch</DialogTitle><DialogDescription>Kept as “entered by a manager”, with your reason.</DialogDescription></DialogHeader>
                <select className={sel} value={add.staff_id ?? ''} onChange={e => setAdd({ ...add, staff_id: Number(e.target.value) })}><option value="">Person…</option><PersonOpts c={c} list={c.active} /></select>
                <select className={sel} value={add.kind} onChange={e => setAdd({ ...add, kind: e.target.value })}><option value="in">IN</option><option value="out">OUT</option></select>
                <Input type="datetime-local" value={add.at} onChange={e => setAdd({ ...add, at: e.target.value })} />
                <Input placeholder="Reason (required)" value={add.note ?? ''} onChange={e => setAdd({ ...add, note: e.target.value })} />
                {add.err && <p className="text-sm text-destructive">{add.err}</p>}
                <Button onClick={async () => { try { await c.api('POST', '/api/hr/attendance', { site: c.siteId, ...add }); setAdd(null); await c.reload(); } catch (e: any) { setAdd({ ...add, err: e.message }); } }}>Save</Button></DialogContent></Dialog>}
            {selfie.node}
        </div>
    );
}

/* ------------------------------ roster ------------------------------ */
function Roster(c: Ctx) {
    // every cell: From – To for that person and day (the usual hours unless changed here), or off. No presets.
    const [start, setStart] = useState(() => { const t = c.today; return addDays(t, -dow(t)); });
    const days = daysBetween(start, addDays(start, 6));
    const [edits, setEdits] = useState<Map<string, Hours | undefined>>(new Map()), [msg, setMsg] = useState('');
    const usual = (d: string, s: Row): Hours => usualOn(s, d);
    const cur = (d: string, s: Row): Hours => { const k = `${d}|${s.id}`; if (edits.has(k)) { const v = edits.get(k); return v === undefined ? usual(d, s) : v; } return c.roster.has(k) ? c.roster.get(k) ?? null : usual(d, s); };
    const changed = (d: string, s: Row) => edits.has(`${d}|${s.id}`) ? edits.get(`${d}|${s.id}`) !== undefined : c.roster.has(`${d}|${s.id}`);
    const put = (d: string, s: Row, v: Hours | undefined) => setEdits(m => new Map(m).set(`${d}|${s.id}`, v));
    const can = c.p('roster.edit');
    async function save(list = edits) {
        const entries = [...list].map(([k, v]) => { const [day, id] = k.split('|'); return v === undefined ? { day, staff_id: Number(id), clear: true } : v ? { day, staff_id: Number(id), start: v.start, end: v.end } : { day, staff_id: Number(id), off: true }; });
        await c.api('PUT', '/api/hr/schedule', { site: c.siteId, entries }); setEdits(new Map()); setMsg(`Saved ${entries.length} change(s).`); await c.reload();
    }
    async function copyLast() {
        const m = new Map<string, Hours | undefined>();
        for (const s of c.active) for (const d of days) { const k = `${addDays(d, -7)}|${s.id}`; if (c.roster.has(k)) m.set(`${d}|${s.id}`, c.roster.get(k) ?? null); }
        if (!m.size) { setMsg('Last week has no changed days to copy.'); return; }
        await save(m);
    }
    const ti = 'h-7 w-[5.6rem] rounded border bg-background px-1 text-xs';
    return (
        <div className="grid gap-3">
            <div className="flex flex-wrap items-center gap-2"><Button variant="outline" onClick={() => setStart(addDays(start, -7))}>◀</Button><b>{fmtDay(days[0])} – {fmtDay(days[6])}</b><Button variant="outline" onClick={() => setStart(addDays(start, 7))}>▶</Button>
                {can && <><Button disabled={!edits.size} onClick={() => void save()}>Save roster ({edits.size})</Button><Button variant="outline" onClick={() => void copyLast()}>Copy last week</Button></>}<span className="text-sm text-muted-foreground">{msg}</span></div>
            <p className="text-xs text-muted-foreground">Each day shows From – To. It starts as the person's usual hours (Staff ✏️); change the times for a day, or press ✕ for a day off. ↺ puts the usual hours back. A To earlier than From ends after midnight.</p>
            <Card className="overflow-x-auto p-0"><table className="w-full text-sm">
                <thead className="bg-muted/60"><tr><th className="p-2 text-left">Person</th>{days.map(d => <th key={d} className={cn('p-2', d === c.today && 'bg-primary/10')}>{fmtDay(d)}</th>)}</tr></thead>
                <tbody>{c.groups(c.active, s => s).flatMap(g => [<DeptRow key={'d' + g.dept} d={g.dept} span={8}>{g.items.length} people</DeptRow>, ...g.items.map(s => <tr key={s.id} className="border-t"><td className="p-2"><span className="flex items-center gap-2"><Face s={s} cls="size-7" /><span>{s.name}{usualHours(s) && <small className="block text-muted-foreground">usual {hoursText(usualHours(s))}</small>}</span></span></td>
                    {days.map(d => { const v = cur(d, s), ch = changed(d, s), lv = c.leaves.find(l => l.staff_id === s.id && l.status === 'approved' && l.from_day <= d && l.to_day >= d);
                        return <td key={d} className={cn('p-1 text-center align-middle', ch && 'bg-amber-50 dark:bg-amber-950/30', !v && 'bg-muted/40')}>{lv ? <span className="text-xs font-semibold text-sky-700">🤒 {lv.type}</span>
                            : v ? <div className="grid justify-items-center gap-0.5"><input type="time" aria-label="From" disabled={!can} className={ti} value={v.start} onChange={e => put(d, s, { start: e.target.value, end: v.end })} />
                                <input type="time" aria-label="To" disabled={!can} className={ti} value={v.end} onChange={e => put(d, s, { start: v.start, end: e.target.value })} />
                                {can && <span className="flex gap-2 text-xs"><button type="button" title="Day off" className="text-destructive" onClick={() => put(d, s, null)}>✕ off</button>{ch && <button type="button" title="Back to the usual hours" onClick={() => put(d, s, undefined)}>↺</button>}</span>}</div>
                            : <div className="grid justify-items-center gap-1"><span className="text-xs font-semibold text-muted-foreground">off</span>{can && <span className="flex gap-2 text-xs"><button type="button" className="text-primary underline" onClick={() => put(d, s, usual(d, s) || usualHours(s) || { start: '08:00', end: '17:00' })}>＋ hours</button>{ch && <button type="button" title="Back to the usual hours" onClick={() => put(d, s, undefined)}>↺</button>}</span>}</div>}</td>; })}</tr>)])}</tbody>
            </table></Card>
        </div>
    );
}

/* ------------------------------ leave ------------------------------ */
function Leave(c: Ctx) {
    const [add, setAdd] = useState<Row | null>(null), [photo, setPhoto] = useState<string | null>(null);
    const person = (id: number) => c.all.find(s => s.id === id);
    const name = (id: number) => person(id)?.name || '—';
    const year = c.today.slice(0, 4), left = (id: number) => annualLeft(c.leaves, person(id), year), unset = c.active.filter(s => s.leave_days == null).length;
    const list = c.leaves.filter(l => c.ids.has(l.staff_id)).sort((a, b) => (a.status === 'pending' ? -1 : 0) - (b.status === 'pending' ? -1 : 0));
    const decide = async (l: Row, status: string) => { await c.api('PUT', `/api/hr/leaves/${l.id}`, { status }); await c.reload(); };
    return (
        <div className="grid gap-3">
            <div className="flex flex-wrap gap-2">{c.p('leave.approve') && <Button onClick={() => setAdd({ type: 'annual', from_day: c.today, to_day: c.today, approved: true })}>➕ Add leave</Button>}
                <span className="text-sm text-muted-foreground">Each person’s annual leave days are set in their profile (Staff, Edit).{unset ? ` Not set yet for ${unset}.` : ''}</span></div>
            <Card className="overflow-x-auto p-0"><table className="w-full text-sm">
                <thead className="bg-muted/60 text-left"><tr><th className="p-2">Person</th><th className="p-2">Type</th><th className="p-2">Dates</th><th className="p-2 text-right">Days</th><th className="p-2">Reason</th><th className="p-2">Annual left</th><th className="p-2">Status</th><th className="p-2" /></tr></thead>
                <tbody>{c.groups(list, l => person(l.staff_id)).flatMap(g => [<DeptRow key={'d' + g.dept} d={g.dept} span={9}>{g.items.filter(l => l.status === 'pending').length} waiting</DeptRow>, ...g.items.map(l => <tr key={l.id} className={cn('border-t', l.status === 'pending' && 'bg-amber-50 dark:bg-amber-950/30')}>
                    <td className="p-2">{name(l.staff_id)}{l.via === 'worker' && <span className="ml-1 text-xs text-muted-foreground" title="Asked by the person from the phone / HRM app">📱</span>}</td><td className="p-2">{l.type}</td><td className="p-2 whitespace-nowrap">{fmtDay(l.from_day)}{l.to_day !== l.from_day ? ` – ${fmtDay(l.to_day)}` : ''}</td><td className="p-2 text-right">{l.days}</td>
                    <td className="p-2">{l.reason}{l.has_photo ? <button type="button" className="ml-1 text-primary underline" onClick={async () => setPhoto((await c.api('GET', `/api/hr/leaves/${l.id}/photo`)).photo)}>📎 file</button> : null}<small className="block text-muted-foreground">{l.via === 'worker' ? 'asked on the check-in page' : 'entered by a manager'}</small></td>
                    <td className={cn('p-2', (left(l.staff_id) ?? 0) < 0 && 'font-bold text-destructive')}>{left(l.staff_id) ?? 'Not set'}</td>
                    <td className="p-2"><Badge variant={l.status === 'approved' ? 'default' : 'outline'}>{l.status}</Badge>{l.decided_by && <small className="block text-muted-foreground">{l.decided_by}</small>}</td>
                    <td className="p-2 whitespace-nowrap">{c.p('leave.approve') && l.status === 'pending' && <><Button size="sm" onClick={() => void decide(l, 'approved')}>✔ Approve</Button> <Button size="sm" variant="outline" onClick={() => void decide(l, 'rejected')}>✖ Refuse</Button></>}
                        {c.p('leave.approve') && l.status === 'approved' && <Button size="sm" variant="ghost" onClick={() => void decide(l, 'cancelled')}>Cancel</Button>}</td></tr>)])}</tbody>
            </table></Card>
            {add && <Dialog open onOpenChange={() => setAdd(null)}><DialogContent className="max-w-sm"><DialogHeader><DialogTitle>Add leave</DialogTitle></DialogHeader>
                <select className={sel} value={add.staff_id ?? ''} onChange={e => setAdd({ ...add, staff_id: Number(e.target.value) })}><option value="">Person…</option><PersonOpts c={c} list={c.active} /></select>
                <select className={sel} value={add.type} onChange={e => setAdd({ ...add, type: e.target.value })}>{[['annual', 'Annual'], ['sick', 'Sick'], ['emergency', 'Emergency'], ['unpaid', 'Unpaid'], ['other', 'Other']].map(([t, l]) => <option key={t} value={t}>{l}</option>)}</select>
                <div className="grid grid-cols-2 gap-2"><Input type="date" value={add.from_day} onChange={e => setAdd({ ...add, from_day: e.target.value })} /><Input type="date" value={add.to_day} onChange={e => setAdd({ ...add, to_day: e.target.value })} /></div>
                <Input placeholder="Reason" value={add.reason ?? ''} onChange={e => setAdd({ ...add, reason: e.target.value })} />
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!add.approved} onChange={e => setAdd({ ...add, approved: e.target.checked })} />Approved</label>
                <label className="grid gap-1 text-xs font-semibold">Leave certificate (image or PDF)
                    <input type="file" accept="image/*,application/pdf" onChange={async e => { const file = e.target.files?.[0]; if (!file) return; try { const d = file.type === 'application/pdf' ? await readDataUrl(file) : await shrink(file, 1600, 0.72); if (d.length > 1.9e6) { setAdd(a => ({ ...a!, err: 'File too large — keep it under about 1.4 MB.' })); return; } setAdd(a => ({ ...a!, photo: d, err: undefined })); } catch { setAdd(a => ({ ...a!, err: 'Could not read the file.' })); } }} />
                    {add.photo ? <span className="font-normal text-muted-foreground">✅ attached{String(add.photo).startsWith('data:application/pdf') ? ' (PDF)' : ''} — <button type="button" className="text-primary underline" onClick={() => setAdd({ ...add, photo: undefined })}>remove</button></span> : null}</label>
                {add.type === 'annual' && add.staff_id ? <p className="text-sm text-muted-foreground">{left(add.staff_id) == null ? 'Annual leave days are not set for this person.' : `Annual leave left this year: ${left(add.staff_id)} of ${person(add.staff_id)?.leave_days} days.`}</p> : null}
                {add.err && <p className="text-sm text-destructive">{add.err}</p>}
                <Button onClick={async () => { try { await c.api('POST', '/api/hr/leaves', { site: c.siteId, ...add }); setAdd(null); await c.reload(); } catch (e: any) { setAdd({ ...add, err: e.message }); } }}>Save</Button></DialogContent></Dialog>}
            {photo && <Dialog open onOpenChange={() => setPhoto(null)}><DialogContent className="max-w-2xl">{photo.startsWith('data:application/pdf')
                ? <div className="grid gap-2"><iframe title="Certificate" src={photo} className="h-[70vh] w-full rounded-xl border" /><a href={photo} target="_blank" rel="noreferrer" className="text-sm text-primary underline">Open in a new tab</a></div>
                : <img src={photo} alt="File" className="w-full rounded-xl" />}</DialogContent></Dialog>}
        </div>
    );
}

/* ------------------------------ tasks ------------------------------ */
function Tasks(c: Ctx) {
    const [day, setDay] = useState(c.today), [form, setForm] = useState<Row | null>(null), [photo, setPhoto] = useState<string | null>(null), [lib, setLib] = useState(false);
    const fromLib = (t: LibTask) => { setLib(false); setForm({ day, days: [day], staff_ids: [], priority: t.priority, checklist: t.steps, title: t.title, title_local: t.bn, place: t.place, minutes: t.minutes, need_photo: t.photo, details: `How often: ${t.freq}` }); };
    const list = c.tasks.filter(t => t.day === day && (c.deptSel === '*' || (t.staff_ids || []).some((id: number) => c.ids.has(id))));
    const name = (id: number) => c.all.find(s => s.id === id)?.name || '?';
    const act = async (t: Row, action: string) => { await c.api('PUT', `/api/hr/tasks/${t.id}`, { action }); await c.reload(); };
    const cols: [string, string][] = [['open', 'To do'], ['started', 'Started'], ['done', 'Done — check it'], ['verified', 'Checked ✔']];
    const took = (t: Row) => (t.started_at && t.done_at ? Math.round((Date.parse(t.done_at + ':00Z') - Date.parse(t.started_at + ':00Z')) / 60000) : null);
    return (
        <div className="grid gap-3">
            <div className="flex flex-wrap items-center gap-2"><Button variant="outline" onClick={() => setDay(addDays(day, -1))}>◀</Button><Input type="date" className="w-44" value={day} onChange={e => setDay(e.target.value || day)} /><Button variant="outline" onClick={() => setDay(addDays(day, 1))}>▶</Button>
                {c.p('tasks.assign') && <><Button className="ml-auto" variant="outline" onClick={() => setLib(true)}>📚 From the library</Button><Button onClick={() => setForm({ day, days: [day], staff_ids: [], priority: 'normal', checklist: [] })}>➕ New task</Button></>}</div>
            <div className="grid gap-3 lg:grid-cols-4">{cols.map(([k, l]) => <Card key={k} className="content-start gap-2 bg-muted/30 p-2"><b className="px-1 text-sm">{l} ({list.filter(t => t.status === k).length})</b>
                {list.filter(t => t.status === k).map(t => <div key={t.id} className={cn('grid gap-1 rounded-lg border bg-card p-2 text-sm', t.priority === 'high' && 'border-red-300')}>
                    <b>{t.title}</b>{t.title_local && <span className="text-muted-foreground">{t.title_local}</span>}
                    <small className="text-muted-foreground">{[t.place && '📍 ' + t.place, t.due && '⏰ ' + t.due, t.minutes && `⌛ ${t.minutes} min`].filter(Boolean).join(' · ')}</small>
                    <small>👷 {t.staff_ids.map(name).join(', ') || '—'}</small>
                    {(t.started_at || t.done_at) && <small className="text-muted-foreground">{t.started_at ? `started ${t.started_at.slice(11)}` : ''}{t.done_at ? ` · done ${t.done_at.slice(11)}` : ''}{took(t) != null ? ` · took ${took(t)} min${t.minutes && took(t)! > t.minutes ? ' ⚠' : ''}` : ''}</small>}
                    {t.note && <small className="text-red-700">💬 {t.note}</small>}
                    <span className="flex flex-wrap gap-1">{t.has_photo ? <Button size="sm" variant="outline" onClick={async () => setPhoto((await c.api('GET', `/api/hr/tasks/${t.id}/photo`)).photo)}>📷 photo</Button> : null}
                        {c.p('tasks.verify') && t.status === 'done' && <><Button size="sm" onClick={() => void act(t, 'verify')}>✔ OK</Button><Button size="sm" variant="outline" onClick={() => void act(t, 'redo')}>↺ Redo</Button></>}
                        {c.p('tasks.assign') && <Button size="sm" variant="ghost" onClick={() => setForm({ ...t, days: [t.day] })}>✏️</Button>}
                        {c.p('tasks.assign') && <Button size="sm" variant="ghost" className="text-destructive" onClick={async () => { if (await c.confirm({ title: 'Delete this task?', confirmLabel: 'Delete' })) { await c.api('DELETE', `/api/hr/tasks/${t.id}`); await c.reload(); } }}>🗑</Button>}</span>
                </div>)}</Card>)}</div>
            {form && <TaskForm c={c} t={form} onClose={() => setForm(null)} />}
            {lib && <LibTasks onPick={fromLib} onClose={() => setLib(false)} />}
            {photo && <Dialog open onOpenChange={() => setPhoto(null)}><DialogContent><img src={photo} alt="Proof" className="w-full rounded-xl" /></DialogContent></Dialog>}
        </div>
    );
}
function TaskForm({ c, t, onClose }: { c: Ctx; t: Row; onClose: () => void }) {
    const [f, setF] = useState<Row>({ ...t, checklistText: (t.checklist || []).join('\n'), repeatTo: '' }), [err, setErr] = useState('');
    const set = (k: string, v: unknown) => setF(p => ({ ...p, [k]: v }));
    const role = (id: number) => c.roles.find(r => r.id === id);
    async function save() {
        const days = f.id ? [f.day] : f.repeatTo && f.repeatTo > f.day ? daysBetween(f.day, f.repeatTo) : [f.day];
        const b = { site: c.siteId, ...f, days, checklist: String(f.checklistText || '').split('\n').map((x: string) => x.trim()).filter(Boolean) };
        try { if (f.id) await c.api('PUT', `/api/hr/tasks/${f.id}`, b); else await c.api('POST', '/api/hr/tasks', b); await c.reload(); onClose(); } catch (e: any) { setErr(e.message); }
    }
    return <Dialog open onOpenChange={onClose}><DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto">
        <DialogHeader><DialogTitle>{f.id ? 'Edit task' : 'New task'}</DialogTitle><DialogDescription>Write it short. Add the Bangla words if you can — the check-in page shows them first.</DialogDescription></DialogHeader>
        <div className="grid gap-2">
            <Input placeholder="Task (English), e.g. Clean the 7th floor corridor" value={f.title ?? ''} onChange={e => set('title', e.target.value)} />
            <Input placeholder="Task (Bangla)" value={f.title_local ?? ''} onChange={e => set('title_local', e.target.value)} />
            <div className="grid grid-cols-2 gap-2"><Input placeholder="Where (📍 place)" value={f.place ?? ''} onChange={e => set('place', e.target.value)} /><Input type="time" value={f.due ?? ''} onChange={e => set('due', e.target.value)} /></div>
            <div className="grid grid-cols-3 gap-2"><label className="grid gap-1 text-xs font-semibold">Day<Input type="date" value={f.day} onChange={e => set('day', e.target.value)} /></label>
                {!f.id && <label className="grid gap-1 text-xs font-semibold">Repeat daily until<Input type="date" value={f.repeatTo} onChange={e => set('repeatTo', e.target.value)} /></label>}
                <label className="grid gap-1 text-xs font-semibold">Minutes it should take<Input type="number" min={0} value={f.minutes ?? ''} onChange={e => set('minutes', Number(e.target.value))} /></label></div>
            <div className="flex flex-wrap gap-3 text-sm"><select className={sel} value={f.priority} onChange={e => set('priority', e.target.value)}><option value="high">⚠ Urgent</option><option value="normal">Normal</option><option value="low">Low</option></select>
                <label className="flex items-center gap-2"><input type="checkbox" checked={!!f.need_photo} onChange={e => set('need_photo', e.target.checked)} />📷 Photo when done</label></div>
            <Textarea placeholder="Details" value={f.details ?? ''} onChange={e => set('details', e.target.value)} />
            <Textarea placeholder="Checklist — one step a line" value={f.checklistText} onChange={e => set('checklistText', e.target.value)} />
            <div className="grid gap-1"><b className="text-xs">Who does it</b>{c.groups(c.active, s => s).map(g => { const gids = g.items.map(s => s.id), allOn = gids.every(id => f.staff_ids.includes(id)); return <div key={g.dept} className="grid gap-1"><span className="flex items-center gap-2 text-xs font-bold text-primary">{g.dept || 'No department'}<button type="button" className="font-normal text-muted-foreground underline" onClick={() => set('staff_ids', allOn ? f.staff_ids.filter((x: number) => !gids.includes(x)) : [...new Set([...f.staff_ids, ...gids])])}>{allOn ? 'none' : 'all'}</button></span><div className="flex flex-wrap gap-1.5">{g.items.map(s => { const on = f.staff_ids.includes(s.id); return <button key={s.id} type="button" onClick={() => set('staff_ids', on ? f.staff_ids.filter((x: number) => x !== s.id) : [...f.staff_ids, s.id])}
                className={cn('flex items-center gap-1.5 rounded-full border px-2 py-1 text-xs', on && 'border-primary bg-primary/10 font-semibold')}><Face s={s} cls="size-5" />{s.name}{role(s.role_id) ? ` · ${role(s.role_id)!.title}` : ''}</button>; })}</div></div>; })}</div>
            {!f.id && c.roles.length > 0 && <div className="text-xs"><b>From a job role's duties:</b> {c.roles.map(r => <button key={r.id} type="button" className="ml-1 text-primary underline" onClick={() => set('checklistText', (r.duties || []).join('\n'))}>{r.title}</button>)}</div>}
        </div>
        {err && <p className="text-sm text-destructive">{err}</p>}
        <div className="flex justify-end gap-2"><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={() => void save()}>Save</Button></div>
    </DialogContent></Dialog>;
}

/* ------------------------------ roles ------------------------------ */
function Setup(c: Ctx) {
    const [sh, setSh] = useState<Row | null>(null), [ro, setRo] = useState<Row | null>(null), [lib, setLib] = useState(false);
    const saveShift = async () => { const r = sh!.id ? await c.api('PUT', `/api/hr/shifts/${sh!.id}`, sh) : await c.api('POST', '/api/hr/shifts', { site: c.siteId, ...sh }); c.setD({ ...c.D, ...r }); setSh(null); };
    const saveRole = async () => { const b = { ...ro, duties: String(ro!.dutiesText || '').split('\n').map((x: string) => x.trim()).filter(Boolean) }; const r = ro!.id ? await c.api('PUT', `/api/hr/roles/${ro!.id}`, b) : await c.api('POST', '/api/hr/roles', { site: c.siteId, ...b }); c.setD({ ...c.D, ...r }); setRo(null); };
    const usedBy = (pick: (s: Row) => boolean) => c.groups(c.active.filter(pick), s => s).map(g => `${g.dept || 'No department'} ${g.items.length}`).join(' · ');
    return (
        <div className="grid gap-4 lg:grid-cols-2">
            <Card className="content-start gap-2 p-4 lg:col-span-2"><h2 className="font-bold">🏢 Department by department</h2>
                <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">{c.groups(c.active, s => s).map(g => {
                    const count = (key: string) => { const m = new Map<number, number>(); for (const s of g.items) if (s[key]) m.set(s[key], (m.get(s[key]) || 0) + 1); return [...m]; };
                    return <div key={g.dept} className="grid content-start gap-1 rounded-lg border p-3 text-sm"><b className="font-serif text-base text-primary">{g.dept || 'No department'} <span className="font-sans text-xs font-normal text-muted-foreground">· {g.items.length} people</span></b>
                        <span><b className="text-xs uppercase text-muted-foreground">Hours </b>{[...g.items.reduce<Map<string, number>>((m, s) => { const h = hoursText(usualHours(s)); if (h) m.set(h, (m.get(h) || 0) + 1); return m; }, new Map<string, number>())].map(([h, n]) => <span key={h} className="mr-1 inline-block rounded border px-1.5 text-xs">🕒 {h} · {n}</span>)}{g.items.some(s => !usualHours(s)) && <span className="text-xs text-amber-700">{g.items.filter(s => !usualHours(s)).length} without hours</span>}</span>
                        <span><b className="text-xs uppercase text-muted-foreground">Roles </b>{count('role_id').map(([id, n]) => <span key={id} className="mr-1 inline-block rounded border px-1.5 text-xs">{c.roles.find(r => r.id === id)?.title || '?'} · {n}</span>)}{g.items.some(s => !s.role_id) && <span className="text-xs text-muted-foreground">{g.items.filter(s => !s.role_id).length} without a role</span>}</span>
                    </div>; })}</div>
                <p className="text-xs text-muted-foreground">Give people their working hours and role on Staff (✏️). The department order is in Settings.</p></Card>
            <Card className="content-start gap-2 p-4"><div className="flex items-center justify-between"><h2 className="font-bold">Job roles and their duties</h2>{c.p('settings') && <span className="flex gap-1"><Button size="sm" variant="outline" onClick={() => setLib(true)}>📚 Add from the library</Button><Button size="sm" onClick={() => setRo({ title: '', duties: [], dutiesText: '' })}>➕ Role</Button></span>}</div>
                {c.roles.map(r => <div key={r.id} className="grid gap-1 rounded-lg border p-2 text-sm"><span className="flex items-center gap-2"><b>{r.title}</b>{r.title_local && <span className="text-muted-foreground">{r.title_local}</span>}
                    {c.p('settings') && <span className="ml-auto flex gap-1"><Button size="sm" variant="ghost" onClick={() => setRo({ ...r, dutiesText: (r.duties || []).join('\n') })}>✏️</Button><Button size="sm" variant="ghost" onClick={async () => c.setD({ ...c.D, ...(await c.api('DELETE', `/api/hr/roles/${r.id}`)) })}>🗑</Button></span>}</span>
                    {(r.duties || []).length > 0 && <ul className="list-disc pl-5 text-muted-foreground">{r.duties.map((d: string, i: number) => <li key={i}>{d}</li>)}</ul>}
                    <small className="text-muted-foreground">{c.staff.filter(s => s.role_id === r.id && s.active).length} people{usedBy(p => p.role_id === r.id) ? ` — ${usedBy(p => p.role_id === r.id)}` : ''}</small></div>)}
                {!c.roles.length && <p className="text-sm text-muted-foreground">E.g. Room cleaner, Laundry, Kitchen helper, Driver, Security — each with its daily duties (they become task checklists).</p>}</Card>
            {sh && <Dialog open onOpenChange={() => setSh(null)}><DialogContent className="max-w-sm"><DialogHeader><DialogTitle>Shift</DialogTitle></DialogHeader>
                <Input value={sh.name} onChange={e => setSh({ ...sh, name: e.target.value })} placeholder="Name" />
                <div className="grid grid-cols-2 gap-2"><label className="grid gap-1 text-xs">Start<Input type="time" value={sh.start} onChange={e => setSh({ ...sh, start: e.target.value })} /></label><label className="grid gap-1 text-xs">End<Input type="time" value={sh.end} onChange={e => setSh({ ...sh, end: e.target.value })} /></label>
                    <label className="grid gap-1 text-xs">Break (min)<Input type="number" value={sh.break_min} onChange={e => setSh({ ...sh, break_min: Number(e.target.value) })} /></label><label className="grid gap-1 text-xs">Grace before “late” (min)<Input type="number" value={sh.grace_min} onChange={e => setSh({ ...sh, grace_min: Number(e.target.value) })} /></label></div>
                <div className="flex flex-wrap gap-1">{DOW.map((d, i) => <button key={d} type="button" className={cn('rounded border px-2 py-1 text-xs', sh.days.includes(i) && 'border-primary bg-primary/10 font-bold')} onClick={() => setSh({ ...sh, days: sh.days.includes(i) ? sh.days.filter((x: number) => x !== i) : [...sh.days, i] })}>{d}</button>)}</div>
                <label className="flex items-center gap-2 text-sm">Colour <input type="color" value={sh.color} onChange={e => setSh({ ...sh, color: e.target.value })} /></label>
                <Button onClick={() => void saveShift()}>Save</Button></DialogContent></Dialog>}
            {ro && <Dialog open onOpenChange={() => setRo(null)}><DialogContent className="max-w-md"><DialogHeader><DialogTitle>Job role</DialogTitle></DialogHeader>
                <Input value={ro.title} onChange={e => setRo({ ...ro, title: e.target.value })} placeholder="Title, e.g. Room cleaner" />
                <Input value={ro.title_local ?? ''} onChange={e => setRo({ ...ro, title_local: e.target.value })} placeholder="Title (Bangla)" />
                <Textarea className="min-h-40" value={ro.dutiesText} onChange={e => setRo({ ...ro, dutiesText: e.target.value })} placeholder={'Duties — one a line, e.g.\nMake the beds\nEmpty the bins\nClean the bathroom'} />
                <Input value={ro.skills ?? ''} onChange={e => setRo({ ...ro, skills: e.target.value })} placeholder="Skills needed" />
                <Button onClick={() => void saveRole()}>Save</Button></DialogContent></Dialog>}
            {lib && <LibRoles c={c} onClose={() => setLib(false)} />}
        </div>
    );
}

/* ------------------------------ housekeeping: room cleaning logs ------------------------------ */
const CLEAN: Record<string, string> = { bed: '🛏️', bath: '🚿', towels: '🧺', trash: '🗑️', floor: '🧹', dust: '🪟', amenities: '🧴', water: '💧' };
const FACES = ['', '😡', '🙁', '😐', '🙂', '😍'];
function RoomLogs(c: Ctx) {
    const [r, setR] = useState({ from: c.today, to: c.today }), [logs, setLogs] = useState<Row[] | null>(null), [err, setErr] = useState(''), [pic, setPic] = useState<Row | null>(null);
    useEffect(() => { setLogs(null); void c.api('GET', `/api/hr/room-logs?site=${c.siteId}&from=${r.from}&to=${r.to}`).then(x => setLogs(x.logs), e => setErr(e.message)); }, [r.from, r.to, c.siteId]);   // eslint-disable-line react-hooks/exhaustive-deps
    const who = (id: number) => c.all.find(s => s.id === id);
    const list = (logs || []).filter(l => c.ids.has(l.staff_id) || c.deptSel === '*');
    const rated = list.filter(l => l.rating);
    const open = async (l: Row) => setPic({ l, ...(await c.api('GET', `/api/hr/room-logs/${l.id}`)) });
    return (
        <div className="grid gap-3">
            <div className="flex flex-wrap items-end gap-2">
                <label className="grid gap-1 text-xs font-semibold">From<Input type="date" value={r.from} onChange={e => setR({ ...r, from: e.target.value || r.from })} /></label>
                <label className="grid gap-1 text-xs font-semibold">To<Input type="date" value={r.to} onChange={e => setR({ ...r, to: e.target.value || r.to })} /></label>
                <Button variant="outline" onClick={() => csv(`room_cleaning_${r.from}_${r.to}.csv`, [['Time', 'Building', 'Room', 'By', 'Department', 'Done', 'Guest', 'Guest phone', 'Rating', 'Feedback', 'Signed'], ...list.map(l => [l.at.replace('T', ' '), l.building, l.room, who(l.staff_id)?.name || '', deptOf(who(l.staff_id)), l.items.join(' '), l.guest_name, l.guest_phone, l.rating || '', l.feedback, l.has_sign ? 'yes' : ''])])}>⬇️ CSV</Button>
            </div>
            <div className="flex flex-wrap gap-2"><Kpi v={list.length} l="Rooms cleaned" /><Kpi v={rated.length ? (rated.reduce((n, l) => n + l.rating, 0) / rated.length).toFixed(1) + ' ⭐' : '—'} l={`Guest rating (${rated.length})`} /><Kpi v={list.filter(l => l.has_sign).length} l="Signed by the guest" />
                <Kpi v={list.filter(l => l.rating && l.rating <= 2).length} l="Unhappy guests" tone="border-red-300" /></div>
            {err && <p className="text-sm text-destructive">{err}</p>}
            {!logs ? <SkLines /> : !list.length ? <p className="text-sm text-muted-foreground">No rooms logged in these dates. Housekeeping staff log rooms on the check-in page / HRM app (🧹 Room cleaning log).</p> :
            <Card className="overflow-x-auto p-0"><table className="w-full text-sm">
                <thead className="bg-muted/60 text-left"><tr><th className="p-2">Time</th><th className="p-2">Room</th><th className="p-2">By</th><th className="p-2">Done</th><th className="p-2">Guest</th><th className="p-2">Feedback</th><th className="p-2"></th></tr></thead>
                <tbody>{c.groups(list, l => who(l.staff_id)).flatMap(g => [<DeptRow key={'d' + g.dept} d={g.dept} span={7}>{g.items.length} rooms</DeptRow>, ...g.items.map(l => <tr key={l.id} className={cn('border-t', l.rating && l.rating <= 2 && 'bg-red-50 dark:bg-red-950/30')}>
                    <td className="p-2 whitespace-nowrap">{r.from !== r.to ? fmtDay(l.day) + ' ' : ''}{l.at.slice(11, 16)}</td><td className="p-2"><b>{l.room}</b> <small className="text-muted-foreground">{l.building}</small></td>
                    <td className="p-2">{who(l.staff_id)?.name || '?'}</td><td className="p-2 text-lg" title={l.items.join(', ')}>{l.items.map((x: string) => CLEAN[x] || x).join(' ') || '—'}</td>
                    <td className="p-2">{l.guest_name || ''}{l.guest_phone ? <small className="block text-muted-foreground">{l.guest_phone}</small> : null}</td>
                    <td className="p-2">{l.rating ? <span className="text-xl">{FACES[l.rating]}</span> : ''} {l.feedback}</td>
                    <td className="p-2 whitespace-nowrap">{(l.has_sign || l.has_photo) ? <Button size="sm" variant="outline" onClick={() => void open(l)}>{l.has_sign ? '✍️' : ''}{l.has_photo ? '📷' : ''} View</Button> : null}
                        {c.p('settings') && <Button size="sm" variant="ghost" className="text-destructive" onClick={async () => { if (await c.confirm({ title: `Delete the log of room ${l.room}?`, confirmLabel: 'Delete' })) { await c.api('DELETE', `/api/hr/room-logs/${l.id}`); setR({ ...r }); } }}>✕</Button>}</td></tr>)])}</tbody>
            </table></Card>}
            {pic && <Dialog open onOpenChange={() => setPic(null)}><DialogContent className="max-w-md"><DialogHeader><DialogTitle>Room {pic.l.room} · {pic.l.at.replace('T', ' ')}</DialogTitle></DialogHeader>
                {pic.signature && <><b className="text-sm">Guest's signature{pic.l.guest_name ? ` — ${pic.l.guest_name}` : ''}</b><img src={pic.signature} alt="Signature" className="w-full rounded-lg border bg-white" /></>}
                {pic.photo && <><b className="text-sm">Photo</b><img src={pic.photo} alt="Room" className="w-full rounded-lg" /></>}</DialogContent></Dialog>}
        </div>
    );
}

/* ------------------------------ HRM access: roles and permissions per login ------------------------------ */
const PERM_LABEL: Record<string, string> = { 'staff.view': '👥 See staff', 'staff.edit': '✏️ Add / edit staff, enroll faces', 'staff.delete': '🗑 Delete staff', 'bio.view': '🪪 See biodata (Iqama, e-mail, dates)',
    'attendance.view': '🕒 See attendance', 'attendance.edit': '✍️ Add / remove punches', 'roster.edit': '🗓️ Change the roster', 'leave.approve': '🤒 Approve leave', 'tasks.assign': '📋 Give tasks',
    'tasks.verify': '✔ Check tasks', 'rooms.view': '🧹 See room cleaning', settings: '⚙️ HRM settings, roles, machines', access: '🔐 Manage HRM access' };
const ROLE_LABEL: Record<string, string> = { default: 'Default (as before)', admin: 'HRM admin — everything', manager: 'Manager', supervisor: 'Supervisor', viewer: 'Viewer', none: 'No HRM access', custom: 'Custom…' };
function Access(c: Ctx) {
    const [A, setA] = useState<Row | null>(null), [err, setErr] = useState(''), [edit, setEdit] = useState<Row | null>(null);
    const load = () => c.api('GET', `/api/hr/access?site=${c.siteId}`).then(setA, (e: any) => setErr(e.message));
    useEffect(() => { void load(); }, [c.siteId]);   // eslint-disable-line react-hooks/exhaustive-deps
    if (!A) return err ? <p className="text-sm text-destructive">{err}</p> : <SkLines />;
    const row = (id: number) => A.access.find((x: Row) => x.desk_id === id);
    const permsOf = (d: Row) => { const r = row(d.id); if (d.role === 'admin') return A.perms; if (!r) return d.role === 'viewer' ? A.roles.viewer : A.perms.filter((x: string) => x !== 'access'); return r.role === 'custom' ? r.perms : A.roles[r.role] || []; };
    const allDepts = [...new Set([...(c.D.settings.depts || []), ...c.depts])].filter(Boolean) as string[];
    async function save() {
        try { await c.api('PUT', '/api/hr/access', { site: c.siteId, desk_id: edit!.d.id, role: edit!.role, depts: edit!.depts, perms: edit!.perms }); setEdit(null); await load(); } catch (e: any) { setErr(e.message); }
    }
    return (
        <div className="grid gap-3">
            <p className="text-sm text-muted-foreground">Who may do what in HRM, and for which departments. A login limited to departments sees only those people — on every tab and in the reports. PMS admins are always HRM admins. A login with no setting here keeps what it had: a desk does everything except this page, a read-only login only looks.</p>
            {err && <p className="text-sm text-destructive">{err}</p>}
            <Card className="overflow-x-auto p-0"><table className="w-full text-sm">
                <thead className="bg-muted/60 text-left"><tr><th className="p-2">PMS login</th><th className="p-2">HRM role</th><th className="p-2">Departments</th><th className="p-2">Can</th><th className="p-2"></th></tr></thead>
                <tbody>{A.desks.map((d: Row) => { const r = row(d.id), isAdmin = d.role === 'admin'; return <tr key={d.id} className="border-t align-top">
                    <td className="p-2"><b>{d.name}</b><small className="block text-muted-foreground">PMS {d.role}{d.site !== c.siteId ? ` · ${d.site}` : ''}</small></td>
                    <td className="p-2">{isAdmin ? 'HRM admin (PMS admin)' : ROLE_LABEL[r?.role || 'default']}</td>
                    <td className="p-2">{isAdmin || !r?.depts ? 'All' : r.depts.join(', ')}</td>
                    <td className="p-2 text-xs text-muted-foreground">{permsOf(d).length === A.perms.length ? 'Everything' : permsOf(d).map((x: string) => PERM_LABEL[x]?.split(' ')[0]).join(' ')}</td>
                    <td className="p-2">{!isAdmin && <Button size="sm" variant="outline" onClick={() => setEdit({ d, role: r?.role || 'default', depts: r?.depts || [], perms: r?.role === 'custom' ? r.perms : permsOf(d) })}>✏️</Button>}</td></tr>; })}</tbody>
            </table></Card>
            {edit && <Dialog open onOpenChange={() => setEdit(null)}><DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto"><DialogHeader><DialogTitle>HRM access — {edit.d.name}</DialogTitle><DialogDescription>Choose a role, then (optional) limit it to departments.</DialogDescription></DialogHeader>
                <select className={sel} value={edit.role} onChange={e => { const role = e.target.value; setEdit({ ...edit, role, perms: role === 'custom' ? edit.perms : role === 'default' ? A.perms.filter((x: string) => x !== 'access') : A.roles[role] || [] }); }}>
                    {Object.entries(ROLE_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
                <div className="grid gap-1"><b className="text-xs">Departments ({edit.depts.length ? edit.depts.length : 'all'})</b><span className="flex flex-wrap gap-1.5">{allDepts.map(dp => { const on = edit.depts.includes(dp);
                    return <button key={dp} type="button" onClick={() => setEdit({ ...edit, depts: on ? edit.depts.filter((x: string) => x !== dp) : [...edit.depts, dp] })} className={cn('rounded-full border px-2.5 py-1 text-xs', on && 'border-primary bg-primary/10 font-bold')}>{on ? '✓ ' : ''}{dp}</button>; })}</span>
                    <small className="text-muted-foreground">None ticked = all departments.</small></div>
                <div className="grid gap-1"><b className="text-xs">Permissions {edit.role !== 'custom' && <span className="font-normal text-muted-foreground">(the role's — choose “Custom…” to tick your own)</span>}</b>
                    {A.perms.map((x: string) => <label key={x} className="flex items-center gap-2 text-sm"><input type="checkbox" disabled={edit.role !== 'custom'} checked={edit.perms.includes(x)} onChange={e => setEdit({ ...edit, perms: e.target.checked ? [...edit.perms, x] : edit.perms.filter((y: string) => y !== x) })} />{PERM_LABEL[x] || x}</label>)}</div>
                <Button onClick={() => void save()}>Save</Button></DialogContent></Dialog>}
        </div>
    );
}

/* ------------------------------ settings and the public link ------------------------------ */
function Settings(c: Ctx) {
    const s = c.D.settings;
    const [f, setF] = useState<Row>({ lat: s.geo.lat ?? '', lng: s.geo.lng ?? '', radius: s.geo.radius ?? 200, code: s.geo.code ?? '', faceMax: s.faceMax, otRate: s.otRate, depts: (s.depts || []).join('\n'), lang: s.lang || 'bn', roomDepts: s.roomDepts || ['Housekeeping'], bioNudge: s.bioNudge !== false, graceMin: s.graceMin ?? 10, dupMin: s.dupMin ?? 15, requestDepts: s.requestDepts || ['Housekeeping'], mail: { on: false, checkin: true, checkout: true, absent: true, leave: true, task: true, iqama: true, absentAfter: 120, ...(s.mail || {}), cc: (s.mail?.cc || []).join('\n') } }), [msg, setMsg] = useState('');
    const [testTo, setTestTo] = useState(''), [testMsg, setTestMsg] = useState(''), [mails, setMails] = useState<Row[] | null>(null);
    const mailOut = () => ({ ...f.mail, cc: String(f.mail.cc || '').split(/[\s,;]+/).map((x: string) => x.trim()).filter(Boolean) });
    const setMail = (k: string, v: unknown) => setF({ ...f, mail: { ...f.mail, [k]: v } });
    const sendTest = async () => { setTestMsg('Sending…'); try { await c.api('POST', '/api/hr/mail-test', { site: c.siteId, to: testTo }); setTestMsg('✅ Sent — check the inbox (and spam).'); } catch (e: any) { setTestMsg('❌ ' + e.message); } };
    const loadMails = async () => { try { setMails((await c.api('GET', `/api/hr/mail-log?site=${c.siteId}`)).mails); } catch (e: any) { setTestMsg(e.message); } };
    const deptList = String(f.depts || '').split('\n').map((x: string) => x.trim()).filter(Boolean);
    const save = async () => { try { c.setD({ ...c.D, ...(await c.api('PUT', '/api/hr/settings', { site: c.siteId, faceMax: f.faceMax, otRate: f.otRate, depts: deptList, lang: f.lang, roomDepts: f.roomDepts, bioNudge: f.bioNudge, graceMin: f.graceMin, dupMin: f.dupMin, requestDepts: f.requestDepts, mail: mailOut() })) }); setMsg('Saved.'); } catch (e: any) { setMsg(e.message); } };
    const missing = [...new Set(c.all.filter(x => x.active).map(deptOf).filter(d => d && !deptList.some(o => o.toLowerCase() === d.toLowerCase())))];
    return (
        <div className="grid gap-4 lg:grid-cols-2">
            <Card className="content-start gap-3 p-4"><h2 className="font-bold">Rules</h2>
                <label className="grid gap-1 text-xs font-semibold">Face match strictness (lower = stricter; 0.5 is standard)<Input type="number" step={0.01} min={0.35} max={0.65} value={f.faceMax} onChange={e => setF({ ...f, faceMax: Number(e.target.value) })} /></label>
                <label className="grid gap-1 text-xs font-semibold">Punching machine: a repeat punch within this many minutes is not counted (double scans)<Input type="number" min={0} max={240} value={f.dupMin} onChange={e => setF({ ...f, dupMin: Number(e.target.value) })} /></label>
                <p className="text-xs text-muted-foreground">IN or OUT is worked out from each person's working hours: a punch in the first half of their From – To is an IN, in the second half an OUT. After changing hours or this window, press “🧮 Work out in / out again” on the machine below.</p>
                <label className="grid gap-1 text-xs font-semibold">Late after (minutes past the From time)<Input type="number" min={0} max={120} value={f.graceMin} onChange={e => setF({ ...f, graceMin: Number(e.target.value) })} /></label>
                <div className="grid gap-2"><label className="grid gap-1 text-xs font-semibold">Overtime pay rate (× hourly)<Input type="number" step={0.25} value={f.otRate} onChange={e => setF({ ...f, otRate: Number(e.target.value) })} /></label></div>
                <p className="text-xs text-muted-foreground">Saudi Labour Law: at least 21 days' annual leave (30 after 5 years; set in each person's profile), overtime paid at the hourly wage plus 50% (×1.5), normally up to 8 hours a day / 48 a week.</p>
                <h2 className="mt-2 font-bold">🗣️ Staff page &amp; app</h2>
                <label className="grid gap-1 text-xs font-semibold">Language of the check-in page / app (a person can choose their own)<select className={sel} value={f.lang} disabled={!c.p('settings')} onChange={e => setF({ ...f, lang: e.target.value })}>
                    <option value="bn">বাংলা Bengali (with English)</option><option value="en">English</option><option value="ur">اردو Urdu (with English)</option><option value="ar">العربية Arabic (with English)</option></select></label>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.bioNudge} disabled={!c.p('settings')} onChange={e => setF({ ...f, bioNudge: e.target.checked })} />Ask staff once a day to fill in their details (phone, Iqama, dates) until they do</label>
                <div className="grid gap-1 text-xs font-semibold">🧹 Room cleaning log — for these departments<span className="flex flex-wrap gap-1.5">{[...new Set([...deptList, ...c.depts])].filter(Boolean).map(d => { const on = f.roomDepts.some((x: string) => x.toLowerCase() === d.toLowerCase());
                    return <button key={d} type="button" disabled={!c.p('settings')} onClick={() => setF({ ...f, roomDepts: on ? f.roomDepts.filter((x: string) => x.toLowerCase() !== d.toLowerCase()) : [...f.roomDepts, d] })} className={cn('rounded-full border px-2.5 py-1 text-xs', on && 'border-primary bg-primary/10 font-bold')}>{on ? '✓ ' : ''}{d}</button>; })}</span></div>
                <div className="grid gap-1 text-xs font-semibold">🛎️ Guest &amp; staff requests (Rooms → Maintenance &amp; services) — the HRM app rings these departments<span className="flex flex-wrap gap-1.5">{[...new Set([...deptList, ...c.depts])].filter(Boolean).map(d => { const on = f.requestDepts.some((x: string) => x.toLowerCase() === d.toLowerCase());
                    return <button key={d} type="button" disabled={!c.p('settings')} onClick={() => setF({ ...f, requestDepts: on ? f.requestDepts.filter((x: string) => x.toLowerCase() !== d.toLowerCase()) : [...f.requestDepts, d] })} className={cn('rounded-full border px-2.5 py-1 text-xs', on && 'border-primary bg-primary/10 font-bold')}>{on ? '✓ ' : ''}{d}</button>; })}</span></div>
                <h2 className="mt-2 font-bold">🏢 Departments — in this order</h2>
                <p className="text-xs text-muted-foreground">Every HRM view lists people department by department, in this order (one a line). A person's department is on Staff (✏️).</p>
                <Textarea className="min-h-48 font-mono text-sm" value={f.depts} onChange={e => setF({ ...f, depts: e.target.value })} disabled={!c.p('settings')} />
                {missing.length > 0 && <p className="text-xs text-amber-700">Not in the list (shown after it): {missing.join(', ')} {c.p('settings') && <button type="button" className="text-primary underline" onClick={() => setF({ ...f, depts: [...deptList, ...missing].join('\n') })}>add them</button>}</p>}
                {c.p('settings') && <Button onClick={() => void save()}>Save settings</Button>}<span className="text-sm text-muted-foreground">{msg}</span></Card>
            <Card className="content-start gap-3 p-4"><h2 className="font-bold">✉️ E-mail notifications</h2>
                <p className={cn('rounded-md px-2.5 py-1.5 text-xs font-semibold', c.D.mail_ready ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200' : 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200')}>
                    {c.D.mail_ready ? '✅ The sender (Gmail, “PMS”) is set up.' : '⚠️ The sender is not set up yet: the Gmail address and its app password go in the Worker secrets SMTP_USER and SMTP_PASS.'}</p>
                <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={!!f.mail.on} disabled={!c.p('settings')} onChange={e => setMail('on', e.target.checked)} />Send e-mails</label>
                <p className="text-xs text-muted-foreground">Each person gets their own e-mails at the address in their biodata (Staff ✏️ or what they filled in on the app). People without an e-mail get none — the HR copies below still do.</p>
                <div className="grid gap-1.5 text-sm">{([['checkin', '✅ Check-in — the time and minutes late'], ['checkout', '🏁 Check-out — the hours worked'], ['absent', '❌ Absent — no check-in some time after the From time'], ['leave', '🌴 Leave approved / not approved'], ['task', '📋 A new task'], ['iqama', '🪪 Iqama expiring (30 and 7 days before)']] as const).map(([k, l]) =>
                    <label key={k} className="flex items-center gap-2"><input type="checkbox" checked={f.mail[k] !== false} disabled={!c.p('settings') || !f.mail.on} onChange={e => setMail(k, e.target.checked)} />{l}</label>)}</div>
                <label className="grid gap-1 text-xs font-semibold">“Absent” is sent this many minutes after the From time with no check-in (not on leave or a day off)<Input type="number" min={15} max={720} value={f.mail.absentAfter} disabled={!c.p('settings')} onChange={e => setMail('absentAfter', Number(e.target.value))} /></label>
                <label className="grid gap-1 text-xs font-semibold">HR copies — these addresses get a copy of every e-mail (one a line)<Textarea className="min-h-20 font-mono text-sm" value={f.mail.cc} disabled={!c.p('settings')} onChange={e => setMail('cc', e.target.value)} placeholder="hr@example.com" /></label>
                {c.p('settings') && <Button onClick={() => void save()}>Save settings</Button>}
                {c.p('settings') && <div className="flex flex-wrap items-center gap-2 border-t pt-3"><Input className="max-w-64" type="email" value={testTo} onChange={e => setTestTo(e.target.value)} placeholder="Send a test to…" /><Button variant="outline" disabled={!testTo} onClick={() => void sendTest()}>Send a test e-mail</Button>
                    <Button variant="ghost" onClick={() => void loadMails()}>Last e-mails</Button><span className="text-sm">{testMsg}</span></div>}
                {mails && <div className="max-h-72 overflow-auto rounded border text-xs">{mails.length ? mails.map(x => <div key={x.id} className="flex gap-2 border-b px-2 py-1"><span className="w-28 shrink-0 text-muted-foreground">{String(x.created_at).slice(5, 16).replace('T', ' ')}</span><span className="flex-1">{x.subject}<span className="block text-muted-foreground">{[x.to_addr, x.cc].filter(Boolean).join(', ')}</span></span><span className={cn('shrink-0 font-semibold', x.sent_at ? 'text-emerald-700' : x.error ? 'text-red-700' : 'text-amber-700')} title={x.error || ''}>{x.sent_at ? 'sent' : x.error ? (x.tries >= 3 ? 'failed' : 'retrying') : 'waiting'}</span></div>) : <p className="p-2 text-muted-foreground">No e-mails yet.</p>}</div>}
            </Card>
            <Card className="content-start gap-3 p-4 lg:col-span-2"><h2 className="font-bold">📲 The HRM app (Android)</h2>
                <p className="text-sm text-muted-foreground">Staff install it on their own phone: check in / out by face, ask for leave, and new tasks pop up over the screen (📷 photo optional, ✅ done). Icons and Bangla first — for staff who cannot read.
                    Download page: <a className="font-semibold text-primary underline" href="/hrm/downloads/" target="_blank" rel="noopener">pms.raajsoftware.com/hrm/downloads</a> (it has a QR code to show staff).</p>
                <p className="text-xs text-muted-foreground">{c.all.filter(x => x.app_seen).length} of {c.all.filter(x => x.active).length} staff use the app. A person's phone is linked the first time they scan their face in the app and press “Yes, my phone”.</p></Card>
            <Card className="content-start gap-3 p-4"><h2 className="font-bold">📱 The check-in page</h2><PublicLink siteId={c.siteId} big />
                <ol className="list-decimal space-y-1 pl-5 text-sm text-muted-foreground"><li>Add each person on Staff and <b>Enroll face</b> in person — five looks (front, left, right, up, down), captured by themselves.</li><li>Put the QR poster at the staff entrance. They open it on their own phone (or a phone at the gate) and press <b>Scan your face</b>: no PIN — the face says who it is. Attendance itself (in / out) comes from the punching machine — the page and app are for tasks, leave, the room log and their own dashboard.</li><li>Refused attempts (wrong face, no blink, outside the circle) are kept with the selfie on Attendance.</li></ol>
                <p className="text-xs text-muted-foreground">Faces and selfies are personal data: tell staff what is taken and why (attendance only), keep it to that, and remove people when they leave.</p></Card>
        </div>
    );
}
function PublicLink({ siteId, big }: { siteId: string; big?: boolean }) {
    const url = new URL(`hr/?site=${siteId}`, location.href.split('#')[0]).href;
    const [svg, setSvg] = useState('');
    useEffect(() => {
        if (!big) return;
        const draw = () => { const q = (window as any).qrcode(0, 'M'); q.addData(url); q.make(); setSvg(q.createSvgTag({ cellSize: 6, margin: 2 })); };
        if ((window as any).qrcode) draw(); else { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js'; s.onload = draw; document.head.appendChild(s); }
    }, [big, url]);
    const poster = () => { const w = window.open('', '_blank'); if (!w) return; w.document.write(`<html><body style="font-family:PmsIcons,system-ui;text-align:center;padding:40px"><h1 style="font-size:48px;margin:0">হাজিরা · Attendance</h1><p style="font-size:24px">ফোনের ক্যামেরা দিয়ে স্ক্যান করুন<br>Scan with your phone camera</p><div style="display:inline-block;transform:scale(1.6);margin:60px">${svg}</div><p style="font-size:22px">১. আপনার নম্বর দিন · Type your number<br>২. ক্যামেরার দিকে তাকান, পলক ফেলুন · Look and blink<br>৩. কাজের তালিকা দেখুন · See your tasks</p><p style="font-size:14px;color:#555">${url}</p><script>setTimeout(()=>print(),400)<\/script></body></html>`); w.document.close(); };
    if (!big) return <a className="rounded-lg border bg-card px-3 py-2 text-sm font-semibold hover:border-gold" href={url} target="_blank" rel="noopener">📱 Staff check-in page ↗</a>;
    return <div className="grid justify-items-start gap-2"><a className="break-all text-sm text-primary underline" href={url} target="_blank" rel="noopener">{url}</a>
        <div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" onClick={() => void navigator.clipboard.writeText(url)}>Copy link</Button>{svg && <Button size="sm" variant="outline" onClick={poster}>🖨 Print QR poster</Button>}</div>
        {svg && <div className="rounded-xl bg-white p-2" dangerouslySetInnerHTML={{ __html: svg }} />}</div>;
}

/* ------------------------------ the hotel library (roles and task templates) ------------------------------ */
function LibRoles({ c, onClose }: { c: Ctx; onClose: () => void }) {
    const have = new Set(c.roles.map(r => String(r.title).toLowerCase()));
    const [pick, setPick] = useState<Set<string>>(() => new Set(ROLES.filter(r => !have.has(r.title.toLowerCase())).map(r => r.title))), [busy, setBusy] = useState(''), [q, setQ] = useState('');
    const toggle = (ts: string[], on: boolean) => setPick(p => { const n = new Set(p); ts.forEach(t => (on ? n.add(t) : n.delete(t))); return n; });
    async function add() {
        const list = ROLES.filter(r => pick.has(r.title) && !have.has(r.title.toLowerCase()));
        let D = c.D;
        for (let i = 0; i < list.length; i++) { const r = list[i]; setBusy(`Adding ${i + 1} of ${list.length}…`); D = { ...D, ...(await c.api('POST', '/api/hr/roles', { site: c.siteId, title: r.title, title_local: r.bn, duties: r.duties, skills: r.skills })) }; }
        c.setD(D); onClose();
    }
    const shown = ROLES.filter(r => !q || (r.title + r.bn + r.duties.join(' ')).toLowerCase().includes(q.toLowerCase()));
    const free = (rs: LibRole[]) => rs.filter(r => !have.has(r.title.toLowerCase()));
    return <Dialog open onOpenChange={onClose}><DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader><DialogTitle>📚 Job roles from the hotel library</DialogTitle><DialogDescription>{ROLES.length} roles across {DEPTS.length} departments, each with its duties step by step. Roles you already have are greyed out.</DialogDescription></DialogHeader>
        <Input placeholder="Search…" value={q} onChange={e => setQ(e.target.value)} />
        {DEPTS.map(([id, label, bn]) => {
            const rs = shown.filter(r => r.dept === id); if (!rs.length) return null;
            const all = free(rs).length > 0 && free(rs).every(r => pick.has(r.title));
            return <div key={id} className="grid gap-1"><label className="flex items-center gap-2 text-sm font-bold"><input type="checkbox" checked={all} onChange={e => toggle(free(rs).map(r => r.title), e.target.checked)} />{label} <span className="font-normal text-muted-foreground">{bn}</span></label>
                {rs.map(r => { const got = have.has(r.title.toLowerCase()); return <label key={r.title} className={cn('ml-6 flex items-start gap-2 rounded border p-1.5 text-sm', got && 'opacity-50')}><input type="checkbox" className="mt-1" disabled={got} checked={got || pick.has(r.title)} onChange={e => toggle([r.title], e.target.checked)} />
                    <span><b>{r.title}</b> <span className="text-muted-foreground">{r.bn}</span>{got && ' · already added'}<br /><small className="text-muted-foreground">{r.duties.length} duties · {r.skills}</small></span></label>; })}</div>;
        })}
        <div className="sticky bottom-0 flex items-center justify-end gap-2 bg-background pt-2"><span className="mr-auto text-sm text-muted-foreground">{busy || `${[...pick].filter(t => !have.has(t.toLowerCase())).length} selected`}</span><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={!!busy} onClick={() => void add().catch(e => setBusy(e.message))}>Add the selected roles</Button></div>
    </DialogContent></Dialog>;
}
function LibTasks({ onPick, onClose }: { onPick: (t: LibTask) => void; onClose: () => void }) {
    const [dept, setDept] = useState(''), [q, setQ] = useState('');
    const shown = TASKS.filter(t => (!dept || t.dept === dept) && (!q || (t.title + t.bn + t.place + t.steps.join(' ')).toLowerCase().includes(q.toLowerCase())));
    const chip = (on: boolean) => cn('rounded-full border px-2 py-0.5 text-xs', on && 'border-primary bg-primary/10 font-bold');
    return <Dialog open onOpenChange={onClose}><DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
        <DialogHeader><DialogTitle>📚 Tasks from the hotel library</DialogTitle><DialogDescription>{TASKS.length} ready tasks — front of house and the back-of-house jobs nobody notices. Pick one: it opens filled in (Bangla, place, minutes, checklist); choose who does it and save.</DialogDescription></DialogHeader>
        <div className="flex flex-wrap gap-1"><button type="button" className={chip(!dept)} onClick={() => setDept('')}>All ({TASKS.length})</button>
            {DEPTS.map(([id, label]) => <button key={id} type="button" className={chip(dept === id)} onClick={() => setDept(id)}>{label} ({TASKS.filter(t => t.dept === id).length})</button>)}</div>
        <Input placeholder="Search, e.g. grease, tank, luggage, wudu…" value={q} onChange={e => setQ(e.target.value)} />
        <div className="grid gap-1.5 sm:grid-cols-2">{shown.map(t => <button key={t.dept + t.title} type="button" onClick={() => onPick(t)} className={cn('grid gap-0.5 rounded-lg border p-2 text-left text-sm hover:bg-muted', t.priority === 'high' && 'border-red-300')}>
            <b>{t.priority === 'high' ? '⚠ ' : ''}{t.title}</b><span className="text-muted-foreground">{t.bn}</span>
            <small className="text-muted-foreground">📍 {t.place} · ⌛ {t.minutes} min · 🔁 {t.freq}{t.photo ? ' · 📷' : ''} · {t.steps.length} steps</small></button>)}
            {!shown.length && <p className="text-sm text-muted-foreground">Nothing matches.</p>}</div>
    </DialogContent></Dialog>;
}

/* ------------------------------ punching machines (ZKTeco, ADMS push) ------------------------------ */
function Machines(c: Ctx) {
    const [M, setM] = useState<Row | null>(null), [msg, setMsg] = useState(''), [push, setPush] = useState<Row | null>(null), [from, setFrom] = useState<Record<string, string>>({});
    const load = async () => { try { setM(await c.api('GET', `/api/hr/devices?site=${c.siteId}`)); } catch (e: any) { setMsg(e.message); } };
    useEffect(() => { void load(); const t = setInterval(() => void load(), 30000); return () => clearInterval(t); }, [c.siteId]);   // eslint-disable-line react-hooks/exhaustive-deps
    const run = async (f: () => Promise<any>, ok = '') => { try { const r = await f(); if (r?.devices) setM(r); if (r?.staff) c.setD({ ...c.D, staff: r.staff }); if (r?.staff) await c.reload(); setMsg(ok); } catch (e: any) { setMsg(e.message); } };
    const host = String(localStorage.getItem('pms_api_url') || 'https://pms-api.tkamlapur.workers.dev').replace(/^https?:\/\//, '').replace(/\/+$/, '');
    if (!M) return <Card className="p-4 text-sm text-muted-foreground">🖐 Punching machines — loading…</Card>;
    const mine = M.devices.filter((d: Row) => d.site === c.siteId), waiting = M.devices.filter((d: Row) => !d.site);
    // one row per machine user number: its name on the machine, its punches, and the PMS person it is linked to
    const rows = new Map<string, Row>();
    for (const u of M.users) rows.set(u.pin, { pin: u.pin, name: u.name, n: 0, waiting: 0, last_at: '' });
    for (const l of M.pins) { const r = rows.get(l.pin) || { pin: l.pin, name: '', n: 0, waiting: 0, last_at: '' }; r.n += l.n; r.waiting += l.waiting; if (l.last_at > r.last_at) r.last_at = l.last_at; rows.set(l.pin, r); }
    const list = [...rows.values()].sort((a, b) => (Number(a.pin) || 0) - (Number(b.pin) || 0) || a.pin.localeCompare(b.pin));
    const linked = (pin: string) => c.staff.find(s => s.device_pin === pin);
    const unlinked = list.filter(r => !linked(r.pin));
    const norm = (x: string) => String(x || '').toLowerCase().replace(/[^a-z0-9ঀ-৿]+/g, ' ').trim();
    const byName = unlinked.map(r => ({ r, s: r.name && c.staff.find(s => !s.device_pin && norm(s.name) === norm(r.name)) })).filter(x => x.s);
    const ago = (t: string) => { if (!t) return 'never'; const m = Math.round((Date.now() - Date.parse(t)) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`; };
    const Dev = ({ d }: { d: Row }) => { const on = d.last_seen && Date.now() - Date.parse(d.last_seen) < 3 * 60e3; return <div className="grid gap-2 rounded-lg border p-3 text-sm">
        <div className="flex flex-wrap items-center gap-2"><span className={cn('size-2.5 rounded-full', on ? 'bg-emerald-500' : 'bg-red-500')} /><b>{d.name || 'Punching machine'}</b><span className="text-muted-foreground">SN {d.sn}</span>
            <span className={cn('rounded px-1.5 text-xs', on ? 'bg-emerald-100 text-emerald-900' : 'bg-red-100 text-red-900')}>{on ? 'online' : d.last_seen ? `last seen ${ago(d.last_seen)}` : 'has not called yet'}</span>{d.ip && <small className="text-muted-foreground">from {d.ip}</small>}</div>
        {d.site ? <>
            <div className="flex flex-wrap items-end gap-2"><label className="grid gap-1 text-xs font-semibold">Count punches from<Input type="date" className="w-40" value={from[d.sn] ?? d.from_day ?? ''} onChange={e => setFrom({ ...from, [d.sn]: e.target.value })} /></label>
                {c.p('settings') && from[d.sn] && from[d.sn] !== d.from_day && <Button size="sm" onClick={() => void run(() => c.api('PUT', `/api/hr/devices/${d.sn}`, { site: c.siteId, name: d.name, from_day: from[d.sn] }), 'Saved — older punches from that day are counted now.')}>Save</Button>}</div>
            {c.p('settings') && <div className="flex flex-wrap gap-1.5"><Button size="sm" variant="outline" onClick={() => void run(() => c.api('POST', `/api/hr/devices/${d.sn}/cmd`, { action: 'users' }), 'Asked — the list arrives within a minute.')}>👥 Get its user list</Button>
                <Button size="sm" variant="outline" onClick={() => setPush({ sn: d.sn, ids: c.active.filter(s => !s.device_pin).map(s => s.id) })}>📤 Put PMS staff on the machine</Button>
                <Button size="sm" variant="outline" onClick={() => void run(() => c.api('POST', `/api/hr/devices/${d.sn}/cmd`, { action: 'reread' }), 'Asked — it sends all its punches again (no doubles).')}>🔄 Read everything again</Button>
                <Button size="sm" variant="outline" title="Work out IN / OUT for every punch again with the current rules (working hours, duplicate window)" onClick={() => void run(async () => { let r = await c.api('POST', `/api/hr/devices/${d.sn}/cmd`, { action: 'rebuild' }); return r; }, 'Worked out again — the rest follows within a few minutes.')}>🧮 Work out in / out again</Button>
                <Button size="sm" variant="ghost" onClick={async () => { const n = prompt('Name of this machine', d.name || ''); if (n) await run(() => c.api('PUT', `/api/hr/devices/${d.sn}`, { site: c.siteId, name: n })); }}>✏️ Rename</Button>
                <Button size="sm" variant="ghost" className="text-destructive" onClick={async () => { if (await c.confirm({ title: `Unlink ${d.name || d.sn}?`, body: 'Its punches stay; new ones are kept but not counted until it is linked again.', confirmLabel: 'Unlink' })) await run(() => c.api('DELETE', `/api/hr/devices/${d.sn}`)); }}>Unlink</Button></div>}
        </> : c.p('settings') && <Button size="sm" className="w-fit" onClick={() => void run(() => c.api('PUT', `/api/hr/devices/${d.sn}`, { site: c.siteId, name: d.name }), 'Linked.')}>🔗 Link to this site</Button>}
    </div>; };
    return (
        <Card className="content-start gap-3 p-4">
            <div className="flex flex-wrap items-center gap-2"><h2 className="font-bold">🖐 Punching machines</h2><span className="text-sm text-muted-foreground">face / finger machines on the wall — every punch arrives here by itself</span>
                <Button size="sm" variant="ghost" className="ml-auto" onClick={() => void load()}>↻</Button></div>
            {mine.map((d: Row) => <Dev key={d.sn} d={d} />)}
            {waiting.length > 0 && <><b className="text-sm">New machines calling in (not linked to a site yet)</b>{waiting.map((d: Row) => <Dev key={d.sn} d={d} />)}</>}
            <details className="rounded-lg border bg-muted/30 p-3 text-sm" open={!mine.some((d: Row) => d.last_seen)}><summary className="cursor-pointer font-semibold">How to connect a machine (ZKTeco MB10 and similar)</summary>
                <ol className="mt-2 grid list-decimal gap-1 pl-5">
                    <li>Plug in the network cable (internet must work there). On the machine press <b>M/OK</b> → log in as its admin.</li>
                    <li><b>Comm.</b> → <b>Ethernet</b>: DHCP <b>ON</b> (or a fixed IP, gateway and DNS 8.8.8.8).</li>
                    <li><b>Comm.</b> → <b>Cloud Server Setting</b> (on some machines “ADMS” or “Web server”): Enable Domain Name <b>ON</b>, Server Address <b className="select-all font-mono">{host}</b>, Server Port <b>80</b>, Proxy <b>OFF</b>. Save.</li>
                    <li><b>System</b> → <b>Date Time</b>: Saudi time (UTC+3) — the PMS uses the machine's clock.</li>
                    <li>Restart the machine. Within a minute it shows here as <b>online</b> (a small cloud icon appears on its screen). Then press <b>👥 Get its user list</b> and link each number below to the person.</li>
                </ol>
                <p className="mt-2 text-xs text-muted-foreground">Only machines linked here count. The PMS reads only punches and the user list (number + name) — no fingerprints or face pictures leave the machine. Each scan: a second scan within 3 minutes is ignored; the “Check-Out” key gives OUT; otherwise it alternates IN → OUT (an IN open for under 14 h is closed, so night shifts work).</p></details>
            {(mine.length > 0 || list.length > 0) && <div className="grid gap-2">
                <div className="flex flex-wrap items-center gap-2"><b className="text-sm">People on the machine ({list.length}) · {unlinked.length} not linked</b>
                    {c.p('settings') && byName.length > 0 && <Button size="sm" variant="outline" onClick={() => void run(async () => { let r; for (const x of byName) r = await c.api('PUT', '/api/hr/device-pin', { site: c.siteId, staff_id: x.s!.id, pin: x.r.pin }); return r; }, `Linked ${byName.length} by name.`)}>🔗 Link {byName.length} with the same name</Button>}
                    {c.p('settings') && unlinked.length > 0 && <Button size="sm" variant="outline" onClick={async () => { if (await c.confirm({ title: `Add ${unlinked.length} people as new staff?`, body: 'Each is added with the name on the machine and linked to its number. Fill their details later in Staff.', confirmLabel: 'Add' })) await run(() => c.api('POST', '/api/hr/device-staff', { site: c.siteId, users: unlinked.map(r => ({ pin: r.pin, name: r.name })) }), 'Added.'); }}>➕ Add all not-linked as staff</Button>}</div>
                <div className="overflow-x-auto rounded-lg border"><table className="w-full text-sm"><thead className="bg-muted/50 text-left text-xs"><tr><th className="p-2">No.</th><th className="p-2">Name on the machine</th><th className="p-2">Punches</th><th className="p-2">Last punch</th><th className="p-2">PMS person</th></tr></thead>
                    <tbody>{list.map(r => { const s = linked(r.pin); return <tr key={r.pin} className={cn('border-t', !s && 'bg-amber-50/60 dark:bg-amber-950/20')}><td className="p-2 font-mono">{r.pin}</td><td className="p-2">{r.name || <span className="text-muted-foreground">—</span>}</td>
                        <td className="p-2">{r.n}{!s && r.waiting > 0 ? <small className="text-amber-700"> · {r.waiting} waiting for a link</small> : ''}</td><td className="p-2 text-xs">{r.last_at ? r.last_at.slice(0, 16) : '—'}</td>
                        <td className="p-2">{c.p('settings') ? <span className="flex items-center gap-1"><select className={sel} value={s?.id ?? ''} onChange={e => { const id = Number(e.target.value); void run(() => id ? c.api('PUT', '/api/hr/device-pin', { site: c.siteId, staff_id: id, pin: r.pin }) : c.api('PUT', '/api/hr/device-pin', { site: c.siteId, staff_id: s!.id, pin: '' })); }}>
                            <option value="">— not linked —</option>{c.staff.filter(x => !x.device_pin || x.device_pin === r.pin).map(x => <option key={x.id} value={x.id}>{x.name}{x.active ? '' : ' (inactive)'}</option>)}</select>
                            {!s && <Button size="sm" variant="ghost" title="Add as a new staff member" onClick={() => void run(() => c.api('POST', '/api/hr/device-staff', { site: c.siteId, users: [{ pin: r.pin, name: r.name }] }))}>➕</Button>}</span> : s?.name || '—'}</td></tr>; })}
                        {!list.length && <tr><td colSpan={5} className="p-3 text-center text-muted-foreground">Nobody yet — press 👥 Get its user list once the machine is online.</td></tr>}</tbody></table></div></div>}
            {M.cmds.length > 0 && <details className="text-xs"><summary className="cursor-pointer text-muted-foreground">Messages sent to the machine ({M.cmds.length})</summary>
                <div className="mt-1 grid gap-0.5">{M.cmds.map((x: Row) => <span key={x.id} className="font-mono">{x.created_at.slice(5, 16).replace('T', ' ')} · {x.cmd.split('\t')[0]} · {x.done_at ? (x.result === '0' ? '✔ done' : `✖ code ${x.result}`) : x.sent_at ? 'sent…' : 'waiting for the machine'}</span>)}</div></details>}
            {msg && <p className="text-sm text-muted-foreground">{msg}</p>}
            {push && <Dialog open onOpenChange={() => setPush(null)}><DialogContent className="max-h-[90vh] max-w-md overflow-y-auto"><DialogHeader><DialogTitle>📤 Put staff on the machine</DialogTitle>
                <DialogDescription>Each gets a number on the machine (if they have none). Then, at the machine: M/OK → User Mgt → find the number → Edit → enrol the face / finger.</DialogDescription></DialogHeader>
                <div className="grid gap-1">{c.active.map(s => <label key={s.id} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={push.ids.includes(s.id)} onChange={e => setPush({ ...push, ids: e.target.checked ? [...push.ids, s.id] : push.ids.filter((x: number) => x !== s.id) })} />{s.name}{s.device_pin ? <small className="text-muted-foreground">· no. {s.device_pin}</small> : ''}</label>)}</div>
                <Button disabled={!push.ids.length} onClick={() => { const p = push; setPush(null); void run(() => c.api('POST', `/api/hr/devices/${p.sn}/cmd`, { action: 'push', staff_ids: p.ids }), 'Sent — the machine picks them up within a minute.'); }}>Send {push.ids.length}</Button></DialogContent></Dialog>}
        </Card>
    );
}
