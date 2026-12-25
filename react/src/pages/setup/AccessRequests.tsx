import { useEffect, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { SkLines } from '@/components/Skeleton';
import { useCore, useGuard } from '@/pms/PmsContext';
import { REPORTS } from '@/pages/reports/reports';
import { giving as give, names, type ARequest, type AView } from '@/shell/access';

// Setup → Desks & access: what the logins asked for with Request access. Approve gives the ticked pages (with the approver's e-mailed code, as every
// access change); Refuse closes the request. A site admin sees its own site's logins.

const when = (s: string | null) => (s ? new Date(s).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');

export function AccessRequests({ VIEWS, label, prompt, onApproved }: { VIEWS: AView[]; label: (s: string) => string; prompt: (o: any) => Promise<string | null>; onApproved: () => void }) {
    const { cloud } = useCore(), c = cloud as any, guard = useGuard();
    const [rows, setRows] = useState<ARequest[] | null>(null), [off, setOff] = useState<Record<number, string[]>>({}), [msg, setMsg] = useState(''), [busy, setBusy] = useState(false);
    const load = async () => { try { setRows((await guard<any>(c.request('GET', '/api/access-requests'))).requests); } catch (e: any) { setRows(r => r ?? []); setMsg(e.message); } };
    useEffect(() => { void load(); if (/section=access/.test(location.hash)) document.getElementById('access-requests')?.scrollIntoView(); }, []);   // eslint-disable-line react-hooks/exhaustive-deps
    const open = rows?.filter(r => r.status === 'open') ?? [], done = rows?.filter(r => r.status !== 'open') ?? [];
    const giving = (r: ARequest) => give(r.pages, off[r.id] ?? []);
    async function decide(r: ARequest, body: object, ok: string) {
        setBusy(true); setMsg('');
        try { setRows((await guard<any>(c.request('PATCH', `/api/access-requests/${r.id}`, body))).requests); setMsg(ok); window.dispatchEvent(new Event('pms:access-requests')); onApproved(); }
        catch (e: any) { setMsg(e.message); void load(); }
        setBusy(false);
    }
    async function refuse(r: ARequest) {
        const note = await prompt({ title: `Refuse the request of ${r.desk}?`, body: 'A note for them (may stay empty).' });
        if (note !== null) await decide(r, { decision: 'refuse', note }, `Request of ${r.desk} refused.`);
    }
    return (
        <Card id="access-requests" className="gap-2"><CardHeader><CardTitle>Access requests{open.length ? <Badge className="ml-2">{open.length}</Badge> : null}</CardTitle></CardHeader>
            <CardContent className="grid gap-3">
                {rows === null ? <SkLines rows={3} label="Loading the requests" /> : !open.length ? <p className="text-sm text-muted-foreground">No request is waiting.</p> :
                    <Table><TableHeader><TableRow><TableHead>Asked</TableHead><TableHead>Login</TableHead><TableHead>Pages to give</TableHead><TableHead>Reason</TableHead><TableHead /></TableRow></TableHeader>
                        <TableBody>{open.map(r => <TableRow key={r.id} className="align-top">
                            <TableCell className="whitespace-nowrap">{when(r.created_at)}</TableCell><TableCell><b>{r.desk}</b><div className="text-xs text-muted-foreground">{label(r.site)}, {r.role}</div></TableCell>
                            <TableCell><div className="grid gap-1.5">{names(r.pages, VIEWS, REPORTS).map(p => <label key={p.id} className="flex items-center gap-2"><Checkbox checked={giving(r).includes(p.id)}
                                onCheckedChange={v => setOff(o => ({ ...o, [r.id]: v === true ? (o[r.id] ?? []).filter(x => x !== p.id) : [...(o[r.id] ?? []), p.id] }))} />{p.label}</label>)}</div></TableCell>
                            <TableCell className="min-w-48 whitespace-pre-wrap">{r.reason}</TableCell>
                            <TableCell className="space-x-1 whitespace-nowrap"><Button size="sm" disabled={busy || !giving(r).length} onClick={() => void decide(r, { decision: 'approve', pages: giving(r) }, `Access given to ${r.desk}. Their menu updates within a minute.`)}>Approve</Button>
                                <Button size="sm" variant="outline" disabled={busy} onClick={() => void refuse(r)}>Refuse</Button></TableCell></TableRow>)}</TableBody></Table>}
                {msg && <p role="status" className="text-sm font-semibold">{msg}</p>}
                {done.length > 0 && <details><summary className="cursor-pointer text-sm font-semibold">Decided requests</summary>
                    <Table><TableHeader><TableRow><TableHead>Decided</TableHead><TableHead>Login</TableHead><TableHead>Result</TableHead><TableHead>Pages</TableHead><TableHead>Reason</TableHead><TableHead>By</TableHead></TableRow></TableHeader>
                        <TableBody>{done.map(r => <TableRow key={r.id}><TableCell className="whitespace-nowrap">{when(r.decided_at)}</TableCell><TableCell>{r.desk}</TableCell><TableCell>{r.status === 'approved' ? 'Approved' : 'Refused'}</TableCell>
                            <TableCell className="whitespace-normal">{names(r.given ?? r.pages, VIEWS, REPORTS).map(x => x.label).join(', ')}</TableCell><TableCell className="whitespace-normal">{r.reason}{r.note && <div className="text-xs text-muted-foreground">Note: {r.note}</div>}</TableCell><TableCell>{r.decided_by}</TableCell></TableRow>)}</TableBody></Table></details>}
            </CardContent></Card>
    );
}
