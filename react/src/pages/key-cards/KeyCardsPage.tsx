import { SkLines } from '@/components/Skeleton';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useConfirm } from '@/components/ConfirmDialog';
import { cn } from '@/lib/utils';
import { dmy, natural } from '@/lib/format';
import { useSlips } from '@/hooks/useSlips';
import { useCore, useGuard, useSite } from '@/pms/PmsContext';
import './key-cards.css';
import { cardsSheet, LAYOUTS } from './sheet';
import { givenTo } from './cards';

// Room Key Cards (Rooms): the key cards given to the rooms of every group and how many came back.
// One shared record per slip, room and departure day (GET / PUT /api/key-cards): `given` = cards really given (empty = one per
// assigned bed), `returned` = cards back. Every desk of the site sees the same counts; taps are saved after half a second, together.
//
// Makkah keeps the one sheet: the groups leaving a day, rooms eight to a line, cards given under each room, − / + for the cards back.
// Madina splits the module into three tabs:
//   • Arrivals   — the groups arriving a day; a desk writes how many cards each room was given (saved to that room's departure day,
//                  so Departures reconciles against it). Cards given only.
//   • Departures — the groups leaving a day; a desk records how many cards came back against the cards given. Cards received only.
//   • Analytics  — cards given / back / still out over a chosen period.

const pad = (n: number) => String(n).padStart(2, '0');
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const shift = (day: string, n: number) => { const x = new Date(`${day}T12:00`); x.setDate(x.getDate() + n); return ymd(x); };
const hm = (ms: number) => new Date(ms).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
const MAX = 99;
const key = (slipId: number | string, room: string) => `${slipId}|${room}`;
const dkey = (slipId: number | string, room: string, day: string) => `${slipId}|${room}|${day}`;

type Slip = Record<string, any>;
type Group = { slip: Slip; at: number; part: boolean; rooms: [string, number][]; beds: Map<string, number>; pax: number };
type Pending = { slip_id: number; room_no: string; returned?: number; given?: number | null };

/* ---------------- Rooms checked by (Madina) ---------------- */
// One checker name per arrival / departure card, saved on the server (GET / PUT /api/card-checks) so it shows on every device, is kept for
// look-back, and feeds a shared name dropdown. Key: slip | kind | day. Medina only — the Departures tab passes a query only when embedded.
type Kind = 'arrival' | 'departure';
const ckey = (slipId: number | string, kind: Kind, day: string) => `${slipId}|${kind}|${day}`;

function useCardChecks(query: string | null) {
    const { cloud } = useCore();
    const guard = useGuard();
    const { siteId } = useSite();
    const [checks, setChecks] = useState<Map<string, string>>(new Map());
    const [names, setNames] = useState<string[]>([]);
    const saving = useRef(new Set<string>());
    const reload = useCallback(async () => {
        if (!query) { setChecks(new Map()); return; }
        try {
            const r: any = await guard(cloud.request('GET', `/api/card-checks?site=${siteId}&${query}`));
            const c = new Map<string, string>();
            for (const x of r.rows) c.set(ckey(x.slip_id, x.kind, x.day), x.checked_by);
            setChecks(c); setNames(r.names || []);
        } catch { /* keep what is shown */ }
    }, [query, siteId]);   // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => { void reload(); }, [reload]);
    const save = async (slipId: number, kind: Kind, day: string, name: string) => {
        const v = name.replace(/\s+/g, ' ').trim().slice(0, 60);
        const k = ckey(slipId, kind, day);
        if ((checks.get(k) || '') === v) return;
        setChecks(m => { const x = new Map(m); if (v) x.set(k, v); else x.delete(k); return x; });
        if (v && !names.some(n => n.toLowerCase() === v.toLowerCase())) setNames(ns => [v, ...ns]);
        if (saving.current.has(k)) return;
        saving.current.add(k);
        try { const r: any = await guard(cloud.request('PUT', '/api/card-checks', { site: siteId, items: [{ slip_id: Number(slipId), kind, day, checked_by: v }] })); if (r.names) setNames(r.names); }
        catch (e) { void reload(); throw e; }   // put back what the server actually has
        finally { saving.current.delete(k); }
    };
    // the dropdown: names with no two differing only by capitals (newest capitalisation kept)
    const list = useMemo(() => { const seen = new Set<string>(), out: string[] = []; for (const n of names) { const low = n.toLowerCase(); if (!seen.has(low)) { seen.add(low); out.push(n); } } return out; }, [names]);
    return { checks, list, save };
}

function CheckedByRow({ api, slipId, kind, day, writable, listId }: {
    api: ReturnType<typeof useCardChecks>; slipId: number; kind: Kind; day: string; writable: boolean; listId: string;
}) {
    const v = api.checks.get(ckey(slipId, kind, day)) || '';
    const [msg, setMsg] = useState<{ t: string; bad?: boolean }>({ t: '' });
    return (
        <div className="border-t px-3 py-2">
            <label className="grid gap-1 text-xs font-semibold text-muted-foreground">Rooms checked by
                <input list={listId} type="text" autoComplete="off" disabled={!writable} key={v} defaultValue={v} placeholder="Type or pick a name"
                    className="h-10 w-full rounded-md border bg-white px-3 text-base font-semibold text-foreground disabled:cursor-not-allowed disabled:opacity-60"
                    onFocus={e => e.currentTarget.select()} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }}
                    onBlur={async e => {
                        const nv = e.target.value.replace(/\s+/g, ' ').trim(); e.target.value = nv;
                        if (nv === v) return;
                        try { await api.save(slipId, kind, day, nv); setMsg({ t: nv ? 'Saved ✓' : 'Cleared' }); } catch { setMsg({ t: 'Not saved — check the connection', bad: true }); }
                        setTimeout(() => setMsg({ t: '' }), 2000);
                    }} />
            </label>
            {msg.t && <small className={cn('mt-1 block text-xs font-semibold', msg.bad ? 'text-destructive' : 'text-ok')}>{msg.t}</small>}
        </div>
    );
}

/* ======================================================================= Departures (and the Makkah sheet) */

function DeparturesTab({ embedded = false }: { embedded?: boolean }) {
    const { cloud, stay, transport, ums } = useCore();
    const T = transport as any;
    const guard = useGuard();
    const { site, siteId } = useSite();
    const { ask, dialog } = useConfirm();
    const writable = cloud.canWrite(siteId);
    const classic = siteId === 'makkah';
    const hideGiven = embedded;   // Madina records cards given on the Arrivals tab
    const slips = useSlips(30_000);

    const [day, setDay] = useState(ymd(new Date()));
    const checks = useCardChecks(embedded ? `day=${day}` : null);   // "Rooms checked by" — Madina only
    const [bld, setBld] = useState('all'), [find, setFind] = useState(''), [onlyOut, setOnlyOut] = useState(false);
    const [layout, setLayout] = useState(() => { try { const v = localStorage.getItem('pms_kc_paper'); return LAYOUTS.some(l => l.id === v) ? v! : 'portrait'; } catch { return 'portrait'; } });
    const pickLayout = (v: string) => { setLayout(v); try { localStorage.setItem('pms_kc_paper', v); } catch { /* not saved */ } };
    const [ret, setRet] = useState<Map<string, number>>(new Map());
    const [given, setGiven] = useState<Map<string, number>>(new Map());   // only the rooms where a desk wrote a number
    const [msg, setMsg] = useState<{ text: string; bad?: boolean }>({ text: '' });
    const pending = useRef(new Map<string, Pending>());
    const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const retRef = useRef(ret); retRef.current = ret;
    const say = (text: string, bad = false) => { setMsg({ text, bad }); if (text && !bad) setTimeout(() => setMsg(m => m.text === text ? { text: '' } : m), 2500); };

    const planned = useMemo<Group[]>(() => {
        const out: Group[] = [];
        for (const s of slips.data ?? []) {
            for (const d of stay.departuresOf(s)) {
                if (ymd(new Date(d.at)) !== day) continue;
                const by = new Map<string, number>();
                for (const r of d.rooms) { const n = String(r.room_no || '').trim(); if (n) by.set(n, (by.get(n) || 0) + (Number(r.beds) || 0)); }
                const rooms = [...by].filter(([, n]) => n > 0).sort((a, b) => natural(a[0], b[0]));
                if (!rooms.length) continue;
                const total = Number(s.total) || 0;
                const beds = rooms.reduce((n, [, b]) => n + b, 0);
                const leaving = stay.isDelayed(s) ? Math.max(0, stay.paxAt(s, d.at - 1).total - stay.paxAt(s, d.at).total) : total;
                out.push({ slip: s, at: d.at, part: stay.isDelayed(s) && !d.last, rooms, beds: new Map(rooms), pax: leaving || beds });   // a slip without pax counts: the beds leaving
            }
        }
        return out.sort((a, b) => a.at - b.at || natural(a.slip.tour_name || '', b.slip.tour_name || '') || natural(a.slip.sh_no, b.slip.sh_no));
    }, [slips.data, day, stay]);
    const groups = useMemo<Group[]>(() => (classic ? planned : planned.map(g => ({ ...g, rooms: givenTo(g.rooms, r => given.get(key(g.slip.id, r))) }))), [planned, given, classic]);

    // the vehicle each group leaves in that day, from the Transport day list (by SH): "Bus 3 · MAKKAH", "Car 1 · JEDDAH AIRPORT" — several if it has more trips
    // Madina: a group that rides on another group's bus (Transport day "with") has no route of its own and takes the bus's (often MADINA-MAKKAH) even when
    // it goes to an airport — so there each group's destination is its slip's To (Makkah / Madina Airport / Jeddah Airport), the bus route only when the slip has none
    const [buses, setBuses] = useState<Map<string, { veh: string; to: string }[]>>(new Map());
    const [busNos, setBusNos] = useState<Map<string, { word: string; nos: string[]; transporter: string }>>(new Map());   // for the printed sheet: BUS and its number(s)
    useEffect(() => {
        let alive = true;
        void (async () => {
            try {
                const d: any = await guard(T.loadDay(siteId, day));
                const info = T.resolve(d.rows || []) as Map<string, any>, by = new Map<string, { veh: string; to: string }[]>(), nos = new Map<string, { word: string; nos: string[]; transporter: string }>();
                for (const r of d.rows || []) {
                    const i = info.get(r.key), sh = (ums as any).baseSh(r.ref);
                    if (!sh || !i || i.bus == null) continue;
                    const to = String(i.route || '').split('-').slice(1).join('-') || i.route || '';
                    const veh = `${i.vehicle === 'car' || i.vehicle === 'other' ? T.vehicleNo(i.bus, i.vehicle, i.vlabel) : `Bus ${i.bus}`}${r.part ? ` (${r.part})` : ''}`;
                    const l = by.get(sh) ?? by.set(sh, []).get(sh)!;
                    if (!l.some(x => x.veh === veh && x.to === to)) l.push({ veh, to });
                    const n = nos.get(sh) ?? nos.set(sh, { word: T.vehicleWord(i.vehicle, i.vlabel), nos: [], transporter: '' }).get(sh)!;
                    n.transporter = n.transporter || String(r.transporter || i.parent?.transporter || '').trim();   // name and number, as on the Transport day
                    if (!n.nos.includes(String(i.bus))) n.nos.push(String(i.bus));
                }
                if (alive) { setBuses(by); setBusNos(nos); }
            } catch { if (alive) { setBuses(new Map()); setBusNos(new Map()); } }
        })();
        return () => { alive = false; };
    }, [day, siteId]);   // eslint-disable-line react-hooks/exhaustive-deps
    const destOf = (s: Slip, route: string) => (siteId === 'medina' && !/ZIYARAT/i.test(route) && String(s.to_place || '').trim() ? String(s.to_place).trim().toUpperCase() : route);   // a Ziyarat bus keeps its own route
    const busOf = (s: Slip) => (buses.get((ums as any).baseSh(s.sh_no)) || []).map(x => { const to = destOf(s, x.to); return `${x.veh}${to ? ` · ${to}` : ''}`; }).filter((v, i, a) => a.indexOf(v) === i).join(', ');
    const busNoOf = (s: Slip) => busNos.get((ums as any).baseSh(s.sh_no));
    const glPhone = (s: Slip) => String(s.ums?.glPhone || s.ums?.phone || '').trim();   // from the UMS list; a slip made by hand has none
    const firstBus = (g: Group) => Number(busNoOf(g.slip)?.nos[0]) || 1e9;

    const back = (g: Group, room: string) => Math.min(MAX, ret.get(key(g.slip.id, room)) || 0);
    const stats = (g: Group) => {
        const issued = g.rooms.reduce((n, [, i]) => n + i, 0);
        const got = g.rooms.reduce((n, [r]) => n + back(g, r), 0);
        const out = g.rooms.reduce((n, [r, i]) => n + Math.max(0, i - back(g, r)), 0);
        return { issued, got, out };
    };

    // the server's counts for the day, with this screen's unsent taps on top
    const loadCards = useCallback(async () => {
        try {
            const r: any = await guard(cloud.request('GET', `/api/key-cards?site=${siteId}&day=${day}`));
            const next = new Map<string, number>(), own = new Map<string, number>();
            for (const x of r.rows) { next.set(key(x.slip_id, x.room_no), x.returned); if (x.given != null) own.set(key(x.slip_id, x.room_no), x.given); }
            for (const [k, p] of pending.current) { if (p.returned !== undefined) next.set(k, p.returned); if (p.given === null) own.delete(k); else if (p.given !== undefined) own.set(k, p.given); }
            setRet(next); setGiven(own);
        } catch (e) { say(e instanceof cloud.UserError ? e.message : 'Could not load the cards.', true); }
    }, [day, siteId]);   // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => { void loadCards(); const t = setInterval(() => { if (document.visibilityState === 'visible' && !pending.current.size) void loadCards(); }, 30_000); return () => clearInterval(t); }, [loadCards]);

    const flush = useCallback(async () => {
        if (timer.current) clearTimeout(timer.current);
        if (!pending.current.size) return;
        const items = [...pending.current.values()];
        for (let i = 0; i < items.length; i += 40) {
            const chunk = items.slice(i, i + 40);
            try {
                await guard(cloud.request('PUT', '/api/key-cards', { site: siteId, day, items: chunk }));
                for (const it of chunk) { const k = key(it.slip_id, it.room_no); if (pending.current.get(k) === it) pending.current.delete(k); }
            } catch (e) { say(e instanceof cloud.UserError ? e.message : 'Could not save the cards — check the connection.', true); return; }
        }
    }, [day, siteId]);   // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => {
        const onHide = () => { if (document.visibilityState === 'hidden') void flush(); };
        document.addEventListener('visibilitychange', onHide);
        return () => { document.removeEventListener('visibilitychange', onHide); void flush(); };
    }, [flush]);

    const setReturned = (slipId: number, room: string, value: number) => {
        const n = Math.max(0, Math.min(MAX, Math.round(Number(value) || 0)));
        setRet(m => new Map(m).set(key(slipId, room), n));
        queue(slipId, room, { returned: n });
    };
    const queue = (slipId: number, room: string, change: Partial<Pending>) => {
        const k = key(slipId, room);
        pending.current.set(k, { ...pending.current.get(k), slip_id: Number(slipId), room_no: room, ...change });
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => void flush(), 500);
    };
    // the cards really given to a room; empty, or the number of beds, goes back to one card per bed. A room whose cards were all back stays all back.
    const giveCards = (g: Group, room: string, was: number, typed: string) => {
        const beds = g.beds.get(room) || 0, n = typed.trim() === '' ? beds : Math.max(0, Math.min(MAX, Math.round(Number(typed) || 0)));
        if (n === was) return;
        setGiven(m => { const x = new Map(m); if (n === beds) x.delete(key(g.slip.id, room)); else x.set(key(g.slip.id, room), n); return x; });
        queue(g.slip.id, room, { given: n === beds ? null : n });
        if (back(g, room) >= was && was > 0) setReturned(g.slip.id, room, n);
    };

    const buildings = useMemo(() => [...new Set(groups.map(g => g.slip.building || '').filter(Boolean))].sort(natural), [groups]);
    const list = groups.filter(g => (bld === 'all' || (g.slip.building || '') === bld)
        && (!find.trim() || [g.slip.tour_name, g.slip.group_leader, g.slip.sh_no, ...g.rooms.map(r => r[0])].some(x => String(x || '').toLowerCase().includes(find.trim().toLowerCase())))
        && (!onlyOut || stats(g).out > 0))
        .sort((a, b) => (classic ? firstBus(a) - firstBus(b) || a.at - b.at : a.at - b.at || firstBus(a) - firstBus(b)));   // Makkah: bus number order; Madina: earliest departure first
    // Madina: the groups under their destination (the slip's To, else the bus route), each destination earliest departure first, the destinations by their first departure
    const destKey = (s: Slip) => { const r = (buses.get((ums as any).baseSh(s.sh_no)) || [])[0]?.to || ''; return destOf(s, r) || String(s.to_place || '').trim().toUpperCase() || 'NO DESTINATION YET'; };
    const sections = classic ? [] : [...list.reduce((m, g) => { const k = destKey(g.slip); (m.get(k) ?? m.set(k, []).get(k)!).push(g); return m; }, new Map<string, Group[]>())].map(([dest, groups]) => ({ dest, groups }));
    if (!classic) list.splice(0, list.length, ...sections.flatMap(x => x.groups));   // the printed sheet follows the same order
    const all = list.map(stats);
    const issued = all.reduce((n, x) => n + x.issued, 0), got = all.reduce((n, x) => n + x.got, 0), out = all.reduce((n, x) => n + x.out, 0);
    const done = all.filter(x => x.issued && !x.out).length;
    const kpis: [string, string | number, string, string][] = [
        ['Cards given', issued, `${list.length} group${list.length === 1 ? '' : 's'} leaving`, ''],
        ['Cards back', got, issued ? `${Math.round(got / issued * 100)}% collected` : '', got ? 'ok' : ''],
        ['Still out', out, out ? 'to collect' : 'all collected', out ? 'bad' : 'ok'],
        ['Groups complete', `${done} / ${list.length}`, '', done === list.length && list.length ? 'ok' : ''],
    ];

    const renderCard = (g: Group) => {
                    const s = g.slip, st = stats(g), complete = st.out === 0 && st.issued > 0;
        return (
            <article key={`${s.id}-${g.at}`} className={cn('break-inside-avoid overflow-hidden rounded border-[1.5px] border-foreground bg-white', complete && 'border-ok shadow-[0_0_0_2px_rgba(31,111,67,.25)] print:shadow-none')}>
                <div className={cn('border-b bg-muted px-3 py-1 text-xs font-bold', classic && 'border-b-[1.5px] border-foreground bg-white py-1.5 text-center text-[15px] font-extrabold')}>Departure Date: {dmy(day)}</div>
                <div className={cn('px-3 py-2 font-bold', classic && 'border-b-[1.5px] border-foreground py-1.5 text-center text-[15px]')}>
                    {s.tour_name || '—'}{s.group_leader ? ` (${s.group_leader})` : ''} {g.pax}pax
                    {busOf(s) && <span className="my-1 inline-block max-w-full rounded border border-foreground/40 bg-accent/40 px-1.5 text-sm leading-snug">🚌 {busOf(s)}</span>}
                    {(glPhone(s) || busNoOf(s)?.transporter) && <small className="block text-xs font-normal">{glPhone(s) && <>📞 GL {glPhone(s)}</>}{glPhone(s) && busNoOf(s)?.transporter ? ' · ' : ''}{busNoOf(s)?.transporter && <>Transporter: {busNoOf(s)!.transporter}</>}</small>}
                    <small className="block text-xs font-normal text-muted-foreground">SH {s.sh_no || '—'} · {s.building || 'no building'} · leaves {hm(g.at)}{g.part ? ' · only these rooms leave today' : ''}</small>
                </div>
                {classic ? (
                    <div className="grid grid-cols-4 sm:grid-cols-8">
                        {g.rooms.map(([room, iss]) => {
                            const n = back(g, room);
                            const cls = n === 0 ? '' : n > iss ? 'bg-bad-soft' : n === iss ? 'bg-ok-soft' : 'bg-warn-soft';
                            const tone = n === 0 ? '' : n > iss ? 'text-destructive' : n === iss ? 'text-ok' : 'text-warn';
                            return (
                                <div key={room} className={cn('min-w-0 border-b border-r border-[#c9bda3] px-0.5 pb-1.5 pt-1 text-center', cls)}>
                                    <div className="text-base font-extrabold">{room}</div>
                                    <div className="mt-0.5 border-t border-[#c9bda3] pt-0.5 text-base" title="cards given">{iss}</div>
                                    <div className="mt-1 flex items-center justify-center gap-0.5">
                                        <button type="button" className="h-[26px] w-6 rounded-md border bg-white p-0 text-[15px] font-extrabold leading-none text-[#7a5410] disabled:opacity-40" disabled={!writable || n <= 0} aria-label={`One card less in room ${room}`} onClick={() => setReturned(s.id, room, n - 1)}>−</button>
                                        <b className={cn('min-w-[22px] text-[15px] tabular-nums', tone)} title="cards back">{n}</b>
                                        <button type="button" className="h-[26px] w-6 rounded-md border bg-white p-0 text-[15px] font-extrabold leading-none text-[#7a5410] disabled:opacity-40" disabled={!writable || n >= MAX} aria-label={`One card more in room ${room}`} onClick={() => setReturned(s.id, room, n + 1)}>+</button>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                ) : <div className="grid gap-1 px-3 pb-2">
                    {g.rooms.map(([room, iss]) => {
                        const n = back(g, room);
                        const cls = n === 0 ? '' : n > iss ? 'bg-bad-soft' : n === iss ? 'bg-ok-soft' : 'bg-warn-soft', beds = g.beds.get(room) || 0;
                        return (
                            <div key={room} className={cn('flex flex-wrap items-center gap-x-2.5 gap-y-1 rounded-md border px-2 py-1.5', cls)}>
                                <label className={cn('flex cursor-pointer items-center gap-2.5', (!writable || !iss) && 'cursor-default')}>
                                {/* ticked = this room's cards are all back; a part count saved earlier stays visible as "n back" until the box is pressed */}
                                <Checkbox className="size-6" disabled={!writable || (!iss && !n)} aria-label={`Cards of room ${room} back`} checked={iss > 0 && n >= iss ? true : n > 0 ? 'indeterminate' : false} onCheckedChange={() => setReturned(s.id, room, n >= iss ? 0 : iss)} />
                                <span className="w-14 font-bold">{room}</span></label>
                                {hideGiven
                                    ? <span className="w-16 text-center text-base font-bold tabular-nums" title="cards given at arrival">{iss}</span>
                                    : <Input type="number" inputMode="numeric" min={0} max={MAX} disabled={!writable} aria-label={`Cards given to room ${room}`} className={cn('h-9 w-16 bg-white text-center text-base font-bold', iss !== beds && 'border-primary')} key={`${iss}-${beds}`} defaultValue={iss}
                                        onFocus={e => e.target.select()} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }} onBlur={e => { const v = e.target.value; e.target.value = String(v.trim() === '' ? beds : Math.max(0, Math.min(MAX, Math.round(Number(v) || 0)))); giveCards(g, room, iss, v); }} />}
                                <span className="text-sm text-muted-foreground">card{iss === 1 ? '' : 's'} given{iss !== beds && `, ${beds} bed${beds === 1 ? '' : 's'}`}</span>
                                {n > 0 && n !== iss && <span className="ml-auto text-xs font-semibold">{n} back</span>}
                            </div>
                        );
                    })}
                </div>}
                {embedded && <CheckedByRow api={checks} slipId={s.id} kind="departure" day={day} writable={writable} listId="kc-checkers" />}
                <div className="flex flex-wrap items-center gap-2 border-t bg-muted/40 px-3 py-2 text-sm">
                    <span className={cn('whitespace-nowrap font-semibold', complete ? 'text-ok' : st.got ? 'text-warn' : '')}>{st.got} / {st.issued} cards back{st.out ? ` · ${st.out} still out` : ' ✓'}</span>
                    <span className="h-1.5 min-w-16 flex-1 overflow-hidden rounded-full bg-border print:hidden"><i className={cn('block h-full', complete ? 'bg-ok' : 'bg-gold')} style={{ width: `${st.issued ? Math.min(100, Math.round(st.got / st.issued * 100)) : 0}%` }} /></span>
                    <Button variant="outline" size="sm" className="print:hidden" disabled={!writable || !st.out} onClick={() => g.rooms.forEach(([room, iss]) => setReturned(s.id, room, Math.max(iss, ret.get(key(s.id, room)) || 0)))}>All back</Button>
                    <Button variant="outline" size="sm" className="print:hidden" disabled={!writable || !st.got} onClick={() => void clearGroup(g)}>Clear</Button>
                </div>
            </article>
        );
    };
    async function clearGroup(g: Group) {
        if (!await ask({ title: 'Clear cards?', confirmLabel: 'Clear', body: `Clear the cards recorded back for ${g.slip.tour_name || 'this group'}?` })) return;
        g.rooms.forEach(([room]) => setReturned(g.slip.id, room, 0));
    }

    return (
        <div className="kc-print mx-auto grid grid-cols-[minmax(0,1fr)] max-w-[2400px] min-w-0 gap-3 px-3 pb-10 pt-4 sm:px-4 print:p-0">
            {embedded && <datalist id="kc-checkers">{checks.list.map(n => <option key={n} value={n} />)}</datalist>}
            <header className="grid gap-3 print:hidden">
                {!embedded && <div>
                    <h1 className="text-2xl font-bold text-primary">Room Key Cards</h1>
                    <p className="text-sm text-muted-foreground">Cards given to the rooms of every group leaving that day (one card per assigned bed). {classic ? '' : 'If a room got fewer or more cards, write the number given. '}Record how many came back.</p>
                </div>}
                {embedded && <p className="text-sm text-muted-foreground">The groups leaving that day. Record how many cards came back against the cards given at arrival.</p>}
                <div className="flex flex-wrap items-end gap-3">
                    <div className="grid gap-1"><Label htmlFor="kcDay">Departure day</Label><Input id="kcDay" type="date" value={day} onChange={e => { void flush(); setDay(e.target.value || ymd(new Date())); setBld('all'); }} /></div>
                    <div className="flex gap-1.5">{[['Yesterday', -1], ['Today', 0], ['Tomorrow', 1]].map(([l, n]) => <Button key={l} variant="outline" onClick={() => { void flush(); setDay(shift(ymd(new Date()), n as number)); setBld('all'); }}>{l}</Button>)}</div>
                    <div className="grid gap-1"><Label htmlFor="kcBld">Building</Label>
                        <Select value={bld} onValueChange={setBld}><SelectTrigger id="kcBld" className="min-w-40"><SelectValue /></SelectTrigger>
                            <SelectContent><SelectItem value="all">All buildings</SelectItem>{buildings.map(b => <SelectItem key={b} value={b}>{b}</SelectItem>)}</SelectContent></Select></div>
                    <div className="grid gap-1"><Label htmlFor="kcFind">Find</Label><Input id="kcFind" type="search" placeholder="Group, leader, SH, room" autoComplete="off" value={find} onChange={e => setFind(e.target.value)} /></div>
                    <div className="flex items-center gap-2 pb-2"><Checkbox id="kcOut" checked={onlyOut} onCheckedChange={v => setOnlyOut(v === true)} /><Label htmlFor="kcOut">Only cards still out</Label></div>
                    <div className="grid gap-1"><Label htmlFor="kcPer">Paper</Label>
                        <Select value={layout} onValueChange={pickLayout}><SelectTrigger id="kcPer" className="min-w-44"><SelectValue /></SelectTrigger>
                            <SelectContent>{LAYOUTS.map(l => <SelectItem key={l.id} value={l.id}>{l.label}</SelectItem>)}</SelectContent></Select></div>
                    <Button disabled={!list.length} onClick={() => {
                        const w = window.open('', '_blank');
                        if (!w) { say('The browser blocked the print page — allow pop-ups for this site and try again.', true); return; }
                        w.document.open();
                        const cards = list.map(g => ({ group: g.slip.tour_name || '', leader: String(g.slip.group_leader || '').trim(), phone: glPhone(g.slip), transporter: busNoOf(g.slip)?.transporter || '', pax: g.pax, sh: String(g.slip.sh_no || '—'), part: g.part, rooms: g.rooms, busWord: busNoOf(g.slip)?.word || 'BUS', busNo: (busNoOf(g.slip)?.nos || []).join(', '), dest: classic ? '' : destKey(g.slip) }));
                        w.document.write(cardsSheet({ day: dmy(day).replace(/\//g, '-'), layout, site: site.label, cards })); w.document.close();
                    }}><Printer className="size-4" />Print</Button>
                </div>
            </header>
            {!writable && <p className="text-sm font-semibold text-muted-foreground print:hidden">View only — this login cannot record cards for {site.label}.</p>}
            {msg.text && <p role="status" className={cn('text-sm font-semibold print:hidden', msg.bad ? 'text-destructive' : 'text-ok')}>{msg.text}</p>}

            <section className="grid grid-cols-2 gap-2 sm:grid-cols-4 print:hidden">
                {kpis.map(([l, v, sub, c]) => (
                    <div key={l} className={cn('grid gap-0.5 rounded-xl border bg-card p-3', c === 'ok' && 'border-ok/40', c === 'bad' && 'border-destructive/40')}>
                        <span className="text-xs text-muted-foreground">{l}</span>
                        <b className={cn('text-2xl', c === 'ok' && 'text-ok', c === 'bad' && 'text-destructive')}>{v}</b>
                        <small className="text-xs text-muted-foreground">{sub}</small>
                    </div>
                ))}
            </section>

            <section className={cn('grid items-start gap-3 print:grid-cols-2 print:gap-2', classic ? 'grid-cols-[repeat(auto-fill,minmax(min(100%,560px),1fr))]' : 'sm:grid-cols-2 xl:grid-cols-3')}>
                {list.length ? (classic ? list.map(renderCard) : sections.map(sec => (
                    <div key={sec.dest} className="col-span-full grid gap-2">
                        <h2 className="flex flex-wrap items-baseline gap-2 border-b-2 border-primary/40 pb-1 text-lg font-bold text-primary">🧭 {sec.dest}<span className="text-sm font-normal text-muted-foreground">{sec.groups.length} group{sec.groups.length === 1 ? '' : 's'} · {sec.groups.reduce((n, g) => n + stats(g).issued, 0)} cards · first leaves {hm(sec.groups[0].at)}</span></h2>
                        <div className="grid items-start gap-3 sm:grid-cols-2 xl:grid-cols-3 print:grid-cols-2 print:gap-2">{sec.groups.map(renderCard)}</div>
                    </div>))) : <p className="col-span-full p-6 text-center text-muted-foreground">{slips.isLoading ? <SkLines /> : groups.length ? 'No group matches the filters.' : `No group with assigned rooms leaves on ${dmy(day)}.`}</p>}
            </section>
            {dialog}
        </div>
    );
}

/* ======================================================================= Arrivals (Madina) — cards given */

type ARoom = { room: string; beds: number; depDay: string };
type AGroup = { slip: Slip; at: number; pax: number; rooms: ARoom[] };

function ArrivalsTab() {
    const { cloud, stay } = useCore();
    const guard = useGuard();
    const { site, siteId } = useSite();
    const writable = cloud.canWrite(siteId);
    const slips = useSlips(30_000);

    const [day, setDay] = useState(ymd(new Date()));
    const [bld, setBld] = useState('all'), [find, setFind] = useState('');
    const [given, setGiven] = useState<Map<string, number>>(new Map());   // slip|room|depDay → cards really given (only where a desk wrote a number)
    const [msg, setMsg] = useState<{ text: string; bad?: boolean }>({ text: '' });
    const saving = useRef(new Set<string>());
    const say = (text: string, bad = false) => { setMsg({ text, bad }); if (text && !bad) setTimeout(() => setMsg(m => m.text === text ? { text: '' } : m), 2500); };

    const arrivals = useMemo<AGroup[]>(() => {
        const out: AGroup[] = [];
        for (const s of slips.data ?? []) {
            const start = stay.slipStart(s);
            if (!start || ymd(new Date(start)) !== day) continue;
            const rooms: ARoom[] = [];
            for (const d of stay.departuresOf(s)) {   // each room with the departure day its cards reconcile against
                const depDay = ymd(new Date(d.at));
                const by = new Map<string, number>();
                for (const r of d.rooms) { const n = String(r.room_no || '').trim(); if (n) by.set(n, (by.get(n) || 0) + (Number(r.beds) || 0)); }
                for (const [room, beds] of by) if (beds > 0) rooms.push({ room, beds, depDay });
            }
            rooms.sort((a, b) => natural(a.room, b.room));
            if (!rooms.length) continue;
            const beds = rooms.reduce((n, r) => n + r.beds, 0);
            out.push({ slip: s, at: start, pax: Number(s.total) || beds, rooms });
        }
        return out.sort((a, b) => a.at - b.at || natural(a.slip.tour_name || '', b.slip.tour_name || '') || natural(a.slip.sh_no, b.slip.sh_no));
    }, [slips.data, day, stay]);

    // "Rooms checked by" — each arrival keyed on its own arrival day; loaded for every arriving slip
    const checks = useCardChecks(useMemo(() => { const ids = [...new Set(arrivals.map(g => Number(g.slip.id)))]; return ids.length ? `slips=${ids.join(',')}` : null; }, [arrivals]));

    // cards given are kept on each room's departure-day record, so the Departures tab reconciles against them — load by slip id (any day)
    const load = useCallback(async () => {
        const ids = [...new Set(arrivals.map(g => Number(g.slip.id)))];
        if (!ids.length) { setGiven(new Map()); return; }
        try {
            const r: any = await guard(cloud.request('GET', `/api/key-cards?site=${siteId}&slips=${ids.join(',')}`));
            const own = new Map<string, number>();
            for (const x of r.rows) if (x.given != null) own.set(dkey(x.slip_id, x.room_no, x.day), x.given);
            setGiven(own);
        } catch (e) { say(e instanceof cloud.UserError ? e.message : 'Could not load the cards.', true); }
    }, [arrivals, siteId]);   // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => { void load(); }, [load]);

    const givenOf = (g: AGroup, r: ARoom) => given.get(dkey(g.slip.id, r.room, r.depDay)) ?? r.beds;
    // save the cards given to one room against its departure day; empty or the bed count goes back to one card per bed
    const giveCards = async (g: AGroup, r: ARoom, was: number, typed: string) => {
        const n = typed.trim() === '' ? r.beds : Math.max(0, Math.min(MAX, Math.round(Number(typed) || 0)));
        if (n === was) return;
        const k = dkey(g.slip.id, r.room, r.depDay);
        setGiven(m => { const x = new Map(m); if (n === r.beds) x.delete(k); else x.set(k, n); return x; });
        if (saving.current.has(k)) return;
        saving.current.add(k);
        try {
            await guard(cloud.request('PUT', '/api/key-cards', { site: siteId, day: r.depDay, items: [{ slip_id: Number(g.slip.id), room_no: r.room, given: n === r.beds ? null : n }] }));
            say('Saved.');
        } catch (e) { say(e instanceof cloud.UserError ? e.message : 'Could not save — check the connection.', true); void load(); }
        finally { saving.current.delete(k); }
    };

    const buildings = useMemo(() => [...new Set(arrivals.map(g => g.slip.building || '').filter(Boolean))].sort(natural), [arrivals]);
    const list = arrivals.filter(g => (bld === 'all' || (g.slip.building || '') === bld)
        && (!find.trim() || [g.slip.tour_name, g.slip.group_leader, g.slip.sh_no, ...g.rooms.map(r => r.room)].some(x => String(x || '').toLowerCase().includes(find.trim().toLowerCase()))));
    const rooms = list.reduce((n, g) => n + g.rooms.length, 0);
    const cards = list.reduce((n, g) => n + g.rooms.reduce((m, r) => m + givenOf(g, r), 0), 0);
    const kpis: [string, string | number, string][] = [
        ['Groups arriving', list.length, dmy(day)],
        ['Rooms', rooms, rooms ? 'to hand cards to' : ''],
        ['Cards to give', cards, 'one per bed unless changed'],
    ];

    return (
        <div className="mx-auto grid max-w-[2400px] min-w-0 gap-3 px-3 pb-10 pt-4 sm:px-4">
            <datalist id="kc-checkers">{checks.list.map(n => <option key={n} value={n} />)}</datalist>
            <header className="grid gap-3">
                <p className="text-sm text-muted-foreground">The groups arriving that day. Write how many cards each room was given — one per assigned bed unless you change it. The count carries to the Departures tab the day they leave.</p>
                <div className="flex flex-wrap items-end gap-3">
                    <div className="grid gap-1"><Label htmlFor="kaDay">Arrival day</Label><Input id="kaDay" type="date" value={day} onChange={e => { setDay(e.target.value || ymd(new Date())); setBld('all'); }} /></div>
                    <div className="flex gap-1.5">{[['Yesterday', -1], ['Today', 0], ['Tomorrow', 1]].map(([l, n]) => <Button key={l} variant="outline" onClick={() => { setDay(shift(ymd(new Date()), n as number)); setBld('all'); }}>{l}</Button>)}</div>
                    <div className="grid gap-1"><Label htmlFor="kaBld">Building</Label>
                        <Select value={bld} onValueChange={setBld}><SelectTrigger id="kaBld" className="min-w-40"><SelectValue /></SelectTrigger>
                            <SelectContent><SelectItem value="all">All buildings</SelectItem>{buildings.map(b => <SelectItem key={b} value={b}>{b}</SelectItem>)}</SelectContent></Select></div>
                    <div className="grid gap-1"><Label htmlFor="kaFind">Find</Label><Input id="kaFind" type="search" placeholder="Group, leader, SH, room" autoComplete="off" value={find} onChange={e => setFind(e.target.value)} /></div>
                </div>
            </header>
            {!writable && <p className="text-sm font-semibold text-muted-foreground">View only — this login cannot record cards for {site.label}.</p>}
            {msg.text && <p role="status" className={cn('text-sm font-semibold', msg.bad ? 'text-destructive' : 'text-ok')}>{msg.text}</p>}

            <section className="grid grid-cols-3 gap-2 sm:max-w-xl">
                {kpis.map(([l, v, sub]) => (
                    <div key={l} className="grid gap-0.5 rounded-xl border bg-card p-3">
                        <span className="text-xs text-muted-foreground">{l}</span>
                        <b className="text-2xl">{v}</b>
                        <small className="text-xs text-muted-foreground">{sub}</small>
                    </div>
                ))}
            </section>

            <section className="grid items-start gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {list.length ? list.map(g => {
                    const s = g.slip;
                    return (
                        <article key={s.id} className="overflow-hidden rounded border-[1.5px] border-foreground bg-white">
                            <div className="border-b bg-muted px-3 py-2 font-bold">
                                {s.tour_name || '—'}{s.group_leader ? ` (${s.group_leader})` : ''} {g.pax}pax
                                <small className="block text-xs font-normal text-muted-foreground">SH {s.sh_no || '—'} · {s.building || 'no building'} · arrives {hm(g.at)}</small>
                            </div>
                            <div className="grid gap-1 px-3 py-2">
                                {g.rooms.map(r => {
                                    const iss = givenOf(g, r);
                                    return (
                                        <div key={`${r.room}-${r.depDay}`} className={cn('flex flex-wrap items-center gap-x-2.5 gap-y-1 rounded-md border px-2 py-1.5', iss !== r.beds && 'bg-warn-soft')}>
                                            <span className="w-14 font-bold">{r.room}</span>
                                            <Input type="number" inputMode="numeric" min={0} max={MAX} disabled={!writable} aria-label={`Cards given to room ${r.room}`} className={cn('h-9 w-16 bg-white text-center text-base font-bold', iss !== r.beds && 'border-primary')} key={`${iss}-${r.beds}`} defaultValue={iss}
                                                onFocus={e => e.target.select()} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }} onBlur={e => { const v = e.target.value; e.target.value = String(v.trim() === '' ? r.beds : Math.max(0, Math.min(MAX, Math.round(Number(v) || 0)))); void giveCards(g, r, iss, v); }} />
                                            <span className="text-sm text-muted-foreground">card{iss === 1 ? '' : 's'} given{iss !== r.beds && `, ${r.beds} bed${r.beds === 1 ? '' : 's'}`}</span>
                                        </div>
                                    );
                                })}
                            </div>
                            <CheckedByRow api={checks} slipId={s.id} kind="arrival" day={day} writable={writable} listId="kc-checkers" />
                        </article>
                    );
                }) : <p className="col-span-full p-6 text-center text-muted-foreground">{slips.isLoading ? <SkLines /> : `No group with assigned rooms arrives on ${dmy(day)}.`}</p>}
            </section>
        </div>
    );
}

/* ======================================================================= Analytics (Madina) — over a period */

function AnalyticsTab() {
    const { cloud, stay } = useCore();
    const guard = useGuard();
    const { siteId } = useSite();
    const slips = useSlips(60_000);

    const today = ymd(new Date());
    const [from, setFrom] = useState(shift(today, -29));
    const [to, setTo] = useState(today);
    const [rows, setRows] = useState<any[] | null>(null);
    const [msg, setMsg] = useState('');

    useEffect(() => {
        let alive = true;
        setRows(null); setMsg('');
        void (async () => {
            try {
                const r: any = await guard(cloud.request('GET', `/api/key-cards?site=${siteId}&from=${from}&to=${to}`));
                if (alive) setRows(r.rows || []);
            } catch (e) { if (alive) { setRows([]); setMsg(e instanceof cloud.UserError ? e.message : 'Could not load the period.'); } }
        })();
        return () => { alive = false; };
    }, [from, to, siteId]);   // eslint-disable-line react-hooks/exhaustive-deps

    // beds per slip|room|departure-day from the live slips, to know the cards expected where no number was written
    const bedsOf = useMemo(() => {
        const m = new Map<string, number>();
        for (const s of slips.data ?? []) for (const d of stay.departuresOf(s)) {
            const depDay = ymd(new Date(d.at));
            for (const r of d.rooms) { const n = String(r.room_no || '').trim(); if (n) m.set(dkey(s.id, n, depDay), (m.get(dkey(s.id, n, depDay)) || 0) + (Number(r.beds) || 0)); }
        }
        return m;
    }, [slips.data, stay]);

    const expectedOf = (x: any) => (x.given != null ? x.given : (bedsOf.get(dkey(x.slip_id, x.room_no, x.day)) ?? Math.max(0, x.returned || 0)));

    const agg = useMemo(() => {
        const byDay = new Map<string, { given: number; back: number; out: number; rooms: number }>();
        let given = 0, back = 0, out = 0, roomsOut = 0;
        for (const x of rows ?? []) {
            const exp = expectedOf(x), got = Math.max(0, Number(x.returned) || 0), o = Math.max(0, exp - got);
            given += exp; back += got; out += o; if (o > 0) roomsOut++;
            const e = byDay.get(x.day) || { given: 0, back: 0, out: 0, rooms: 0 };
            e.given += exp; e.back += got; e.out += o; e.rooms++;
            byDay.set(x.day, e);
        }
        const days = [...byDay.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1));   // most recent first
        return { given, back, out, roomsOut, rooms: (rows ?? []).length, days };
    }, [rows, bedsOf]);   // eslint-disable-line react-hooks/exhaustive-deps

    const pct = agg.given ? Math.round(agg.back / agg.given * 100) : 0;
    const kpis: [string, string | number, string, string][] = [
        ['Cards given', agg.given, `${agg.rooms} room record${agg.rooms === 1 ? '' : 's'}`, ''],
        ['Cards back', agg.back, agg.given ? `${pct}% collected` : '', agg.back ? 'ok' : ''],
        ['Still out', agg.out, agg.roomsOut ? `${agg.roomsOut} room${agg.roomsOut === 1 ? '' : 's'}` : 'all collected', agg.out ? 'bad' : 'ok'],
        ['Days with returns', agg.days.filter(d => d[1].back > 0).length, '', ''],
    ];
    const setRange = (nFrom: number) => { setFrom(shift(today, nFrom)); setTo(today); };
    const thisMonth = () => { const d = new Date(); setFrom(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-01`); setTo(today); };

    return (
        <div className="mx-auto grid max-w-[2400px] min-w-0 gap-3 px-3 pb-10 pt-4 sm:px-4">
            <header className="grid gap-3">
                <p className="text-sm text-muted-foreground">Cards given, back and still out across a chosen period (by departure day).</p>
                <div className="flex flex-wrap items-end gap-3">
                    <div className="grid gap-1"><Label htmlFor="kyFrom">From</Label><Input id="kyFrom" type="date" value={from} max={to} onChange={e => setFrom(e.target.value || from)} /></div>
                    <div className="grid gap-1"><Label htmlFor="kyTo">To</Label><Input id="kyTo" type="date" value={to} min={from} onChange={e => setTo(e.target.value || to)} /></div>
                    <div className="flex gap-1.5 pb-0.5">
                        <Button variant="outline" onClick={() => setRange(-6)}>Last 7 days</Button>
                        <Button variant="outline" onClick={() => setRange(-29)}>Last 30 days</Button>
                        <Button variant="outline" onClick={thisMonth}>This month</Button>
                    </div>
                </div>
            </header>
            {msg && <p role="status" className="text-sm font-semibold text-destructive">{msg}</p>}

            <section className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {kpis.map(([l, v, sub, c]) => (
                    <div key={l} className={cn('grid gap-0.5 rounded-xl border bg-card p-3', c === 'ok' && 'border-ok/40', c === 'bad' && 'border-destructive/40')}>
                        <span className="text-xs text-muted-foreground">{l}</span>
                        <b className={cn('text-2xl', c === 'ok' && 'text-ok', c === 'bad' && 'text-destructive')}>{rows === null ? '—' : v}</b>
                        <small className="text-xs text-muted-foreground">{sub}</small>
                    </div>
                ))}
            </section>

            <section className="overflow-x-auto rounded-xl border bg-card">
                <table className="w-full min-w-[420px] text-sm">
                    <thead><tr className="border-b bg-muted/50 text-left text-xs text-muted-foreground">
                        <th className="px-3 py-2 font-semibold">Departure day</th>
                        <th className="px-3 py-2 text-right font-semibold">Rooms</th>
                        <th className="px-3 py-2 text-right font-semibold">Given</th>
                        <th className="px-3 py-2 text-right font-semibold">Back</th>
                        <th className="px-3 py-2 text-right font-semibold">Still out</th>
                        <th className="px-3 py-2 text-right font-semibold">Collected</th>
                    </tr></thead>
                    <tbody>
                        {rows === null ? <tr><td colSpan={6} className="p-4"><SkLines /></td></tr>
                            : agg.days.length ? agg.days.map(([d, v]) => (
                                <tr key={d} className="border-b last:border-0">
                                    <td className="px-3 py-2 font-semibold">{dmy(d)}</td>
                                    <td className="px-3 py-2 text-right tabular-nums">{v.rooms}</td>
                                    <td className="px-3 py-2 text-right tabular-nums">{v.given}</td>
                                    <td className="px-3 py-2 text-right tabular-nums">{v.back}</td>
                                    <td className={cn('px-3 py-2 text-right tabular-nums font-semibold', v.out ? 'text-destructive' : 'text-ok')}>{v.out || '✓'}</td>
                                    <td className="px-3 py-2 text-right tabular-nums">{v.given ? `${Math.round(v.back / v.given * 100)}%` : '—'}</td>
                                </tr>
                            )) : <tr><td colSpan={6} className="p-6 text-center text-muted-foreground">No cards recorded in this period.</td></tr>}
                    </tbody>
                </table>
            </section>
        </div>
    );
}

/* ======================================================================= Page */

type Mode = 'arrivals' | 'departures' | 'analytics';

export default function KeyCardsPage() {
    const { siteId } = useSite();
    const classic = siteId === 'makkah';
    const [tab, setTab] = useState<Mode>('arrivals');
    if (classic) return <DeparturesTab />;
    return (
        <div className="mx-auto grid max-w-[2400px] min-w-0 gap-2 px-3 pt-4 sm:px-4">
            <h1 className="text-2xl font-bold text-primary">Room Key Cards</h1>
            <Tabs value={tab} onValueChange={v => setTab(v as Mode)}>
                <TabsList variant="underline" className="flex-wrap">
                    <TabsTrigger value="arrivals">🛬 Arrivals</TabsTrigger>
                    <TabsTrigger value="departures">🛫 Departures</TabsTrigger>
                    <TabsTrigger value="analytics">📊 Analytics</TabsTrigger>
                </TabsList>
                <TabsContent value="arrivals"><ArrivalsTab /></TabsContent>
                <TabsContent value="departures"><DeparturesTab embedded /></TabsContent>
                <TabsContent value="analytics"><AnalyticsTab /></TabsContent>
            </Tabs>
        </div>
    );
}
