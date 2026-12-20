import { SkLines } from '@/components/Skeleton';
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, ExternalLink, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { useCore, useGuard, useNav, useSite } from '@/pms/PmsContext';
import { useRoza, type RozaDay } from './useRoza';

// Groups & meals → Roza: the dates the Roza button is on the guests' Taabbudaat form (13, 14, 15 and 27 Rajab every year by the Misri calendar, and
// dates a desk adds here, for both sites), and the guests of this site who wrote that they fast. They come off the Mawaid breakfast and lunch of that date.

type Row = { id: number; its: string; date: string; at: string };
const FORM_URL = 'https://pms.raajsoftware.com/makkah/forms/2';
const nice = (d: string) => new Date(`${d}T12:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

export default function RozaPage() {
    const { cloud } = useCore() as any;
    const guard = useGuard();
    const { href } = useNav();
    const { site, siteId } = useSite();
    const qc = useQueryClient();
    const q = useRoza(siteId), data = q.data;
    const [add, setAdd] = useState(''), [busy, setBusy] = useState(false), [past, setPast] = useState(false), [picked, setPicked] = useState('');
    const days = data?.days ?? [], today = data?.today ?? '', ahead = days.filter(x => x.date >= today), gone = days.filter(x => x.date < today).reverse();
    const sel = days.find(x => x.date === picked) ?? ahead[0];
    const list = useQuery({ queryKey: ['roza', siteId, 'list', sel?.date], enabled: !!sel, refetchInterval: 30_000, queryFn: async () => ((await guard(cloud.request('GET', `/api/roza/list?site=${siteId}&date=${sel!.date}`))) as { items: Row[] }).items });
    const items = list.data ?? [];

    const run = async (f: () => Promise<unknown>, done: string) => {
        setBusy(true);
        try { await guard(f()); toast(done); return true; } catch (e: any) { toast.error(e?.message || String(e)); return false; }
        finally { setBusy(false); void qc.invalidateQueries({ queryKey: ['roza'] }); void qc.invalidateQueries({ queryKey: ['taabbudaat'] }); }
    };
    const addDate = async () => { const d = add; if (d && await run(() => cloud.request('POST', '/api/roza/dates', { site: siteId, date: d }), `Roza is on for ${nice(d)}.`)) { setAdd(''); setPicked(d); } };
    const dropDate = (x: RozaDay) => { if (confirm(`Take Roza off ${x.h} (${nice(x.date)}), for Makkah and Madina? The form stops taking it and nothing is deducted from Mawaid on that date.`)) void run(() => cloud.request('DELETE', `/api/roza/dates/${x.date}?site=${siteId}`), 'Date removed.'); };
    const dropGuest = (r: Row) => { if (confirm(`Remove the roza of ITS ${r.its}? It cannot be brought back.`)) void run(() => cloud.request('DELETE', `/api/roza/${r.id}`), 'Entry removed.'); };
    const csv = () => {
        const text = [['ITS', 'Roza', 'Date', 'Place', 'Sent at'], ...items.map(r => [r.its, sel!.h, r.date, site.label, new Date(r.at).toLocaleString('en-GB')])].map(r => r.map(v => `"${v}"`).join(',')).join('\r\n');
        const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + text], { type: 'text/csv' })); a.download = `roza_${siteId}_${sel!.date}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    };
    const line = (x: RozaDay) => (
        <tr key={x.date} className={cn('cursor-pointer border-t hover:bg-accent/50', sel?.date === x.date && 'bg-accent')} onClick={() => setPicked(x.date)}>
            <td className="px-3 py-2"><button type="button" className="text-left font-semibold" aria-pressed={sel?.date === x.date}>{x.h}</button><div className="text-xs text-muted-foreground">{nice(x.date)}</div></td>
            <td className="px-3 py-2 text-sm">{x.auto ? 'Every year' : `Added${x.by ? ` by ${x.by}` : ''}`}</td>
            <td className="px-3 py-2 text-sm">{x.open ? <b className="text-primary">Open on the form</b> : x.date < today ? 'Over' : 'Opens the day before'}</td>
            <td className="px-3 py-2 text-right text-lg font-bold tabular-nums">{x.n}</td>
            <td className="w-10 px-1 text-right">{data?.can_edit && x.added && x.date >= today && <Button size="icon" variant="ghost" disabled={busy} aria-label={`Remove ${x.h}`} onClick={e => { e.stopPropagation(); dropDate(x); }}><Trash2 className="size-4" /></Button>}</td>
        </tr>);

    return (
        <div className="mx-auto grid w-full max-w-[1400px] grid-cols-[minmax(0,1fr)] gap-4 px-3 pb-12 pt-4 sm:px-5">
            <header className="flex flex-wrap items-end justify-between gap-3">
                <div><h1 className="text-2xl font-bold text-primary">Roza</h1><p className="max-w-2xl text-sm text-muted-foreground">{site.label}. Guests who are fasting, from the Taabbudaat form. They are taken off the Mawaid breakfast and lunch of that date.</p></div>
                <div className="flex flex-wrap gap-2">{cloud.canOpen('mawaid') && <Button variant="outline" asChild><a href={href('mawaid')}>Open Mawaid</a></Button>}<Button variant="outline" asChild><a href={FORM_URL} target="_blank" rel="noreferrer">Open the guests’ form<ExternalLink className="size-4" /></a></Button></div>
            </header>
            {q.error && <p role="alert" className="font-semibold text-destructive">{(q.error as Error).message}</p>}
            <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
                <section className="overflow-x-auto border bg-card">
                    <div className="flex flex-wrap items-end justify-between gap-3 border-b p-4">
                        <div><h2 className="font-bold text-primary">Dates</h2><p className="text-sm text-muted-foreground">13, 14, 15 and 27 Rajab are on every year. A date added here is for Makkah and Madina.</p></div>
                        {data?.can_edit && <div className="flex items-end gap-2"><label className="grid gap-1 text-xs font-semibold">Add a date<Input type="date" min={today} value={add} onChange={e => setAdd(e.target.value)} /></label><Button disabled={!add || busy} onClick={() => void addDate()}>Add</Button></div>}
                    </div>
                    {!data ? <div className="p-4"><SkLines /></div> : <table className="w-full text-sm">
                        <thead><tr className="text-left text-xs text-muted-foreground"><th className="px-3 py-2">Date</th><th className="px-3 py-2">On</th><th className="px-3 py-2">Form</th><th className="px-3 py-2 text-right">Guests</th><th /></tr></thead>
                        <tbody>{ahead.map(line)}{past && gone.map(line)}</tbody></table>}
                    {gone.length > 0 && <button type="button" className="w-full border-t px-3 py-2 text-left text-sm font-semibold text-primary" aria-expanded={past} onClick={() => setPast(v => !v)}>{past ? 'Hide past dates' : `Show past dates (${gone.length})`}</button>}
                </section>
                {sel && <section className="border bg-card">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b p-4"><div><h2 className="font-bold text-primary">{sel.h}</h2><p className="text-sm text-muted-foreground">{items.length} {items.length === 1 ? 'guest' : 'guests'} at {site.label}</p></div>
                        <Button size="sm" variant="outline" disabled={!items.length} onClick={csv}><Download className="size-4" />Excel (CSV)</Button></div>
                    {list.error ? <p role="alert" className="p-4 text-sm text-destructive">{(list.error as Error).message}</p> : list.isLoading ? <div className="p-4"><SkLines /></div> : !items.length ? <p className="p-4 text-sm text-muted-foreground">No guest has registered for this date yet.</p>
                        : <div className="max-h-[60vh] overflow-auto"><table className="w-full text-sm"><thead><tr className="text-left text-xs text-muted-foreground"><th className="px-4 py-2">ITS</th><th className="px-2 py-2">Sent</th><th /></tr></thead>
                            <tbody>{items.map(r => <tr key={r.id} className="border-t"><td className="px-4 py-1.5 font-mono">{r.its}</td><td className="px-2 py-1.5 text-muted-foreground">{new Date(r.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</td>
                                <td className="w-10 px-1">{data?.can_edit && <Button size="icon" variant="ghost" disabled={busy} aria-label={`Remove ITS ${r.its}`} onClick={() => dropGuest(r)}><Trash2 className="size-4" /></Button>}</td></tr>)}</tbody></table></div>}
                </section>}
            </div>
        </div>
    );
}
