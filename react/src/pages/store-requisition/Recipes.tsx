import { useEffect, useMemo, useRef, useState } from 'react';
import { Plus, Sparkles, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { SkLines } from '@/components/Skeleton';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useCore, useGuard } from '@/pms/PmsContext';
import { estimate, fit } from './estimate';
import { NOTHING, UNITS, key, suggest, type Book, type Recipe } from './requisition';

// The recipe book of the Store requisition, for both sites. The quantities are typed for any number of thaals (1, 10 or another) and kept per thaal.

/** changing the number of thaals of an estimated recipe keeps what one thaal gets */
const rebase = (items: { n: string; q: string; u: string }[], from: number, to: number) => (from > 0 && to > 0 ? items.map(x => (Number(x.q) > 0 ? { ...x, q: num(Number(x.q) * to / from) } : x)) : items);
/** ai: let the AI write it at once */
export type Draft = { recipe?: Recipe; name?: string; ai?: boolean };
const num = (n: number) => String(+n.toFixed(4));
const BASIS = 'pms_recipe_thaal';
const usual = () => { const n = Number(localStorage.getItem(BASIS)); return n > 0 ? n : 10; };

export function Recipes({ recipes, canEdit, onOpen }: { recipes: Recipe[]; canEdit: boolean; onOpen: (d: Draft) => void }) {
    const [text, setText] = useState(''), [only, setOnly] = useState(false), k = key(text), own = recipes.filter(r => !r.est).length;
    const list = recipes.filter(r => (!only || !r.est) && (!k || [r.name, ...r.aka.split('\n')].some(n => key(n).includes(k))));
    return (
        <section className="grid gap-3">
            <div className="flex flex-wrap items-center gap-2"><Input className="w-72" placeholder="Search a dish" aria-label="Search a dish" value={text} onChange={e => setText(e.target.value)} />
                {canEdit && <Button onClick={() => onOpen({ name: text.trim() })}><Plus className="size-4" />New recipe</Button>}
                {!!own && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={only} onChange={e => setOnly(e.target.checked)} />Only those written or changed by a desk: {own}</label>}
                <span className="text-sm text-muted-foreground">{list.length} recipes, the same book for Makkah and Madina</span></div>
            <div className="overflow-x-auto border bg-card"><table className="w-full text-sm"><thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="px-3 py-2">Dish</th><th className="px-3 py-2">Items per thaal</th><th className="px-3 py-2">Changed by</th></tr></thead>
                <tbody>{list.map(r => <tr key={r.id} className="border-t align-top"><td className="px-3 py-2"><button type="button" className="text-left font-semibold underline-offset-2 hover:underline" onClick={() => onOpen({ recipe: r })}>{r.name}</button></td>
                    <td className="px-3 py-2 text-muted-foreground">{r.items.map(i => `${i.n} ${i.q < 1 && i.u === 'kg' ? `${num(i.q * 1000)} g` : `${num(i.q)} ${i.u}`}`).join(', ') || 'Nothing from the store'}</td><td className="px-3 py-2 text-muted-foreground">{r.est ? 'Estimated' : r.updated_by}</td></tr>)}</tbody></table></div>
        </section>);
}

export function RecipeDialog({ draft, book, canEdit, onClose, onSaved, onDeleted }: { draft: Draft; book: Book; canEdit: boolean; onClose: () => void; onSaved: (r: Recipe) => void; onDeleted: (id: number) => void }) {
    const { cloud } = useCore() as any, guard = useGuard(), r = draft.recipe, b0 = r?.id && !r.est ? r.basis : usual(), nothing = r?.name === NOTHING;
    const [name, setName] = useState(r?.name ?? draft.name ?? ''), [aka, setAka] = useState(r?.aka ?? ''), [thaal, setThaal] = useState(b0 ? String(b0) : ''), [busy, setBusy] = useState(false);
    const [items, setItems] = useState<{ n: string; q: string; u: string }[]>(r?.items.length ? r.items.map(i => ({ n: i.n, u: i.u, q: num(i.q * b0) })) : Array.from({ length: 4 }, () => ({ n: '', q: '', u: 'kg' })));
    const [ai, setAi] = useState<'' | 'busy' | 'done'>(draft.ai ? 'busy' : ''), [fresh, setFresh] = useState<string[]>([]), [failed, setFailed] = useState(''), asked = useRef(false);
    const known = useMemo(() => { const m = new Map<string, string>(); for (const x of book.all) for (const i of x.items) if (!m.has(i.n)) m.set(i.n, i.u); return new Map([...m].sort((a, b) => a[0].localeCompare(b[0]))); }, [book]);
    const set = (i: number, p: Partial<{ n: string; q: string; u: string }>) => setItems(l => l.map((x, k) => (k === i ? { ...x, ...p } : x)));
    const t = Number(thaal);
    async function save() {
        setBusy(true);
        try {
            const res = (await guard(cloud.request('PUT', '/api/kitchen/recipes', { id: r?.id || undefined, name, aka, thaal: t, note: r?.note || (ai === 'done' ? 'First written by the AI, checked and saved by a desk.' : ''), nothing, items: items.filter(x => x.n.trim()).map(x => ({ n: x.n.trim(), u: x.u, q: Number(x.q) })) }))) as any;
            if (!r?.id || r.est) localStorage.setItem(BASIS, String(t));
            onSaved(res.recipe); toast('Recipe saved.'); onClose();
        } catch (e: any) { toast.error(e?.message || String(e)); } finally { setBusy(false); }
    }
    /** the AI's recipe goes into the boxes, to be checked and saved by the desk; if it fails, the PMS's own estimate by the name (if there is one) */
    async function generate() {
        const dish = name.trim(), n = t > 0 ? t : 10; if (!dish) return;
        const put = (l: Recipe['items']) => setItems(l.map(i => ({ n: i.n, u: i.u, q: num(i.q * n) })));
        setAi('busy'); setFailed(''); if (!(t > 0)) setThaal('10');
        try {
            const x = (await guard(cloud.request('POST', '/api/kitchen/suggest', { dish, like: suggest(book, dish).map(r => r.id).filter(Boolean) }))) as { kind: string; items: (Recipe['items'][number] & { fresh?: boolean })[] };
            put(fit(x.kind, x.items, key(dish))); setFresh(x.items.filter(i => i.fresh).map(i => i.n)); setAi('done');
        } catch (e: any) {
            const own = estimate(key(dish)); setAi(''); if (own?.items.length && !items.some(i => i.n.trim())) put(own.items);
            setFailed(`${e?.message || String(e)}${own?.items.length ? ' The boxes have the PMS’s own estimate by the name of the dish.' : ''}`);
        }
    }
    useEffect(() => { if (draft.ai && !asked.current) { asked.current = true; void generate(); } }, []);   // eslint-disable-line react-hooks/exhaustive-deps
    async function remove() {
        if (!r?.id || !window.confirm(`Delete the recipe ${r.name}? Its dishes will have no recipe, on every day and for both sites.`)) return;
        try { await guard(cloud.request('DELETE', `/api/kitchen/recipes/${r.id}`)); onDeleted(r.id); onClose(); } catch (e: any) { toast.error(e?.message || String(e)); }
    }
    return (
        <Dialog open onOpenChange={o => { if (!o) onClose(); }}>
            <DialogContent className="max-h-[94vh] overflow-y-auto sm:max-w-2xl">
                <DialogHeader><DialogTitle>{r ? r.name : 'New recipe'}</DialogTitle><DialogDescription>{r?.est ? 'Estimated for a thaal of 8 that has about seven dishes. Change what is different in your kitchen. ' : ''}{'Write the quantities for 1 thaal, 10 thaal or any number; the PMS divides them to get one thaal.'}</DialogDescription></DialogHeader>
                <fieldset disabled={!canEdit} className="grid gap-3">
                    <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto]"><label className="grid gap-1 text-sm font-semibold">Dish<Input value={name} maxLength={80} disabled={nothing} onChange={e => setName(e.target.value)} /></label>
                        <div className="grid gap-1 text-sm font-semibold"><span>Quantities are for</span><div className="flex items-center gap-1">{[1, 10].map(n => <Button key={n} type="button" size="sm" variant={t === n ? 'default' : 'outline'} onClick={() => { if (r && t > 0) setItems(l => rebase(l, t, n)); setThaal(String(n)); }}>{n}</Button>)}<Input type="number" min={0} step="any" aria-label="Thaal" className="w-24" value={thaal} onChange={e => setThaal(e.target.value)} />thaal</div></div></div>
                    {canEdit && !r?.id && <div className="flex flex-wrap items-center gap-2 border bg-accent/40 p-2 text-sm"><Button type="button" size="sm" variant="outline" disabled={ai === 'busy' || !name.trim()} onClick={() => void generate()}><Sparkles className="size-4" />{ai === 'done' ? 'Generate again' : 'Generate with AI'}</Button>
                        <span className="min-w-0 flex-1 text-muted-foreground">{ai === 'busy' ? 'Writing the recipe for one thaal of about seven dishes.' : ai === 'done' ? 'Written by the AI from your own recipes. Check every quantity, then save.' : 'The AI writes the items from your own recipes and store items. You check them before saving.'}</span></div>}
                    {failed && <p role="alert" className="text-sm font-semibold text-destructive">{failed}</p>}
                    {ai === 'done' && fresh.length > 0 && <p className="border-l-4 border-l-destructive pl-2 text-sm"><b>Not in the store’s items yet:</b> {fresh.join(', ')}. Check the name, or choose an item of the list.</p>}
                    {ai === 'busy' ? <SkLines rows={7} /> : !nothing && <div className="grid gap-1.5"><div className="grid grid-cols-[minmax(0,1fr)_84px_84px_70px_32px] gap-1.5 text-xs font-semibold text-muted-foreground"><span>Item</span><span>Quantity</span><span>Unit</span><span>Per thaal</span><span /></div>
                        {items.map((x, i) => <div key={i} className="grid grid-cols-[minmax(0,1fr)_84px_84px_70px_32px] items-center gap-1.5">
                            <Input className="h-8" list="kitchen-items" aria-label={`Item ${i + 1}`} value={x.n} maxLength={60} onChange={e => { const u = known.get(e.target.value); set(i, u ? { n: e.target.value, u } : { n: e.target.value }); }} />
                            <Input className="h-8" type="number" min={0} step="any" aria-label={`Quantity ${i + 1}`} value={x.q} onChange={e => set(i, { q: e.target.value })} />
                            <select className="h-8 border bg-background px-1 text-sm" aria-label={`Unit ${i + 1}`} value={x.u} onChange={e => set(i, { u: e.target.value })}>{[...new Set([...UNITS, x.u])].map(u => <option key={u}>{u}</option>)}</select>
                            <span className="text-xs tabular-nums text-muted-foreground">{t > 0 && Number(x.q) > 0 ? num(Number(x.q) / t) : ''}</span>
                            <Button type="button" size="icon" variant="ghost" className="size-8" aria-label="Remove the item" onClick={() => setItems(l => l.filter((_, k) => k !== i))}><X className="size-4" /></Button></div>)}
                        <datalist id="kitchen-items">{[...known.keys()].map(n => <option key={n} value={n} />)}</datalist>
                        <Button type="button" size="sm" variant="ghost" className="justify-self-start" onClick={() => setItems(l => [...l, { n: '', q: '', u: 'kg' }])}><Plus className="size-4" />Add an item</Button></div>}
                    <label className="grid gap-1 text-sm font-semibold">Other names of this dish on the menu, one per line<textarea rows={3} className="w-full border bg-background p-2 font-normal" value={aka} onChange={e => setAka(e.target.value)} /></label>
                    {r?.note && <p className="text-xs text-muted-foreground">{r.note}</p>}
                </fieldset>
                {canEdit && <DialogFooter className="gap-2">{!!r?.id && !nothing && <Button variant="outline" onClick={() => void remove()}><Trash2 className="size-4" />Delete</Button>}<Button disabled={busy || ai === 'busy' || !name.trim() || !(t > 0)} onClick={() => void save()}>Save</Button></DialogFooter>}
            </DialogContent>
        </Dialog>);
}
