import { useMemo, useState } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Copy, FileSpreadsheet, MessageCircle, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { SkLines } from '@/components/Skeleton';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useSlips } from '@/hooks/useSlips';
import { cn } from '@/lib/utils';
import { useCore, useGuard, useLoadCore, useParams, useSite } from '@/pms/PmsContext';
import { STATUSES, STATUS_TONE, VEHICLES, choiceOf, dmy, hotelsFor, infoOf, messagesOf, phoneOf, tripsOf, waLink, type Driver, type Kind, type Saved, type Trip } from './vehicles';

// Transport → Vehicles: who collects each group at the airport, and who takes each group to it. The groups come from this site's slips (UMS flights);
// the desks choose the driver, vehicle, terminal and status, and send the messages. #/<site>/vehicles?day=YYYY-MM-DD&tab=arr|dep|drivers

type Data = { trips: Saved[]; drivers: Driver[]; can_edit: boolean };
const p2 = (n: number) => String(n).padStart(2, '0');
const iso = (d: Date) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const shift = (day: string, n: number) => { const [y, m, d] = day.split('-').map(Number); return iso(new Date(y, m - 1, d + n)); };
const longDay = (day: string) => { const [y, m, d] = day.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }); };
const sel = 'h-9 w-full border bg-background px-2 text-sm';
const say = (e: any) => toast.error(e?.message || String(e));
async function copy(text: string, what: string) { try { await navigator.clipboard.writeText(text); toast(`${what} copied.`); } catch { toast.error('The browser did not allow copying. Select the text and copy it.'); } }

export default function VehiclesPage() {
    const { cloud, ums } = useCore() as any;
    const guard = useGuard(), params = useParams(), qc = useQueryClient();
    const { site, siteId } = useSite();
    const today = iso(new Date());
    const [day, setDay] = useState(/^\d{4}-\d{2}-\d{2}$/.test(params.get('day') || '') ? params.get('day')! : today);
    const [tab, setTab] = useState<Kind | 'drivers'>(params.get('tab') === 'dep' ? 'dep' : params.get('tab') === 'drivers' ? 'drivers' : 'arr');
    const [open, setOpen] = useState<Trip | null>(null), [all, setAll] = useState(false), [statusOnly, setStatusOnly] = useState('');
    const slips = useSlips(120_000);
    const q = useQuery({ queryKey: ['vehicles', siteId, day], placeholderData: keepPreviousData, refetchInterval: 30_000, queryFn: async () => (await guard(cloud.request('GET', `/api/vehicles?site=${siteId}&from=${day}&to=${day}`))) as Data });
    const drivers = q.data?.drivers ?? [], canEdit = !!q.data?.can_edit && !!cloud.canWrite(siteId);
    const trips = useMemo(() => (tab === 'drivers' || !slips.data || !q.data ? null : tripsOf({ kind: tab, day, site: siteId, slips: slips.data, saved: q.data.trips, byRoad: ums.byRoad })), [tab, slips.data, q.data, day, siteId, ums]);
    const shown = trips?.filter(t => !statusOnly || choiceOf(t).status === statusOnly);
    const driverOf = (id: number | null | undefined) => drivers.find(d => d.id === id);
    const hotels = hotelsFor(siteId);

    /** keeps a trip's choices (and what its messages were made from); ref: true gives it the next REF number if it has none */
    async function save(t: Trip, patch: Partial<ReturnType<typeof choiceOf>>, ref = false) {
        const c = { ...choiceOf(t), ...patch };
        const r = (await guard(cloud.request('PUT', '/api/vehicles/trip', { site: siteId, kind: t.kind, sh: t.sh, day: t.day, ...c, ref, info: infoOf({ ...t, saved: { ...(t.saved as Saved), ...c } as Saved }, driverOf(c.driver_id)) }))) as { trip: Saved };
        qc.setQueryData<Data>(['vehicles', siteId, day], d => d && { ...d, trips: [...d.trips.filter(x => !(x.kind === t.kind && x.sh === t.sh)), r.trip] });
        return r.trip;
    }
    const setDayTo = (d: string) => { setDay(d); setOpen(null); };
    const counts = (trips ?? []).reduce<Record<string, number>>((m, t) => { const s = choiceOf(t).status; m[s] = (m[s] || 0) + 1; return m; }, {});

    return (
        <div className="mx-auto grid w-full max-w-[1500px] grid-cols-[minmax(0,1fr)] gap-4 px-3 pb-12 pt-4 sm:px-5">
            <header className="flex flex-wrap items-end justify-between gap-3">
                <div><h1 className="text-2xl font-bold text-primary">Vehicles</h1><p className="max-w-3xl text-sm text-muted-foreground">{site.label}. The groups that land or fly out, from the slips. Choose the driver and vehicle, then send the messages.</p></div>
                {tab !== 'drivers' && <div className="flex flex-wrap items-center gap-2">
                    <Button variant="outline" size="icon" aria-label="The day before" onClick={() => setDayTo(shift(day, -1))}><ChevronLeft className="size-4" /></Button>
                    <Input type="date" className="w-40" value={day} onChange={e => e.target.value && setDayTo(e.target.value)} aria-label="Day" />
                    <Button variant="outline" size="icon" aria-label="The day after" onClick={() => setDayTo(shift(day, 1))}><ChevronRight className="size-4" /></Button>
                    {day !== today && <Button variant="ghost" onClick={() => setDayTo(today)}>Today</Button>}
                </div>}
            </header>
            <div role="tablist" className="flex border-b">{([['arr', 'Arrivals'], ['dep', 'Departures'], ['drivers', 'Drivers']] as const).map(([id, l]) =>
                <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => { setTab(id); setStatusOnly(''); }} className={cn('-mb-px border-b-2 px-4 py-2 text-sm font-semibold', tab === id ? 'border-primary text-primary' : 'border-transparent text-muted-foreground')}>{l}</button>)}</div>
            {q.error && <p role="alert" className="font-semibold text-destructive">{(q.error as Error).message}</p>}
            {tab === 'drivers' ? <Drivers siteId={siteId} canEdit={canEdit} /> : <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-lg font-bold">{tab === 'arr' ? 'Arrivals' : 'Departures'}, {longDay(day)}</h2>
                    {!!trips?.length && <div className="flex flex-wrap gap-2"><Button variant="outline" onClick={() => setAll(true)}><Copy className="size-4" />All messages of the day</Button></div>}
                </div>
                {!!trips?.length && <div className="flex flex-wrap gap-2 text-sm">{STATUSES.map(s => <button key={s} type="button" aria-pressed={statusOnly === s} onClick={() => setStatusOnly(statusOnly === s ? '' : s)}
                    className={cn('border border-l-4 px-2.5 py-1', STATUS_TONE[s], statusOnly === s && 'ring-2 ring-primary')}>{s}: <b className="tabular-nums">{counts[s] || 0}</b></button>)}</div>}
                {!trips ? <SkLines rows={8} /> : !shown!.length ? <p className="border bg-card p-4 text-sm text-muted-foreground">{trips.length ? 'No group has this status.' : `No group ${tab === 'arr' ? 'lands' : 'flies out'} on this day by the slips.`}</p>
                    : <div className="grid gap-2">{shown!.map(t => <TripRow key={t.key} t={t} drivers={drivers} canEdit={canEdit} save={save} onMessages={() => setOpen(t)} />)}</div>}
            </>}
            {open && <Messages t={trips?.find(x => x.key === open.key) ?? open} driver={driverOf(choiceOf(trips?.find(x => x.key === open.key) ?? open).driver_id)} hotels={hotels} canEdit={canEdit} save={save} onClose={() => setOpen(null)} />}
            {all && trips && <AllMessages trips={trips} driverOf={driverOf} hotels={hotels} onClose={() => setAll(false)} />}
        </div>
    );
}

function TripRow({ t, drivers, canEdit, save, onMessages }: { t: Trip; drivers: Driver[]; canEdit: boolean; save: (t: Trip, p: any) => Promise<Saved>; onMessages: () => void }) {
    const c = choiceOf(t), [busy, setBusy] = useState(false);
    const set = async (p: any) => { setBusy(true); try { await save(t, p); } catch (e) { say(e); } finally { setBusy(false); } };
    return (
        <div className={cn('grid gap-3 border border-l-4 bg-card p-3 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1.4fr)]', STATUS_TONE[c.status])}>
            <div className="min-w-0 text-sm">
                <p className="flex flex-wrap items-baseline gap-x-3"><b className="text-base">{t.time || 'No time'}</b><span className="font-semibold">SH {t.sh}</span>{t.saved?.ref && <span className="text-xs text-muted-foreground">REF {t.saved.ref}</span>}</p>
                <p className="font-semibold">{t.name || 'No name'}</p>
                <p className="text-muted-foreground">{t.contact ? <a className="underline" href={waLink(t.contact, '')} target="_blank" rel="noreferrer">{t.contact}</a> : 'No contact'}{t.country ? `, ${t.country}` : ''}</p>
            </div>
            <div className="min-w-0 text-sm">
                <p>{t.flight || 'No flight'}{t.port ? ` @ ${t.port}` : ''}</p>
                <p className="text-muted-foreground">{t.dest}</p>
                {t.kind === 'dep' && t.pickup && <p>Pick-up from the hotel: <b>{t.pickup}</b></p>}
                <p><b className="tabular-nums">{t.pax} pax</b>{t.slip ? <span className="text-muted-foreground">: gents {t.gents}, ladies {t.ladies}, children {t.children}, infants {t.infants}</span> : <span className="text-muted-foreground"> (from the old sheet)</span>}</p>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
                <label className="grid gap-0.5 text-xs font-semibold">Driver<select className={sel} disabled={!canEdit || busy} value={c.driver_id ?? ''} onChange={e => void set({ driver_id: e.target.value ? Number(e.target.value) : null })}>
                    <option value="">Not chosen</option>{drivers.filter(d => d.active || d.id === c.driver_id).map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
                <label className="grid gap-0.5 text-xs font-semibold">Vehicle<select className={sel} disabled={!canEdit || busy} value={c.vehicle} onChange={e => void set({ vehicle: e.target.value })}>{VEHICLES.map(v => <option key={v}>{v}</option>)}</select></label>
                <label className="grid gap-0.5 text-xs font-semibold">Status<select className={sel} disabled={!canEdit || busy} value={c.status} onChange={e => void set({ status: e.target.value })}>{STATUSES.map(v => <option key={v}>{v}</option>)}</select></label>
                <label className="grid gap-0.5 text-xs font-semibold">Terminal<Input className="h-9" disabled={!canEdit || busy} defaultValue={c.terminal} key={c.terminal} onBlur={e => { if (e.target.value.trim() !== c.terminal) void set({ terminal: e.target.value.trim() }); }} /></label>
                <label className="grid gap-0.5 text-xs font-semibold sm:col-span-2">Note<Input className="h-9" disabled={!canEdit || busy} defaultValue={c.note} key={c.note} maxLength={500} onBlur={e => { if (e.target.value.trim() !== c.note) void set({ note: e.target.value.trim() }); }} /></label>
                <Button className="sm:col-span-2" variant="outline" onClick={onMessages}><MessageCircle className="size-4" />Messages</Button>
            </div>
        </div>);
}

function Messages({ t, driver, hotels, canEdit, save, onClose }: { t: Trip; driver: Driver | undefined; hotels: ReturnType<typeof hotelsFor>; canEdit: boolean; save: (t: Trip, p: any, ref?: boolean) => Promise<Saved>; onClose: () => void }) {
    const [busy, setBusy] = useState(false);
    const m = messagesOf(t, driver, t.saved?.ref ?? null, hotels);
    /** the driver's message carries a REF number: the first time it is copied or sent, the trip gets the next one */
    const driverText = async () => {
        if (t.saved?.ref || !canEdit) return m.driverMsg;
        setBusy(true);
        try { const s = await save(t, {}, true); return messagesOf({ ...t, saved: s }, driver, s.ref, hotels).driverMsg; } finally { setBusy(false); }
    };
    const sentToDriver = () => { if (canEdit && choiceOf(t).status !== 'Driver Message sent') void save(t, { status: 'Driver Message sent' }).catch(say); };
    const box = (title: string, text: string, actions: React.ReactNode) => (
        <section className="grid gap-1.5"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-bold">{title}</h3><div className="flex flex-wrap gap-2">{actions}</div></div>
            <Textarea readOnly rows={Math.min(16, text.split('\n').length + 1)} className="font-mono text-xs" value={text} /></section>);
    return (
        <Dialog open onOpenChange={o => { if (!o) onClose(); }}>
            <DialogContent className="max-h-[94vh] overflow-y-auto sm:max-w-[min(1000px,96vw)]">
                <DialogHeader><DialogTitle>SH {t.sh}, {t.name}</DialogTitle><DialogDescription>{t.kind === 'arr' ? 'Arrival' : 'Departure'} {dmy(t.date)} {t.time}. {driver ? `Driver ${driver.name}.` : 'No driver chosen yet: choose one first for the driver’s message.'}</DialogDescription></DialogHeader>
                <div className="grid gap-4 lg:grid-cols-2">
                    {box('Driver’s message', m.driverMsg, <>
                        <Button size="sm" variant="outline" disabled={busy} onClick={() => void driverText().then(x => copy(x, 'The driver’s message')).catch(say)}><Copy className="size-4" />Copy</Button>
                        {driver?.phone && <Button size="sm" disabled={busy} onClick={() => { const w = window.open('about:blank', '_blank'); void driverText().then(x => { if (w) w.location.href = waLink(phoneOf(driver.phone), x); sentToDriver(); }).catch(e => { w?.close(); say(e); }); }}><MessageCircle className="size-4" />Send to {driver.name}</Button>}
                    </>)}
                    {box('Guest’s message', m.guestMsg, <>
                        <Button size="sm" variant="outline" onClick={() => void copy(m.guestMsg, 'The guest’s message')}><Copy className="size-4" />Copy</Button>
                        {t.contact && <Button size="sm" asChild><a href={waLink(t.contact, m.guestMsg)} target="_blank" rel="noreferrer"><MessageCircle className="size-4" />Send to the guest</a></Button>}
                    </>)}
                    {box('WhatsApp bulk', m.bulk, <Button size="sm" variant="outline" onClick={() => void copy(m.bulk, 'The bulk line')}><Copy className="size-4" />Copy</Button>)}
                    {m.bus ? box('Bus form (Ministry)', m.bus, <Button size="sm" variant="outline" onClick={() => void copy(m.bus, 'The bus form')}><Copy className="size-4" />Copy</Button>)
                        : <p className="self-center text-sm text-muted-foreground">The Ministry’s bus form is made when the vehicle is a bus or a coaster.</p>}
                </div>
            </DialogContent>
        </Dialog>);
}

/** every message of the day in one place, like the dated sheets of the old workbook (only trips with a driver get the driver's message) */
function AllMessages({ trips, driverOf, hotels, onClose }: { trips: Trip[]; driverOf: (id: number | null) => Driver | undefined; hotels: ReturnType<typeof hotelsFor>; onClose: () => void }) {
    const going = trips.filter(t => choiceOf(t).status !== 'Not Coming'), ms = going.map(t => ({ t, m: messagesOf(t, driverOf(choiceOf(t).driver_id), t.saved?.ref ?? null, hotels) }));
    const sets: [string, string][] = [['Driver’s messages', ms.filter(x => choiceOf(x.t).driver_id).map(x => x.m.driverMsg).join('\n\n')], ['Guests’ messages', ms.map(x => x.m.guestMsg).join('\n\n')],
        ['WhatsApp bulk', ms.map(x => x.m.bulk).join('\n\n')], ['Bus forms', ms.filter(x => x.m.bus).map(x => x.m.bus).join('\n\n')]];
    return (
        <Dialog open onOpenChange={o => { if (!o) onClose(); }}>
            <DialogContent className="max-h-[94vh] overflow-y-auto sm:max-w-[min(1000px,96vw)]">
                <DialogHeader><DialogTitle>All messages of the day</DialogTitle><DialogDescription>{going.length} groups (those marked Not Coming are left out). A driver’s message gets its REF number when it is copied or sent on its own.</DialogDescription></DialogHeader>
                {sets.map(([title, text]) => text && <section key={title} className="grid gap-1.5"><div className="flex items-center justify-between"><h3 className="font-bold">{title}</h3><Button size="sm" variant="outline" onClick={() => void copy(text, title)}><Copy className="size-4" />Copy</Button></div>
                    <Textarea readOnly rows={8} className="font-mono text-xs" value={text} /></section>)}
            </DialogContent>
        </Dialog>);
}

/* ------------------------------------------ drivers and their trips ------------------------------------------ */
function Drivers({ siteId, canEdit }: { siteId: string; canEdit: boolean }) {
    const { cloud } = useCore() as any, guard = useGuard(), loadCore = useLoadCore(), qc = useQueryClient();
    const now = new Date(), [from, setFrom] = useState(iso(new Date(now.getFullYear(), now.getMonth(), 1))), [to, setTo] = useState(iso(new Date(now.getFullYear(), now.getMonth() + 1, 0)));
    const [name, setName] = useState(''), [phone, setPhone] = useState(''), [who, setWho] = useState<number | null>(null);
    const q = useQuery({ queryKey: ['vehicles', siteId, 'ledger', from, to], placeholderData: keepPreviousData, queryFn: async () => (await guard(cloud.request('GET', `/api/vehicles?site=${siteId}&from=${from}&to=${to}`))) as Data });
    const drivers = q.data?.drivers ?? [], trips = (q.data?.trips ?? []).filter(t => t.status !== 'Not Coming');
    const refresh = () => void qc.invalidateQueries({ queryKey: ['vehicles', siteId] });
    const add = async () => { try { await guard(cloud.request('POST', '/api/vehicles/drivers', { site: siteId, name, phone })); setName(''); setPhone(''); refresh(); toast('Driver added.'); } catch (e) { say(e); } };
    const edit = async (d: Driver, p: Partial<Driver>) => { try { await guard(cloud.request('PUT', `/api/vehicles/drivers/${d.id}`, { ...d, ...p })); refresh(); } catch (e) { say(e); } };
    const name0 = (t: Saved) => drivers.find(d => d.id === t.driver_id)?.name || t.info?.driver || 'No driver';
    const byDriver = [...trips.reduce((m, t) => m.set(name0(t), [...(m.get(name0(t)) ?? []), t]), new Map<string, Saved[]>())].sort((a, b) => b[1].length - a[1].length);
    const list = who === null ? trips : trips.filter(t => t.driver_id === who);
    async function excel() {
        try {
            const { loadScript } = (await loadCore('lib')) as any;
            await loadScript('https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js');
            const wb = new (window as any).ExcelJS.Workbook();
            for (const [d, ts] of byDriver) {
                const ws = wb.addWorksheet(d.slice(0, 30).replace(/[\\/?*[\]:]/g, ' '));
                ws.columns = [['Date', 12], ['Arrival or departure', 12], ['REF', 8], ['SH', 10], ['Name', 34], ['Contact', 18], ['Date & time', 18], ['Flight', 34], ['Pax', 6], ['Vehicle', 10], ['Destination', 30], ['Status', 22]].map(([header, width]) => ({ header, width }));
                ws.getRow(1).font = { bold: true };
                for (const t of ts) ws.addRow([dmy(t.day), t.kind === 'arr' ? 'Arrival' : 'Departure', t.ref ?? '', t.sh, t.info?.name ?? '', t.info?.contact ?? '', t.info?.when ?? '', t.info?.flight ?? '', Number(t.info?.pax) || '', t.vehicle || t.info?.vehicle || '', t.info?.dest ?? '', t.status]);
                ws.eachRow((r: any) => { r.alignment = { vertical: 'top', wrapText: true }; });
            }
            const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([await wb.xlsx.writeBuffer()])); a.download = `Driver trips ${from} to ${to}.xlsx`; document.body.appendChild(a); a.click(); a.remove();
        } catch (e) { say(e); }
    }
    return (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
            <section className="grid content-start gap-2 border bg-card p-3">
                <h2 className="font-bold text-primary">Drivers</h2>
                {drivers.map(d => <div key={d.id} className={cn('grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-2', !d.active && 'opacity-60')}>
                    <Input className="h-8" defaultValue={d.name} key={d.name} disabled={!canEdit} aria-label="Name" onBlur={e => { if (e.target.value.trim().toUpperCase() !== d.name) void edit(d, { name: e.target.value.trim() }); }} />
                    <Input className="h-8" defaultValue={d.phone} key={d.phone} disabled={!canEdit} aria-label="Phone" onBlur={e => { if (e.target.value.trim() !== d.phone) void edit(d, { phone: e.target.value.trim() }); }} />
                    <Button size="sm" variant="ghost" disabled={!canEdit} onClick={() => void edit(d, { active: d.active ? 0 : 1 })}>{d.active ? 'Set aside' : 'Bring back'}</Button></div>)}
                {canEdit && <form className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] gap-2 border-t pt-2" onSubmit={e => { e.preventDefault(); void add(); }}>
                    <Input className="h-8" placeholder="Name" value={name} onChange={e => setName(e.target.value)} /><Input className="h-8" placeholder="Phone, e.g. 9665…" value={phone} onChange={e => setPhone(e.target.value)} />
                    <Button size="sm" type="submit" disabled={!name.trim()}><Plus className="size-4" />Add</Button></form>}
            </section>
            <section className="grid content-start gap-3 border bg-card p-3">
                <div className="flex flex-wrap items-end justify-between gap-2"><h2 className="font-bold text-primary">Trips by driver</h2>
                    <div className="flex flex-wrap items-end gap-2"><label className="grid gap-0.5 text-xs font-semibold">From<Input type="date" className="h-9" value={from} onChange={e => e.target.value && setFrom(e.target.value)} /></label>
                        <label className="grid gap-0.5 text-xs font-semibold">To<Input type="date" className="h-9" value={to} onChange={e => e.target.value && setTo(e.target.value)} /></label>
                        <Button variant="outline" disabled={!trips.length} onClick={() => void excel()}><FileSpreadsheet className="size-4" />Excel</Button></div></div>
                {!q.data ? <SkLines rows={6} /> : !trips.length ? <p className="text-sm text-muted-foreground">No trips between these dates.</p> : <>
                    <div className="flex flex-wrap gap-2">{byDriver.map(([d, ts]) => { const id = drivers.find(x => x.name === d)?.id ?? null; return <button key={d} type="button" aria-pressed={who === id && id !== null} onClick={() => setWho(who === id ? null : id)}
                        className={cn('border px-2.5 py-1 text-sm', who === id && id !== null && 'ring-2 ring-primary')}>{d}: <b className="tabular-nums">{ts.length}</b></button>; })}</div>
                    <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-left text-xs text-muted-foreground">{['Date', '', 'REF', 'SH', 'Name', 'Flight', 'Pax', 'Vehicle', 'Driver'].map((h, i) => <th key={i} className="px-2 py-1.5">{h}</th>)}</tr></thead>
                        <tbody>{list.map(t => <tr key={t.id} className="border-t"><td className="px-2 py-1.5 whitespace-nowrap">{dmy(t.day)}</td><td className="px-2 py-1.5">{t.kind === 'arr' ? 'Arrival' : 'Departure'}</td><td className="px-2 py-1.5 tabular-nums">{t.ref ?? ''}</td><td className="px-2 py-1.5">{t.sh.startsWith('H') ? '' : t.sh}</td>
                            <td className="px-2 py-1.5">{t.info?.name}</td><td className="px-2 py-1.5">{t.info?.flight}</td><td className="px-2 py-1.5 tabular-nums">{t.info?.pax}</td><td className="px-2 py-1.5">{t.vehicle || t.info?.vehicle}</td><td className="px-2 py-1.5">{name0(t)}</td></tr>)}</tbody></table></div></>}
            </section>
        </div>);
}
