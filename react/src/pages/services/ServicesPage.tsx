import { SkCards } from '@/components/Skeleton';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { useCore, useGuard, useSite } from '@/pms/PmsContext';

const DEMO = 'https://pms.raajsoftware.com/helpdesk?room=test';   // the guests' helpline page, as room "test"

// Rooms → Maintenance & services: every request from the Mohammedi Makan helpline (guests: chat.html?room=…) and the staff maintenance bot
// (index.html), as they still go to the Telegram group — here as a live board: new → taken (by whom) → done. The HRM app rings housekeeping
// for each new one (HRM → Settings: which departments). Server: /api/services, /api/public/service-request.

type Row = Record<string, any>;
const KIND: Record<string, { label: string; icon: string; tone: string }> = {
    maintenance: { label: 'Maintenance', icon: '🛠️', tone: 'border-l-orange-500' },
    roomservice: { label: 'Room service', icon: '🛎️', tone: 'border-l-sky-500' },
    staff: { label: 'Staff report', icon: '👷', tone: 'border-l-violet-500' },
    livechat: { label: 'Call back', icon: '📞', tone: 'border-l-emerald-500' },
    feedback: { label: 'Feedback', icon: '✍️', tone: 'border-l-pink-500' },
};
const STATUS: Record<string, { label: string; cls: string }> = {
    new: { label: '🔴 Waiting', cls: 'bg-red-100 text-red-900 border-red-300 dark:bg-red-950 dark:text-red-200' },
    taken: { label: '🟡 Being handled', cls: 'bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-950 dark:text-amber-200' },
    done: { label: '✅ Done', cls: 'bg-emerald-100 text-emerald-900 border-emerald-300 dark:bg-emerald-950 dark:text-emerald-200' },
    cancelled: { label: '⚪ Cancelled', cls: 'bg-muted text-muted-foreground' },
    record: { label: '📝 Feedback · kept', cls: 'bg-pink-100 text-pink-900 border-pink-300 dark:bg-pink-950 dark:text-pink-200' },
};
// feedback is a permanent record (server status 'record'; older ones were 'new'): never waiting, taken or done
const isFb = (x: Row) => x.kind === 'feedback' || x.status === 'record';
const mins = (a: string, b?: string) => Math.max(0, Math.round(((b ? Date.parse(b) : Date.now()) - Date.parse(a)) / 60000));
const ago = (a: string) => { const m = mins(a); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.floor(m / 60)} h ${m % 60} min ago` : new Date(a).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); };
const dur = (m: number) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`);
const ymd = (d: Date) => d.toISOString().slice(0, 10);

function chime() {
    try {
        const a = new AudioContext();
        [880, 1175, 1568].forEach((f, i) => { const o = a.createOscillator(), g = a.createGain(); o.frequency.value = f; o.connect(g); g.connect(a.destination); g.gain.setValueAtTime(0.25, a.currentTime + i * 0.18); g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + i * 0.18 + 0.5); o.start(a.currentTime + i * 0.18); o.stop(a.currentTime + i * 0.18 + 0.55); });
        setTimeout(() => a.close(), 1500);
    } catch { /* no sound */ }
}

export default function ServicesPage() {
    const { cloud } = useCore() as any;
    const guard = useGuard();
    const { site, siteId } = useSite();
    const [list, setList] = useState<Row[] | null>(null), [err, setErr] = useState('');
    const [show, setShow] = useState<'open' | 'all' | 'done'>('open'), [kind, setKind] = useState(''), [src, setSrc] = useState(''), [q, setQ] = useState('');
    const [days, setDays] = useState(7), [photo, setPhoto] = useState<string | null>(null), [hist, setHist] = useState<Row | null>(null);
    const [sound, setSound] = useState(() => { try { return localStorage.getItem('pms_svc_sound') !== '0'; } catch { return true; } });
    const seen = useRef<Set<number> | null>(null), [, tick] = useState(0);
    const canEdit = !!cloud.canWrite?.(siteId);

    async function load() {
        try {
            const from = ymd(new Date(Date.now() - (days - 1) * 864e5));
            const r = await guard(cloud.request('GET', `/api/services?site=${siteId}&from=${from}`)) as Row;
            const fresh = (r.requests as Row[]).filter(x => x.status === 'new' && !isFb(x)).map(x => x.id);
            if (seen.current && sound && fresh.some(id => !seen.current!.has(id))) chime();
            seen.current = new Set([...(seen.current || []), ...(r.requests as Row[]).map(x => x.id)]);
            setList(r.requests); setErr('');
        } catch (e: any) { setErr(e?.message || String(e)); }
    }
    useEffect(() => { void load(); const t = setInterval(() => { if (document.visibilityState === 'visible') void load(); }, 15000); const u = setInterval(() => tick(x => x + 1), 30000); return () => { clearInterval(t); clearInterval(u); }; }, [siteId, days, sound]);   // eslint-disable-line react-hooks/exhaustive-deps

    const all = list || [];
    const today = ymd(new Date());
    const shown = useMemo(() => all.filter(x => (kind === 'feedback' || show === 'all' ? true : isFb(x) ? false : show === 'open' ? x.status === 'new' || x.status === 'taken' : x.status === 'done' || x.status === 'cancelled')
        && (!kind || x.kind === kind) && (!src || x.source === src)
        && (!q || [x.room, x.building, x.area, x.item, x.text, x.phone, x.taken_by].some(v => String(v || '').toLowerCase().includes(q.toLowerCase()))))
        .sort((a, b) => (a.status === 'new' ? 0 : a.status === 'taken' ? 1 : 2) - (b.status === 'new' ? 0 : b.status === 'taken' ? 1 : 2) || (a.status === 'new' ? a.id - b.id : b.id - a.id)), [all, show, kind, src, q]);
    const waiting = all.filter(x => x.status === 'new' && !isFb(x)), taking = all.filter(x => x.status === 'taken' && !isFb(x));
    const doneToday = all.filter(x => x.status === 'done' && String(x.done_at || '').slice(0, 10) === today);
    const answered = all.filter(x => x.taken_at && String(x.created_at).slice(0, 10) === today);
    const avgTake = answered.length ? Math.round(answered.reduce((n, x) => n + mins(x.created_at, x.taken_at), 0) / answered.length) : null;
    const byKind = Object.keys(KIND).map(k => ({ k, n: all.filter(x => x.kind === k && String(x.created_at).slice(0, 10) === today).length }));

    async function set(x: Row, status: string, note = '') {
        try { await guard(cloud.request('PUT', `/api/services/${x.id}`, { status, note })); await load(); } catch (e: any) { setErr(e?.message || String(e)); }
    }
    const what = (x: Row) => [x.area, x.item, x.slot && `⏰ ${x.slot}`].filter(Boolean).join(' · ');

    return (
        <div className="mx-auto grid max-w-[1700px] gap-4 px-3 pb-12 pt-4 sm:px-5">
            <header className="relative overflow-hidden rounded-3xl bg-[radial-gradient(120%_140%_at_100%_0%,#c2410c_0%,#7c2d12_45%,#1c1917_100%)] px-6 py-7 text-white shadow-xl">
                <div className="text-[11px] font-semibold uppercase tracking-[0.3em] text-orange-200">{site.label} · Rooms</div>
                <h1 className="mt-1 font-serif text-4xl font-black">Maintenance &amp; services</h1>
                <p className="mt-1 max-w-3xl text-sm text-orange-100/90">Every request from the guest helpline and the staff maintenance bot, live. Housekeeping's HRM app rings for each new one until someone takes it. Guest feedback is kept as a record (✍️ Feedback) — nothing to take or finish.</p>
                <p className="mt-3 text-sm text-orange-100/90"><a className="inline-block rounded-md bg-white px-3 py-1.5 font-semibold text-orange-900 hover:bg-orange-50" href={DEMO} target="_blank" rel="noopener">Open the helpline (demo, room "test")</a> <span className="ml-2">To check that it works: a request sent there shows below as Room test, and also reaches the staff.</span></p>
                <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {[[waiting.length, 'Waiting', waiting.length ? 'bg-red-500/90 animate-pulse' : 'bg-white/10'], [taking.length, 'Being handled', 'bg-amber-500/80'], [doneToday.length, 'Done today', 'bg-emerald-600/80'],
                        [avgTake == null ? '—' : dur(avgTake), 'Average answer time today', 'bg-white/10']].map(([v, l, c]) => (
                        <div key={l as string} className={cn('rounded-2xl px-4 py-3 shadow-inner', c as string)}><b className="block font-serif text-3xl">{v}</b><small className="text-xs uppercase tracking-wider text-white/85">{l}</small></div>))}
                </div>
            </header>

            <div className="flex flex-wrap items-center gap-2">
                {([['open', `Open (${waiting.length + taking.length})`], ['all', 'All'], ['done', 'Done']] as const).map(([k, l]) => <Button key={k} size="sm" variant={show === k ? 'default' : 'outline'} onClick={() => setShow(k)}>{l}</Button>)}
                <span className="mx-1 h-6 w-px bg-border" />
                <Button size="sm" variant={!kind ? 'secondary' : 'ghost'} onClick={() => setKind('')}>All kinds</Button>
                {byKind.map(({ k, n }) => <Button key={k} size="sm" variant={kind === k ? 'secondary' : 'ghost'} onClick={() => setKind(kind === k ? '' : k)}>{KIND[k].icon} {KIND[k].label}{n ? <Badge variant="outline" className="ml-1">{n} today</Badge> : null}</Button>)}
                <span className="mx-1 h-6 w-px bg-border" />
                <select aria-label="From" className="h-8 rounded-md border bg-background px-2 text-sm" value={src} onChange={e => setSrc(e.target.value)}><option value="">Guests + staff</option><option value="helpline">🛎️ Guest helpline</option><option value="staffbot">👷 Staff bot</option></select>
                <select aria-label="Days" className="h-8 rounded-md border bg-background px-2 text-sm" value={days} onChange={e => setDays(Number(e.target.value))}>{[1, 3, 7, 14, 30].map(d => <option key={d} value={d}>Last {d} day{d === 1 ? '' : 's'}</option>)}</select>
                <Input type="search" className="h-8 w-48" placeholder="🔎 Room, text, person" value={q} onChange={e => setQ(e.target.value)} />
                <label className="ml-auto flex items-center gap-2 text-sm"><input type="checkbox" checked={sound} onChange={e => { setSound(e.target.checked); try { localStorage.setItem('pms_svc_sound', e.target.checked ? '1' : '0'); } catch { /* not kept */ } }} />🔔 Chime on new requests</label>
            </div>
            {err && <p className="text-sm text-destructive">{err}</p>}
            {!list ? <SkCards /> : !shown.length ? <Card className="p-8 text-center text-muted-foreground">{kind === 'feedback' ? 'No feedback in these days.' : show === 'open' ? '🎉 Nothing waiting — every request is handled.' : 'No requests in these days.'}</Card> :
            <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">{shown.map(x => {
                const K = KIND[x.kind] || KIND.maintenance, fb = isFb(x), late = !fb && x.status === 'new' && mins(x.created_at) >= 10;
                return <Card key={x.id} className={cn('gap-2 border-l-[6px] p-4', K.tone, x.status === 'new' && 'shadow-md shadow-red-500/10', late && 'ring-2 ring-red-400')}>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="grid gap-0.5"><span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{K.icon} {K.label} · {x.source === 'staffbot' ? 'staff bot' : 'guest helpline'}</span>
                            <b className="font-serif text-2xl leading-tight">{x.source === 'staffbot' ? `👷 ${x.room}` : `🚪 Room ${x.room}`}{x.building ? <small className="ml-2 font-sans text-sm font-normal text-muted-foreground">{x.building}</small> : null}</b></div>
                        <span className={cn('rounded-full border px-2 py-0.5 text-xs font-semibold', STATUS[fb ? 'record' : x.status]?.cls)}>{STATUS[fb ? 'record' : x.status]?.label || x.status}</span>
                    </div>
                    {what(x) && <div className="text-base font-semibold">{what(x)}</div>}
                    {x.phone && <div>📱 <a className="font-mono text-primary underline" href={`tel:${x.phone}`}>{x.phone}</a></div>}
                    {x.text && <p className="whitespace-pre-wrap rounded-lg bg-muted/50 p-2 text-sm">{x.text}</p>}
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                        <span className={cn(late && 'font-bold text-red-600')}>🕒 {ago(x.created_at)}{late ? ' — waiting!' : ''}</span>
                        {x.taken_by && <span>✋ {x.taken_by}{x.taken_at ? ` · after ${dur(mins(x.created_at, x.taken_at))}` : ''}</span>}
                        {x.done_by && x.status === 'done' && <span>✅ {x.done_by}{x.done_at ? ` · took ${dur(mins(x.created_at, x.done_at))}` : ''}</span>}
                        {x.note && <span>💬 {x.note}</span>}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                        {x.has_photo && <Button size="sm" variant="outline" onClick={async () => setPhoto((await guard(cloud.request('GET', `/api/services/${x.id}/photo`)) as Row).photo)}>📷 Photo</Button>}
                        {canEdit && !fb && x.status === 'new' && <Button size="sm" onClick={() => void set(x, 'taken')}>✋ Take it</Button>}
                        {canEdit && !fb && (x.status === 'new' || x.status === 'taken') && <Button size="sm" className="bg-emerald-600 text-white hover:bg-emerald-700" onClick={() => void set(x, 'done')}>✅ Done</Button>}
                        {canEdit && !fb && (x.status === 'done' || x.status === 'cancelled') && <Button size="sm" variant="ghost" onClick={() => void set(x, 'new')}>↺ Reopen</Button>}
                        {canEdit && !fb && (x.status === 'new' || x.status === 'taken') && <Button size="sm" variant="ghost" className="text-muted-foreground" onClick={() => { const n = prompt('Why is it cancelled? (optional)') ?? null; if (n !== null) void set(x, 'cancelled', n); }}>Cancel</Button>}
                        <Button size="sm" variant="ghost" className="ml-auto text-muted-foreground" onClick={() => setHist(x)}>History</Button>
                    </div>
                </Card>; })}</div>}
            {photo && <Dialog open onOpenChange={() => setPhoto(null)}><DialogContent><img src={photo} alt="Request" className="w-full rounded-xl" /></DialogContent></Dialog>}
            {hist && <Dialog open onOpenChange={() => setHist(null)}><DialogContent className="max-w-md"><DialogHeader><DialogTitle>Request #{hist.id} · {hist.source === 'staffbot' ? hist.room : `Room ${hist.room}`}</DialogTitle></DialogHeader>
                <ol className="grid gap-2 text-sm">{(hist.history || []).map((h: Row, i: number) => <li key={i} className="flex gap-2"><span className="w-28 shrink-0 text-muted-foreground">{new Date(h.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span><span><b>{STATUS[h.action]?.label || (h.action === 'new' ? 'Asked' : h.action)}</b> — {h.by}{h.note ? ` · ${h.note}` : ''}</span></li>)}</ol>
            </DialogContent></Dialog>}
        </div>
    );
}
