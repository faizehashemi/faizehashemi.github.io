import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { SkLines } from '@/components/Skeleton';
import { cn } from '@/lib/utils';
import { REPORTS } from '@/pages/reports/reports';
import { accessGroups, names, toSend, toggle, type ADesk, type ARequest, type AView } from './access';

// Request access (top right of every page, both sites): every page and Reports card of the PMS, what this login has and what it does not have.
// It ticks what it needs, writes the reason and sends it; an admin decides on Setup → Desks & access.

const day = (s: string | null) => (s ? new Date(s).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');

export default function RequestAccess({ cloud, config, desk, siteId, onClose }: {
    cloud: any; config: { SITES: Record<string, any>; VIEWS: AView[]; NAV: { label: string; views: string[] }[] }; desk: ADesk; siteId: string; onClose: () => void;
}) {
    const groups = useMemo(() => accessGroups({ NAV: config.NAV, VIEWS: config.VIEWS, cards: REPORTS, desk, canOpen: cloud.canOpen, canReport: cloud.canReport }), [config, desk]);   // eslint-disable-line react-hooks/exhaustive-deps
    const items = useMemo(() => groups.flatMap(g => g.items), [groups]);
    const missing = items.filter(i => !i.has && !i.adminOnly).length, admin = desk.role === 'admin', site = config.SITES[desk.site]?.label || desk.site;
    const [sel, setSel] = useState<Set<string>>(new Set()), [reason, setReason] = useState(''), [q, setQ] = useState(''), [only, setOnly] = useState(false);
    const [reqs, setReqs] = useState<ARequest[] | null>(admin ? [] : null), [busy, setBusy] = useState(false), [err, setErr] = useState('');
    useEffect(() => { if (!admin) cloud.request('GET', '/api/access-requests/mine').then((r: any) => setReqs(r.requests), (e: any) => { setReqs([]); setErr(e.message); }); }, []);   // eslint-disable-line react-hooks/exhaustive-deps
    const last = reqs?.find(r => r.status !== 'withdrawn'), w = q.trim().toLowerCase();
    const shown = groups.map(g => ({ ...g, items: g.items.filter(i => (!only || !i.has) && (!w || `${i.label} ${i.hint} ${g.label}`.toLowerCase().includes(w))) })).filter(g => g.items.length);
    const count = [...sel].length;
    async function send() {
        setBusy(true); setErr('');
        try {
            await cloud.request('POST', '/api/access-requests', { pages: toSend(sel, items), reason: reason.trim() });
            toast.success('Request sent to the admin'); onClose();
        } catch (e: any) { setErr(e.message); setBusy(false); }
    }
    const rights = admin ? 'Every page, both sites.' : desk.role === 'viewer' ? 'View only: this login cannot make changes.' : `Can make changes for ${site}.`;
    const list = (r: ARequest) => names(r.status === 'approved' && r.given ? r.given : r.pages, config.VIEWS, REPORTS).map(x => x.label).join(', ');
    return (
        <Dialog open onOpenChange={o => { if (!o) onClose(); }}>
            <DialogContent className="flex max-h-[92vh] flex-col gap-3 rounded-sm p-4 sm:max-w-3xl sm:p-5">
                <DialogHeader><DialogTitle>Request access</DialogTitle>
                    <DialogDescription>{desk.name}, {site}. {rights}{!admin && ' Tick the pages you need and write the reason; an admin decides.'}</DialogDescription></DialogHeader>
                {!admin && reqs === null ? <SkLines rows={2} label="Loading your requests" /> : last && <div className="border border-l-4 border-l-primary bg-muted/40 p-2 text-sm">
                    <b>{last.status === 'open' ? 'Waiting for the admin' : last.status === 'approved' ? 'Approved' : 'Not approved'}</b>, {day(last.status === 'open' ? last.created_at : last.decided_at)}{last.decided_by ? ` by ${last.decided_by}` : ''}
                    <div>{list(last)}</div>{last.note && <div>Note: {last.note}</div>}{last.status === 'open' && <div className="text-muted-foreground">Sending a new request replaces this one.</div>}</div>}
                <div className="flex flex-wrap items-center gap-3"><Input className="w-full sm:w-64" type="search" placeholder="Find a page" aria-label="Find a page" value={q} onChange={e => setQ(e.target.value)} />
                    <label className="flex items-center gap-2 text-sm"><Checkbox checked={only} onCheckedChange={v => setOnly(v === true)} />Only what I do not have</label></div>
                <div className="min-h-24 flex-1 overflow-auto border">
                    <table className="w-full text-sm">
                        <thead className="sticky top-0 z-10 bg-card shadow-[0_1px_0_var(--border)]"><tr><th className="p-2 text-left">Page or feature</th><th className="w-28 p-2 text-left">Access</th>{!admin && <th className="w-20 p-2 text-center">Request</th>}</tr></thead>
                        {shown.map(g => <tbody key={g.label}>
                            <tr className="bg-muted/60"><th colSpan={admin ? 2 : 3} className="p-2 text-left">{g.label}</th></tr>
                            {g.items.map(i => <tr key={i.id} className="border-b">
                                <td className={cn('p-2', i.card && 'pl-7')}><div className="font-medium">{i.label}</div><div className="text-xs text-muted-foreground">{i.hint}</div></td>
                                <td className={cn('p-2 align-top', i.has ? 'font-semibold text-ok' : 'text-muted-foreground')}>{i.has ? 'You have it' : i.adminOnly ? 'Admins only' : 'No access'}</td>
                                {!admin && <td className="p-2 text-center align-top">{!i.has && !i.adminOnly && <Checkbox aria-label={`Request ${i.label}`} checked={sel.has(i.id)} onCheckedChange={v => setSel(s => toggle(s, i.id, v === true, items))} />}</td>}</tr>)}</tbody>)}
                        {!shown.length && <tbody><tr><td colSpan={3} className="p-4 text-muted-foreground">{w ? 'No page matches.' : 'You have every page.'}</td></tr></tbody>}
                    </table>
                </div>
                {!admin && missing > 0 && <div className="grid gap-1"><Label htmlFor="ra-reason">Reason</Label><Textarea id="ra-reason" rows={2} maxLength={500} placeholder="Why you need these pages" value={reason} onChange={e => setReason(e.target.value)} /></div>}
                {err && <p role="alert" className="text-sm font-semibold text-destructive">{err}</p>}
                <DialogFooter className="gap-2"><Button variant="outline" onClick={onClose}>Close</Button>
                    {admin ? <Button onClick={() => { onClose(); location.hash = `#/${siteId}/setup?section=access`; }}>Open the access requests</Button>
                        : missing > 0 && <Button disabled={busy || !count || reason.trim().length < 3} onClick={() => void send()}>{busy ? 'Sending' : count ? `Send request (${count})` : 'Send request'}</Button>}</DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
