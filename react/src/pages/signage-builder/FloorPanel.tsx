import { SkCards } from '@/components/Skeleton';
import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { useConfirm } from '@/components/ConfirmDialog';
import { useCore, useGuard, useLoadCore } from '@/pms/PmsContext';
import { menuDay } from '@/lib/menu-day';

// Notice screens → Floor screen: the landscape TV /makkah/floor. The slides are laid out by core/floor.js; here a desk changes their wording, times, order,
// hours and which are shown. The preview is the screen itself (floor.html?edit=1), sent the slide being edited.

type Row = Record<string, any>;
const clone = <T,>(o: T): T => JSON.parse(JSON.stringify(o));
const TURN: [string, string][] = [['0', 'Normal (landscape)'], ['180', 'Upside down'], ['90', 'TV turned anticlockwise'], ['-90', 'TV turned clockwise']];
const HINT: Record<string, string> = {
    times: 'One line each: name | time | place',
    groups: 'A line starting with # is a heading; below it: name | time',
    steps: 'One step on each line',
    wifi: 'One line each: label | value',
    cards: 'One line each: icon | heading | text. Icons: laundry, sim, money, water, chat, phone, video',
    medical: 'One line each: picture | name | text. Pictures: hospital, azizia',
};
const area = 'w-full rounded-md border bg-background px-3 py-2 text-sm leading-relaxed disabled:opacity-60';

export function FloorPanel() {
    const { cloud } = useCore();
    const loadCore = useLoadCore();
    const guard = useGuard();
    const { ask, dialog } = useConfirm();
    const writable = cloud.canWrite('makkah'), dis = !writable;
    const [L, setL] = useState<{ F: any; M: any } | null>(null);
    const [cfg, setCfg] = useState<Row | null>(null);
    const [version, setVersion] = useState(0);
    const [saved, setSaved] = useState('');
    const [sel, setSel] = useState(0);
    const [menu, setMenu] = useState<Row | null>(null);
    const [busy, setBusy] = useState(false);
    const [ready, setReady] = useState(0);
    const [msg, setMsg] = useState<{ t: string; bad?: boolean }>({ t: '' });
    const frame = useRef<HTMLIFrameElement>(null);
    const dirty = !!cfg && JSON.stringify(cfg) !== saved;

    async function load(F: any, M: any) {
        try {
            const r = await guard<Row>(M.loadScreen('makkah', F.FLOOR_SCREEN));
            const c = F.upgradeFloor(r.config || F.defaultFloor());
            setCfg(c); setSaved(JSON.stringify(c)); setVersion(r.version || 0); setSel(i => Math.min(i, c.slides.length - 1));
            setMsg({ t: r.config ? `Saved ${r.updated_at ? new Date(r.updated_at).toLocaleString() : ''}${r.updated_by ? ` by ${r.updated_by}` : ''}` : 'Not changed yet: the screen shows the standard slides.' });
        } catch (e: any) { setMsg({ t: 'Could not load: ' + (e.message || e), bad: true }); }
    }
    useEffect(() => {
        void Promise.all([loadCore('floor'), loadCore('screen-media')]).then(([F, M]) => { setL({ F, M }); void load(F, M); });
        const day = menuDay();
        void cloud.request('GET', `/api/menus?site=makkah&from=${day}&to=${day}`).then((r: any) => setMenu((Array.isArray(r) ? r : r?.days || r?.menus || []).find((x: Row) => x.day === day) || null)).catch(() => { });
        const on = (e: MessageEvent) => { if (e.origin === location.origin && e.source === frame.current?.contentWindow && e.data?.floorReady) setReady(n => n + 1); };
        addEventListener('message', on);
        return () => removeEventListener('message', on);
    }, []);   // eslint-disable-line react-hooks/exhaustive-deps
    const cur: Row | undefined = cfg?.slides[sel];
    useEffect(() => { if (cur && ready) frame.current?.contentWindow?.postMessage({ floorSlide: clone(cur), menu }, location.origin); }, [cur, menu, ready]);

    if (!L || !cfg) return msg.bad ? <Card className="p-4 text-sm text-destructive">{msg.t}</Card> : <SkCards n={4} h={150} />;
    const slides: Row[] = cfg.slides;
    const set = (f: (c: Row) => void) => setCfg(c => { const d = clone(c!); f(d); return d; });
    const setS = (k: string, v: unknown) => set(c => { c.slides[sel][k] = v; });
    const move = (i: number, d: number) => { const j = i + d; if (j < 0 || j >= slides.length) return; set(c => { const [x] = c.slides.splice(i, 1); c.slides.splice(j, 0, x); }); setSel(j); };
    async function save() {
        setBusy(true);
        try {
            const r = await guard<Row>(L!.M.saveScreen('makkah', L!.F.FLOOR_SCREEN, cfg, version));
            setCfg(r.config); setSaved(JSON.stringify(r.config)); setVersion(r.version);
            setMsg({ t: 'Saved. The screen changes within two minutes.' });
        } catch (e: any) { setMsg({ t: e instanceof cloud.UserError ? e.message : 'Could not save: ' + (e.message || e), bad: true }); }
        finally { setBusy(false); }
    }
    async function standard() {
        if (await ask({ title: 'Go back to the standard slides?', body: 'Your wording, order and times are replaced by the standard ones. The screen changes only when you save.', confirmLabel: 'Go back' })) { setCfg(L!.F.defaultFloor()); setSel(0); }
    }
    const field = (k: string, label: string) => cur?.[k] !== undefined && (
        <div className="grid gap-1"><Label htmlFor={`fl_${k}`}>{label}</Label><Input id={`fl_${k}`} disabled={dis} value={cur[k]} onChange={e => setS(k, e.target.value)} /></div>
    );

    return (
        <>
            <Card className="flex-row flex-wrap items-end gap-3 p-3">
                <div className="grid gap-1"><Label htmlFor="flTurn">Turn the picture</Label>
                    <select id="flTurn" className="h-9 rounded-md border bg-background px-2 text-sm" disabled={dis} value={String(cfg.rotate ?? 0)} onChange={e => set(c => { c.rotate = Number(e.target.value); })}>{TURN.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></div>
                <div className="flex flex-wrap items-center gap-2">
                    {writable && <Button disabled={!dirty || busy} onClick={() => void save()}>Save floor screen</Button>}
                    {dirty && <Button variant="outline" disabled={busy} onClick={() => void load(L.F, L.M)}>Discard changes</Button>}
                    {writable && <Button variant="outline" disabled={busy} onClick={() => void standard()}>Standard slides</Button>}
                    <Button asChild variant="outline"><a href="makkah/floor" target="_blank" rel="noopener">Open floor screen ↗</a></Button>
                </div>
                <span className={cn('text-sm', msg.bad ? 'text-destructive' : 'text-muted-foreground')} role="status">{busy ? 'Saving…' : msg.t}</span>
            </Card>

            <div className="grid gap-3 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
                <Card className="grid content-start gap-2 p-3">
                    <h2 className="font-bold">Slides of the floor screen</h2>
                    <p className="text-xs text-muted-foreground">Played top to bottom. Untick a slide to leave it out.</p>
                    {slides.map((s, i) => (
                        <div key={s.id} className={cn('grid cursor-pointer grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 rounded-lg border p-2', i === sel && 'border-gold bg-accent/50', s.on === false && 'opacity-55')} onClick={() => setSel(i)}>
                            <input type="checkbox" aria-label={`Show ${s.name}`} disabled={dis} checked={s.on !== false} onClick={e => e.stopPropagation()} onChange={e => set(c => { c.slides[i].on = e.target.checked; })} />
                            <div className="min-w-0"><b className="block truncate text-sm">{s.name}</b><span className="text-xs text-muted-foreground">{s.seconds} seconds{s.from && s.to ? `, ${s.from} to ${s.to}` : ''}</span></div>
                            <span className="flex">
                                <Button variant="ghost" size="icon" className="size-7" aria-label={`Move ${s.name} up`} disabled={dis || i === 0} onClick={e => { e.stopPropagation(); move(i, -1); }}><ChevronUp className="size-4" /></Button>
                                <Button variant="ghost" size="icon" className="size-7" aria-label={`Move ${s.name} down`} disabled={dis || i === slides.length - 1} onClick={e => { e.stopPropagation(); move(i, 1); }}><ChevronDown className="size-4" /></Button>
                            </span>
                        </div>
                    ))}
                </Card>
                <div className="grid content-start gap-3">
                    <iframe ref={frame} title="Preview of the slide" src="makkah/floor?edit=1" className="aspect-video w-full max-w-4xl rounded-lg border" />
                    {cur && <Card className="grid max-w-4xl gap-3 p-3">
                        <h2 className="font-bold">{cur.name}</h2>
                        {cur.kind === 'board' ? <p className="text-sm text-muted-foreground">The live transport board, as set in the Transport board tab. It is left out while there are no trips to show.</p> : <>
                            {field('title', 'Heading')}
                            {cur.kind === 'menu'
                                ? <><p className="text-sm text-muted-foreground">The dishes come from the Menu Card and run from 9 PM to 9 PM, Saudi time: from 9 PM the next day's menu shows{menu ? '' : ' (nothing is written for it yet)'}. The slide is left out when there is no menu.</p>
                                    <div className="grid gap-1"><Label htmlFor="fl_mt">Meal times</Label><textarea id="fl_mt" rows={3} className={area} disabled={dis} value={cur.text || ''} onChange={e => setS('text', e.target.value)} /></div></>
                                : field('text', 'Text')}
                            {cur.lines !== undefined && <div className="grid gap-1"><Label htmlFor="fl_lines">Lines</Label><textarea id="fl_lines" rows={Math.max(4, String(cur.lines).split('\n').length + 1)} className={area} disabled={dis} value={cur.lines} onChange={e => setS('lines', e.target.value)} />
                                {HINT[cur.kind] && <p className="text-xs text-muted-foreground">{HINT[cur.kind]}</p>}</div>}
                            {field('note', 'Highlighted note')}
                            {field('link', 'Link in the QR code')}
                        </>}
                        <div className="flex flex-wrap items-end gap-3">
                            <div className="grid gap-1"><Label htmlFor="fl_sec">Seconds</Label><Input id="fl_sec" type="number" min={4} max={600} className="w-24" disabled={dis} value={cur.seconds} onChange={e => setS('seconds', Number(e.target.value))} /></div>
                            <div className="grid gap-1"><Label htmlFor="fl_from">Show from</Label><Input id="fl_from" type="time" className="w-36" disabled={dis} value={cur.from || ''} onChange={e => setS('from', e.target.value)} /></div>
                            <div className="grid gap-1"><Label htmlFor="fl_to">until</Label><Input id="fl_to" type="time" className="w-36" disabled={dis} value={cur.to || ''} onChange={e => setS('to', e.target.value)} /></div>
                            <p className="pb-2 text-xs text-muted-foreground">Saudi time. Empty means all day.</p>
                        </div>
                    </Card>}
                </div>
            </div>
            {dialog}
        </>
    );
}
