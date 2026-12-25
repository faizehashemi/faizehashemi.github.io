import { SkLines } from '@/components/Skeleton';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useConfirm } from '@/components/ConfirmDialog';
import { cn } from '@/lib/utils';
import { dmy, natural } from '@/lib/format';
import { useSlips } from '@/hooks/useSlips';
import { useCore, useGuard, useSite } from '@/pms/PmsContext';
import './key-cards.css';
import { cardsSheet, LAYOUTS } from './sheet';
import { givenTo } from './cards';

// Room Key Cards (Rooms): the key cards given to the rooms of every group leaving on a day (one card per assigned bed) and how many came back.
// Groups and rooms come from the slips (core/stay.js departuresOf — a delayed group leaves room by room, so only the rooms leaving that day
// show); the returned count is saved (GET / PUT /api/key-cards), per slip, room and day, shared by every desk of the site. In Madina a desk can also
// write how many cards a room was really given (children often get none); empty = one card per bed.
// Taps are saved after half a second, together.
// Makkah keeps the first layout (the desks' sheet: rooms eight to a line, cards given under each room, − / + for the cards back); Madina has a tick box per room.

const pad = (n: number) => String(n).padStart(2, '0');
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const shift = (day: string, n: number) => { const x = new Date(`${day}T12:00`); x.setDate(x.getDate() + n); return ymd(x); };
const hm = (ms: number) => new Date(ms).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
const MAX = 99;
const key = (slipId: number | string, room: string) => `${slipId}|${room}`;

type Slip = Record<string, any>;
type Group = { slip: Slip; at: number; part: boolean; rooms: [string, number][]; beds: Map<string, number>; pax: number };
type Pending = { slip_id: number; room_no: string; returned?: number; given?: number | null };

export default function KeyCardsPage() {
    const { cloud, stay, transport, ums } = useCore();
    const T = transport as any;
    const guard = useGuard();
    const { site, siteId } = useSite();
    const { ask, dialog } = useConfirm();
    const writable = cloud.canWrite(siteId);
    const classic = siteId === 'makkah';
    const slips = useSlips(30_000);

    const [day, setDay] = useState(ymd(new Date()));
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
                                <Input type="number" inputMode="numeric" min={0} max={MAX} disabled={!writable} aria-label={`Cards given to room ${room}`} className={cn('h-9 w-16 bg-white text-center text-base font-bold', iss !== beds && 'border-primary')} key={`${iss}-${beds}`} defaultValue={iss}
                                    onFocus={e => e.target.select()} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }} onBlur={e => { const v = e.target.value; e.target.value = String(v.trim() === '' ? beds : Math.max(0, Math.min(MAX, Math.round(Number(v) || 0)))); giveCards(g, room, iss, v); }} />
                                <span className="text-sm text-muted-foreground">card{iss === 1 ? '' : 's'} given{iss !== beds && `, ${beds} bed${beds === 1 ? '' : 's'}`}</span>
                                {n > 0 && n !== iss && <span className="ml-auto text-xs font-semibold">{n} back</span>}
                            </div>
                        );
                    })}
                </div>}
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
            <header className="grid gap-3 print:hidden">
                <div>
                    <h1 className="text-2xl font-bold text-primary">Room Key Cards</h1>
                    <p className="text-sm text-muted-foreground">Cards given to the rooms of every group leaving that day (one card per assigned bed). {classic ? '' : 'If a room got fewer or more cards, write the number given. '}Record how many came back.</p>
                </div>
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
