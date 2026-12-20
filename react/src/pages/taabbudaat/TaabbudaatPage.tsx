import { SkLines } from '@/components/Skeleton';
import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, ExternalLink, Search, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useCore, useGuard, useSite } from '@/pms/PmsContext';

// Reports → Taabbudaat: what the guests wrote on the public form pms.raajsoftware.com/makkah/forms/2 (the QR code on the slip, the helpline
// and the A4 poster) — tawaf (Makkah), balagh (Madina) or umra mufradah for a saheb (picked from the Du'at Mutlaqeen and Hudood, saheb_id,
// or written by hand), or khatmul Quran: the siparaas (1–30) they recited — for the araz in Huzurala TUS. The totals at
// the top are the araz; the list below has every entry (a desk can remove a wrong one). Server: GET /api/forms?form=2, DELETE /api/forms/:id.
// Entries of kind 'dua' (before 2026-12-11 the form asked for duas) still show in the list.

type Row = Record<string, any>;
const pad = (n: number) => String(n).padStart(2, '0');
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const nice = (s: string) => String(s || '').trim().replace(/\s+/g, ' ');
const key = (s: string) => nice(s).toLowerCase();
const hm = (s: string) => (s ? new Date(s).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '');
const SIPARAS = Array.from({ length: 30 }, (_, i) => i + 1);
const sips = (x: Row): number[] => (Array.isArray(x.siparas) ? x.siparas.map(Number).filter((n: number) => n >= 1 && n <= 30) : []);
const COUNTED: Record<string, [string, string]> = { tawaf: ['Tawaf', 'tawaf'], balagh: ['Balagh', 'balagh'], umra: ['Umra Mufradah', 'umra'] };
const PLACE: Record<string, string> = { makkah: 'Makkah', medina: 'Madina' };
const what = (x: Row) => (x.kind === 'roza' ? `${x.h}, ${PLACE[x.place]}` : COUNTED[x.kind] ? x.saheb : x.kind === 'quran' ? `Siparaa ${sips(x).join(', ')}` : x.dua);
const kindName = (x: Row) => (x.kind === 'roza' ? 'Roza' : COUNTED[x.kind]?.[0] ?? (x.kind === 'quran' ? 'Khatmul Quran' : 'Dua'));
const kindLabel = kindName;
// a saheb picked from the list counts by its id (dai-9, had-23 — some names come more than once); a name written by hand by its spelling
const sahebKey = (x: Row) => (x.saheb_id ? `#${x.saheb_id}` : key(x.saheb));
const sahebOrder = (k: string) => { const m = /^#(dai|had)-(\d+)$/.exec(k); return m ? (m[1] === 'dai' ? 0 : 100) + Number(m[2]) : 1000; };
const FORM_URL = 'https://pms.raajsoftware.com/makkah/forms/2';

/** the same name written differently ("syedna mufaddal saifuddin tus", "Syedna Mufaddal Saifuddin TUS ") counts together, under the spelling used most */
function totals(items: Row[], field: string) {
    const m = new Map<string, { k: string; n: number; people: Set<string>; names: Map<string, number> }>();
    for (const x of items) {
        const k = field === 'saheb' ? sahebKey(x) : key(x[field]); if (!k) continue;
        const e = m.get(k) || { k, n: 0, people: new Set(), names: new Map() };
        e.n += Number(x.count) || 0; e.people.add(x.its); e.names.set(nice(x[field]), (e.names.get(nice(x[field])) || 0) + 1);
        m.set(k, e);
    }
    return [...m.values()].map(e => ({ k: e.k, name: [...e.names].sort((a, b) => b[1] - a[1] || (b[0].match(/[A-Z]/g)?.length || 0) - (a[0].match(/[A-Z]/g)?.length || 0))[0][0], n: e.n, people: e.people.size })).sort((a, b) => b.n - a.n || sahebOrder(a.k) - sahebOrder(b.k));
}

export default function TaabbudaatPage() {
    const { cloud } = useCore() as any;
    const guard = useGuard();
    const { site, siteId } = useSite();
    const qc = useQueryClient();
    const [from, setFrom] = useState(() => ymd(new Date(Date.now() - 29 * 864e5))), [to, setTo] = useState(() => ymd(new Date()));
    const [q, setQ] = useState('');
    const list = useQuery({ queryKey: ['taabbudaat', siteId, from, to], refetchInterval: 60_000,
        queryFn: async () => (await guard(cloud.request('GET', `/api/forms?site=makkah&form=2&from=${from}&to=${to}`))) as { items: Row[]; roza?: Row[]; can_edit: boolean } });
    const items = useMemo(() => [...(list.data?.items ?? []), ...(list.data?.roza ?? []).map(x => ({ ...x, kind: 'roza', count: 1 }) as Row)].sort((a, b) => String(b.at).localeCompare(String(a.at))), [list.data]);
    const shown = useMemo(() => { const t = q.trim().toLowerCase(); return t ? items.filter(x => [x.its, x.saheb, x.dua, kindName(x), x.kind === 'quran' ? 'quran siparaa' : ''].some(v => String(v || '').toLowerCase().includes(t))) : items; }, [items, q]);
    const counted = useMemo(() => Object.fromEntries(Object.keys(COUNTED).map(k => [k, totals(shown.filter(x => x.kind === k), 'saheb')])), [shown]);
    const sum = (k: string) => counted[k].reduce((s: number, x: { n: number }) => s + x.n, 0);
    // how many times each siparaa was recited; a full khatm = every one of the 30 recited once more
    const sip = useMemo(() => { const c = Array(31).fill(0); for (const x of shown) if (x.kind === 'quran') for (const n of sips(x)) c[n]++; return c; }, [shown]);
    const sipN = sip.reduce((s, n) => s + n, 0), khatms = Math.min(...sip.slice(1)), reciters = new Set(shown.filter(x => x.kind === 'quran').map(x => x.its)).size;
    // Roza: guests per fasting date and city
    const rozas = shown.filter(x => x.kind === 'roza');
    const rozaDays = [...new Set(rozas.map(x => x.date as string))].sort().map(d => { const L = rozas.filter(x => x.date === d), c = (p: string) => L.filter(x => x.place === p).length; return { d, h: L[0].h as string, mk: c('makkah'), md: c('medina'), n: L.length }; });
    const people = new Set(shown.map(x => x.its)).size;

    const remove = async (x: Row) => {
        if (!confirm(`Remove this entry (ITS ${x.its}, ${COUNTED[x.kind] ? `${x.count} ${COUNTED[x.kind][1]}` : what(x)})? It cannot be brought back.`)) return;
        await guard(cloud.request('DELETE', `/api/${x.kind === 'roza' ? 'roza' : 'forms'}/${x.id}`));
        if (x.kind === 'roza') void qc.invalidateQueries({ queryKey: ['roza'] });
        void qc.invalidateQueries({ queryKey: ['taabbudaat'] });
    };
    const csv = () => {
        const rows = [['Date', 'Time', 'ITS', 'Kind', 'For / Siparaa / Roza date', 'Count'], ...shown.map(x => [x.day, hm(x.at), x.its, kindName(x), what(x), x.count])];
        const text = rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
        const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + text], { type: 'text/csv' })); a.download = `taabbudaat_${from}_${to}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    };
    const Card = ({ title, unit, list: L }: { title: string; unit: string; list: { k: string; name: string; n: number; people: number }[] }) => (
        <section className="rounded-2xl border bg-card p-4 shadow-sm">
            <h2 className="mb-2 flex items-center gap-2 font-serif text-lg font-semibold">{title}</h2>
            {L.length ? <table className="w-full text-sm"><tbody>{L.map(x => <tr key={x.k} className="border-t first:border-0">
                <td className="py-1.5 pr-2">{x.name}<div className="text-xs text-muted-foreground">{x.people} {x.people === 1 ? 'person' : 'people'}</div></td>
                <td className="py-1.5 text-right text-lg font-bold tabular-nums">{x.n.toLocaleString('en-US')} <span className="text-xs font-normal text-muted-foreground">{unit}</span></td></tr>)}</tbody></table>
                : <p className="text-sm text-muted-foreground">Nothing yet.</p>}
        </section>
    );

    return (
        <div className="mx-auto grid max-w-[1400px] gap-4 px-3 pb-12 pt-4 sm:px-5">
            <header className="relative overflow-hidden rounded-3xl bg-[radial-gradient(120%_150%_at_100%_0%,#7a5a14_0%,#0b1020_60%)] px-6 py-7 text-white shadow-xl sm:px-9">
                <div className="text-[11px] font-semibold uppercase tracking-[0.32em] text-[#f5d78e]">{site.label} · Reports</div>
                <h1 className="mt-1 font-serif text-3xl font-semibold">Taabbudaat</h1>
                <p className="mt-1 text-sm text-white/80">Makkah &amp; Madina — what the zaereen wrote for araz in Huzurala TUS: tawaf, balagh, umra mufradah, khatmul Quran and roza. From the QR code on the itinerary letter, the helpline and the poster.</p>
                <a href={FORM_URL} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1 text-sm text-[#f5d78e] hover:underline">Open the guests' form <ExternalLink className="size-3.5" /></a>
            </header>
            <div className="flex flex-wrap items-end gap-3 rounded-2xl border bg-card p-3 shadow-sm">
                <label className="grid gap-1 text-xs font-semibold">From<Input type="date" value={from} onChange={e => e.target.value && setFrom(e.target.value)} /></label>
                <label className="grid gap-1 text-xs font-semibold">To<Input type="date" value={to} onChange={e => e.target.value && setTo(e.target.value)} /></label>
                <label className="relative grid gap-1 text-xs font-semibold">Search<Search className="pointer-events-none absolute bottom-2.5 left-2.5 size-4 text-muted-foreground" /><Input className="pl-8" placeholder="ITS, saheb or kind" value={q} onChange={e => setQ(e.target.value)} /></label>
                <div className="ml-auto flex flex-wrap gap-2"><Button variant="outline" size="sm" disabled={!shown.length} onClick={csv}><Download className="size-4" />Excel (CSV)</Button></div>
            </div>
            {list.error ? <p className="text-sm text-destructive">{String((list.error as Error).message || list.error)}</p> : null}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                {[['Tawaf', sum('tawaf')], ['Balagh', sum('balagh')], ['Umra Mufradah', sum('umra')], ['Siparaa recited', sipN], ['Roza', rozas.length], ['Zaereen (ITS)', people]].map(([l, n]) => (
                    <div key={String(l)} className="rounded-2xl border bg-card p-4 shadow-sm"><div className="text-sm text-muted-foreground">{l}</div><div className="text-3xl font-bold tabular-nums">{Number(n).toLocaleString('en-US')}</div></div>))}
            </div>
            <div className="grid gap-4 lg:grid-cols-2">
                {Object.entries(COUNTED).map(([k, [label, unit]]) => <Card key={k} title={`${label} — for which saheb`} unit={unit} list={counted[k]} />)}
                <section className="rounded-2xl border bg-card p-4 shadow-sm">
                    <h2 className="mb-2 font-serif text-lg font-semibold">Roza</h2>
                    {rozaDays.length ? <table className="w-full text-sm"><thead><tr className="text-left text-xs text-muted-foreground"><th className="font-medium">Date</th><th className="text-right font-medium">Makkah</th><th className="text-right font-medium">Madina</th><th className="text-right font-medium">Total</th></tr></thead>
                        <tbody>{rozaDays.map(x => <tr key={x.d} className="border-t"><td className="py-1.5 pr-2">{x.h}<div className="text-xs text-muted-foreground">{x.d}</div></td><td className="text-right tabular-nums">{x.mk}</td><td className="text-right tabular-nums">{x.md}</td><td className="text-right text-lg font-bold tabular-nums">{x.n}</td></tr>)}</tbody></table>
                        : <p className="text-sm text-muted-foreground">Nothing yet.</p>}
                </section>
                <section className="rounded-2xl border bg-card p-4 shadow-sm">
                    <h2 className="mb-1 flex items-center gap-2 font-serif text-lg font-semibold">Khatmul Quran — siparaa</h2>
                    <p className="mb-3 text-sm text-muted-foreground"><b className="text-foreground">{khatms}</b> full {khatms === 1 ? 'khatm' : 'khatms'} · {sipN.toLocaleString('en-US')} siparaa by {reciters} {reciters === 1 ? 'person' : 'people'}</p>
                    <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-10">{SIPARAS.map(n => (
                        <div key={n} className={'rounded-lg border px-1 py-1.5 text-center ' + (sip[n] ? 'border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-950' : 'opacity-60')}>
                            <div className="text-[10px] text-muted-foreground">{n}</div><div className="text-base font-bold tabular-nums">{sip[n]}</div></div>))}</div>
                </section>
            </div>
            <section className="overflow-x-auto rounded-2xl border bg-card shadow-sm">
                <table className="w-full text-sm">
                    <thead className="bg-[#0b1020] text-[#f5d78e]"><tr>{['Date', 'ITS', 'Kind', 'For / Siparaa / Roza date', 'Count', ''].map(h => <th key={h} className="px-3 py-2 text-left">{h}</th>)}</tr></thead>
                    <tbody>{list.isLoading ? <tr><td colSpan={6} className="px-3 py-4 text-muted-foreground"><SkLines /></td></tr>
                        : !shown.length ? <tr><td colSpan={6} className="px-3 py-4 text-muted-foreground">No entries in these dates.</td></tr>
                        : shown.map(x => <tr key={`${x.kind}${x.id}`} className="border-t">
                            <td className="whitespace-nowrap px-3 py-1.5">{x.day} <span className="text-xs text-muted-foreground">{hm(x.at)}</span></td>
                            <td className="px-3 py-1.5 font-mono">{x.its}</td>
                            <td className="px-3 py-1.5">{kindLabel(x)}</td>
                            <td className="px-3 py-1.5">{what(x)}</td>
                            <td className="px-3 py-1.5 font-bold tabular-nums">{x.count}</td>
                            <td className="px-1 text-right">{list.data?.can_edit && <Button size="icon" variant="ghost" aria-label="Remove entry" onClick={() => void remove(x).catch(e => alert(e?.message || e))}><Trash2 className="size-4" /></Button>}</td>
                        </tr>)}</tbody>
                </table>
            </section>
        </div>
    );
}
