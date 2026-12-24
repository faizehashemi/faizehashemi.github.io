import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, FileSpreadsheet, FileText } from 'lucide-react';
import { toast } from 'sonner';
import { SkLines } from '@/components/Skeleton';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { useCore, useGuard } from '@/pms/PmsContext';
import { RecipeDialog, type Draft as RecipeDraft } from '../store-requisition/Recipes';
import { bookOf, type Recipe } from '../store-requisition/requisition';
import { DishBox } from './DishBox';
import { indexOf } from './dishes';
import { COLS, DateCell, Meals, PastList, hijriOf, long, pastOf, usePast, weekday, type FetchPast, type Lib, type Row } from './days';
import { menusPdf, menusXlsx, type Info } from './files';
import { fmt, totalOf } from './nutrition';
import { MEALS, SEASONS, addDays, dateOf, eventsOn, isEmpty, isoOf, mealLabels, sameMenu, type MenuDay, type ReadDay, type Season } from './planner';

// Menu planner: writing a day (with the past menus of its date to take from), the Excel and PDF downloads, and the check before an Excel file is imported.

const say = (e: any) => toast.error(e?.message || String(e));
const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`;
const SeasonSelect = ({ value, onChange }: { value: string; onChange: (s: Season) => void }) => (
    <select aria-label="Menu for" className="h-9 border bg-background px-2 font-normal" value={value} onChange={e => onChange(e.target.value as Season)}><option value="">Umra</option>{SEASONS.map(([id, l]) => <option key={id} value={id}>{l.replace(' menu', '')}</option>)}</select>);

type Draft = MenuDay & { season: string };
export function Editor({ day, lib, siteId, site, fetchPast, put, onClose, cardHref }: { day: string; lib: Lib; siteId: string; site: string; fetchPast: FetchPast; put: (m: Draft) => Promise<void>; onClose: () => void; cardHref: string }) {
    const [m, setM] = useState<Draft | null>(null), [first, setFirst] = useState<Draft | null>(null), [busy, setBusy] = useState(false), [copy, setCopy] = useState('');
    // the recipe book: the dishes suggested while typing, and which dishes are new
    const { cloud } = useCore() as any, guard = useGuard(), qc = useQueryClient(), [recipe, setRecipe] = useState<RecipeDraft | null>(null);
    const rq = useQuery({ queryKey: ['kitchen-recipes'], staleTime: 60_000, queryFn: async () => ((await guard(cloud.request('GET', '/api/kitchen/recipes'))) as any).recipes as Recipe[] });
    const book = useMemo(() => (rq.data ? bookOf(rq.data) : null), [rq.data]), index = useMemo(() => (book ? indexOf(book) : []), [book]);
    const past = usePast([day], lib, fetchPast), L = mealLabels(lib.H.toHijri(dateOf(day)).month), old = pastOf(day, past.data ?? [], lib, siteId);
    useEffect(() => {
        void fetchPast([day]).then(r => { const x = r.find(q => q.site === siteId), v: Draft = { day, breakfast: x?.breakfast ?? '', lunch: x?.lunch ?? '', dinner: x?.dinner ?? '', tea: x?.tea ?? '', counts: x?.counts ?? {}, season: x?.season || '' }; setM(v); setFirst(v); }).catch(e => { say(e); onClose(); });
    }, []);   // eslint-disable-line react-hooks/exhaustive-deps
    const dirty = !!m && JSON.stringify(m) !== JSON.stringify(first);
    const close = () => { if (!dirty || confirm('Close without saving? What you changed for this day is lost.')) onClose(); };
    const save = async (then?: () => void) => {
        if (!m) return;
        if (isEmpty(m) && !confirm(`Remove the menu of ${long(day)}? It goes off the Menu Card too.`)) return;
        setBusy(true);
        try { if (dirty) { await put(m); toast(isEmpty(m) ? 'Menu removed.' : `Menu of ${long(day)} saved.`); } onClose(); then?.(); } catch (e) { say(e); setBusy(false); }
    };
    const take = async () => {
        try {
            const r = (await fetchPast([copy])).filter(x => !isEmpty(x)), x = r.find(q => q.site === siteId) ?? r[0];
            if (!x) toast.error(`There is no menu on ${long(copy)}.`); else setM(v => v && { ...v, breakfast: x.breakfast, lunch: x.lunch, dinner: x.dinner, tea: x.tea || v.tea });
        } catch (e) { say(e); }
    };
    const openCard = () => { try { sessionStorage.setItem('pms_menu_card_day', day); } catch { /* the card opens on its own day */ } location.href = cardHref; };
    return (
        <Dialog open onOpenChange={o => { if (!o) close(); }}>
            <DialogContent className="max-h-[94vh] grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden sm:max-w-[min(1200px,96vw)]" onEscapeKeyDown={e => { if (document.querySelector('[data-dish-list]')) e.preventDefault(); }}>
                <DialogHeader><DialogTitle>{weekday(day)}, {long(day)}</DialogTitle><DialogDescription>{site}. One dish per line. The dishes of the recipe book are suggested while you type.</DialogDescription></DialogHeader>
                {!m ? <SkLines rows={8} /> : <div className="grid content-start gap-4 overflow-y-auto pr-1">
                    <DateCell day={day} lib={lib} />
                    <div className="grid gap-3 md:grid-cols-3">{MEALS.map(k => <div key={k} className="grid min-w-0 content-start gap-1 text-sm"><span className="font-semibold">{L[k]}</span><DishBox label={L[k]} value={m[k]} onChange={v => setM(o => o && { ...o, [k]: v })} book={book} index={index} onRecipe={(name, ai) => setRecipe({ name, ai })} /><Kcal text={m[k]} /></div>)}</div>
                    <div className="flex flex-wrap items-end gap-3">
                        <label className="grid gap-1 text-sm font-semibold">Tea<Input className="w-52 font-normal" maxLength={100} value={m.tea} onChange={e => setM({ ...m, tea: e.target.value })} /></label>
                        <label className="grid gap-1 text-sm font-semibold">Menu for<SeasonSelect value={m.season} onChange={season => setM({ ...m, season })} /></label>
                        <div className="flex items-end gap-2"><label className="grid gap-1 text-sm font-semibold">Copy from a date<Input type="date" className="font-normal" value={copy} onChange={e => setCopy(e.target.value)} /></label><Button variant="outline" disabled={!copy} onClick={() => void take()}><Copy className="size-4" />Copy</Button></div>
                        <Button variant="ghost" disabled={isEmpty(m)} onClick={() => setM({ ...m, breakfast: '', lunch: '', dinner: '', tea: '' })}>Clear the day</Button>
                    </div>
                    <section className="grid gap-2 border-t pt-3"><h3 className="font-bold text-primary">Past menus of this date</h3>
                        {past.isLoading ? <SkLines rows={4} /> : old.length ? <PastList list={old} lib={lib} siteId={siteId} use={(k, t) => setM(v => v && { ...v, [k]: t })} /> : <p className="text-sm text-muted-foreground">There is no past menu for this Misri or Gregorian date.</p>}</section>
                </div>}
                <div className="flex flex-wrap justify-end gap-2 border-t pt-3"><Button variant="outline" onClick={close}>Cancel</Button>
                    {cardHref && <Button variant="outline" disabled={busy || !m || isEmpty(m)} onClick={() => void save(openCard)}>{dirty ? 'Save and open Menu Card' : 'Open Menu Card'}</Button>}
                    <Button disabled={busy || !dirty} onClick={() => void save()}>Save</Button></div>
                {recipe && <RecipeDialog key={recipe.name} draft={recipe} book={book ?? bookOf([])} canEdit onClose={() => setRecipe(null)} onDeleted={() => {}}
                    onSaved={r => qc.setQueryData<Recipe[]>(['kitchen-recipes'], l => [...(l ?? []).filter(x => x.id !== r.id), r].sort((a, b) => a.name.localeCompare(b.name)))} />}
            </DialogContent>
        </Dialog>);
}

function Kcal({ text }: { text: string }) {
    const t = totalOf(text);
    return <span className="text-xs font-normal text-muted-foreground">{t.kcal ? `About ${fmt(t.kcal)} kcal, protein ${fmt(t.protein)} g, carbs ${fmt(t.carbs)} g, fat ${fmt(t.fat)} g` : '\u00a0'}</span>;
}

export function Files({ lib, site, from, onClose, load, loadScript }: { lib: Lib; site: string; from: string; onClose: () => void; load: (a: string, b: string) => Promise<Row[]>; loadScript: (u: string) => Promise<void> }) {
    const [a, setA] = useState(from), [b, setB] = useState(addDays(from, 13)), [busy, setBusy] = useState('');
    const note = (d: string) => [...lib.H.miqaatsOn(lib.miqaats, lib.H.toHijri(dateOf(d))).filter(x => x.priority === 1).map(x => x.title), ...eventsOn(d)].join(', ');
    const go = async (kind: 'xlsx' | 'pdf') => {
        setBusy(kind);
        try {
            const list = (await load(a, b)).filter(m => !isEmpty(m)).map(m => { const p = lib.pms?.(m.day); return Object.keys(m.counts).length || !p ? m : { ...m, counts: { b: p.breakfast || undefined, l: p.lunch || undefined, d: p.dinner || undefined } }; });
            if (!list.length) throw new Error('There is no menu between these dates.');
            const info: Info = { title: `Menu ${site}`, note }, file = `Menu ${site} ${a} to ${b}`;
            if (kind === 'xlsx') await menusXlsx(list, lib.H, info, file, loadScript); else await menusPdf(list, lib.H, info, file, loadScript);
            toast(`${days(list.length)} downloaded.`);
        } catch (e) { say(e); } finally { setBusy(''); }
    };
    const set = (x: string, y: string) => { setA(x); setB(y); }, h = lib.H.toHijri(new Date()), m1 = isoOf(lib.H.fromHijri(h.year, h.month, 1));
    const next = h.month === 11 ? lib.H.fromHijri(h.year + 1, 0, 1) : lib.H.fromHijri(h.year, h.month + 1, 1);
    return (
        <Dialog open onOpenChange={o => { if (!o) onClose(); }}><DialogContent className="sm:max-w-lg">
            <DialogHeader><DialogTitle>Excel or PDF</DialogTitle><DialogDescription>The Excel has the layout of the kitchen’s menu sheets and can be imported here again. The PDF has a page for each week.</DialogDescription></DialogHeader>
            <div className="grid grid-cols-2 gap-3"><label className="grid gap-1 text-sm font-semibold">From<Input type="date" value={a} onChange={e => e.target.value && setA(e.target.value)} /></label><label className="grid gap-1 text-sm font-semibold">To<Input type="date" value={b} onChange={e => e.target.value && setB(e.target.value)} /></label></div>
            <div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" onClick={() => set(from, addDays(from, 6))}>This week</Button><Button size="sm" variant="outline" onClick={() => set(addDays(from, 7), addDays(from, 13))}>Next week</Button><Button size="sm" variant="outline" onClick={() => set(m1, addDays(isoOf(next), -1))}>This Misri month</Button></div>
            <div className="flex justify-end gap-2"><Button variant="outline" disabled={!!busy || a > b} onClick={() => void go('xlsx')}><FileSpreadsheet className="size-4" />{busy === 'xlsx' ? 'Making the file' : 'Excel'}</Button><Button variant="outline" disabled={!!busy || a > b} onClick={() => void go('pdf')}><FileText className="size-4" />{busy === 'pdf' ? 'Making the file' : 'PDF'}</Button></div>
        </DialogContent></Dialog>);
}

export type Import = { names: string[]; days: ReadDay[]; have: Map<string, Row>; season: Season };
export function ImportDialog({ imp, lib, site, save, onClose }: { imp: Import; lib: Lib; site: string; save: (d: Draft[]) => Promise<void>; onClose: () => void }) {
    const [season, setSeason] = useState<Season>(imp.season), [over, setOver] = useState(false), [busy, setBusy] = useState(false);
    const rows = imp.days.map(d => { const o = imp.have.get(d.day); return { d, s: !o || isEmpty(o) ? 'new' : sameMenu(o, d) ? 'same' : 'other' }; }), count = (s: string) => rows.filter(x => x.s === s).length;
    const take = rows.filter(x => x.s === 'new' || (over && x.s === 'other')), other = count('other');
    const go = async () => {
        setBusy(true);
        try { await save(take.map(({ d }) => ({ day: d.day, breakfast: d.breakfast, lunch: d.lunch, dinner: d.dinner, tea: d.tea, counts: d.counts, season }))); toast(`${days(take.length)} imported.`); onClose(); } catch (e) { say(e); setBusy(false); }
    };
    const NAME: Record<string, string> = { new: 'New', same: 'Already here', other: 'Different menu here' };
    return (
        <Dialog open onOpenChange={o => { if (!o && !busy) onClose(); }}><DialogContent className="max-h-[92vh] grid-rows-[auto_auto_minmax(0,1fr)_auto] overflow-hidden sm:max-w-[min(1100px,96vw)]">
            <DialogHeader><DialogTitle>Import menus to {site}</DialogTitle><DialogDescription>{imp.names.join(', ')}. {days(rows.length)} read: {count('new')} new, {count('same')} already here, {other} with a different menu here.</DialogDescription></DialogHeader>
            <div className="flex flex-wrap items-center gap-4 text-sm"><label className="flex items-center gap-2 font-semibold">Menu for<SeasonSelect value={season} onChange={setSeason} /></label>
                {other > 0 && <label className="flex items-center gap-2"><Checkbox checked={over} onCheckedChange={v => setOver(v === true)} />Replace the {days(other)} with a different menu</label>}</div>
            <div className="overflow-auto border">{rows.map(({ d, s }) => <div key={d.day} className={cn(COLS, 'border-b p-3', s === 'same' && 'opacity-60')}>
                <div className="text-sm"><b>{weekday(d.day)}</b><div>{long(d.day)}</div><div className="font-semibold text-primary">{hijriOf(d.day, lib)}</div><span className={cn('mt-1 inline-block border px-1.5 text-xs font-semibold', s === 'other' && 'border-destructive text-destructive')}>{NAME[s]}</span>{d.unsure && <p className="mt-1 text-xs font-semibold text-destructive">Check this date. The file says “{d.text}”.</p>}</div>
                <Meals m={d} day={d.day} lib={lib} named /></div>)}</div>
            <div className="flex justify-end gap-2"><Button variant="outline" disabled={busy} onClick={onClose}>Cancel</Button><Button disabled={busy || !take.length} onClick={() => void go()}>{take.length ? `Import ${days(take.length)}` : 'Nothing new to import'}</Button></div>
        </DialogContent></Dialog>);
}
