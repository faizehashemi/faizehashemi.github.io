import { useEffect, useMemo, useRef, useState } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, ChevronUp, Copy, Download, History, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { SkLines } from '@/components/Skeleton';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { riyadh } from '@/lib/menu-day';
import { useCore, useGuard, useLoadCore, useNav, useSite } from '@/pms/PmsContext';
import { useSlips } from '@/hooks/useSlips';
import { useRoza } from '../roza/useRoza';
import { Week, norm, type Hij, type Lib, type Row, type Thals } from './days';
import { Editor, Files, ImportDialog, type Import } from './dialogs';
import { readWorkbook } from './files';
import { bookOf, sectionsOf, sheetHtml, type DayData, type Recipe } from '../store-requisition/requisition';
import { Past } from './Past';
import { MEALS, addDays, dateOf, isEmpty, lines, pastDates, readMenus, seasonOfFile, spansOf, weekStart, type MenuDay, type ReadDay, type Season } from './planner';

// Groups & meals → Menu planner: the menus of the past, the present and the coming week with their Misri dates and miqaats, more weeks on request, and what
// was served on the same date in earlier years. It saves the same menu per date as the Menu Card (/api/menus), so the Menu Card, the Daily Menu
// report and the Makkah floor screen show what is planned here.

export default function MenuPlannerPage() {
    const { cloud } = useCore() as any;
    const guard = useGuard(), loadCore = useLoadCore(), qc = useQueryClient();
    const { href } = useNav();
    const { site, siteId } = useSite();
    const canEdit = !!cloud.canWrite(siteId);
    const today = riyadh().slice(0, 10), thisWeek = weekStart(today);
    const [H, setH] = useState<Hij | null>(null), [miqaats, setMiqaats] = useState<any[]>([]), [meals, setMeals] = useState<any>(null);
    const slips = useSlips(120_000);
    const [before, setBefore] = useState(1), [after, setAfter] = useState(1);   // weeks shown before and after the present one
    const [tab, setTab] = useState<'plan' | 'past'>('plan'), [edit, setEdit] = useState<string | null>(null), [files, setFiles] = useState(false), [imp, setImp] = useState<Import | null>(null), [busy, setBusy] = useState('');
    const picker = useRef<HTMLInputElement>(null);
    useEffect(() => { void loadCore('hijri').then(async (h: any) => { setMiqaats(await h.loadMiqaats()); setH(h); }); void loadCore('meals').then(setMeals); }, []);   // eslint-disable-line react-hooks/exhaustive-deps

    const from = addDays(thisWeek, -7 * before), to = addDays(thisWeek, 7 * after + 6);
    const range = async (a: string, b: string) => ((await guard(cloud.request('GET', `/api/menus?site=${siteId}&from=${a}&to=${b}`))) as any).days.map(norm) as Row[];
    const q = useQuery({ queryKey: ['menus', siteId, from, to], placeholderData: keepPreviousData, refetchInterval: 60_000, queryFn: () => range(from, to) });
    const seasons = useQuery({ queryKey: ['menus', 'seasons'], staleTime: 600_000, queryFn: async () => ((await guard(cloud.request('GET', '/api/menus/seasons'))) as any).days as { day: string; season: string }[] });
    const rozaQ = useRoza(siteId);
    // the thaals of a day from the slips: the Mawaid rules as the Reports use them (children counted on Madina, Roza off breakfast and lunch)
    const pms = useMemo(() => {
        if (!meals || !slips.data) return undefined;
        const opts = { ...meals.MEAL_DEFAULTS, incChildren: siteId === 'medina', roza: rozaQ.data?.counts ?? {} }, seen = new Map<string, Thals | null>();
        return (day: string) => { if (!seen.has(day)) seen.set(day, meals.mealThalsFor(slips.data, day, opts)); return seen.get(day)!; };
    }, [meals, slips.data, rozaQ.data, siteId]);
    /** the day's store requisition, straight to the printer: the menu of the day, the recipes and the thaals (or what a desk wrote on the sheet) */
    async function printIngredients(day: string) {
        const w = window.open('', '_blank'); if (!w) { toast.error('The browser blocked the print page. Allow pop-ups for the PMS.'); return; }   // opened in the click itself, else it is blocked
        w.document.write('<title>Store requisition</title><p style="font-family:Arial">Preparing the ingredients.</p>');
        try {
            const [d, r] = await Promise.all([guard(cloud.request('GET', `/api/kitchen/requisition?site=${siteId}&day=${day}`)) as Promise<DayData>, qc.fetchQuery({ queryKey: ['kitchen-recipes'], staleTime: 60_000, queryFn: async () => ((await guard(cloud.request('GET', '/api/kitchen/recipes'))) as any).recipes as Recipe[] })]);
            const secs = sectionsOf(d, bookOf(r), pms?.(day)), none = MEALS.filter(m => secs[m].menu && !secs[m].count);
            if (none.length) throw new Error(`There is no thaal count for ${none.join(', ')} yet. Open Ingredients of this day and write it.`);
            w.document.open(); w.document.write(sheetHtml({ day, year: H!.toHijri(dateOf(day)).year, secs })); w.document.close();
        } catch (e: any) { w.close(); toast.error(e?.message || String(e)); }
    }
    const lib = useMemo<Lib | null>(() => (H ? { H, miqaats, spans: spansOf(seasons.data ?? [], H), roza: new Set((rozaQ.data?.days ?? []).map(x => x.date)), pms } : null), [H, miqaats, seasons.data, rozaQ.data, pms]);
    const by = useMemo(() => new Map((q.data ?? []).map(r => [r.day, r])), [q.data]);
    const refresh = () => { void qc.invalidateQueries({ queryKey: ['menus'] }); window.dispatchEvent(new Event('pms:menu-saved')); };

    async function put(m: MenuDay & { season?: string }) {
        await guard(cloud.request('PUT', '/api/menus', { site: siteId, day: m.day, breakfast: m.breakfast, lunch: m.lunch, dinner: m.dinner, tea: m.tea, season: m.season ?? '' }));
        refresh();
    }
    const saveMany = async (days: (MenuDay & { season?: string | null })[]) => {
        for (let i = 0; i < days.length; i += 300) await guard(cloud.request('POST', '/api/menus/import', { site: siteId, days: days.slice(i, i + 300) }));
        refresh();
    };
    /** the menus of these dates, of both sites */
    const fetchPast = async (dates: string[]) => ((await guard(cloud.request('GET', `/api/menus?site=${siteId}&dates=${dates.join(',')}`))) as any).days.map(norm) as Row[];

    /** writes the days of a week that have no menu yet, from the same Misri dates of the last year that has them, or from the week before */
    async function fill(week: string, how: 'year' | 'week') {
        if (!H) return;
        const empty = Array.from({ length: 7 }, (_, i) => addDays(week, i)).filter(d => d >= today && isEmpty(by.get(d)));
        if (!empty.length) { toast('Every day of this week has a menu already.'); return; }
        setBusy(week);
        try {
            const src = new Map<string, string[]>(empty.map(d => [d, how === 'week' ? [addDays(d, -7)] : pastDates(d, H).filter(x => x.by === 'misri').map(x => x.day)]));
            const rows = await fetchPast([...new Set([...src.values()].flat())]);
            const get = (d: string) => rows.filter(r => r.day === d && MEALS.every(k => lines(r[k]).length)).sort((a, b) => Number(b.site === siteId) - Number(a.site === siteId))[0];
            const out = empty.flatMap(d => { const r = src.get(d)!.map(get).find(Boolean); return r ? [{ ...r, day: d, counts: {}, season: '' }] : []; });
            if (!out.length) { toast.error('There is no past menu for these days.'); return; }
            const days = `${out.length} ${out.length === 1 ? 'day' : 'days'}`;
            if (!confirm(`Write the menu of ${days} that ${out.length === 1 ? 'has' : 'have'} none yet, ${how === 'week' ? 'from the week before' : 'from the same Misri dates of earlier years'}? It goes on the Menu Card${siteId === 'makkah' ? ' and the floor screen' : ''} too. You can change each day afterwards.`)) return;
            await saveMany(out);
            toast(`${days} filled.`);
        } catch (e: any) { toast.error(e?.message || String(e)); } finally { setBusy(''); }
    }

    async function openFiles(list: File[]) {
        if (!H) return;
        setBusy('import');
        try {
            const { loadScript } = await loadCore('lib') as any, read = new Map<string, ReadDay>(); let season: Season = '';
            for (const f of list) {
                if (!/\.xlsx$/i.test(f.name)) throw new Error(`“${f.name}” is not an .xlsx file. Open it in Excel and save it as .xlsx first.`);
                season ||= seasonOfFile(f.name);
                for (const rows of await readWorkbook(f, loadScript)) for (const d of readMenus(rows, H)) read.set(d.day, d);
            }
            const days = [...read.values()].sort((a, b) => a.day.localeCompare(b.day));
            if (!days.length) throw new Error('No menus found. Each day needs its date (weekday, date and Misri date) with breakfast, lunch and dinner beside it, as in the Excel this page makes.');
            const have = new Map<string, Row>();
            for (let i = 0; i < days.length; i += 500) for (const r of await fetchPast(days.slice(i, i + 500).map(d => d.day))) if (r.site === siteId) have.set(r.day, r);
            setImp({ names: list.map(f => f.name), days, have, season });
        } catch (e: any) { toast.error(e?.message || String(e)); } finally { setBusy(''); }
    }

    if (!lib) return <div className="mx-auto max-w-[1600px] p-5"><SkLines rows={10} /></div>;
    const weeks = Array.from({ length: before + after + 1 }, (_, i) => addDays(from, i * 7));
    const weekName = (w: string) => { const n = Math.round((+dateOf(w) - +dateOf(thisWeek)) / 6048e5); return n === 0 ? 'This week' : n === -1 ? 'Past week' : n === 1 ? 'Next week' : n < 0 ? `${-n} weeks ago` : `In ${n} weeks`; };
    const jump = (w: string) => document.getElementById(`week-${w}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

    return (
        <div className="mx-auto grid w-full max-w-[1700px] grid-cols-[minmax(0,1fr)] gap-4 px-3 pb-12 pt-4 sm:px-5">
            <header className="flex flex-wrap items-end justify-between gap-3">
                <div><h1 className="text-2xl font-bold text-primary">Menu planner</h1><p className="max-w-3xl text-sm text-muted-foreground">{site.label}. What is planned here shows on the Menu Card{siteId === 'makkah' ? ', the floor screen' : ''} and the Daily Menu report.</p></div>
                <div className="flex flex-wrap gap-2">
                    {canEdit && <><input ref={picker} type="file" multiple accept=".xlsx" className="hidden" aria-label="Excel files to import" onChange={e => { const l = [...(e.target.files ?? [])]; e.target.value = ''; if (l.length) void openFiles(l); }} />
                        <Button variant="outline" disabled={busy === 'import'} onClick={() => picker.current?.click()}><Upload className="size-4" />{busy === 'import' ? 'Reading the file' : 'Import Excel'}</Button></>}
                    <Button variant="outline" onClick={() => setFiles(true)}><Download className="size-4" />Excel or PDF</Button>
                    {cloud.canOpen('menu-card') && <Button variant="outline" asChild><a href={href('menu-card')}>Open Menu Card</a></Button>}
                    {siteId === 'makkah' && <Button variant="outline" asChild><a href="https://pms.raajsoftware.com/makkah/floor" target="_blank" rel="noreferrer">Open floor screen</a></Button>}
                </div>
            </header>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b">
                <div role="tablist" className="flex">{([['plan', 'Plan'], ['past', 'Past menus']] as const).map(([id, l]) => <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={cn('-mb-px border-b-2 px-4 py-2 text-sm font-semibold', tab === id ? 'border-primary text-primary' : 'border-transparent text-muted-foreground')}>{l}</button>)}</div>
                {tab === 'plan' && <div className="flex gap-1 pb-1">{[-7, 0, 7].map(n => { const w = addDays(thisWeek, n); return <Button key={n} size="sm" variant="ghost" onClick={() => jump(w)}>{weekName(w)}</Button>; })}</div>}
            </div>
            {q.error && <p role="alert" className="font-semibold text-destructive">{(q.error as Error).message}</p>}
            {tab === 'past' ? <Past lib={lib} siteId={siteId} today={today} onEdit={canEdit ? setEdit : undefined} /> : <>
                <Button variant="outline" className="justify-self-center" onClick={() => setBefore(n => n + 4)}><ChevronUp className="size-4" />Show 4 earlier weeks</Button>
                {weeks.map(w => <Week key={w} id={`week-${w}`} week={w} name={weekName(w)} lib={lib} by={q.data ? by : null} today={today} siteId={siteId} fetchPast={fetchPast} onEdit={canEdit ? setEdit : undefined} onPrint={cloud.canOpen('store-requisition') ? d => void printIngredients(d) : undefined}
                    tools={canEdit && addDays(w, 6) >= today && <><Button size="sm" variant="outline" disabled={!!busy} onClick={() => void fill(w, 'year')}><History className="size-4" />Fill empty days from past years</Button><Button size="sm" variant="outline" disabled={!!busy} onClick={() => void fill(w, 'week')}><Copy className="size-4" />From the week before</Button></>} />)}
                <Button variant="outline" className="justify-self-center" onClick={() => setAfter(n => n + 4)}><ChevronDown className="size-4" />Show 4 later weeks</Button>
            </>}
            {edit && <Editor key={edit} day={edit} lib={lib} siteId={siteId} site={site.label} fetchPast={fetchPast} put={put} onClose={() => setEdit(null)} cardHref={cloud.canOpen('menu-card') ? href('menu-card') : ''} />}
            {files && <Files lib={lib} site={site.label} from={thisWeek} onClose={() => setFiles(false)} load={range} loadScript={async u => ((await loadCore('lib')) as any).loadScript(u)} />}
            {imp && <ImportDialog imp={imp} lib={lib} site={site.label} save={saveMany} onClose={() => setImp(null)} />}
        </div>
    );
}
