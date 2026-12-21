import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown, Pencil, Search } from 'lucide-react';
import { SkLines } from '@/components/Skeleton';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { useCore, useGuard } from '@/pms/PmsContext';
import { COLS, DateCell, Meals, SITE_NAME, hijriOf, long, norm, type Lib, type Row } from './days';
import { FIRST_YEAR, addDays, dateOf, seasonLabel } from './planner';

// Menu planner → Past menus: which Misri dates the Haj, miqaat and Shehrullah menus covered each year, and every past menu by Misri month, year or dish.

export function Past({ lib, siteId, today, onEdit }: { lib: Lib; siteId: string; today: string; onEdit?: (day: string) => void }) {
    const { cloud } = useCore() as any, guard = useGuard(), { H } = lib, now = H.toHijri(dateOf(today));
    const [year, setYear] = useState(0), [month, setMonth] = useState(now.month), [text, setText] = useState(''), [find, setFind] = useState(''), [n, setN] = useState(40);
    const q = useQuery({ queryKey: ['menus', 'all', today], staleTime: 600_000, queryFn: async () => (await Promise.all(['makkah', 'medina'].map(async s => ((await guard(cloud.request('GET', `/api/menus?site=${s}&from=2018-01-01&to=${addDays(today, -1)}`))) as any).days.map(norm) as Row[]))).flat().sort((a, b) => b.day.localeCompare(a.day)) });
    useEffect(() => setN(40), [year, month, find]);
    const rows = useMemo(() => (q.data ?? []).map(r => ({ r, h: H.toHijri(dateOf(r.day)), t: `${r.breakfast} ${r.lunch} ${r.dinner}`.toLowerCase() })), [q.data]);   // eslint-disable-line react-hooks/exhaustive-deps
    const words = find.toLowerCase().split(/\s+/).filter(Boolean);
    const hit = rows.filter(x => (!year || x.h.year === year) && (month < 0 || x.h.month === month) && words.every(w => x.t.includes(w)));
    const sel = 'h-9 border bg-background px-2 text-sm font-normal', date = (d: string) => <td className="px-3 py-2">{hijriOf(d, lib)}<div className="text-xs text-muted-foreground">{long(d)}</div></td>;
    return <>
        <section className="border bg-card">
            <div className="border-b p-3"><h2 className="font-bold text-primary">Haj, miqaat and Shehrullah menus</h2><p className="text-sm text-muted-foreground">The Misri dates each menu covered.</p></div>
            <div className="overflow-x-auto"><table className="w-full text-sm">
                <thead><tr className="text-left text-xs text-muted-foreground"><th className="px-3 py-2">Menu</th><th className="px-3 py-2">Year</th><th className="px-3 py-2">From</th><th className="px-3 py-2">To</th><th className="px-3 py-2 text-right">Days</th><th /></tr></thead>
                <tbody>{[...lib.spans].reverse().map(s => <tr key={s.season + s.year} className="border-t"><td className="px-3 py-2 font-semibold">{seasonLabel(s.season)}</td><td className="px-3 py-2 tabular-nums">{s.year}</td>{date(s.from)}{date(s.to)}<td className="px-3 py-2 text-right tabular-nums">{s.days}</td>
                    <td className="px-3 py-2 text-right"><Button size="sm" variant="ghost" aria-label={`Show the ${seasonLabel(s.season)} of ${s.year}`} onClick={() => { setYear(s.year); setMonth(H.toHijri(dateOf(s.from)).month); setText(''); setFind(''); document.getElementById('past-list')?.scrollIntoView({ behavior: 'smooth' }); }}>Show</Button></td></tr>)}</tbody></table></div>
        </section>
        <section id="past-list" className="scroll-mt-20 border bg-card">
            <form className="flex flex-wrap items-end gap-3 border-b p-3" onSubmit={e => { e.preventDefault(); setFind(text); }}>
                <label className="grid gap-1 text-xs font-semibold">Misri month<select className={sel} value={month} onChange={e => setMonth(+e.target.value)}><option value={-1}>Every month</option>{H.HIJRI_MONTHS.map((x, i) => <option key={x} value={i}>{x}</option>)}</select></label>
                <label className="grid gap-1 text-xs font-semibold">Year<select className={sel} value={year} onChange={e => setYear(+e.target.value)}><option value={0}>Every year</option>{Array.from({ length: now.year - FIRST_YEAR + 1 }, (_, i) => now.year - i).map(y => <option key={y} value={y}>{y}</option>)}</select></label>
                <label className="grid gap-1 text-xs font-semibold">Dish<Input className="w-56 font-normal" value={text} onChange={e => setText(e.target.value)} /></label>
                <Button type="submit" variant="outline"><Search className="size-4" />Search</Button>
                <p role="status" className="pb-2 text-sm text-muted-foreground">{q.data ? `${hit.length.toLocaleString('en-US')} of ${rows.length.toLocaleString('en-US')} days` : ''}</p>
            </form>
            {q.error ? <p role="alert" className="p-4 text-sm text-destructive">{(q.error as Error).message}</p> : !q.data ? <div className="p-4"><SkLines rows={8} /></div>
                : !hit.length ? <p className="p-4 text-sm text-muted-foreground">No past menu matches. Choose another month or year.</p>
                    : hit.slice(0, n).map(({ r }) => <div key={r.site + r.day} className={cn(COLS, 'border-b p-3')}>
                        <div className="grid content-start gap-1.5"><DateCell day={r.day} lib={lib} season={r.season} past={false} />{r.site !== siteId && <span className="text-xs text-muted-foreground">{SITE_NAME[r.site]}</span>}{r.tea && <span className="text-xs text-muted-foreground">Tea: {r.tea}</span>}
                            {onEdit && r.site === siteId && <Button size="sm" variant="ghost" className="justify-self-start" onClick={() => onEdit(r.day)}><Pencil className="size-4" />Change</Button>}</div>
                        <Meals m={r} day={r.day} lib={lib} named /></div>)}
            {hit.length > n && <div className="p-3 text-center"><Button variant="outline" onClick={() => setN(v => v + 80)}><ChevronDown className="size-4" />Show more</Button></div>}
        </section></>;
}
