import { useEffect, useMemo, useState } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Pencil, Plus, Printer, X } from 'lucide-react';
import { toast } from 'sonner';
import { SkLines } from '@/components/Skeleton';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useSlips } from '@/hooks/useSlips';
import { cn } from '@/lib/utils';
import { riyadh } from '@/lib/menu-day';
import { useCore, useGuard, useLoadCore, useNav, useParams, useSite } from '@/pms/PmsContext';
import { useRoza } from '../roza/useRoza';
import { addDays, dateOf } from '../menu-planner/planner';
import { RecipeDialog, Recipes, type Draft } from './Recipes';
import { FREE, LABOUR, MEALS, NOTHING, TEAS, bookOf, sectionsOf, sharesOf, sheetHtml, shownQty, suggest, type Dish, type Recipe, type Saved, type SecView, type SectionId } from './requisition';

// Groups & meals → Store requisition: what each meal of a day needs from the store. The menu is the Menu planner's, the thaal counts are the PMS's
// (Mawaid), the quantities are the recipes' per thaal. A desk can write another quantity or more items; the sheet prints in the kitchen's own layout.
// #/<site>/store-requisition?day=YYYY-MM-DD

type Data = { menu: any; data: Partial<Record<SectionId, Saved>>; updated_by: string | null };
const long = (iso: string) => dateOf(iso).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

export default function StoreRequisitionPage() {
    const { cloud } = useCore() as any, guard = useGuard(), loadCore = useLoadCore(), qc = useQueryClient(), params = useParams(), { href } = useNav(), { site, siteId } = useSite();
    const today = riyadh().slice(0, 10), asked = params.get('day') || '';
    const [day, setDay] = useState(/^\d{4}-\d{2}-\d{2}$/.test(asked) ? asked : addDays(today, 1)), [tab, setTab] = useState<'sheet' | 'recipes'>(params.get('tab') === 'recipes' ? 'recipes' : 'sheet'), [draft, setDraft] = useState<Draft | null>(null);
    useEffect(() => { if (/^\d{4}-\d{2}-\d{2}$/.test(asked)) setDay(asked); }, [asked]);
    const [H, setH] = useState<any>(null), [meals, setMeals] = useState<any>(null), canEdit = !!cloud.canWrite(siteId);
    useEffect(() => { void loadCore('hijri').then(setH); void loadCore('meals').then(setMeals); }, []);   // eslint-disable-line react-hooks/exhaustive-deps
    const slips = useSlips(120_000), roza = useRoza(siteId);
    const rq = useQuery({ queryKey: ['kitchen-recipes'], refetchInterval: 120_000, queryFn: async () => ((await guard(cloud.request('GET', '/api/kitchen/recipes'))) as any).recipes as Recipe[] });
    const q = useQuery({ queryKey: ['requisition', siteId, day], refetchInterval: 60_000, queryFn: async () => (await guard(cloud.request('GET', `/api/kitchen/requisition?site=${siteId}&day=${day}`))) as Data });
    const book = useMemo(() => bookOf(rq.data ?? []), [rq.data]);
    const pms = useMemo(() => (meals && slips.data ? meals.mealThalsFor(slips.data, day, { ...meals.MEAL_DEFAULTS, incChildren: siteId === 'medina', roza: roza.data?.counts ?? {} }) : null), [meals, slips.data, roza.data, day, siteId]);

    const secs = useMemo(() => (q.data && rq.data ? sectionsOf(q.data, book, pms) : null), [q.data, rq.data, book, pms]);

    async function save(id: SectionId, patch: Partial<Saved>) {
        const old = qc.getQueryData<Data>(['requisition', siteId, day])?.data[id] ?? {}, value = { ...old, ...patch };
        qc.setQueryData<Data>(['requisition', siteId, day], d => d && { ...d, data: { ...d.data, [id]: value } });
        try { await guard(cloud.request('PUT', '/api/kitchen/requisition', { site: siteId, day, section: id, value })); }
        catch (e: any) { toast.error(e?.message || String(e)); void qc.invalidateQueries({ queryKey: ['requisition', siteId, day] }); }
    }
    const keep = (r: Recipe) => qc.setQueryData<Recipe[]>(['kitchen-recipes'], l => [...(l ?? []).filter(x => x.id !== r.id), r].sort((a, b) => a.name.localeCompare(b.name)));
    async function link(dish: string, r: Recipe) {
        try { keep(((await guard(cloud.request('POST', `/api/kitchen/recipes/${r.id}/name`, { name: dish }))) as any).recipe); toast(`${dish}: ${r.name === NOTHING ? 'nothing needed from the store' : `uses the recipe ${r.name}`}.`); } catch (e: any) { toast.error(e?.message || String(e)); }
    }
    async function print() {
        if (!secs) return;
        const w = window.open('', '_blank'); if (!w) { toast.error('The browser blocked the print page. Allow pop-ups for the PMS.'); return; }
        w.document.write(sheetHtml({ day, year: H ? H.toHijri(dateOf(day)).year : 0, secs })); w.document.close();
    }
    const missing = secs ? [...MEALS, ...TEAS, ...LABOUR].flatMap(([id, name]) => secs[id].dishes.filter(d => !d.recipe).map(d => ({ ...d, where: name }))) : [];
    const noCount = secs ? MEALS.filter(([id]) => secs[id].menu && !secs[id].count).map(x => x[1]) : [];

    return (
        <div className="mx-auto grid w-full max-w-[1500px] grid-cols-[minmax(0,1fr)] gap-4 px-3 pb-12 pt-4 sm:px-5">
            <header className="flex flex-wrap items-end justify-between gap-3">
                <div><h1 className="text-2xl font-bold text-primary">Store requisition</h1><p className="max-w-3xl text-sm text-muted-foreground">{site.label}. The items each meal needs from the store: the menu from the Menu planner, the thaal counts from the PMS, the quantities from the recipes.</p></div>
                {tab === 'sheet' && <div className="flex flex-wrap items-center gap-2">
                    <Button variant="outline" size="icon" aria-label="The day before" onClick={() => setDay(addDays(day, -1))}><ChevronLeft className="size-4" /></Button>
                    <Input type="date" className="w-40" aria-label="Date" value={day} onChange={e => e.target.value && setDay(e.target.value)} />
                    <Button variant="outline" size="icon" aria-label="The day after" onClick={() => setDay(addDays(day, 1))}><ChevronRight className="size-4" /></Button>
                    <Button disabled={!secs || !H} onClick={() => void print()}><Printer className="size-4" />Print</Button></div>}
            </header>
            <div role="tablist" className="flex border-b">{([['sheet', 'Requisition'], ['recipes', 'Recipes']] as const).map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={cn('-mb-px border-b-2 px-4 py-2 text-sm font-semibold', tab === k ? 'border-primary text-primary' : 'border-transparent text-muted-foreground')}>{l}</button>)}</div>
            {(q.error || rq.error) && <p role="alert" className="font-semibold text-destructive">{((q.error || rq.error) as Error).message}</p>}
            {tab === 'recipes' ? (!rq.data ? <SkLines rows={10} /> : <Recipes recipes={rq.data} canEdit={canEdit} onOpen={setDraft} />) : !secs ? <SkLines rows={12} /> : <>
                <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-bold">{long(day)}{H ? `, ${H.formatHijri(H.toHijri(dateOf(day)))}` : ''}</h2><Button variant="outline" asChild><a href={href('menu-planner')}><Pencil className="size-4" />Plan the menu</a></Button></div>
                {!q.data?.menu && <p className="border bg-card p-3 text-sm font-semibold">No menu is planned for this day. Write it on the Menu planner first.</p>}
                {!!noCount.length && <p className="border border-l-4 border-l-destructive bg-card p-3 text-sm font-semibold">No thaal count for {noCount.join(', ')}. Write it in the meal’s Thaal counts.</p>}
                {!!missing.length && <section className="grid gap-2 border border-l-4 border-l-destructive bg-card p-3"><div><h3 className="font-bold">Dishes without a recipe: {missing.length}</h3><p className="text-sm text-muted-foreground">Their items are not on the sheet yet. Write the recipe once, or choose the recipe the dish uses; it is remembered.</p></div>
                    {missing.map(d => <Missing key={d.where + d.text} d={d} book={book} canEdit={canEdit} onLink={link} onWrite={() => setDraft({ name: d.text })} />)}</section>}
                <div className="grid items-start gap-3 lg:grid-cols-3">{MEALS.map(([id, name]) => <Section key={id + day} s={secs[id]} name={name} unit="Thaal counts" canEdit={canEdit} save={save} onRecipe={r => setDraft({ recipe: r })} />)}</div>
                <div className="grid items-start gap-3 lg:grid-cols-3">{TEAS.map(([id, name]) => <Section key={id + day} s={secs[id]} name={name} unit="Thaal" canEdit={canEdit} save={save} onRecipe={r => setDraft({ recipe: r })} />)}</div>
                <h2 className="text-lg font-bold">Labour menu</h2>
                <div className="grid items-start gap-3 lg:grid-cols-3">{LABOUR.map(([id, name]) => <Section key={id + day} s={secs[id]} name={name} unit="Pax" typed canEdit={canEdit} save={save} onRecipe={r => setDraft({ recipe: r })} />)}</div>
                <div className="grid items-start gap-3 lg:grid-cols-3">{FREE.map(([id, name]) => <label key={id + day} className="grid gap-1 border bg-card p-3 text-sm font-bold">{name}<textarea rows={3} disabled={!canEdit} defaultValue={secs[id].menu} key={secs[id].menu} onBlur={e => { if (e.target.value !== secs[id].menu) void save(id, { menu: e.target.value }); }} className="w-full border bg-background p-2 font-normal" /></label>)}</div>
            </>}
            {draft && <RecipeDialog draft={draft} book={book} canEdit={canEdit} onClose={() => setDraft(null)} onSaved={keep} onDeleted={id => qc.setQueryData<Recipe[]>(['kitchen-recipes'], l => l?.filter(x => x.id !== id))} />}
        </div>);
}

function Missing({ d, book, canEdit, onLink, onWrite }: { d: Dish & { where: string }; book: ReturnType<typeof bookOf>; canEdit: boolean; onLink: (dish: string, r: Recipe) => Promise<void>; onWrite: () => void }) {
    const near = suggest(book, d.text), none = book.all.find(r => r.name === NOTHING), rest = book.all.filter(r => r.name !== NOTHING && !near.includes(r));
    return (
        <div className="grid items-center gap-2 border-t pt-2 sm:grid-cols-[minmax(0,1fr)_auto]">
            <p className="text-sm"><b>{d.text}</b> <span className="text-muted-foreground">({d.where})</span></p>
            {canEdit && <div className="flex flex-wrap gap-2"><Button size="sm" onClick={onWrite}>Write the recipe</Button>
                <select aria-label={`Recipe for ${d.text}`} className="h-8 max-w-52 border bg-background px-2 text-sm" value="" onChange={e => { const r = book.all.find(x => x.id === Number(e.target.value)); if (r) void onLink(d.text, r); }}>
                    <option value="">Same as a recipe</option>{!!near.length && <optgroup label="Close names">{near.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}</optgroup>}<optgroup label="All recipes">{rest.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}</optgroup></select>
                    {none && <Button size="sm" variant="outline" onClick={() => void onLink(d.text, none)}>Nothing needed</Button>}</div>}
        </div>);
}

function Section({ s, name, unit, typed, canEdit, save, onRecipe }: { s: SecView; name: string; unit: string; typed?: boolean; canEdit: boolean; save: (id: SectionId, p: Partial<Saved>) => Promise<void>; onRecipe: (r: Recipe) => void }) {
    const extra = s.saved?.extra ?? [], part = sharesOf(s.id, s.dishes), used = s.dishes.map((d, i) => ({ ...d, part: part[i] })).filter(d => d.recipe?.items.length), cell = 'h-8 w-full border bg-background px-2 text-sm';
    const setQty = (row: string, v: string) => { const q = { ...(s.saved?.qty ?? {}) }; if (v.trim()) q[row] = v.trim(); else delete q[row]; void save(s.id, { qty: q }); };
    const setExtra = (i: number, p: Partial<{ n: string; q: string }>) => void save(s.id, { extra: extra.map((e, k) => (k === i ? { ...e, ...p } : e)) });
    return (
        <section aria-label={name} className="grid min-w-0 content-start gap-2 border bg-card p-3">
            <div className="flex items-center justify-between gap-2"><h3 className="text-base font-bold text-primary">{name}</h3>
                <label className="flex items-center gap-2 text-xs font-semibold">{unit}<input type="number" min={0} disabled={!canEdit} className="h-8 w-20 border bg-background px-2 text-right text-sm font-bold tabular-nums" key={`${s.count}`} defaultValue={s.count || ''} aria-label={`${name}, ${unit}`}
                    onBlur={e => { const v = e.target.value; if (Number(v || 0) !== s.count) void save(s.id, { count: v === '' || Number(v) === s.auto ? null : Number(v) }); }} /></label></div>
            {s.saved?.count != null && s.auto > 0 && s.saved.count !== s.auto && <p className="text-xs text-muted-foreground">Written by a desk. By the PMS it is {s.auto}. Empty the box to use that.</p>}
            {typed ? <textarea rows={2} disabled={!canEdit} aria-label={`${name}, menu`} placeholder="Menu, one dish per line" key={s.menu} defaultValue={s.menu} onBlur={e => { if (e.target.value !== s.menu) void save(s.id, { menu: e.target.value }); }} className="w-full border bg-background p-2 text-sm" />
                : !s.id.startsWith('tea') && <p className="whitespace-pre-line text-sm">{s.menu || 'No menu.'}</p>}
            {!!used.length && <p className="text-xs text-muted-foreground">Recipes: {used.map((d, i) => <span key={d.text}>{i ? ', ' : ''}<button type="button" className="!p-0 underline" onClick={() => onRecipe(d.recipe!)}>{d.recipe!.name}</button>{d.part < 1 ? ` (${Math.round(d.part * 100)}%)` : ''}</span>)}</p>}
            <table className="w-full table-fixed text-sm"><thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="py-1">Item name</th><th className="w-[46%] py-1">Kg/pieces</th></tr></thead>
                <tbody>{s.lines.map(l => { const own = s.saved?.qty?.[l.row]; return (
                    <tr key={l.row} className="border-b"><td className="py-0.5 pr-2" title={l.from.length ? `For ${l.from.join(', ')}` : undefined}>{l.row}</td>
                        <td className="py-0.5"><input className={cn(cell, own && 'border-primary font-bold')} disabled={!canEdit} aria-label={`${l.row}, ${name}`} key={shownQty(l, s.saved) + (own ?? '')} defaultValue={own ?? l.auto} title={own && l.auto ? `Calculated: ${l.auto}` : undefined}
                            onBlur={e => { const v = e.target.value.trim(); if (v !== (own ?? l.auto)) setQty(l.row, v === l.auto ? '' : v || (l.auto && !own ? '0' : '')); }} /></td></tr>); })}
                    {extra.map((e, i) => <tr key={`x${i}`} className="border-b"><td className="py-0.5 pr-2"><input className={cell} disabled={!canEdit} placeholder="Item" aria-label={`Item ${i + 1}, ${name}`} key={e.n} defaultValue={e.n} onBlur={x => { if (x.target.value !== e.n) setExtra(i, { n: x.target.value }); }} /></td>
                        <td className="py-0.5"><div className="flex gap-1"><input className={cell} disabled={!canEdit} placeholder="Quantity" aria-label={`Quantity ${i + 1}, ${name}`} key={e.q} defaultValue={e.q} onBlur={x => { if (x.target.value !== e.q) setExtra(i, { q: x.target.value }); }} />
                            {canEdit && <Button size="icon" variant="ghost" className="size-8 shrink-0" aria-label="Remove the item" onClick={() => void save(s.id, { extra: extra.filter((_, k) => k !== i) })}><X className="size-4" /></Button>}</div></td></tr>)}</tbody></table>
            {canEdit && <Button size="sm" variant="ghost" className="justify-self-start" onClick={() => void save(s.id, { extra: [...extra, { n: '', q: '' }] })}><Plus className="size-4" />Add an item</Button>}
        </section>);
}
