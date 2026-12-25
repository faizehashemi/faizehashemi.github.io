import { SkLines } from '@/components/Skeleton';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Camera, ChevronLeft, ChevronRight, Eye, FileSpreadsheet, FileText, Plus, RotateCcw, Trash2, Upload, X } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { useSlips } from '@/hooks/useSlips';
import { useCore, useGuard, useLoadCore, useNav, useSite } from '@/pms/PmsContext';
import { FONT, coverSheet, downloadPdf, downloadXlsx, ensureFonts, formSheet, picIds, previewHtml, type Sheet } from './export';
import { mergeInto, monthOf, parseSheet, splitTagged, type Grid, type Parsed } from './importer';
import { pdfGrids, type PdfBox, type PdfPage, type PdfText } from './pdfgrid';
import { HIJRI_AR, cell, dayGroup, dayRows, feGroups, formOfView, formsFor, KG_FORM_DUTIES, kgAuto, summarize, type Auto, type Fe, type FormData, type FormDef, type FormId, type Row } from './monthly';

// Monthly report forms (Reports menu → Namaz, Arkaan, Thaal count, …, Monthly summary). Each page is one form of the monthly report workbook for
// a Misri Hijri month: typed values are saved on the server as you type; the automatic values (Mawaid thaals, Menu Card, KG Fakkul Ehraam)
// show where nothing was typed. The pure parts are in monthly.ts.

type Any = Record<string, any>;
const pad = (x: number) => String(x).padStart(2, '0');
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const MONTH_KEY = 'pms_mr_month';
const SITE_LIST = [{ id: 'makkah', label: 'Makkah' }, { id: 'medina', label: 'Madina' }];

/** the Hijri month being looked at (kept while moving between the form pages) and its days */
/** the photos sent with rows of the public form (sid → data URLs), fetched once each, for View / PDF */
function useFormPhotos(items: Row[]) {
    const { cloud } = useCore() as any;
    const guard = useGuard();
    const sids = [...new Set(items.filter(r => r?.sid && Number(r.photos) > 0).map(r => Number(r.sid)))].sort((a, b) => a - b);
    const [map, setMap] = useState<Record<number, string[]>>({});
    useEffect(() => {
        const need = sids.filter(x => !(x in map)); if (!need.length) return;
        let off = false;
        void Promise.all(need.map(x => (guard(cloud.request('GET', `/api/forms/${x}/photos`)) as Promise<Row>).then(r => [x, ((r.photos as unknown) as string[]) || []] as const, () => [x, [] as string[]] as const)))
            .then(list => { if (!off) setMap(m => ({ ...m, ...Object.fromEntries(list) })); });
        return () => { off = true; };
    }, [sids.join()]);   // eslint-disable-line react-hooks/exhaustive-deps
    return map;
}

/** the photos uploaded on the forms' rows for a month (id → data URL): one site, or 'all' for the summary */
function useReportPhotos(site: string, month: string | undefined, form = '') {
    const { cloud } = useCore() as any;
    const guard = useGuard();
    const [map, setMap] = useState<Record<number, string>>({});
    const [n, setN] = useState(0);
    useEffect(() => {
        setMap({}); if (!month) return;
        let off = false;
        void (guard(cloud.request('GET', `/api/report-photos?site=${site}&month=${month}${form ? `&form=${form}` : ''}`)) as Promise<Any>)
            .then(r => { if (!off) setMap(Object.fromEntries(((r.photos || []) as Any[]).map(x => [x.id, x.photo]))); }, () => { });
        return () => { off = true; };
    }, [site, month, form, n]);   // eslint-disable-line react-hooks/exhaustive-deps
    return { map, add: (id: number, src: string) => setMap(m => ({ ...m, [id]: src })), reload: () => setN(x => x + 1) };
}
/** a picture made small enough to keep (longest side 1280 px, JPEG) */
const shrinkPhoto = (file: Blob, max = 1280) => new Promise<string>((res, rej) => {
    const i = new Image(), u = URL.createObjectURL(file);
    i.onload = () => {
        URL.revokeObjectURL(u);
        for (const [m, q] of [[max, 0.82], [1024, 0.75], [800, 0.7], [640, 0.65]] as const) {
            const k = Math.min(1, m / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement('canvas');
            c.width = Math.round(i.naturalWidth * k); c.height = Math.round(i.naturalHeight * k);
            c.getContext('2d')!.drawImage(i, 0, 0, c.width, c.height);
            const out = c.toDataURL('image/jpeg', q); if (out.length < 580 * 1024) return res(out);
        }
        rej(new Error('The photo is too large.'));
    };
    i.onerror = () => { URL.revokeObjectURL(u); rej(new Error('That file is not a picture.')); };
    i.src = u;
});
/** the Photo cell of a row: its photos (click to open), Add photo, and ✕ to take one off */
function PhotoCell({ ids, store, can, onAdd, onRemove }: { ids: number[]; store: Record<number, string>; can: boolean; onAdd: (f: File) => Promise<void>; onRemove: (id: number) => void }) {
    const inp = useRef<HTMLInputElement>(null);
    const [busy, setBusy] = useState(false);
    return <div className="flex flex-wrap items-center gap-1.5">
        {ids.map(id => <span key={id} className="relative">
            {store[id] ? <a href={store[id]} target="_blank" rel="noreferrer"><img src={store[id]} alt="Row photo" className="size-11 rounded-md border object-cover" /></a> : <span className="grid size-11 place-items-center rounded-md border text-[10px] text-muted-foreground">…</span>}
            {can && <button type="button" aria-label="Remove photo" className="absolute -right-1.5 -top-1.5 grid size-4 place-items-center rounded-full bg-destructive text-white" onClick={() => { if (confirm('Remove this photo?')) onRemove(id); }}><X className="size-3" /></button>}
        </span>)}
        {can && <>
            <input ref={inp} type="file" accept="image/*" className="hidden" onChange={async e => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; setBusy(true); try { await onAdd(f); } catch (x: any) { alert(x?.message || x); } finally { setBusy(false); } }} />
            <Button type="button" size="sm" variant="outline" className="h-8 px-2 text-xs" disabled={busy} onClick={() => inp.current?.click()}><Camera className="size-3.5" />{busy ? 'Adding…' : 'Photo'}</Button>
        </>}
    </div>;
}

function useHijriMonth() {
    useEffect(() => ensureFonts(), []);
    const loadCore = useLoadCore();
    const [H, setH] = useState<any>(null);
    const [ym, setYm] = useState<{ y: number; m: number } | null>(null);
    useEffect(() => { void loadCore('hijri').then((h: any) => { setH(h); const s = sessionStorage.getItem(MONTH_KEY); const t = h.toHijri(new Date()); setYm(s && /^\d{4}-\d{2}$/.test(s) ? { y: +s.slice(0, 4), m: +s.slice(5) - 1 } : { y: t.year, m: t.month }); }); }, []);   // eslint-disable-line react-hooks/exhaustive-deps
    const set = (y: number, m: number) => { if (m < 0) { y--; m = 11; } if (m > 11) { y++; m = 0; } setYm({ y, m }); sessionStorage.setItem(MONTH_KEY, `${y}-${pad(m + 1)}`); };
    const info = useMemo(() => {
        if (!H || !ym) return null;
        const n = H.daysInMonth(ym.y, ym.m), iso = (d: number) => ymd(H.fromHijri(ym.y, ym.m, d));
        const days = Array.from({ length: n }, (_, i) => { const d = i + 1, g = H.fromHijri(ym.y, ym.m, d); return { d, iso: ymd(g), wd: g.toLocaleDateString('en-GB', { weekday: 'long' }) }; });   // Misri Hijri dates only: the weekday, never the Gregorian date
        return { ...ym, n, iso, days, key: `${ym.y}-${pad(ym.m + 1)}`, name: H.HIJRI_MONTHS[ym.m] as string, ar: HIJRI_AR[ym.m], label: `${H.HIJRI_MONTHS[ym.m]} ${ym.y}H`, today: H.toHijri(new Date()) };
    }, [H, ym]);
    return { info, set };
}
type MonthInfo = NonNullable<ReturnType<typeof useHijriMonth>['info']>;

function MonthBar({ info, set, children }: { info: MonthInfo; set: (y: number, m: number) => void; children?: React.ReactNode }) {
    return (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border bg-card p-3 shadow-sm print:hidden">
            <Button size="icon" variant="outline" aria-label="Previous month" onClick={() => set(info.y, info.m - 1)}><ChevronLeft className="size-4" /></Button>
            <div className="min-w-56 text-center"><div className="font-serif text-lg font-bold leading-tight">{info.label}</div>
                <div className="text-xs text-muted-foreground"><span dir="rtl" className="text-sm">{info.ar} {info.y}</span> · 1 – {info.n} {info.name}</div></div>
            <Button size="icon" variant="outline" aria-label="Next month" onClick={() => set(info.y, info.m + 1)}><ChevronRight className="size-4" /></Button>
            {(info.today.year !== info.y || info.today.month !== info.m) && <Button size="sm" variant="ghost" onClick={() => set(info.today.year, info.today.month)}>This month</Button>}
            <div className="ml-auto flex flex-wrap items-center gap-2">{children}</div>
        </div>
    );
}

function Header({ def, site }: { def: { title: string; ar: string; icon: string; hue: string }; site: string }) {
    return (
        <header className="relative overflow-hidden rounded-3xl px-6 py-6 text-white shadow-xl sm:px-8" style={{ background: `radial-gradient(120% 140% at 100% 0%, ${def.hue} 0%, #0b1020 62%)` }}>
            <div className="text-[11px] font-semibold uppercase tracking-[0.32em] text-[#f5d78e]">{site} · Monthly report</div>
            <h1 className="mt-1 font-serif text-3xl font-black tracking-tight sm:text-4xl"><span aria-hidden className="mr-2">{def.icon}</span>{def.title}</h1>
            <p dir="rtl" className="mt-1 text-right text-2xl text-[#fde7b0] sm:text-left" style={{ fontFamily: FONT }}>{def.ar}</p>
        </header>
    );
}

/** may this login change this site's forms? */
function useCanWrite(siteId: string) {
    const { cloud } = useCore() as any;
    const d = cloud.currentDesk?.();
    return !!d && (d.role === 'admin' || ((d.role === 'desk' || d.role === 'siteadmin') && d.site === siteId));
}

/** the automatic values of a form for the month (this site) */
function useAuto(def: FormDef | null, info: MonthInfo | null, siteId: string): Auto | undefined {
    const { cloud } = useCore() as any;
    const guard = useGuard();
    const loadCore = useLoadCore();
    const slips = useSlips();
    const [auto, setAuto] = useState<Auto | undefined>(undefined);
    useEffect(() => {
        setAuto(undefined);
        if (!def || !info) return;
        let live = true;
        (async () => {
            if (def.id === 'thaal') {
                if (!slips.data) return;
                const meals = await loadCore('meals'), rz = await guard(cloud.request('GET', `/api/roza?site=${siteId}`)) as Any, opts = { ...meals.MEAL_DEFAULTS, incChildren: siteId === 'medina', roza: rz.counts };
                const out: Auto = {};
                for (const x of info.days) { const t = meals.mealThalsFor(slips.data, x.iso, opts); if (t) out[x.d] = { b: String(t.breakfast || ''), l: String(t.lunch || ''), d: String(t.dinner || '') }; }
                if (live) setAuto(out);
            } else if (def.id === 'menu') {
                const r = await guard(cloud.request('GET', `/api/menus?site=${siteId}&from=${info.days[0].iso}&to=${info.days[info.n - 1].iso}`)) as Any;
                const out: Auto = {};
                for (const x of info.days) { const m = (r.days || []).find((y: Any) => y.day === x.iso); if (m) out[x.d] = { b: m.breakfast || '', l: m.lunch || '', d: m.dinner || '' }; }
                if (live) setAuto(out);
            } else if (KG_FORM_DUTIES[siteId]?.[def.id]) {
                const r = await guard(cloud.request('GET', `/api/kg?site=${siteId}`)) as Any;
                if (live) setAuto(kgAuto(r.log || [], info.iso, info.n, KG_FORM_DUTIES[siteId][def.id]));
            }
        })().catch(() => { });
        return () => { live = false; };
    }, [def?.id, info?.key, siteId, slips.data]);   // eslint-disable-line react-hooks/exhaustive-deps
    return auto;
}

/** the Fakkul Ehraam groups of each day of the month (Makkah check-ins in the Setup windows, as on Home) — on the Makkah site, from its slips */
function useFe(info: MonthInfo | null): Record<string, Fe> | undefined {
    const { settings } = useCore() as any;
    const guard = useGuard();
    const { siteId } = useSite();
    const slips = useSlips();
    const [fe, setFe] = useState<Record<string, Fe> | undefined>(undefined);
    useEffect(() => {
        setFe(undefined);
        if (!info || siteId !== 'makkah' || !slips.data) return;
        let live = true;
        void (guard(settings.loadSettings()) as Promise<Any>).catch(() => null).then((s: Any | null) => {
            const win = { ...settings.DEFAULTS.fe_windows, ...(s?.settings?.fe_windows || {}) }, out: Record<string, Fe> = {};
            for (const x of info.days) { const f = feGroups(slips.data as Any[], x.iso, win); if (f.m + f.e) out[x.d] = f; }
            if (live) setFe(out);
        });
        return () => { live = false; };
    }, [info?.key, siteId, slips.data]);   // eslint-disable-line react-hooks/exhaustive-deps
    return fe;
}

/** one form's data for the month, saved as you type (a second after the last change) */
function useFormData(def: FormDef | null, info: MonthInfo | null, siteId: string, can: boolean) {
    const { cloud } = useCore() as any;
    const guard = useGuard();
    const [data, setData] = useState<FormData | null>(null);
    const [state, setState] = useState<{ text: string; bad?: boolean }>({ text: '' });
    const pending = useRef<{ data: FormData; key: string } | null>(null), timer = useRef<any>(null);
    const flush = async () => {
        const p = pending.current; if (!p || !def) return; pending.current = null;
        setState({ text: 'Saving…' });
        try { const r = await cloud.request('PUT', '/api/report-forms', { site: siteId, month: p.key, form: def.id, data: p.data }) as Any; setState({ text: `Saved ✓ ${new Date(r.at || Date.now()).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}` }); }
        catch (e: any) { pending.current = pending.current || p; setState({ text: 'Not saved — ' + (e?.message || e), bad: true }); }
    };
    useEffect(() => {
        setData(null); setState({ text: '' });
        if (!def || !info) return;
        let live = true;
        (guard(cloud.request('GET', `/api/report-forms?site=${siteId}&month=${info.key}`)) as Promise<Any>).then((r: Any) => {
            if (!live) return;
            const s = r.sites?.[siteId] || {}, u = s.updated?.[def.id];
            setData(s.forms?.[def.id] || {});
            if (u) setState({ text: `Last saved by ${u.by} · ${new Date(u.at).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}` });
        }).catch((e: any) => live && setState({ text: 'Could not load — ' + (e?.message || e), bad: true }));
        return () => { live = false; void flush(); };
    }, [def?.id, info?.key, siteId]);   // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => () => { clearTimeout(timer.current); void flush(); }, []);   // eslint-disable-line react-hooks/exhaustive-deps
    const update = (fn: (d: FormData) => FormData) => {
        if (!can || !info) return;
        setData(cur => {
            const next = fn(structuredClone(cur || {}));
            pending.current = { data: next, key: info.key };
            clearTimeout(timer.current); timer.current = setTimeout(() => void flush(), 900);
            setState({ text: 'Changed…' });
            return next;
        });
    };
    return { data, update, state };
}

function Field({ kind, value, auto, disabled, onChange, label }: { kind: 'text' | 'num' | 'long'; value: string; auto?: string; disabled: boolean; onChange: (v: string) => void; label: string }) {
    const cls = cn('min-w-0', auto && !value && 'placeholder:italic placeholder:text-amber-700/80');
    if (kind === 'long') return <Textarea aria-label={label} rows={2} className={cn(cls, 'min-h-9 resize-y py-1 text-sm')} value={value} placeholder={auto || ''} disabled={disabled} onChange={e => onChange(e.target.value)} />;
    return <Input aria-label={label} type={kind === 'num' ? 'number' : 'text'} inputMode={kind === 'num' ? 'numeric' : undefined} className={cn(cls, 'h-9', kind === 'num' && 'w-24 text-right')} value={value} placeholder={auto || ''} disabled={disabled} onChange={e => onChange(e.target.value)} />;
}

/** View / Excel / PDF buttons. View shows the PDF's pages as they will print, with the downloads at hand */
type Made = { file: string; pdf: Sheet[]; xlsx?: Sheet[] };
function Downloads({ disabled, title, sheets }: { disabled: boolean; title: string; sheets: () => Made }) {
    const loadCore = useLoadCore();
    const [busy, setBusy] = useState(''), [err, setErr] = useState(''), [view, setView] = useState<string | null>(null);
    const go = async (kind: 'xlsx' | 'pdf') => {
        setBusy(kind); setErr('');
        try { const lib = await loadCore('lib'), m = sheets(); if (kind === 'xlsx') await downloadXlsx(m.xlsx || m.pdf, m.file, lib.loadScript); else await downloadPdf(m.pdf, m.file, lib.loadScript); }
        catch (e: any) { setErr(e?.message || String(e)); } finally { setBusy(''); }
    };
    const buttons = <>
        <Button size="sm" variant="outline" disabled={disabled || !!busy} onClick={() => void go('xlsx')}><FileSpreadsheet className="size-4" />{busy === 'xlsx' ? 'Making…' : 'Excel'}</Button>
        <Button size="sm" variant="outline" disabled={disabled || !!busy} onClick={() => void go('pdf')}><FileText className="size-4" />{busy === 'pdf' ? 'Making…' : 'PDF'}</Button>
    </>;
    return <>
        {err && <span className="text-sm text-destructive">{err}</span>}
        <Button size="sm" variant="outline" disabled={disabled} onClick={() => { try { setView(previewHtml(sheets().pdf)); } catch (e: any) { setErr(e?.message || String(e)); } }}><Eye className="size-4" />View</Button>
        {buttons}
        <Dialog open={view !== null} onOpenChange={o => { if (!o) setView(null); }}>
            <DialogContent className="flex h-[94vh] max-w-[calc(100%-1rem)] flex-col gap-3 p-3 sm:max-w-[calc(210mm+3rem)]">
                <DialogHeader className="flex-row flex-wrap items-center gap-2 space-y-0 pr-8"><DialogTitle className="mr-auto font-serif">{title}</DialogTitle><DialogDescription className="sr-only">How the PDF will look</DialogDescription>{buttons}</DialogHeader>
                {view !== null && <iframe title={`${title} — preview`} srcDoc={view} className="min-h-0 w-full flex-1 rounded-lg border bg-stone-200" />}
            </DialogContent>
        </Dialog>
    </>;
}

function FormPage({ view }: { view: string }) {
    const { site, siteId } = useSite();
    const { cloud } = useCore() as any;
    const guard = useGuard();
    const { info, set } = useHijriMonth();
    const def = formOfView(siteId, view);
    const can = useCanWrite(siteId);
    const auto = useAuto(def, info, siteId);
    const fe = useFe(def?.dayGroups ? info : null);
    const { data, update, state } = useFormData(def, info, siteId, can);

    // the day's Fakkul Ehraam groups are kept with the form too (data.fe), for the summary and the downloads on any site
    useEffect(() => {
        if (!def?.dayGroups || !fe || !data || !can || !info) return;
        if (JSON.stringify(fe) !== JSON.stringify(data.fe || {})) void cloud.request('PUT', '/api/report-forms', { site: siteId, month: info.key, form: def.id, data: { ...data, fe } }).catch(() => { });
    }, [fe, data === null]);   // eslint-disable-line react-hooks/exhaustive-deps

    // the thaal counts of Mawaid are kept with the form, so the summary of both sites can show them from the other site too
    useEffect(() => {
        if (def?.id !== 'thaal' || !auto || !data || !can || !info) return;
        const snap = Object.fromEntries(Object.entries(auto).map(([k, v]) => [k, v as Row]));
        if (JSON.stringify(snap) !== JSON.stringify(data.auto || {})) void cloud.request('PUT', '/api/report-forms', { site: siteId, month: info.key, form: 'thaal', data: { ...data, auto: snap } }).catch(() => { });
    }, [auto, data === null]);   // eslint-disable-line react-hooks/exhaustive-deps

    const [pics, setPics] = useState<string[] | null>(null);
    const photos = useFormPhotos(def?.shape === 'list' ? data?.items || [] : []);   // for View / PDF
    const store = useReportPhotos(siteId, info?.key, def?.id);
    // a photo for a row: kept on the server, its id written into the row's _pics
    const addPhoto = async (f: File, put: (ids: string) => void, cur: number[]) => {
        const photo = await shrinkPhoto(f);
        const r = await cloud.request('POST', '/api/report-photos', { site: siteId, month: info!.key, form: def!.id, photo }) as Any;
        store.add(r.id, photo); put([...cur, r.id].join(','));
    };
    const delPhoto = (id: number, put: (ids: string) => void, cur: number[]) => { put(cur.filter(x => x !== id).join(',')); void cloud.request('DELETE', `/api/report-photos/${id}`).catch(() => { }); };
    if (!def) return <div className="p-6 text-muted-foreground">This form is not used on {site.label}.</div>;
    const D: FormData = { ...(data || {}), ...(fe ? { fe } : {}) };
    const sums = info && data ? summarize(def, D, auto, info.n) : null;
    const setGc = (d: number, v: string) => update(x => { const g = x.gc || (x.gc = {}); if (v) g[d] = v; else delete g[d]; return x; });

    const setCell = (d: number, key: string, v: string) => update(x => { const days = x.days || (x.days = {}); const r = ((days[d] as Row) || {}) as Row; r[key] = v; if (!v) delete r[key]; if (Object.keys(r).length) days[d] = r; else delete days[d]; return x; });
    const setRows = (d: number, fn: (rows: Row[]) => Row[]) => update(x => { const days = x.days || (x.days = {}); const cur = dayRows(x, auto, d).rows.map(r => ({ ...r })); days[d] = fn(cur); return x; });
    const backToAuto = (d: number) => update(x => { if (x.days) delete x.days[d]; return x; });
    const setItem = (i: number, key: string, v: string) => update(x => { const it = x.items || (x.items = []); while (it.length <= i) it.push({}); it[i] = { ...it[i], [key]: v }; return x; });
    // a row sent from the public form (sid) that is removed is remembered as gone, so the server does not put it back (worker report-forms PUT)
    const delItem = (i: number) => update(x => { const [r] = (x.items || []).splice(i, 1); if (r?.sid) (x as Any).gone = [...((x as Any).gone || []), r.sid]; return x; });
    const showPics = (sid: number) => { setPics([]); void (guard(cloud.request('GET', `/api/forms/${sid}/photos`)) as Promise<Any>).then(r => setPics(r.photos || []), e => { setPics(null); alert(e?.message || e); }); };

    const numFoot = (key: string) => info ? info.days.reduce((s, x) => s + (Number(cell(D, auto, x.d, key).v) || 0), 0) : 0;
    const ro = !can || !data;

    return (
        <div className="mx-auto grid max-w-[1500px] gap-4 px-3 pb-12 pt-4 sm:px-5" style={{ fontFamily: FONT }}>
            <Header def={def} site={site.label} />
            {info && <MonthBar info={info} set={set}>
                <span className={cn('text-sm', state.bad ? 'text-destructive' : 'text-muted-foreground')}>{state.text}</span>
                <Downloads disabled={!data} title={`${def.title} · ${site.label} · ${info.label}`} sheets={() => ({ file: `${def.title} ${site.label} ${info.label}`, pdf: [formSheet(def, siteId, site.label, info, D, auto, photos, store.map)] })} />
            </MonthBar>}
            {!can && <p className="text-sm text-muted-foreground">View only — this login cannot change {site.label}'s forms.</p>}
            {sums && <div className="flex flex-wrap gap-2">{def.metrics.map(m => <div key={m.key} className="rounded-xl border bg-card px-4 py-2 shadow-sm"><div className="text-xl font-bold" style={{ color: def.hue }}>{(sums[m.key] ?? 0).toLocaleString('en-US')}</div><div className="text-xs text-muted-foreground">{m.label}</div></div>)}</div>}
            {!info || !data ? <SkLines /> : (
                <div className="overflow-x-auto rounded-2xl border bg-card shadow-sm">
                    {def.shape === 'day' && <table className="w-full text-sm">
                        <thead className="sticky top-0 z-10 text-white" style={{ background: def.hue }}><tr><th className="w-28 px-3 py-2 text-left">Date</th>{def.cols.map(c => <th key={c.key} className="px-2 py-2 text-left">{c.label}</th>)}<th className="px-2 py-2 text-left">Photo</th></tr></thead>
                        <tbody>{info.days.map(x => <tr key={x.d} className={cn('border-t', x.d % 2 === 0 && 'bg-muted/30', info.today.year === info.y && info.today.month === info.m && info.today.day === x.d && 'bg-amber-50')}>
                            <th className="px-3 py-1 text-left align-top"><span className="text-base font-bold">{x.d}</span><div className="text-xs font-normal text-muted-foreground">{x.wd}</div></th>
                            {def.cols.map(c => { const own = String(((D.days?.[x.d] as Row) || {})[c.key] ?? ''), a = cell({}, auto, x.d, c.key).v; return <td key={c.key} className="px-1.5 py-1 align-top">
                                <Field kind={c.kind} label={`${c.label} ${x.d}`} value={own} auto={a} disabled={ro} onChange={v => setCell(x.d, c.key, v)} /></td>; })}
                            <td className="px-1.5 py-1 align-top">{(() => { const cur = picIds(D.days?.[x.d] as Row), put = (v: string) => setCell(x.d, '_pics', v);
                                return <PhotoCell ids={cur} store={store.map} can={!ro} onAdd={f => addPhoto(f, put, cur)} onRemove={id => delPhoto(id, put, cur)} />; })()}</td>
                        </tr>)}</tbody>
                        {def.cols.some(c => c.kind === 'num') && <tfoot className="border-t-2 font-bold"><tr><td className="px-3 py-2">Total</td>{def.cols.map(c => <td key={c.key} className="px-2 py-2 text-right">{c.kind === 'num' ? numFoot(c.key).toLocaleString('en-US') : ''}</td>)}<td /></tr></tfoot>}
                    </table>}
                    {def.shape === 'daylist' && <table className="w-full text-sm">
                        <thead className="sticky top-0 z-10 text-white" style={{ background: def.hue }}><tr><th className="w-28 px-3 py-2 text-left">Date</th>{def.cols.map(c => <th key={c.key} className="px-2 py-2 text-left">{c.label}</th>)}<th className="px-2 py-2 text-left">Photo</th><th className="w-20" /></tr></thead>
                        <tbody>{info.days.map(x => { const { rows, auto: isAuto } = dayRows(D, auto, x.d); const shown = [...rows, {} as Row]; return shown.map((r, i) => <tr key={x.d + '-' + i} className={cn(i === 0 && 'border-t', x.d % 2 === 0 && 'bg-muted/30')}>
                            {i === 0 && <th rowSpan={shown.length} className="px-3 py-1 text-left align-top"><span className="text-base font-bold">{x.d}</span><div className="text-xs font-normal text-muted-foreground">{x.wd}</div>
                                {isAuto && <div className="mt-1 text-[11px] font-semibold text-amber-700">from KG</div>}
                                {!isAuto && auto?.[x.d] && can && <button type="button" className="mt-1 flex items-center gap-1 text-[11px] text-amber-700 hover:underline" onClick={() => backToAuto(x.d)}><RotateCcw className="size-3" />back to KG</button>}</th>}
                            {def.cols.map(c => {
                                if (def.dayGroups && c.key === 'groups') {   // one group count for the day: the Fakkul Ehraam total
                                    if (i > 0) return null;
                                    const g = dayGroup(D, x.d);
                                    return <td key={c.key} rowSpan={shown.length} className="border-l px-2 py-1 text-center align-middle">
                                        <Field kind="num" label={`Group count ${x.d}`} value={D.gc?.[x.d] || ''} auto={g.fe && g.fe.m + g.fe.e ? String(g.fe.m + g.fe.e) : ''} disabled={ro} onChange={v => setGc(x.d, v)} /></td>;
                                }
                                return <td key={c.key} className="px-1.5 py-1"><Field kind={c.kind} label={`${c.label} ${x.d}`} value={isAuto ? '' : (r[c.key] || '')} auto={isAuto ? r[c.key] : undefined} disabled={ro}
                                    onChange={v => setRows(x.d, cur => { while (cur.length <= i) cur.push({}); cur[i] = { ...cur[i], [c.key]: v }; return cur; })} /></td>;
                            })}
                            <td className="px-1.5 py-1">{(() => { const cur = isAuto ? [] : picIds(r), put = (v: string) => setRows(x.d, rs => { while (rs.length <= i) rs.push({}); rs[i] = { ...rs[i], _pics: v }; if (!v) delete rs[i]._pics; return rs; });
                                return <PhotoCell ids={cur} store={store.map} can={!ro} onAdd={f => addPhoto(f, put, cur)} onRemove={id => delPhoto(id, put, cur)} />; })()}</td>
                            <td className="px-1 text-right">{i < rows.length && can && <Button size="icon" variant="ghost" aria-label="Remove row" onClick={() => setRows(x.d, cur => cur.filter((_, j) => j !== i))}><Trash2 className="size-4" /></Button>}</td>
                        </tr>); })}</tbody>
                    </table>}
                    {def.shape === 'list' && <table className="w-full text-sm">
                        <thead className="sticky top-0 z-10 text-white" style={{ background: def.hue }}><tr><th className="w-10 px-3 py-2 text-left">#</th>{def.cols.map(c => <th key={c.key} className="px-2 py-2 text-left">{c.label}</th>)}<th className="px-2 py-2 text-left">Photo</th><th className="w-12" /></tr></thead>
                        <tbody>{Array.from({ length: Math.max((D.items || []).length + 1, def.blankRows || 1) }, (_, i) => { const r = (D.items || [])[i] || {}; return <tr key={i} className={cn('border-t', i % 2 === 1 && 'bg-muted/30')}>
                            <th className="px-3 py-1 text-left align-top">{i + 1}{r.sid && <div className="mt-1 whitespace-nowrap text-[10px] font-normal text-muted-foreground" title="Sent from the public form">📝 form</div>}
                                {r.sid && Number(r.photos) > 0 && <button type="button" className="mt-0.5 whitespace-nowrap text-xs font-semibold text-amber-700 hover:underline" onClick={() => showPics(Number(r.sid))}>📷 {r.photos}</button>}</th>
                            {def.cols.map(c => <td key={c.key} className="px-1.5 py-1 align-top"><Field kind={c.kind} label={`${c.label} ${i + 1}`} value={r[c.key] || ''} disabled={ro} onChange={v => setItem(i, c.key, v)} /></td>)}
                            <td className="px-1.5 py-1 align-top">{(() => { const cur = picIds(r), put = (v: string) => setItem(i, '_pics', v);
                                return <PhotoCell ids={cur} store={store.map} can={!ro} onAdd={f => addPhoto(f, put, cur)} onRemove={id => delPhoto(id, put, cur)} />; })()}</td>
                            <td className="px-1 align-top">{i < (D.items || []).length && can && <Button size="icon" variant="ghost" aria-label="Remove row" onClick={() => delItem(i)}><Trash2 className="size-4" /></Button>}</td>
                        </tr>; })}</tbody>
                    </table>}
                    <Dialog open={pics !== null} onOpenChange={o => { if (!o) setPics(null); }}>
                        <DialogContent className="max-h-[92vh] max-w-3xl overflow-auto"><DialogHeader><DialogTitle>Photos</DialogTitle><DialogDescription className="sr-only">Photos sent with the challenge</DialogDescription></DialogHeader>
                            {pics && !pics.length ? <SkLines /> : <div className="grid gap-3 sm:grid-cols-2">{(pics || []).map((p, k) => <a key={k} href={p} target="_blank" rel="noreferrer"><img src={p} alt={`Photo ${k + 1}`} className="w-full rounded-lg border" /></a>)}</div>}
                        </DialogContent>
                    </Dialog>
                    {def.shape === 'list' && can && <div className="border-t p-2"><Button size="sm" variant="ghost" onClick={() => update(x => { (x.items || (x.items = [])).push({}); return x; })}><Plus className="size-4" />Add a row</Button></div>}
                </div>)}
        </div>
    );
}

/** an Excel cell as text (dates as YYYY-MM-DD; merged cells: only the top-left one) */
function cellText(c: any): string {
    if (c.master && c.master.address !== c.address) return '';
    let v = c.value;
    if (v == null) return '';
    if (v instanceof Date) return `${v.getUTCFullYear()}-${pad(v.getUTCMonth() + 1)}-${pad(v.getUTCDate())}`;
    if (typeof v === 'object') {
        if (Array.isArray(v.richText)) return v.richText.map((x: Any) => x.text).join('').trim();
        if (/^\s*=?\s*(SUM|SUBTOTAL|COUNTA?)\(/i.test(String(v.formula || v.sharedFormula || ''))) return '';   // the totals of the workbook, not data
        if ('result' in v || 'formula' in v) v = v.result instanceof Date ? v.result : v.result ?? '';
        else if ('text' in v) v = v.text;
        if (v instanceof Date) return `${v.getUTCFullYear()}-${pad(v.getUTCMonth() + 1)}-${pad(v.getUTCDate())}`;
    }
    return String(v ?? '').trim();
}
async function readGrids(file: File, loadScript: (u: string) => Promise<void>): Promise<Grid[]> {
    await loadScript('https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js');
    const EX = (window as any).ExcelJS, wb = new EX.Workbook();
    await wb.xlsx.load(await file.arrayBuffer());
    return wb.worksheets.map((ws: any) => {
        const rows: string[][] = [];
        for (let r = 1; r <= ws.rowCount; r++) { const row = ws.getRow(r), out: string[] = []; for (let c = 1; c <= ws.columnCount; c++) out.push(cellText(row.getCell(c))); rows.push(out); }
        return { name: ws.name, rows };
    });
}

/** a PDF (a printed workbook) → per page its bits of text and its thin rectangles / lines (the cell borders), top-left origin, for pdfgrid.ts */
async function readPdfGrids(file: File, loadScript: (u: string) => Promise<void>): Promise<Grid[]> {
    const V = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/';
    await loadScript(V + 'pdf.min.js');
    const L = (window as any).pdfjsLib; L.GlobalWorkerOptions.workerSrc = V + 'pdf.worker.min.js';
    const doc = await L.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise, pages: PdfPage[] = [];
    const mul = (a: number[], b: number[]) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
    for (let n = 1; n <= doc.numPages; n++) {
        const page = await doc.getPage(n), vp = page.getViewport({ scale: 1 }), O = L.OPS;
        const pt = (m: number[], x: number, y: number) => { const X = m[0] * x + m[2] * y + m[4], Y = m[1] * x + m[3] * y + m[5]; return vp.convertToViewportPoint(X, Y) as number[]; };
        const text: PdfText[] = (await page.getTextContent()).items.filter((t: Any) => t.str && t.str.trim()).map((t: Any) => {
            const [x0, yb] = vp.convertToViewportPoint(t.transform[4], t.transform[5]), [x1, yt] = vp.convertToViewportPoint(t.transform[4] + t.width, t.transform[5] + (t.height || Math.abs(t.transform[3])));
            return { str: t.str, x0: Math.min(x0, x1), x1: Math.max(x0, x1), y0: Math.min(yb, yt), y1: Math.max(yb, yt) };
        });
        const ops = await page.getOperatorList(), boxes: PdfBox[] = [], stack: number[][] = [];
        let ctm = [1, 0, 0, 1, 0, 0];
        const box = (a: number[], b: number[]) => boxes.push({ x0: Math.min(a[0], b[0]), y0: Math.min(a[1], b[1]), x1: Math.max(a[0], b[0]), y1: Math.max(a[1], b[1]) });
        for (let i = 0; i < ops.fnArray.length; i++) {
            const fn = ops.fnArray[i], args = ops.argsArray[i];
            if (fn === O.save) stack.push(ctm); else if (fn === O.restore) ctm = stack.pop() || [1, 0, 0, 1, 0, 0]; else if (fn === O.transform) ctm = mul(ctm, args);
            else if (fn === O.constructPath) {
                const [sub, co] = args; let k = 0, last: number[] | null = null;
                for (const op of sub) {
                    if (op === O.rectangle) { const [x, y, w, h] = co.slice(k, k + 4); k += 4; box(pt(ctm, x, y), pt(ctm, x + w, y + h)); }
                    else if (op === O.moveTo) { last = pt(ctm, co[k], co[k + 1]); k += 2; }
                    else if (op === O.lineTo) { const p2 = pt(ctm, co[k], co[k + 1]); k += 2; if (last) { const a = [Math.min(last[0], p2[0]) - 0.3, Math.min(last[1], p2[1]) - 0.3], b = [Math.max(last[0], p2[0]) + 0.3, Math.max(last[1], p2[1]) + 0.3]; box(a, b); } last = p2; }
                    else if (op === O.curveTo) k += 6; else if (op === O.curveTo2 || op === O.curveTo3) k += 4;
                }
            }
        }
        pages.push({ text, boxes });
    }
    return pdfGrids(pages, file.name.replace(/\.pdf$/i, ''));
}

type Plan = { y: number; m: number; grids: Grid[]; file: string; picks: { site: string | null; form: FormId | null }[] };
type PP = Parsed & { gi: number; split: boolean };

/** Import Excel (Monthly summary): read the workbook, show what goes where, then save it into the month's forms */
function ImportExcel({ siteId, info, onDone }: { siteId: string; info: MonthInfo; onDone: (y: number, m: number) => void }) {
    const { cloud } = useCore() as any;
    const loadCore = useLoadCore();
    const desk = cloud.currentDesk?.();
    const canSite = (s: string | null) => !!s && !!desk && (desk.role === 'admin' || ((desk.role === 'desk' || desk.role === 'siteadmin') && desk.site === s));
    const input = useRef<HTMLInputElement>(null);
    const [H, setH] = useState<any>(null);
    const [plan, setPlan] = useState<Plan | null>(null);
    const [busy, setBusy] = useState(''), [err, setErr] = useState(''), [done, setDone] = useState('');
    const monthDays = (y: number, m: number) => { const n = H.daysInMonth(y, m), isos = Array.from({ length: n }, (_, i) => ymd(H.fromHijri(y, m, i + 1))); return { n, isoToDay: (s: string) => { const i = isos.indexOf(s); return i < 0 ? null : i + 1; } }; };
    const hijriOf = (iso: string) => { const h = H.toHijri(new Date(`${iso}T12:00`)); return `${h.day} ${h.monthName} ${h.year}H`; };
    const parsed: PP[] = useMemo(() => {
        if (!plan || !H) return [];
        const { n, isoToDay } = monthDays(plan.y, plan.m);
        const fallback = siteOfFile(plan.file) || siteId;
        // Madina's Arkaan sheet may hold Balagh and Madino rows together, tagged (BALAAG) / (MADINU): they become two forms
        return plan.grids.flatMap((g, i) => { const ps = splitTagged(parseSheet(g, { fallbackSite: fallback, isoToDay, nDays: n, site: plan.picks[i]?.site, form: plan.picks[i]?.form, hijriOf })); return ps.map(p => ({ ...p, gi: i, split: ps.length > 1 })); });
    }, [plan, H]);   // eslint-disable-line react-hooks/exhaustive-deps

    const open = async (f: File) => {
        setErr(''); setDone(''); setBusy('Reading…');
        try {
            const [lib, h] = await Promise.all([loadCore('lib'), loadCore('hijri')]); setH(h);
            const grids = /\.pdf$/i.test(f.name) || f.type === 'application/pdf' ? await readPdfGrids(f, lib.loadScript) : await readGrids(f, lib.loadScript);
            // the month written on the sheets (most of them), else the month on screen
            const votes = new Map<string, number>();
            for (const g of grids) { const mo = monthOf(g.rows.slice(0, 3).flat().join(' ')); if (mo) { const k = `${mo.y ?? info.y}-${mo.m}`; votes.set(k, (votes.get(k) || 0) + 1); } }
            const best = [...votes].sort((a, b) => b[1] - a[1])[0]?.[0];
            const [y, m] = best ? best.split('-').map(Number) : [info.y, info.m];
            const pre = grids.map(g => parseSheet(g, { fallbackSite: siteOfFile(f.name) || siteId, isoToDay: () => null, nDays: 30 }));
            setPlan({ y, m, grids, file: f.name, picks: pre.map(p => ({ site: p.site, form: p.form })) });
        } catch (e: any) { setErr('Could not read the file — ' + (e?.message || e)); }
        finally { setBusy(''); if (input.current) input.current.value = ''; }
    };
    const pick = (i: number, k: 'site' | 'form', v: string) => setPlan(p => p && ({ ...p, picks: p.picks.map((x, j) => (j === i ? { ...x, [k]: v || null } : x)) }));
    const usable = (p: Parsed) => !!p.site && !!p.form && canSite(p.site) && !!formsFor(p.site).find(f => f.id === p.form) && p.count > 0;
    const go = async () => {
        if (!plan) return;
        setBusy('Saving…'); setErr('');
        const key = `${plan.y}-${pad(plan.m + 1)}`, groups = new Map<string, Parsed[]>();
        for (const p of parsed.filter(usable)) { const k = `${p.site}|${p.form}`; groups.set(k, [...(groups.get(k) || []), p]); }
        try {
            const cur = await cloud.request('GET', `/api/report-forms?site=all&month=${key}`) as Any;
            let n = 0;
            for (const [k, ps] of groups) {
                const [site, form] = k.split('|'), def = formsFor(site).find(f => f.id === form)!;
                let data: FormData = cur.sites?.[site]?.forms?.[form] || {};
                for (const p of ps) data = mergeInto(data, p.data, def);
                await cloud.request('PUT', '/api/report-forms', { site, month: key, form, data });
                n++;
            }
            setDone(`Imported ${n} form${n === 1 ? '' : 's'} into ${H.HIJRI_MONTHS[plan.m]} ${plan.y}H.`);
            setPlan(null); onDone(plan.y, plan.m);
        } catch (e: any) { setErr('Not saved — ' + (e?.message || e)); }
        finally { setBusy(''); }
    };
    if (!canSite('makkah') && !canSite('medina')) return null;
    const formName = (site: string | null, id: FormId | null) => (site && id ? formsFor(site).find(f => f.id === id)?.title : null) || '—';
    return <>
        <input ref={input} type="file" accept=".xlsx,.pdf,application/pdf,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) void open(f); }} />
        {done && <span className="text-sm text-emerald-700">{done}</span>}
        {err && !plan && <span className="text-sm text-destructive">{err}</span>}
        <Button size="sm" variant="outline" disabled={!!busy} onClick={() => input.current?.click()}><Upload className="size-4" />{busy && !plan ? busy : 'Import Excel / PDF'}</Button>
        <Dialog open={!!plan} onOpenChange={o => { if (!o && !busy) setPlan(null); }}>
            <DialogContent className="max-h-[92vh] max-w-[calc(100%-1rem)] overflow-auto sm:max-w-4xl" style={{ fontFamily: FONT }}>
                <DialogHeader>
                    <DialogTitle>Import “{plan?.file}”</DialogTitle>
                    <DialogDescription>Each sheet (in a PDF: each printed sheet, over however many pages) is matched to a site and a form; Gregorian dates in it become Misri dates. What the file has is put over what is saved: cells it fills are replaced, Arkaan / Madino / Istiqbaal / Wada days it has are replaced, and the lists (Elaqaat, Non-regular, Challenges) are replaced when the sheet has rows. Change any match below.</DialogDescription>
                </DialogHeader>
                {plan && H && <div className="grid gap-3">
                    <label className="flex flex-wrap items-center gap-2 text-sm">Into the month
                        <select className="h-9 rounded-md border bg-background px-2" value={plan.m} onChange={e => setPlan({ ...plan, m: +e.target.value })}>{H.HIJRI_MONTHS.map((x: string, i: number) => <option key={i} value={i}>{x} · {HIJRI_AR[i]}</option>)}</select>
                        <Input type="number" className="h-9 w-24" value={plan.y} onChange={e => setPlan({ ...plan, y: +e.target.value || plan.y })} />H
                        <span className="text-muted-foreground">1 – {H.daysInMonth(plan.y, plan.m)} {H.HIJRI_MONTHS[plan.m]}</span>
                    </label>
                    <div className="overflow-x-auto rounded-xl border"><table className="w-full text-sm">
                        <thead className="bg-muted/60"><tr><th className="px-2 py-1.5 text-left">Sheet</th><th className="px-2 py-1.5 text-left">Site</th><th className="px-2 py-1.5 text-left">Form</th><th className="px-2 py-1.5 text-right">Found</th><th className="px-2 py-1.5 text-left">Notes</th></tr></thead>
                        <tbody>{parsed.map((p, i) => { const ok = usable(p); const def = p.site && p.form ? formsFor(p.site).find(f => f.id === p.form) : null; return <tr key={i} className={cn('border-t align-top', !ok && 'text-muted-foreground')}>
                            <td className="px-2 py-1.5 font-medium">{ok ? '✓ ' : ''}{p.sheet}</td>
                            <td className="px-2 py-1"><select className="h-8 rounded-md border bg-background px-1" value={p.site || ''} onChange={e => pick(p.gi, 'site', e.target.value)}><option value="">—</option>{SITE_LIST.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}</select></td>
                            <td className="px-2 py-1"><select className="h-8 max-w-56 rounded-md border bg-background px-1" value={p.form || ''} disabled={p.split} title={p.split ? 'Split by the (BALAAG) / (MADINU) tags on the names' : undefined} onChange={e => pick(p.gi, 'form', e.target.value)}><option value="">Skip</option>{formsFor(p.site || siteId).map(f => <option key={f.id} value={f.id}>{f.title}</option>)}</select></td>
                            <td className="px-2 py-1.5 text-right tabular-nums">{p.form ? `${p.count} ${def?.shape === 'list' ? 'rows' : 'days'}` : ''}</td>
                            <td className="px-2 py-1.5 text-xs">{[...p.note, p.site && !canSite(p.site) ? `This login cannot change ${p.site === 'makkah' ? 'Makkah' : 'Madina'}.` : '', p.site && p.form && !def ? `${formName(p.site === 'makkah' ? 'medina' : 'makkah', p.form)} is not used there.` : '', p.form && def && !p.count ? 'Nothing filled in.' : ''].filter(Boolean).join(' ')}</td>
                        </tr>; })}</tbody>
                    </table></div>
                    {err && <p className="text-sm text-destructive">{err}</p>}
                </div>}
                <DialogFooter>
                    <Button variant="ghost" disabled={!!busy} onClick={() => setPlan(null)}>Cancel</Button>
                    <Button disabled={!!busy || !parsed.some(usable)} onClick={() => void go()}><Upload className="size-4" />{busy || `Import ${parsed.filter(usable).length} sheet${parsed.filter(usable).length === 1 ? '' : 's'}`}</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    </>;
}
const siteOfFile = (name: string) => (/makk?ah|mecca/i.test(name) ? 'makkah' : /madina|medina/i.test(name) ? 'medina' : null);

function SummaryPage() {
    const { site, siteId } = useSite();
    const { cloud } = useCore() as any;
    const guard = useGuard();
    const { href } = useNav();
    const { info, set } = useHijriMonth();
    const [res, setRes] = useState<{ key: string; sites: Any; auto: Record<string, Record<string, Auto>> } | null>(null);
    const [err, setErr] = useState('');
    const [reload, setReload] = useState(0);
    const [which, setWhich] = useState<string>('all');   // the report to view / download: both sites or one
    const auto = useAuto(formOfView(siteId, 'mr-thaal'), info, siteId);   // this site's live thaals (the other site's come saved with its form)
    const fe = useFe(info);   // on Makkah: the Fakkul Ehraam groups worked out now (else as saved with the Arkaan form)
    const formData = (st: string, id: string): FormData => { const d = res?.sites?.[st]?.forms?.[id] || {}; return st === 'makkah' && id === 'arkaan' && fe ? { ...d, fe } : d; };
    const photos = useFormPhotos(SITE_LIST.flatMap(st => ['challenges', 'nonregular', 'elaqaat'].flatMap(id => (res?.sites?.[st.id]?.forms?.[id]?.items as Row[]) || [])));
    const store = useReportPhotos('all', info?.key);   // the photos uploaded on the rows, both sites
    useEffect(() => {
        if (!info) return;
        let live = true; setRes(null); setErr('');
        (async () => {
            const r = await guard(cloud.request('GET', `/api/report-forms?site=all&month=${info.key}`)) as Any;
            const A: Record<string, Record<string, Auto>> = { makkah: {}, medina: {} };
            const from = info.days[0].iso, to = info.days[info.n - 1].iso;
            const [kgMk, kgMd, ...menus] = await Promise.all([...['makkah', 'medina'].map(s => guard(cloud.request('GET', `/api/kg?site=${s}`)).catch(() => ({ log: [] }))), ...SITE_LIST.map(s => guard(cloud.request('GET', `/api/menus?site=${s.id}&from=${from}&to=${to}`)).catch(() => ({ days: [] })))]) as Any[];
            for (const [s, kg] of [['makkah', kgMk], ['medina', kgMd]] as [string, Any][]) for (const [id, duties] of Object.entries(KG_FORM_DUTIES[s])) A[s][id] = kgAuto(kg.log || [], info.iso, info.n, duties);
            SITE_LIST.forEach((s, i) => { const m: Auto = {}; for (const x of info.days) { const y = (menus[i].days || []).find((z: Any) => z.day === x.iso); if (y) m[x.d] = { b: y.breakfast || '', l: y.lunch || '', d: y.dinner || '' }; } A[s.id].menu = m; });
            for (const s of SITE_LIST) A[s.id].thaal = r.sites?.[s.id]?.forms?.thaal?.auto || {};
            if (live) setRes({ key: info.key, sites: r.sites || {}, auto: A });
        })().catch(e => live && setErr(e?.message || String(e)));
        return () => { live = false; };
    }, [info?.key, reload]);   // eslint-disable-line react-hooks/exhaustive-deps

    const rows = useMemo(() => {
        if (!res || !info) return [];
        const ids = [...new Map([...formsFor('makkah'), ...formsFor('medina')].map(f => [f.id, f])).keys()];
        return ids.map(id => {
            const per = SITE_LIST.map(s => { const def = formsFor(s.id).find(f => f.id === id); if (!def) return null; const a = s.id === siteId && id === 'thaal' && auto ? auto : res.auto[s.id]?.[id]; const all = summarize(def, formData(s.id, id), a, info.n); return { def, v: Object.fromEntries(def.metrics.map(m => [m.key, all[m.key] ?? 0])) as Record<string, number> }; });
            const def = (per.find(p => p && p.def.id === id && siteId && p) || per.find(Boolean))!.def;
            const own = formsFor(siteId).find(f => f.id === id) || def;
            return { id, def: own, per, metrics: [...new Map(per.flatMap(p => (p ? p.def.metrics : [])).map(m => [m.key, m])).values()] };   // Shitabi is Madina only
        });
    }, [res, auto, fe, info, siteId]);   // eslint-disable-line react-hooks/exhaustive-deps

    return (
        <div className="mx-auto grid max-w-[1500px] gap-4 px-3 pb-12 pt-4 sm:px-5" style={{ fontFamily: FONT }}>
            <Header def={{ title: 'Monthly summary', ar: 'الخلاصة الشهرية', icon: '📊', hue: '#7c5a1c' }} site={site.label} />
            {info && <MonthBar info={info} set={set}><ImportExcel siteId={siteId} info={info} onDone={(y, m) => { if (y === info.y && m === info.m) setReload(x => x + 1); else set(y, m); }} /><div className="flex items-center rounded-lg border p-0.5 text-sm" role="group" aria-label="Which report">
                {([['all', 'Both sites'], ...SITE_LIST.map(s => [s.id, s.label])] as [string, string][]).map(([k, lbl]) => <button key={k} type="button" aria-pressed={which === k} onClick={() => setWhich(k)}
                    className={cn('rounded-md px-2.5 py-1', which === k ? 'bg-[#0b1020] text-[#f5d78e]' : 'hover:bg-muted')}>{lbl}</button>)}</div>
            <Downloads disabled={!res} title={`Monthly report · ${which === 'all' ? 'Makkah & Madina' : SITE_LIST.find(s => s.id === which)?.label} · ${info.label}`} sheets={() => {
                // the report: front page(s), then every form of the site(s) — each site after its own front page
                const sites = SITE_LIST.filter(s => which === 'all' || s.id === which);
                const all = [...(sites.length > 1 ? [coverSheet(info, sites.map(s => s.id), sites.map(s => `${s.label} — ${formsFor(s.id).length} forms`))] : []),
                    ...sites.flatMap(st => [coverSheet(info, [st.id], formsFor(st.id).map(d => d.title)),
                        ...formsFor(st.id).map(def => formSheet(def, st.id, st.label, info, formData(st.id, def.id), st.id === siteId && def.id === 'thaal' && auto ? auto : res!.auto[st.id]?.[def.id], photos, store.map))])];
                return { file: `Monthly report ${sites.length > 1 ? 'Makkah & Madina' : sites[0].label} ${info.label}`, pdf: all, xlsx: all };
            }} /></MonthBar>}
            {err && <p className="text-sm text-destructive">{err}</p>}
            {!res ? <SkLines /> : (
                <div className="overflow-x-auto rounded-2xl border bg-card shadow-sm">
                    <table className="w-full text-sm">
                        <thead className="bg-[#0b1020] text-[#f5d78e]"><tr><th className="px-3 py-2 text-left">Form</th><th className="px-3 py-2 text-left">Figure</th>{SITE_LIST.map(s => <th key={s.id} className="px-3 py-2 text-right">{s.label}</th>)}<th className="px-3 py-2 text-right">Combined</th></tr></thead>
                        <tbody>{rows.map(r => r.metrics.map((m, i) => { const v = r.per.map(p => (p && m.key in p.v ? p.v[m.key] : null)); return <tr key={r.id + m.key} className={cn(i === 0 && 'border-t-2')}>
                            {i === 0 && <th rowSpan={r.metrics.length} className="px-3 py-2 text-left align-top">
                                {formsFor(siteId).some(f => f.id === r.id) ? <a className="hover:underline" href={href(r.def.view)}>{r.def.icon} {r.id === 'arkaan' ? 'Arkaan' : r.def.title}</a> : <span>{r.def.icon} {r.def.title}</span>}
                                <div dir="rtl" className="text-right text-base font-normal text-muted-foreground">{r.id === 'arkaan' ? 'فك الاحرام، بلاغ' : r.def.ar}</div></th>}
                            <td className="px-3 py-1.5">{m.label}</td>
                            {v.map((x, j) => <td key={j} className="px-3 py-1.5 text-right tabular-nums">{x == null ? '—' : x.toLocaleString('en-US')}</td>)}
                            <td className="px-3 py-1.5 text-right font-bold tabular-nums">{v.reduce<number>((s, x) => s + (x || 0), 0).toLocaleString('en-US')}</td>
                        </tr>; }))}</tbody>
                    </table>
                    <p className="border-t px-3 py-2 text-xs text-muted-foreground">Makkah Arkaan is Fakkul Ehraam khidmat; Madina Arkaan is Balagh, Arkaan Madino is Ziyarat, Arkaan Istiqbaal and Arkaan Wada have a form each, all from the KG page. Thaal counts of the other site come from the last time its Thaal count page was opened.</p>
                </div>)}
        </div>
    );
}

const page = (view: string) => function MonthlyFormPage() { return <FormPage view={view} />; };
export const PAGES: Record<string, React.ComponentType> = {
    'mr-summary': SummaryPage,
    ...Object.fromEntries(['mr-namaz', 'mr-arkaan', 'mr-madino', 'mr-istiqbaal', 'mr-wada', 'mr-thaal', 'mr-menu', 'mr-majlis', 'mr-miqaat', 'mr-elaqaat', 'mr-nonregular', 'mr-challenges'].map(v => [v, page(v)])),
};
