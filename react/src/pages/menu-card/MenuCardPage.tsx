import { useEffect, useMemo, useRef, useState } from 'react';
import { ClipboardCopy, Download, Share2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { useCore, useGuard, useLoadCore, useSite } from '@/pms/PmsContext';
import { menuDay } from '@/lib/menu-day';
import { OUT_H, OUT_W, drawCard, loadAssets, menuLines, type Assets } from './menucard';

// Menu Card (Mawaid): type the breakfast, lunch and dinner menu, one dish per line — the card is drawn as you type. Download it or copy it to paste into WhatsApp.
// Each date keeps its own menu (and date lines, if edited) in this browser (localStorage "pms_menu_card"), and the menu is also saved on the
// server for the site (/api/menus) — the Daily Menu report form (Reports) and the floor screen (9 PM to 9 PM) take it from there.

const STORE = 'pms_menu_card';
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const pad = (n: number) => String(n).padStart(2, '0');
const isoOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

// wait = the site it was typed for while it is not on the server yet; saved = the site it is on the server for: there the server's menu counts, also one changed
// or removed on the Menu planner. Older drafts have neither: they count only while the server has no menu for the date.
type Draft = { breakfast?: string; lunch: string; dinner: string; greg?: string; hijri?: string; wait?: string; saved?: string };
type Store = { drafts: Record<string, Draft>; breakfastTime?: string; lunchTime?: string; dinnerTime?: string };
const readStore = (): Store => { try { const s = JSON.parse(localStorage.getItem(STORE) || '{}') || {}; s.drafts ||= {}; return s; } catch { return { drafts: {} }; } };
const writeStore = (s: Store) => { try { localStorage.setItem(STORE, JSON.stringify(s)); } catch { /* storage full or blocked: the card still works */ } };

export default function MenuCardPage() {
    const { siteId } = useSite();
    const guard = useGuard();
    const loadCore = useLoadCore();
    const { cloud } = useCore() as any;
    const saved = useRef<{ date: string; breakfast: string; lunch: string; dinner: string; site?: string } | null>(null), saveTimer = useRef<any>(null), pendingPut = useRef<any>(null);
    const mtSaved = useRef<string>(''), mtTimer = useRef<any>(null);   // the meal times last synced with the server
    const canvas = useRef<HTMLCanvasElement>(null);
    const store = useRef<Store>(readStore());
    const [hijri, setHijriLib] = useState<any>(null);
    const [assets, setAssets] = useState<Assets | null>(null);
    const [loadError, setLoadError] = useState(false);
    const [date, setDate] = useState(() => { try { const d = sessionStorage.getItem('pms_menu_card_day') || ''; sessionStorage.removeItem('pms_menu_card_day'); if (/^\d{4}-\d{2}-\d{2}$/.test(d)) return d; } catch { /* the running day */ } return menuDay(); });   // the day the Menu planner sends, else from 9 PM (Saudi time) the next day's menu
    const [breakfastTime, setBreakfastTime] = useState(store.current.breakfastTime || '7:30');
    const [lunchTime, setLunchTime] = useState(store.current.lunchTime || '1:30');
    const [dinnerTime, setDinnerTime] = useState(store.current.dinnerTime || '7:30');
    const [breakfast, setBreakfast] = useState(''), [lunch, setLunch] = useState(''), [dinner, setDinner] = useState('');
    const [greg, setGreg] = useState(''), [hij, setHij] = useState('');
    const [msg, setMsg] = useState<{ text: string; bad?: boolean; ok?: boolean }>({ text: 'Loading the card…' });
    const canShare = typeof File === 'function' && !!navigator.canShare?.({ files: [new File([''], 'x.jpg', { type: 'image/jpeg' })] });

    useEffect(() => { void loadCore('hijri').then(setHijriLib); }, []);   // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => { guard(loadAssets()).then(setAssets).catch(() => setLoadError(true)); }, []);   // eslint-disable-line react-hooks/exhaustive-deps

    const dateOf = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return y ? new Date(y, m - 1, d) : new Date(); };
    const autoLines = (iso: string) => {
        const d = dateOf(iso), h = hijri?.toHijri(d);
        return { greg: `${WEEKDAYS[d.getDay()]} ${pad(d.getDate())} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`, hijri: h ? `${pad(h.day)} ${hijri.HIJRI_MONTHS[h.month]} ${h.year}` : '' };
    };

    const onServer = (b: { site: string; day: string; breakfast: string; lunch: string; dinner: string }) => {   // the draft is the server's menu now
        const x = store.current.drafts[b.day];
        if (x && (x.breakfast || '') === b.breakfast && x.lunch === b.lunch && x.dinner === b.dinner) { delete x.wait; x.saved = b.site; writeStore(store.current); }
        window.dispatchEvent(new Event('pms:menu-saved'));
    };

    // load the date's draft (once the Hijri library is there for the automatic lines)
    useEffect(() => {
        if (!hijri) return;
        const dr = store.current.drafts[date] || ({} as Draft), a = autoLines(date);
        setBreakfast(dr.breakfast || ''); setLunch(dr.lunch || ''); setDinner(dr.dinner || '');
        setGreg(dr.greg || a.greg); setHij(dr.hijri || a.hijri);
        if (pendingPut.current) { clearTimeout(saveTimer.current); const b = pendingPut.current; pendingPut.current = null; void cloud.request('PUT', '/api/menus', b).then(() => onServer(b)).catch(() => { }); }   // the last date's menu, typed just before switching
        saved.current = { date, breakfast: dr.breakfast || '', lunch: dr.lunch || '', dinner: dr.dinner || '' };
        // the server's menu for the date (typed on another desk), when this browser has none
        let live = true;
        guard(cloud.request('GET', `/api/menus?site=${siteId}&from=${date}&to=${date}`)).then((r: any) => {
            const m = r?.days?.[0];
            const s = saved.current;
            if (!live || pendingPut.current || !s || s.date !== date || s.breakfast !== (dr.breakfast || '') || s.lunch !== (dr.lunch || '') || s.dinner !== (dr.dinner || '')) return;   // something was typed meanwhile
            if (dr.wait === siteId) { const b = { site: siteId, day: date, breakfast: s.breakfast, lunch: s.lunch, dinner: s.dinner }; void cloud.request('PUT', '/api/menus', b).then(() => onServer(b)).catch(() => { }); return; }   // typed while offline: it goes up now
            if (!m && dr.saved !== siteId) return;
            saved.current = { date, breakfast: m?.breakfast || '', lunch: m?.lunch || '', dinner: m?.dinner || '', site: siteId };
            setBreakfast(m?.breakfast || ''); setLunch(m?.lunch || ''); setDinner(m?.dinner || '');
        }).catch(() => { });
        return () => { live = false; };
    }, [date, hijri]);   // eslint-disable-line react-hooks/exhaustive-deps

    // keep the draft (only edited date lines are kept) and the meal times
    useEffect(() => {
        if (!hijri) return;
        const a = autoLines(date), s = store.current, s0 = saved.current, old = s.drafts[date];
        const same = !!s0 && s0.date === date && s0.breakfast === breakfast && s0.lunch === lunch && s0.dinner === dinner;
        const dr: Draft = { breakfast, lunch, dinner, wait: same ? old?.wait : siteId, saved: same ? s0.site ?? old?.saved : undefined, greg: greg !== a.greg ? greg : undefined, hijri: hij !== a.hijri ? hij : undefined };
        if (breakfast.trim() || dr.lunch.trim() || dr.dinner.trim() || dr.greg || dr.hijri) s.drafts[date] = dr; else delete s.drafts[date];
        const keys = Object.keys(s.drafts).sort();
        for (const k of keys.slice(0, Math.max(0, keys.length - 60))) delete s.drafts[k];   // keep the 60 most recent dates
        s.breakfastTime = breakfastTime; s.lunchTime = lunchTime; s.dinnerTime = dinnerTime;
        writeStore(s);
    }, [breakfast, lunch, dinner, greg, hij, breakfastTime, lunchTime, dinnerTime]);   // eslint-disable-line react-hooks/exhaustive-deps

    // the menu on the server, a moment after typing stops
    useEffect(() => {
        const s0 = saved.current;
        if (!hijri || !s0 || s0.date !== date || (s0.breakfast === breakfast && s0.lunch === lunch && s0.dinner === dinner)) return;
        clearTimeout(saveTimer.current);
        pendingPut.current = { site: siteId, day: date, breakfast, lunch, dinner };
        saveTimer.current = setTimeout(() => {
            const b = pendingPut.current; pendingPut.current = null; if (!b) return;
            saved.current = { date: b.day, breakfast: b.breakfast, lunch: b.lunch, dinner: b.dinner };
            cloud.request('PUT', '/api/menus', b).then(() => onServer(b)).catch(() => { saved.current = s0; });
        }, 1200);
    }, [breakfast, lunch, dinner]);   // eslint-disable-line react-hooks/exhaustive-deps

    // the meal times are a standing site value set only here: load the server's, then save changes (they rewrite the Mawaid rows on the notice screen and the floor screen)
    useEffect(() => {
        let live = true;
        guard(cloud.request('GET', `/api/mawaid-times?site=${siteId}`)).then((t: any) => {
            if (!live || !t) return;
            const b = t.breakfast || breakfastTime, l = t.lunch || lunchTime, d = t.dinner || dinnerTime;
            mtSaved.current = JSON.stringify({ b, l, d });
            if (t.breakfast) setBreakfastTime(t.breakfast);
            if (t.lunch) setLunchTime(t.lunch);
            if (t.dinner) setDinnerTime(t.dinner);
        }).catch(() => { });
        return () => { live = false; };
    }, [siteId]);   // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => {
        const cur = JSON.stringify({ b: breakfastTime, l: lunchTime, d: dinnerTime });
        if (!mtSaved.current || cur === mtSaved.current) return;   // before the first load, or unchanged
        clearTimeout(mtTimer.current);
        mtTimer.current = setTimeout(() => {
            mtSaved.current = cur;
            cloud.request('PUT', '/api/mawaid-times', { site: siteId, breakfast: breakfastTime, lunch: lunchTime, dinner: dinnerTime }).catch(() => { });
        }, 1200);
    }, [breakfastTime, lunchTime, dinnerTime, siteId]);   // eslint-disable-line react-hooks/exhaustive-deps

    // draw as you type
    useEffect(() => {
        if (!assets || !canvas.current) return;
        const id = requestAnimationFrame(() => drawCard(canvas.current!, assets, { greg, hijri: hij, breakfastTime, lunchTime, dinnerTime, breakfast, lunch, dinner, siteId }));
        return () => cancelAnimationFrame(id);
    }, [assets, greg, hij, breakfastTime, lunchTime, dinnerTime, breakfast, lunch, dinner, siteId]);
    useEffect(() => {
        if (loadError) setMsg({ text: 'Could not load the card pictures or fonts — check the connection and open the page again.', bad: true });
        else if (assets) setMsg({ text: menuLines(breakfast).length || menuLines(lunch).length || menuLines(dinner).length ? 'Your menu is saved for each date (and goes into the Daily Menu report).' : 'Type the menu — one dish per line (Enter for a new line).' });
    }, [assets, loadError]);   // eslint-disable-line react-hooks/exhaustive-deps

    // the clipboard takes only PNG; files are JPEG (the photo background makes a PNG ~4 MB)
    const blobOf = (type: string) => new Promise<Blob>((res, rej) => canvas.current!.toBlob(b => b ? res(b) : rej(new Error('Could not make the image.')), type, 0.92));
    const fileName = () => `Menu ${date || isoOf(new Date())}.jpg`;
    const err = (e: any) => setMsg({ text: e?.message || String(e), bad: true });

    async function download() {
        try {
            const url = URL.createObjectURL(await blobOf('image/jpeg'));
            const a = document.createElement('a'); a.href = url; a.download = fileName();
            document.body.appendChild(a); a.click(); a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 5000);
            setMsg({ text: `Downloaded “${fileName()}”.`, ok: true });
        } catch (e) { err(e); }
    }
    async function copy() {
        try {
            if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') throw new Error('This browser cannot copy images — use Download instead.');
            await navigator.clipboard.write([new ClipboardItem({ 'image/png': blobOf('image/png') })]);
            setMsg({ text: 'Image copied — paste it into WhatsApp or anywhere else.', ok: true });
        } catch (e: any) { setMsg({ text: e?.name === 'NotAllowedError' ? 'The browser blocked copying — try again, or use Download.' : (e?.message || String(e)), bad: true }); }
    }
    async function share() {
        try { await navigator.share({ files: [new File([await blobOf('image/jpeg')], fileName(), { type: 'image/jpeg' })] }); }
        catch (e: any) { if (e?.name !== 'AbortError') err(e); }
    }

    const resetLines = useMemo(() => () => { const a = autoLines(date); setGreg(a.greg); setHij(a.hijri); }, [date, hijri]);   // eslint-disable-line react-hooks/exhaustive-deps

    return (
        <div className="mx-auto grid grid-cols-[minmax(0,1fr)] max-w-[2400px] min-w-0 gap-3 px-3 pb-10 pt-4 sm:px-4">
            <header className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                    <h1 className="text-2xl font-bold text-primary">Menu Card</h1>
                    <p className="text-sm text-muted-foreground">Type the breakfast, lunch and dinner menu, one dish per line — the card is drawn as you type. Download it or copy it to paste into WhatsApp.{siteId === 'makkah' ? " The floor screen shows each day's menu from 9 PM the night before until 9 PM." : ''}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                    <Button onClick={() => void download()}><Download className="size-4" />Download</Button>
                    <Button variant="outline" onClick={() => void copy()}><ClipboardCopy className="size-4" />Copy image</Button>
                    {canShare && <Button variant="outline" onClick={() => void share()}><Share2 className="size-4" />Share</Button>}
                </div>
            </header>

            <div className="grid min-w-0 items-start gap-3 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
                <Card><CardContent className="grid gap-3">
                    <div className="grid gap-1.5"><Label htmlFor="mcdDate">Date</Label><Input id="mcdDate" type="date" value={date} onChange={e => setDate(e.target.value || isoOf(new Date()))} /></div>
                    <div className="grid gap-1.5"><Label htmlFor="mcdGreg">Date line</Label><Input id="mcdGreg" autoComplete="off" value={greg} onChange={e => setGreg(e.target.value)} /></div>
                    <div className="grid gap-1.5"><Label htmlFor="mcdHijri">Hijri line</Label>
                        <div className="flex gap-2"><Input id="mcdHijri" autoComplete="off" value={hij} onChange={e => setHij(e.target.value)} />
                            <Button variant="outline" title="Fill both date lines from the date again" onClick={resetLines}>↺ from date</Button></div></div>
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
                        <div className="grid gap-1.5 sm:col-span-2 lg:col-span-1">
                            <div className="flex items-center justify-between gap-2"><b>Breakfast</b><Label className="gap-1.5">time <Input className="h-8 w-20" autoComplete="off" value={breakfastTime} onChange={e => setBreakfastTime(e.target.value)} /></Label></div>
                            <Textarea rows={5} className="min-h-28" spellCheck={false} aria-label="Breakfast menu" placeholder="One dish per line. Left empty, the card has lunch and dinner only." value={breakfast} onChange={e => setBreakfast(e.target.value)} />
                        </div>
                        <div className="grid gap-1.5">
                            <div className="flex items-center justify-between gap-2"><b>Lunch</b><Label className="gap-1.5">time <Input className="h-8 w-20" autoComplete="off" value={lunchTime} onChange={e => setLunchTime(e.target.value)} /></Label></div>
                            <Textarea rows={8} className="min-h-44" spellCheck={false} placeholder={'Namak\nIce Cream Kwality\nSamosa\nNaan, Kasak\nChaas\nKeri Achar'} value={lunch} onChange={e => setLunch(e.target.value)} />
                        </div>
                        <div className="grid gap-1.5">
                            <div className="flex items-center justify-between gap-2"><b>Dinner</b><Label className="gap-1.5">time <Input className="h-8 w-20" autoComplete="off" value={dinnerTime} onChange={e => setDinnerTime(e.target.value)} /></Label></div>
                            <Textarea rows={8} className="min-h-44" spellCheck={false} placeholder={'Namak\nSholo\nChilli Chicken\nChicken Angara, Manda\nKhichdi, Bhajiya Kadi\nLemon Ichar, Fruits'} value={dinner} onChange={e => setDinner(e.target.value)} />
                        </div>
                    </div>
                    <p role="status" className={cn('text-xs', msg.bad ? 'font-semibold text-destructive' : msg.ok ? 'font-semibold text-ok' : 'text-muted-foreground')}>{msg.text}</p>
                </CardContent></Card>

                <section className="min-w-0 overflow-hidden rounded-xl border bg-white shadow-sm">
                    <canvas ref={canvas} width={OUT_W} height={OUT_H} aria-label="Menu card preview" className="block h-auto w-full" />
                </section>
            </div>
        </div>
    );
}
