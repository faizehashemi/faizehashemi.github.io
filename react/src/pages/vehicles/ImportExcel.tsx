import { useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { FileUp } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useCore, useGuard } from '@/pms/PmsContext';
import { dmy, listedArrivals, planExcel, vehicleFor, type Saved, type XlPlan, type XlTrip } from './vehicles';

// Vehicles → Import Excel: a UMS Group List (.xls). Shows what it found before anything is saved; only the groups landing at Jeddah for Madina are
// taken, as vehicle trips of this page. No slip is made, so they are not in check-ins, check-outs, rooms or meals.

export function ImportExcel({ siteId, slips, onDone }: { siteId: string; slips: Record<string, any>[]; onDone: (day: string | null) => void }) {
    const { cloud, ums } = useCore() as any, guard = useGuard(), qc = useQueryClient();
    const input = useRef<HTMLInputElement>(null);
    const [plan, setPlan] = useState<(XlPlan & { file: string; notes: string[] }) | null>(null), [busy, setBusy] = useState(false);
    async function read(f: File) {
        setBusy(true);
        try {
            const r = ums.parseUms(await f.text());
            if (r.fatal) throw new Error('This file is not a UMS Group List. Choose the .xls as UMS gives it, without opening and saving it in Excel.');
            const shs = r.groups.map((g: any) => String(g.sh)), saved: Saved[] = [];
            for (let i = 0; i < shs.length; i += 90) saved.push(...(await guard(cloud.request('GET', `/api/vehicles/import?site=${siteId}&sh=${shs.slice(i, i + 90).join(',')}`)) as { trips: Saved[] }).trips);
            setPlan({ ...planExcel(r.groups, listedArrivals(slips, siteId, ums.byRoad), sh => saved.find(x => x.sh === sh), ums.byRoad), file: f.name, notes: r.errors });
        } catch (e: any) { toast.error(e?.message || String(e)); }
        finally { setBusy(false); if (input.current) input.current.value = ''; }
    }
    async function go() {
        if (!plan) return;
        setBusy(true);
        const all = [...plan.add, ...plan.update];
        try {
            for (let i = 0; i < all.length; i += 40) await guard(cloud.request('POST', '/api/vehicles/import', { site: siteId, trips: all.slice(i, i + 40) }));
            await qc.invalidateQueries({ queryKey: ['vehicles', siteId] });
            toast.success(`${plan.add.length} added${plan.update.length ? `, ${plan.update.length} updated` : ''}.`);
            setPlan(null); onDone(all.map(t => t.day).sort()[0] ?? null);
        } catch (e: any) { toast.error(e?.message || String(e)); }
        finally { setBusy(false); }
    }
    const table = (title: string, ts: XlTrip[]) => !!ts.length && (
        <section className="grid gap-1"><h3 className="text-sm font-bold">{title}: {ts.length}</h3>
            <div className="overflow-x-auto border"><table className="w-full text-sm"><thead><tr className="border-b bg-muted/60 text-left">{['SH', 'Name', 'Lands', 'Flight', 'Pax', 'Vehicle'].map(h => <th key={h} className="px-2 py-1.5">{h}</th>)}</tr></thead>
                <tbody>{ts.map(t => <tr key={t.sh} className="border-t"><td className="px-2 py-1.5 font-semibold">{t.sh}</td><td className="px-2 py-1.5">{t.info.name}</td><td className="whitespace-nowrap px-2 py-1.5">{dmy(t.day)} {t.info.xl!.ums.arrival.time}</td><td className="px-2 py-1.5">{t.info.flight}</td><td className="px-2 py-1.5 tabular-nums">{t.info.pax}</td><td className="px-2 py-1.5">{vehicleFor(t.info.pax)}</td></tr>)}</tbody></table></div></section>);
    const n = plan ? plan.add.length + plan.update.length : 0;
    return (<>
        <input ref={input} type="file" hidden accept=".xls,.html,.htm" aria-label="UMS Group List file" onChange={e => { const f = e.target.files?.[0]; if (f) void read(f); }} />
        <Button variant="outline" disabled={busy} title="Groups of a UMS Group List that land at Jeddah and go to Madina" onClick={() => input.current?.click()}><FileUp className="size-4" />Import Excel</Button>
        {plan && <Dialog open onOpenChange={o => { if (!o && !busy) setPlan(null); }}><DialogContent className="flex max-h-[90vh] flex-col sm:max-w-3xl">
            <DialogHeader><DialogTitle>Import Excel: Jeddah to Madina</DialogTitle><DialogDescription>{plan.file}. These groups are added to Vehicles only, not to check-ins or check-outs.</DialogDescription></DialogHeader>
            <div className="grid content-start gap-3 overflow-auto">
                {table('To add', plan.add)}{table('Flight or pax changed, driver and vehicle are kept', plan.update)}{table('Already on this page, not added again', plan.same)}
                {!n && !plan.same.length && <p className="text-sm">No group in this file lands at Jeddah and goes to Madina.</p>}
                {!!plan.skipped.length && <section className="text-sm"><h3 className="font-bold">Not taken: {plan.skipped.length}</h3><ul>{plan.skipped.map(s => <li key={s.sh} className="text-muted-foreground">SH {s.sh}, {s.name}: {s.why}</li>)}</ul></section>}
                {plan.notes.map(x => <p key={x} className="text-sm font-semibold text-destructive">{x}</p>)}
            </div>
            <DialogFooter><Button variant="outline" disabled={busy} onClick={() => setPlan(null)}>Close</Button>{n > 0 && <Button disabled={busy} onClick={() => void go()}>Import {n}</Button>}</DialogFooter>
        </DialogContent></Dialog>}
    </>);
}
