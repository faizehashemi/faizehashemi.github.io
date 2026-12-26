import { useMemo, useState } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Copy, FileSpreadsheet, MessageCircle, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { SkLines } from '@/components/Skeleton';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useSlips } from '@/hooks/useSlips';
import { cn } from '@/lib/utils';
import { useCore, useGuard, useLoadCore, useParams, useSite } from '@/pms/PmsContext';
import { ImportExcel } from './ImportExcel';
import { MessageFormat } from './MessageFormat';
import { PAYMENTS, VEHICLES, choiceOf, dmy, hotelsFor, infoOf, isDeleted, messagesOf, phoneOf, reportOf, summaryOf, tripsOf, waLink, type Driver, type Formats, type Kind, type Saved, type Trip } from './vehicles';

// Transport → Vehicles: who collects each group at the airport, and who takes each group to it. Every group of the day comes from this site's slips;
// the desks choose the driver, vehicle, terminal and time, copy or send the messages shown in the row, and delete the trip when the guests use their
// own transport. Import Excel: groups of a UMS list that land at Jeddah and go straight to Madina, kept on this page only (no check-in). Report: each driver's trips for the month's hisaab, with voucher or cash. Message format: the site's own wording of the messages.
// #/<site>/vehicles?day=YYYY-MM-DD&tab=arr|dep|report|drivers|format

type Data = { trips: Saved[]; drivers: Driver[]; formats?: Formats; can_edit: boolean };
type Tab = Kind | 'report' | 'drivers' | 'format';
const p2 = (n: number) => String(n).padStart(2, '0');
const iso = (d: Date) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const shift = (day: string, n: number) => { const [y, m, d] = day.split('-').map(Number); return iso(new Date(y, m - 1, d + n)); };
const longDay = (day: string) => { const [y, m, d] = day.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }); };
const sel = 'h-9 w-full border bg-background px-2 text-sm';
const say = (e: any) => toast.error(e?.message || String(e));
const list = (xs: [string, number][]) => xs.map(([k, n]) => `${k} ${n}`).join(', ');
async function copy(text: string, what: string) { try { await navigator.clipboard.writeText(text); toast(`${what} copied.`); } catch { toast.error('The browser did not allow copying. Select the text and copy it.'); } }

export default function VehiclesPage() {
    const { cloud, ums } = useCore() as any;
    const guard = useGuard(), params = useParams(), qc = useQueryClient();
    const { site, siteId } = useSite();
    const today = iso(new Date());
    const [day, setDay] = useState(/^\d{4}-\d{2}-\d{2}$/.test(params.get('day') || '') ? params.get('day')! : today);
    const t0 = params.get('tab');
    const [tab, setTab] = useState<Tab>(t0 === 'dep' || t0 === 'report' || t0 === 'drivers' || t0 === 'format' ? t0 : 'arr');
    const slips = useSlips(120_000);
    const q = useQuery({ queryKey: ['vehicles', siteId, day], placeholderData: keepPreviousData, refetchInterval: 30_000, queryFn: async () => (await guard(cloud.request('GET', `/api/vehicles?site=${siteId}&from=${day}&to=${day}`))) as Data });
    const drivers = q.data?.drivers ?? [], canEdit = !!q.data?.can_edit && !!cloud.canWrite(siteId);
    const both = useMemo(() => {
        if (!slips.data || !q.data) return null;
        const a = { day, site: siteId, slips: slips.data, saved: q.data.trips, byRoad: ums.byRoad };
        return { arr: tripsOf({ kind: 'arr', ...a }), dep: tripsOf({ kind: 'dep', ...a }) };
    }, [slips.data, q.data, day, siteId, ums]);
    const driverOf = (id: number | null | undefined) => drivers.find(d => d.id === id);
    const hotels = hotelsFor(siteId);
    const sum = both && summaryOf(both.arr, both.dep, id => driverOf(id)?.name || '');
    const trips = both && (tab === 'arr' || tab === 'dep') ? both[tab] : null;

    /** keeps a trip's choices, and what its messages and the drivers' report are made from */
    async function save(t: Trip, patch: Partial<ReturnType<typeof choiceOf>>) {
        const c = { ...choiceOf(t), ...patch };
        const next: Trip = { ...t, time: c.time || t.baseTime, saved: { ...(t.saved as Saved), ...c, deleted: c.deleted ? 1 : 0 } as Saved };
        const r = (await guard(cloud.request('PUT', '/api/vehicles/trip', { site: siteId, kind: t.kind, sh: t.sh, day: t.day, ...c, info: infoOf(next, driverOf(c.driver_id)) }))) as { trip: Saved };
        qc.setQueryData<Data>(['vehicles', siteId, day], d => d && { ...d, trips: [...d.trips.filter(x => !(x.kind === t.kind && x.sh === t.sh)), r.trip] });
    }

    return (
        <div className="mx-auto grid w-full max-w-[1500px] grid-cols-[minmax(0,1fr)] gap-4 px-3 pb-12 pt-4 sm:px-5">
            <header className="flex flex-wrap items-end justify-between gap-3">
                <div><h1 className="text-2xl font-bold text-primary">Vehicles</h1><p className="max-w-3xl text-sm text-muted-foreground">{site.label}. Every group landing, or checking out for the airport, from the slips. Choose the driver and vehicle; the messages are in each row.</p></div>
                {(tab === 'arr' || tab === 'dep') && <div className="flex flex-wrap items-center gap-2">
                    <Button variant="outline" size="icon" aria-label="The day before" onClick={() => setDay(shift(day, -1))}><ChevronLeft className="size-4" /></Button>
                    <Input type="date" className="w-40" value={day} onChange={e => e.target.value && setDay(e.target.value)} aria-label="Day" />
                    <Button variant="outline" size="icon" aria-label="The day after" onClick={() => setDay(shift(day, 1))}><ChevronRight className="size-4" /></Button>
                    {canEdit && siteId === 'medina' && slips.data && <ImportExcel siteId={siteId} slips={slips.data} onDone={d => { setTab('arr'); if (d) setDay(d); }} />}
                    {day !== today && <Button variant="ghost" onClick={() => setDay(today)}>Today</Button>}
                </div>}
            </header>
            {q.error && <p role="alert" className="font-semibold text-destructive">{(q.error as Error).message}</p>}
            {(tab === 'arr' || tab === 'dep') && (!sum ? <SkLines rows={2} /> : <section aria-label="Summary of the day" className="grid gap-2 border bg-card p-3">
                <h2 className="font-bold">Summary, {longDay(day)}</h2>
                <div className="grid gap-3 sm:grid-cols-2">{([['arr', 'Arrivals'], ['dep', 'Departures']] as const).map(([k, l]) => { const s = sum[k]; return (
                    <div key={k} className="grid content-start gap-0.5 border-l-4 border-l-primary pl-3 text-sm">
                        <p className="text-base"><b>{l}</b>: <b className="tabular-nums">{s.groups}</b> groups, <b className="tabular-nums">{s.pax}</b> pax</p>
                        {!!s.groups && <p>Vehicles: {list(s.vehicles)}</p>}
                        {!!s.drivers.length && <p>Drivers: {list(s.drivers)}</p>}
                        {!!s.noDriver && <p className="font-semibold text-destructive">No driver yet: {s.noDriver}</p>}
                        {!!s.deleted && <p className="text-muted-foreground">Deleted (own transport): {s.deleted}</p>}
                    </div>); })}</div>
            </section>)}
            <div role="tablist" className="flex flex-wrap border-b">{([['arr', 'Arrivals'], ['dep', 'Departures'], ['report', 'Report'], ['drivers', 'Drivers'], ['format', 'Message format']] as const).map(([id, l]) =>
                <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={cn('-mb-px border-b-2 px-4 py-2 text-sm font-semibold', tab === id ? 'border-primary text-primary' : 'border-transparent text-muted-foreground')}>{l}</button>)}</div>
            {tab === 'report' ? <Report siteId={siteId} /> : tab === 'drivers' ? <Drivers siteId={siteId} drivers={drivers} canEdit={canEdit} />
                : tab === 'format' ? (!q.data ? <SkLines rows={8} /> : <MessageFormat key={siteId} siteId={siteId} formats={q.data.formats ?? {}} canEdit={canEdit} hotels={hotels} arr={both?.arr.find(t => !isDeleted(t))} dep={both?.dep.find(t => !isDeleted(t))} driverOf={driverOf} day={day} />) : <>
                <h2 className="text-lg font-bold">{tab === 'arr' ? 'Arrivals' : 'Departures'}, {longDay(day)}</h2>
                {!trips ? <SkLines rows={8} /> : !trips.length ? <p className="border bg-card p-4 text-sm text-muted-foreground">{tab === 'arr' ? 'No group lands on this day by the slips.' : 'No group checks out for the airport on this day by the slips.'}</p>
                    : <div className="grid gap-3">{trips.map(t => <TripRow key={t.key} t={t} drivers={drivers} driver={driverOf(choiceOf(t).driver_id)} hotels={hotels} formats={q.data?.formats} canEdit={canEdit} save={save} />)}</div>}
            </>}
        </div>
    );
}

function TripRow({ t, drivers, driver, hotels, formats, canEdit, save }: { t: Trip; drivers: Driver[]; driver: Driver | undefined; hotels: ReturnType<typeof hotelsFor>; formats?: Formats; canEdit: boolean; save: (t: Trip, p: any) => Promise<void> }) {
    const c = choiceOf(t), [busy, setBusy] = useState(false), gone = isDeleted(t), arr = t.kind === 'arr';
    const set = async (p: any) => { setBusy(true); try { await save(t, p); } catch (e) { say(e); } finally { setBusy(false); } };
    const head = (
        <div className="min-w-0 text-sm">
            <p className="flex flex-wrap items-baseline gap-x-3"><b className="text-base tabular-nums">{t.time || 'No time'}</b><span className="font-semibold">SH {t.sh}</span><span className="font-semibold">{t.name || 'No name'}</span></p>
            <p className="text-muted-foreground">{t.contact ? <a className="underline" href={waLink(t.contact, '')} target="_blank" rel="noreferrer">{t.contact}</a> : 'No contact'}{t.country ? `, ${t.country}` : ''}</p>
            <p>{t.flight || 'No flight'}{t.port ? ` @ ${t.port}` : ''}{!arr && t.flightTime ? `, flight at ${t.flightTime}` : ''}</p>
            <p className="text-muted-foreground">{t.dest}</p>
            <p><b className="tabular-nums">{t.pax} pax</b>{t.slip ? <span className="text-muted-foreground">: gents {t.gents}, ladies {t.ladies}, children {t.children}, infants {t.infants}</span> : <span className="text-muted-foreground"> (from the old sheet)</span>}</p>
            {t.saved?.info?.xl && t.slip && !t.slip.id && <p className="text-muted-foreground">Imported from Excel, not in check-ins</p>}
        </div>);
    if (gone) return (
        <div className="grid items-center gap-3 border border-dashed bg-muted/40 p-3 opacity-80 sm:grid-cols-[minmax(0,1fr)_auto]">
            <div className="min-w-0">{head}<p className="mt-1 text-sm font-semibold">Deleted: own transport. Not counted and not in the drivers’ hisaab.</p></div>
            {canEdit && <Button variant="outline" disabled={busy} onClick={() => void set({ deleted: false })}><RotateCcw className="size-4" />Restore</Button>}
        </div>);
    const m = messagesOf(t, driver, hotels, formats);
    const box = (title: string, text: string, actions: React.ReactNode, rows?: number) => (
        <section className="grid min-w-0 content-start gap-1.5"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-bold">{title}</h3><div className="flex flex-wrap gap-1.5">{actions}</div></div>
            <textarea readOnly rows={rows ?? Math.min(18, text.split('\n').length)} className="w-full resize-y border bg-background p-2 font-mono text-xs leading-snug" value={text} aria-label={title} /></section>);
    return (
        <div className="grid gap-3 border border-l-4 border-l-primary bg-card p-3">
            <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
                {head}
                <div className="grid gap-2 sm:grid-cols-3">
                    <label className="grid gap-0.5 text-xs font-semibold">Driver<select className={sel} disabled={!canEdit || busy} value={c.driver_id ?? ''} onChange={e => void set({ driver_id: e.target.value ? Number(e.target.value) : null })}>
                        <option value="">Not chosen</option>{drivers.filter(d => d.active || d.id === c.driver_id).map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
                    <label className="grid gap-0.5 text-xs font-semibold">Voucher or cash<select className={sel} disabled={!canEdit || busy} value={c.payment} onChange={e => void set({ payment: e.target.value })}>
                        <option value="">Not chosen</option>{PAYMENTS.map(v => <option key={v}>{v}</option>)}</select></label>
                    <label className="grid gap-0.5 text-xs font-semibold">Vehicle<select className={sel} disabled={!canEdit || busy} value={c.vehicle} onChange={e => void set({ vehicle: e.target.value })}>{VEHICLES.map(v => <option key={v}>{v}</option>)}</select></label>
                    <label className="grid gap-0.5 text-xs font-semibold">{arr ? 'Arrival time' : 'Pick-up time'}<Input type="time" className="h-9" disabled={!canEdit || busy} defaultValue={t.time} key={t.time}
                        onBlur={e => { const v = e.target.value; if (v !== t.time) void set({ time: v === t.baseTime ? '' : v }); }} /></label>
                    <label className="grid gap-0.5 text-xs font-semibold">Terminal<Input className="h-9" disabled={!canEdit || busy} defaultValue={c.terminal} key={c.terminal} onBlur={e => { if (e.target.value.trim() !== c.terminal) void set({ terminal: e.target.value.trim() }); }} /></label>
                    <label className="grid gap-0.5 text-xs font-semibold">Note<Input className="h-9" disabled={!canEdit || busy} defaultValue={c.note} key={c.note} maxLength={500} onBlur={e => { if (e.target.value.trim() !== c.note) void set({ note: e.target.value.trim() }); }} /></label>
                    {c.time && <p className="text-xs text-muted-foreground sm:col-span-3">Time changed from {t.baseTime || 'none'} {t.slip?.id ? 'on the slip' : 'in the file'}.</p>}
                    {canEdit && <Button variant="outline" className="sm:col-span-3" disabled={busy} onClick={() => void set({ deleted: true })}><Trash2 className="size-4" />Delete: guests use their own transport</Button>}
                </div>
            </div>
            <div className={cn('grid gap-3', arr ? 'md:grid-cols-2 xl:grid-cols-4' : 'md:grid-cols-2')}>
                {box(arr ? 'Driver’s message' : 'Message', m.driverMsg, <>
                    <Button size="sm" variant="outline" onClick={() => void copy(m.driverMsg, 'The message')}><Copy className="size-4" />Copy</Button>
                    {driver?.phone && <Button size="sm" asChild><a href={waLink(phoneOf(driver.phone), m.driverMsg)} target="_blank" rel="noreferrer"><MessageCircle className="size-4" />{driver.name}</a></Button>}
                </>)}
                {arr && box('Guest’s message', m.guestMsg, <>
                    <Button size="sm" variant="outline" onClick={() => void copy(m.guestMsg, 'The guest’s message')}><Copy className="size-4" />Copy</Button>
                    {t.contact && <Button size="sm" asChild><a href={waLink(t.contact, m.guestMsg)} target="_blank" rel="noreferrer"><MessageCircle className="size-4" />Guest</a></Button>}
                </>)}
                {arr && box('WhatsApp bulk', m.bulk, <Button size="sm" variant="outline" onClick={() => void copy(m.bulk, 'The bulk line')}><Copy className="size-4" />Copy</Button>, 2)}
                {arr && m.bus && box('Bus form (Ministry)', m.bus, <Button size="sm" variant="outline" onClick={() => void copy(m.bus, 'The bus form')}><Copy className="size-4" />Copy</Button>)}
            </div>
        </div>);
}

/* ------------------------------------------ the drivers' report (hisaab) ------------------------------------------ */
function Report({ siteId }: { siteId: string }) {
    const { cloud } = useCore() as any, guard = useGuard(), loadCore = useLoadCore();
    const now = new Date(), [from, setFrom] = useState(iso(new Date(now.getFullYear(), now.getMonth(), 1))), [to, setTo] = useState(iso(new Date(now.getFullYear(), now.getMonth() + 1, 0)));
    const [who, setWho] = useState<string | null>(null);
    const q = useQuery({ queryKey: ['vehicles', siteId, 'report', from, to], placeholderData: keepPreviousData, queryFn: async () => (await guard(cloud.request('GET', `/api/vehicles?site=${siteId}&from=${from}&to=${to}`))) as Data });
    const r = q.data ? reportOf(q.data.trips, q.data.drivers) : null;
    const total = r?.rows.reduce((n, x) => n + x.trips.length, 0) ?? 0;
    const add = (k: 'arr' | 'dep' | 'pax' | 'voucher' | 'cash' | 'notChosen') => r?.rows.reduce((n, x) => n + x[k], 0) ?? 0;
    const shown = r ? (who ? r.rows.filter(x => x.driver === who) : r.rows) : [];
    const month = (n: number) => { const a = new Date(now.getFullYear(), now.getMonth() + n, 1); setFrom(iso(a)); setTo(iso(new Date(a.getFullYear(), a.getMonth() + 1, 0))); setWho(null); };
    const cell = (t: Saved) => [dmy(t.day), t.kind === 'arr' ? 'Arrival' : 'Departure', /^H/.test(t.sh) ? '' : t.sh, t.info?.name ?? '', (t.info?.when || '').replace(/^\S+\s*/, ''), t.info?.flight ?? '', Number(t.info?.pax) || 0, t.vehicle || t.info?.vehicle || '', t.info?.dest ?? '', t.payment || 'Not chosen'];
    const HEAD = ['Date', 'Arrival or departure', 'SH', 'Name', 'Time', 'Flight', 'Pax', 'Vehicle', 'Destination', 'Voucher or cash'];
    async function excel() {
        if (!r) return;
        try {
            const { loadScript } = (await loadCore('lib')) as any;
            await loadScript('https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js');
            const wb = new (window as any).ExcelJS.Workbook(), safe = (s: string) => s.slice(0, 30).replace(/[\\/?*[\]:]/g, ' ');
            const s0 = wb.addWorksheet('Summary');
            s0.columns = [['Driver', 22], ['Trips', 8], ['Arrivals', 10], ['Departures', 11], ['Pax', 8], ['Voucher', 9], ['Cash', 8], ['Not chosen', 11], ['Vehicles', 40]].map(([header, width]) => ({ header, width }));
            for (const x of r.rows) s0.addRow([x.driver, x.trips.length, x.arr, x.dep, x.pax, x.voucher, x.cash, x.notChosen, list(x.vehicles)]);
            s0.addRow(['Total', total, add('arr'), add('dep'), add('pax'), add('voucher'), add('cash'), add('notChosen')]); s0.getRow(1).font = { bold: true }; s0.lastRow.font = { bold: true };
            for (const x of r.rows) {
                const ws = wb.addWorksheet(safe(x.driver));
                ws.columns = HEAD.map((header, i) => ({ header, width: [12, 12, 10, 34, 8, 34, 6, 10, 30, 14][i] }));
                ws.getRow(1).font = { bold: true };
                for (const t of x.trips) ws.addRow(cell(t));
                ws.addRow(['Total', `${x.trips.length} trips`]); ws.lastRow.font = { bold: true };
                ws.eachRow((row: any) => { row.alignment = { vertical: 'top', wrapText: true }; });
            }
            const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([await wb.xlsx.writeBuffer()])); a.download = `Driver hisaab ${from} to ${to}.xlsx`; document.body.appendChild(a); a.click(); a.remove();
        } catch (e) { say(e); }
    }
    return (
        <section className="grid content-start gap-3">
            <div className="flex flex-wrap items-end justify-between gap-2">
                <div><h2 className="text-lg font-bold">Trips by driver</h2><p className="text-sm text-muted-foreground">For the drivers’ hisaab. Deleted trips and trips without a driver are not counted.</p></div>
                <div className="flex flex-wrap items-end gap-2">
                    <Button variant="ghost" onClick={() => month(-1)}>Last month</Button><Button variant="ghost" onClick={() => month(0)}>This month</Button>
                    <label className="grid gap-0.5 text-xs font-semibold">From<Input type="date" className="h-9" value={from} onChange={e => e.target.value && setFrom(e.target.value)} /></label>
                    <label className="grid gap-0.5 text-xs font-semibold">To<Input type="date" className="h-9" value={to} onChange={e => e.target.value && setTo(e.target.value)} /></label>
                    <Button variant="outline" disabled={!total} onClick={() => void excel()}><FileSpreadsheet className="size-4" />Excel</Button></div></div>
            {!r ? <SkLines rows={6} /> : !r.rows.length ? <p className="border bg-card p-4 text-sm text-muted-foreground">No trips with a driver between these dates.</p> : <>
                <div className="overflow-x-auto border bg-card"><table className="w-full text-sm"><thead><tr className="border-b text-left text-xs text-muted-foreground">{['Driver', 'Trips', 'Arrivals', 'Departures', 'Pax', 'Voucher', 'Cash', 'Not chosen', 'Vehicles'].map(h => <th key={h} className="px-3 py-2">{h}</th>)}</tr></thead>
                    <tbody>{r.rows.map(x => <tr key={x.driver} className={cn('cursor-pointer border-t hover:bg-muted/50', who === x.driver && 'bg-primary/10')} onClick={() => setWho(who === x.driver ? null : x.driver)}>
                        <td className="px-3 py-2 font-semibold underline-offset-2 hover:underline">{x.driver}</td><td className="px-3 py-2 font-bold tabular-nums">{x.trips.length}</td><td className="px-3 py-2 tabular-nums">{x.arr}</td><td className="px-3 py-2 tabular-nums">{x.dep}</td>
                        <td className="px-3 py-2 tabular-nums">{x.pax}</td><td className="px-3 py-2 tabular-nums">{x.voucher}</td><td className="px-3 py-2 tabular-nums">{x.cash}</td><td className="px-3 py-2 tabular-nums">{x.notChosen}</td><td className="px-3 py-2">{list(x.vehicles)}</td></tr>)}
                        <tr className="border-t font-bold"><td className="px-3 py-2">Total</td><td className="px-3 py-2 tabular-nums">{total}</td>{(['arr', 'dep', 'pax', 'voucher', 'cash', 'notChosen'] as const).map(k => <td key={k} className="px-3 py-2 tabular-nums">{add(k)}</td>)}<td className="px-3 py-2 text-xs font-normal text-muted-foreground">{r.noDriver ? `${r.noDriver} saved trips have no driver and are not counted.` : ''}</td></tr></tbody></table></div>
                <p className="text-sm text-muted-foreground">{who ? `The trips of ${who}. Click the name again to see every driver.` : 'Click a driver to see only their trips.'}</p>
                {shown.map(x => <div key={x.driver} className="grid gap-1.5"><h3 className="font-bold">{x.driver}: {x.trips.length} {x.trips.length === 1 ? "trip" : "trips"}</h3>
                    <div className="overflow-x-auto border bg-card"><table className="w-full text-sm"><thead><tr className="border-b text-left text-xs text-muted-foreground">{HEAD.map(h => <th key={h} className="px-2 py-1.5">{h}</th>)}</tr></thead>
                        <tbody>{x.trips.map(t => <tr key={t.id} className="border-t">{cell(t).map((v, i) => <td key={i} className={cn('px-2 py-1.5', i === 0 && 'whitespace-nowrap', i === 6 && 'tabular-nums')}>{v}</td>)}</tr>)}</tbody></table></div></div>)}
            </>}
        </section>);
}

/* ------------------------------------------ the drivers' list ------------------------------------------ */
function Drivers({ siteId, drivers, canEdit }: { siteId: string; drivers: Driver[]; canEdit: boolean }) {
    const { cloud } = useCore() as any, guard = useGuard(), qc = useQueryClient();
    const [name, setName] = useState(''), [phone, setPhone] = useState('');
    const refresh = () => void qc.invalidateQueries({ queryKey: ['vehicles', siteId] });
    const add = async () => { try { await guard(cloud.request('POST', '/api/vehicles/drivers', { site: siteId, name, phone })); setName(''); setPhone(''); refresh(); toast('Driver added.'); } catch (e) { say(e); } };
    const edit = async (d: Driver, p: Partial<Driver>) => { try { await guard(cloud.request('PUT', `/api/vehicles/drivers/${d.id}`, { ...d, ...p })); refresh(); } catch (e) { say(e); } };
    return (
        <section className="grid max-w-2xl content-start gap-2 border bg-card p-3">
            <h2 className="font-bold text-primary">Drivers</h2>
            <p className="text-sm text-muted-foreground">A driver set aside is no longer offered for new trips; their past trips stay in the report.</p>
            {drivers.map(d => <div key={d.id} className={cn('grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-2', !d.active && 'opacity-60')}>
                <Input className="h-9" defaultValue={d.name} key={d.name} disabled={!canEdit} aria-label="Name" onBlur={e => { if (e.target.value.trim().toUpperCase() !== d.name) void edit(d, { name: e.target.value.trim() }); }} />
                <Input className="h-9" defaultValue={d.phone} key={d.phone} disabled={!canEdit} aria-label="Phone" onBlur={e => { if (e.target.value.trim() !== d.phone) void edit(d, { phone: e.target.value.trim() }); }} />
                <Button size="sm" variant="ghost" disabled={!canEdit} onClick={() => void edit(d, { active: d.active ? 0 : 1 })}>{d.active ? 'Set aside' : 'Bring back'}</Button></div>)}
            {canEdit && <form className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] gap-2 border-t pt-2" onSubmit={e => { e.preventDefault(); void add(); }}>
                <Input className="h-9" placeholder="Name" value={name} onChange={e => setName(e.target.value)} /><Input className="h-9" placeholder="Phone, e.g. 9665…" value={phone} onChange={e => setPhone(e.target.value)} />
                <Button size="sm" type="submit" disabled={!name.trim()}><Plus className="size-4" />Add</Button></form>}
        </section>);
}
