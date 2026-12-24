import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Apple, ClipboardList, History, Pencil, Printer } from 'lucide-react';
import { SkLines } from '@/components/Skeleton';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useNav } from '@/pms/PmsContext';
import { NutritionDialog } from './NutritionDialog';
import { fmt, lineKcal, totalOf } from './nutrition';
import { MEALS, addDays, dateOf, eventsOn, isEmpty, lines, mealLabels, pastDates, seasonLabel, seasonsOn, type HijriLib, type Meal, type MenuDay, type Span } from './planner';

// Menu planner: how a date, its meals, a week and the past menus of a date are shown.

export type Row = MenuDay & { site: string; season: string | null; updated_by: string | null };
export type Hij = HijriLib & { formatHijri: (h: { year: number; month: number; day: number }) => string; miqaatsOn: (list: any[], h: any) => { title: string; priority: number; phase: string }[]; loadMiqaats: () => Promise<any[]> };
/** the thaals of a day from the PMS slips (the Mawaid rules, Roza taken off), and their pax */
export type Thals = { breakfast: number; lunch: number; dinner: number; pax: { breakfast: number; lunch: number; dinner: number } };
export type Lib = { H: Hij; miqaats: any[]; spans: Span[]; roza: Set<string>; pms?: (day: string) => Thals | null };
export type FetchPast = (dates: string[]) => Promise<Row[]>;
export const norm = (r: any): Row => ({ ...r, breakfast: r.breakfast || '', lunch: r.lunch || '', dinner: r.dinner || '', tea: r.tea || '', counts: r.counts || {} });
export const long = (iso: string) => dateOf(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
export const weekday = (iso: string) => dateOf(iso).toLocaleDateString('en-GB', { weekday: 'long' });
export const SITE_NAME: Record<string, string> = { makkah: 'Makkah', medina: 'Madina' };
export const COLS = 'grid gap-3 md:grid-cols-[210px_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)]';
export const hijriOf = (iso: string, lib: Lib) => lib.H.formatHijri(lib.H.toHijri(dateOf(iso)));

/** the date with its Misri date, miqaats, days by the Gregorian date, Roza, and the Haj / miqaat menus that covered this Misri date in earlier years */
export function DateCell({ day, lib, season, past = true }: { day: string; lib: Lib; season?: string | null; past?: boolean }) {
    const m = lib.H.miqaatsOn(lib.miqaats, lib.H.toHijri(dateOf(day))), was = past ? seasonsOn(day, lib.spans, lib.H).filter(x => x.season !== season) : [];
    return (
        <div className="min-w-0 text-sm">
            <b className="block text-base leading-tight">{weekday(day)}</b>
            <span className="block">{long(day)}</span>
            <span className="block font-semibold text-primary">{hijriOf(day, lib)}</span>
            <ul className="mt-1.5 grid gap-1 text-xs">
                {m.map(x => <li key={x.title} className={cn('border-l-2 pl-1.5', x.priority === 1 ? 'border-primary font-semibold' : 'border-border text-muted-foreground')}>{x.title}{x.phase === 'night' ? ' (night)' : ''}</li>)}
                {eventsOn(day).map(t => <li key={t} className="border-l-2 border-ok pl-1.5 font-semibold">{t}</li>)}
                {lib.roza.has(day) && <li className="border-l-2 border-destructive pl-1.5 font-semibold">Roza</li>}
                {season && <li className="justify-self-start border bg-accent px-1.5 py-0.5 font-semibold">{seasonLabel(season)}</li>}
                {was.map(p => <li key={p.season} className="justify-self-start border border-dashed px-1.5 py-0.5">{seasonLabel(p.season)} in {p.years.join(', ')}</li>)}
            </ul>
        </div>);
}

const COUNT: Record<Meal, 'b' | 'l' | 'd'> = { breakfast: 'b', lunch: 'l', dinner: 'd' };
/** the three meals; their names stand above them when there is no column header (phones, past menus) and in Ramadaan (Sihori, Iftari).
 * Each line has its calories (estimated, see nutrition.ts), each meal its total; the thaals are the PMS count and the one on the kitchen's sheet. */
export function Meals({ m, day, lib, use, named, pms }: { m: MenuDay | undefined; day: string; lib: Lib; use?: (k: Meal, text: string) => void; named?: boolean; pms?: Thals | null }) {
    const L = mealLabels(lib.H.toHijri(dateOf(day)).month);
    return <>{MEALS.map(k => { const l = lines(m?.[k]), n = m?.counts[COUNT[k]], t = totalOf(l.join('\n')), p = pms?.[k]; return (
        <div key={k} className="min-w-0 text-sm">
            <div className={cn('mb-0.5 flex min-h-5 items-center justify-between gap-2 text-xs font-semibold text-muted-foreground', !use && !named && L.breakfast === 'Breakfast' && 'md:hidden')}><span>{L[k]}</span>{use && l.length > 0 && <Button size="sm" variant="outline" className="h-7" aria-label={`Use this ${L[k].toLowerCase()}`} onClick={() => use(k, l.join('\n'))}>Use</Button>}</div>
            {l.length ? <ul className="leading-snug">{l.map((x, i) => { const c = lineKcal(x); return <li key={i} className="flex items-baseline justify-between gap-2"><span dir="auto">{x}</span>{c > 0 && <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{fmt(c)} kcal</span>}</li>; })}</ul> : <span className="text-muted-foreground">Not written</span>}
            {t.kcal > 0 && <div className="mt-1 border-t border-dashed pt-1 text-xs text-muted-foreground"><b className="font-semibold text-foreground">About {fmt(t.kcal)} kcal</b>, protein {fmt(t.protein)} g, carbs {fmt(t.carbs)} g, fat {fmt(t.fat)} g</div>}
            {(!!p || !!n) && <div className="mt-1 flex flex-wrap gap-x-3 text-xs">{!!p && <span className="font-semibold" title={`${pms!.pax[k]} pax by the slips in the PMS, as on the Mawaid page`}>{p} thaal in the PMS ({pms!.pax[k]} pax)</span>}{!!n && <span className="text-muted-foreground">{n} thaal on the sheet</span>}</div>}
        </div>); })}</>;
}

export function usePast(dates: string[], lib: Lib, fetchPast: FetchPast) {
    const all = useMemo(() => [...new Set(dates.flatMap(d => pastDates(d, lib.H).map(x => x.day)))].sort(), [dates.join()]);   // eslint-disable-line react-hooks/exhaustive-deps
    return useQuery({ queryKey: ['menus', 'past', all.join()], staleTime: 600_000, queryFn: () => fetchPast(all) });
}
export type PastMenu = { day: string; by: 'misri' | 'greg'; r: Row };
/** the menus of earlier years for one date: the same Misri date first, then the same Gregorian date; newest first, this site before the other */
export const pastOf = (day: string, rows: Row[], lib: Lib, siteId: string): PastMenu[] => pastDates(day, lib.H).flatMap(p => rows.filter(r => r.day === p.day && !isEmpty(r)).sort((a, b) => Number(b.site === siteId) - Number(a.site === siteId)).map(r => ({ ...p, r })));

export function PastList({ list, lib, siteId, use }: { list: PastMenu[]; lib: Lib; siteId: string; use?: (k: Meal, text: string) => void }) {
    return <div className="grid gap-4">{(['misri', 'greg'] as const).map(by => { const l = list.filter(x => x.by === by); return l.length > 0 && (
        <section key={by} className="grid gap-2"><h4 className="text-sm font-bold">{by === 'misri' ? 'Same Misri date' : 'Same Gregorian date'}</h4>
            {l.map(x => <div key={x.r.site + x.day} className="border bg-background p-3">
                <p className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm"><b>{by === 'misri' ? hijriOf(x.day, lib) : `${weekday(x.day)}, ${long(x.day)}`}</b><span className="text-muted-foreground">{by === 'misri' ? `${weekday(x.day)}, ${long(x.day)}` : hijriOf(x.day, lib)}</span>{x.r.season && <span className="border bg-accent px-1.5 text-xs font-semibold">{seasonLabel(x.r.season)}</span>}{x.r.site !== siteId && <span className="text-xs text-muted-foreground">{SITE_NAME[x.r.site]}</span>}</p>
                <div className="grid gap-3 sm:grid-cols-3"><Meals m={x.r} day={x.day} lib={lib} use={use} named /></div></div>)}
        </section>); })}</div>;
}

export function Week({ id, week, name, lib, by, today, siteId, fetchPast, onEdit, onPrint, tools }: { id: string; week: string; name: string; lib: Lib; by: Map<string, Row> | null; today: string; siteId: string; fetchPast: FetchPast; onEdit?: (d: string) => void; onPrint?: (d: string) => void; tools: React.ReactNode }) {
    const days = Array.from({ length: 7 }, (_, i) => addDays(week, i)), past = usePast(days, lib, fetchPast), [open, setOpen] = useState<string | null>(null), [nut, setNut] = useState<string | null>(null);
    const { href } = useNav();
    const h1 = lib.H.toHijri(dateOf(week)), h2 = lib.H.toHijri(dateOf(days[6]));
    return (
        <section id={id} aria-label={name} className="scroll-mt-20 border bg-card">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b p-3">
                <div><h2 className="text-lg font-bold text-primary">{name}</h2><p className="text-sm text-muted-foreground">{long(week)} to {long(days[6])}, {h1.month === h2.month ? h1.day : lib.H.formatHijri(h1)} to {lib.H.formatHijri(h2)}</p></div>
                <div className="flex flex-wrap gap-2">{tools}</div>
            </div>
            <div className={cn(COLS, 'hidden border-b bg-muted/50 px-3 py-1.5 text-xs font-semibold text-muted-foreground md:grid')}><span>Day</span><span>Breakfast</span><span>Lunch</span><span>Dinner</span></div>
            {!by ? <div className="p-4"><SkLines rows={8} /></div> : days.map(d => {
                const m = by.get(d), none = isEmpty(m), pms = lib.pms?.(d), old = pastOf(d, past.data ?? [], lib, siteId), years = [...new Set(old.filter(x => x.by === 'misri').map(x => lib.H.toHijri(dateOf(x.day)).year))];
                return (
                    <div key={d} className={cn('border-b p-3 last:border-b-0', d === today && 'bg-accent/60')} aria-current={d === today ? 'date' : undefined}>
                        {onPrint && !none && <div className="mb-2 flex flex-wrap justify-end gap-2"><Button size="sm" variant="outline" onClick={() => onPrint(d)}><Printer className="size-4" />Print ingredients</Button><Button size="sm" variant="ghost" asChild><a href={href('store-requisition', { day: d })}><ClipboardList className="size-4" />Ingredients</a></Button></div>}
                        <div className={COLS}>
                            <div className="grid content-start gap-1.5">{d === today && <span className="justify-self-start bg-primary px-1.5 py-0.5 text-xs font-bold text-primary-foreground">Today</span>}<DateCell day={d} lib={lib} season={m?.season} /></div>
                            {none ? <div className="self-center text-sm text-muted-foreground md:col-span-3"><p>{d < today ? 'No menu was written.' : 'Not planned yet.'}</p>{pms && (pms.breakfast || pms.lunch || pms.dinner) ? <p className="mt-1 text-xs font-semibold text-foreground">In the PMS: breakfast {pms.breakfast} thaal, lunch {pms.lunch} thaal, dinner {pms.dinner} thaal</p> : null}</div> : <Meals m={m} day={d} lib={lib} pms={pms} />}
                        </div>
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                            {onEdit && <Button size="sm" variant={none && d >= today ? 'default' : 'outline'} onClick={() => onEdit(d)}><Pencil className="size-4" />{none ? 'Write the menu' : 'Change'}</Button>}
                            {old.length > 0 && <Button size="sm" variant="ghost" className="h-auto min-h-8 whitespace-normal py-1 text-left" aria-expanded={open === d} onClick={() => setOpen(open === d ? null : d)}><History className="size-4" />{open === d ? 'Hide past menus' : `Past menus of this date${years.length ? ` (${years.join(', ')})` : ''}`}</Button>}
                            {!none && <Button size="sm" variant="ghost" onClick={() => setNut(d)}><Apple className="size-4" />Nutrition</Button>}
                            {m?.tea && <span className="text-xs text-muted-foreground">Tea: {m.tea}</span>}
                        </div>
                        {open === d && <div className="mt-3 border-t pt-3"><PastList list={old} lib={lib} siteId={siteId} /></div>}
                    </div>);
            })}
            {nut && by?.get(nut) && <NutritionDialog m={by.get(nut)!} lib={lib} onClose={() => setNut(null)} />}
        </section>);
}
