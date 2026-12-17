import { useEffect, useMemo, useState } from 'react';
import { FileDown, FileText, Printer } from 'lucide-react';
import { SkLines } from '@/components/Skeleton';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useConfirm } from '@/components/ConfirmDialog';
import { usePrompt } from '@/components/PromptDialog';
import { useDb, useGuard, useLoadCore } from '@/pms/PmsContext';
import { arrange, bundle, groupOf, layout, limitOf, partOf, paxOf, splitByLimit, splitInto, tidy, type Arrival, type Group } from './groups';
import { downloadDocx, downloadPdf, pageSvg, printPages } from './sheets';
import './grouping.css';

// Groups (Groups & meals): the arrivals of a period are made into umrah groups — a tour group bigger than the group pax limit is split, its rest and smaller ones are
// put together — and each umrah group gets its sheet: print, PDF or Word, all the same (sheets.ts). Takes the place of the old Grouping and Group export pages.
// The list is not saved; the limit and the sheet choices are remembered on this computer.

type Row = Arrival & { checkin_date: string; checkin_time: string; building: string; id: string };
type Opts = { limit: number; landscape: boolean; perPage: number; leader: boolean; brackets: boolean; showCount: boolean; number: boolean };
const KEY = 'pms_groups_opts', DEFAULTS: Opts = { limit: 50, landscape: true, perPage: 1, leader: true, brackets: true, showCount: true, number: false };
const readOpts = (): Opts => { try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return DEFAULTS; } };
const pad2 = (n: number) => String(n).padStart(2, '0');
const SELECT = 'h-9 rounded-md border bg-background px-2 text-sm';
const toggle = <T,>(set: Set<T>, k: T, on: boolean) => { const n = new Set(set); if (on) n.add(k); else n.delete(k); return n; };

export default function GroupingPage() {
    const db = useDb(), guard = useGuard(), loadCore = useLoadCore();
    const { ask: askConfirm, dialog: confirmDialog } = useConfirm();
    const { ask: askPrompt, dialog: promptDialog } = usePrompt();
    const t0 = new Date(), today = `${t0.getFullYear()}-${pad2(t0.getMonth() + 1)}-${pad2(t0.getDate())}`;
    const [df, setDf] = useState(today), [dt, setDt] = useState(today), [tf, setTf] = useState(''), [tt, setTt] = useState(''), [bld, setBld] = useState('');
    const [slips, setSlips] = useState<Record<string, any>[] | null>(null);
    const [pickedR, setPickedR] = useState<Set<string>>(new Set()), [pickedG, setPickedG] = useState<Set<string>>(new Set());
    const [groups, setGroups] = useState<Group[]>([]);
    const [o, setO] = useState(readOpts);
    const [note, setNote] = useState(''), [busy, setBusy] = useState('');
    const opt = (p: Partial<Opts>) => setO(x => { const n = { ...x, ...p }; try { localStorage.setItem(KEY, JSON.stringify(n)); } catch { /* not kept */ } return n; });

    const load = async () => { try { setSlips(await guard(db.all())); } catch (e: any) { setSlips([]); setNote(e?.message || String(e)); } };
    useEffect(() => { void load(); }, []);   // eslint-disable-line react-hooks/exhaustive-deps
    const buildings = useMemo(() => [...new Set((slips || []).map(s => String(s.building || '').trim()).filter(Boolean))].sort(), [slips]);
    const rows: Row[] = useMemo(() => {
        const from = `${df}T${tf || '00:00'}`, to = `${dt}T${tt || '23:59'}`;
        return (slips || []).filter(s => { if (!s.checkin_date || s.deleted) return false; const at = `${s.checkin_date}T${String(s.checkin_time || '00:00').slice(0, 5).padStart(5, '0')}`; return at >= from && at <= to; })
            .filter(s => !bld || String(s.building || '').trim() === bld)
            .map((s, i) => ({ id: String(s.id ?? i), tour_name: s.tour_name || '', group_leader: s.group_leader || '', sh_no: s.sh_no || '', checkin_date: s.checkin_date, checkin_time: s.checkin_time || '', building: s.building || '', total: Number(s.total || 0) }))
            .sort((a, b) => (a.checkin_date + a.checkin_time).localeCompare(b.checkin_date + b.checkin_time));
    }, [slips, df, dt, tf, tt, bld]);
    useEffect(() => { setPickedR(new Set()); }, [rows]);

    const chosen = () => rows.filter(r => pickedR.has(r.id));
    const add = (gs: Group[]) => { setGroups(l => [...l, ...gs]); setPickedR(new Set()); setNote(''); };
    const addByLimit = () => { const c = chosen(), from = c.length ? c : rows; if (!from.length) return setNote('No arrivals in this period.'); if (!(o.limit > 0)) return setNote('Write the group pax limit first.'); add(arrange(from, o.limit)); };
    const addEach = () => { const c = chosen(); if (!c.length) return setNote('Select arrivals first.'); add(c.map(r => groupOf([partOf(r)]))); };
    const addBundle = () => { const c = chosen(); if (c.length < 2) return setNote('Select at least two arrivals.'); add([groupOf(c.map(partOf))]); };

    const put = (id: string, by: Group[]) => setGroups(l => l.flatMap(g => (g.id === id ? by : [g])));
    const change = (id: string, f: (g: Group) => Group) => setGroups(l => l.map(g => (g.id === id ? f(g) : g)));
    const over = groups.filter(g => limitOf(g, o.limit) > 0 && paxOf(g) > limitOf(g, o.limit));
    const splitOver = () => setGroups(l => l.flatMap(g => splitByLimit(g, limitOf(g, o.limit))));
    async function split(g: Group) {
        const pax = paxOf(g);
        const a = await askPrompt({ title: 'Split the group', body: `It has ${pax} people. How many go in the first part?`, value: String(Math.floor(pax / 2)), type: 'number' });
        const n = Math.floor(Number(a));
        if (a == null) return;
        if (!(n > 0 && n < pax)) return setNote(`Write a number from 1 to ${pax - 1}.`);
        put(g.id, splitInto(g, [n, pax - n])); setNote('');
    }
    function bundlePicked() {
        const p = groups.filter(g => pickedG.has(g.id));
        if (p.length < 2) return setNote('Select at least two groups in the list.');
        const b = bundle(p);
        setGroups(l => l.flatMap(g => (g === p[0] ? [b] : pickedG.has(g.id) ? [] : [g]))); setPickedG(new Set()); setNote('');
    }
    async function clear() { if (await askConfirm({ title: 'Clear the list?', confirmLabel: 'Clear', body: 'All the groups made here are removed.' })) { setGroups([]); setPickedG(new Set()); } }

    const pages = useMemo(() => layout(groups, o), [groups, o]);
    async function make(kind: 'pdf' | 'docx' | 'print') {
        if (!pages.length) return setNote('Add groups first.');
        setNote(''); setBusy(kind);
        try { if (kind === 'print') printPages(pages); else { const lib = await loadCore('lib'); await (kind === 'pdf' ? downloadPdf : downloadDocx)(pages, lib as any); } }
        catch (e: any) { setNote(e?.message || String(e)); }
        finally { setBusy(''); }
    }
    const tick = (k: 'leader' | 'brackets' | 'showCount' | 'number', label: string) => <label className="flex items-center gap-2 text-sm"><Checkbox checked={o[k]} onCheckedChange={on => opt({ [k]: on === true })} />{label}</label>;
    const people = groups.reduce((s, g) => s + paxOf(g), 0);

    return (
        <div className="mx-auto grid min-w-0 max-w-[2400px] grid-cols-[minmax(0,1fr)] gap-3 px-3 pb-10 pt-4 sm:px-4">
            <div><h1 className="text-2xl text-primary">Groups</h1><p className="text-sm text-muted-foreground">Make the umrah groups from the arrivals, then print or download their sheets.</p></div>
            <Card><CardContent className="grid gap-3">
                <div className="grid grid-cols-2 items-end gap-3 sm:grid-cols-3 lg:grid-cols-6">
                    <div className="grid gap-1"><Label htmlFor="dateFrom">Arrivals from</Label><Input id="dateFrom" type="date" value={df} onChange={e => { setDf(e.target.value); if (e.target.value > dt) setDt(e.target.value); }} /></div>
                    <div className="grid gap-1"><Label htmlFor="dateTo">Arrivals to</Label><Input id="dateTo" type="date" value={dt} onChange={e => setDt(e.target.value)} /></div>
                    <div className="grid gap-1"><Label htmlFor="timeFrom">Time from</Label><Input id="timeFrom" type="time" value={tf} onChange={e => setTf(e.target.value)} /></div>
                    <div className="grid gap-1"><Label htmlFor="timeTo">Time to</Label><Input id="timeTo" type="time" value={tt} onChange={e => setTt(e.target.value)} /></div>
                    <div className="grid gap-1"><Label htmlFor="building">Building</Label><select id="building" className={SELECT} value={bld} onChange={e => setBld(e.target.value)}><option value="">All buildings</option>{buildings.map(b => <option key={b}>{b}</option>)}</select></div>
                    <div className="flex items-center gap-2"><Button variant="outline" onClick={() => void load()}>Refresh</Button><Badge variant="secondary">{rows.length} arrivals</Badge></div>
                </div>
                {!slips ? <SkLines rows={6} /> : rows.length > 0 ? (
                    <div className="max-h-96 overflow-auto rounded-lg border">
                        <Table>
                            <TableHeader><TableRow><TableHead className="w-11"><Checkbox aria-label="Select all arrivals" checked={pickedR.size === rows.length} onCheckedChange={on => setPickedR(on === true ? new Set(rows.map(r => r.id)) : new Set())} /></TableHead><TableHead>Tour Name</TableHead><TableHead>Leader</TableHead><TableHead>SH</TableHead><TableHead>Check-in</TableHead><TableHead>Building</TableHead><TableHead className="text-right">Total</TableHead></TableRow></TableHeader>
                            <TableBody>{rows.map(r => (
                                <TableRow key={r.id}>
                                    <TableCell><Checkbox aria-label={`Select SH ${r.sh_no}`} checked={pickedR.has(r.id)} onCheckedChange={on => setPickedR(p => toggle(p, r.id, on === true))} /></TableCell>
                                    <TableCell>{tidy(r.tour_name)}</TableCell><TableCell>{tidy(r.group_leader)}</TableCell><TableCell>{r.sh_no}</TableCell>
                                    <TableCell className="whitespace-nowrap">{r.checkin_date} <small className="text-muted-foreground">{r.checkin_time}</small></TableCell><TableCell>{r.building}</TableCell>
                                    <TableCell className={`text-right font-semibold ${o.limit > 0 && r.total > o.limit ? 'text-destructive' : ''}`}>{r.total}</TableCell>
                                </TableRow>))}</TableBody>
                        </Table>
                    </div>) : <p className="text-sm text-muted-foreground">No arrivals in this period.</p>}
                <div className="flex flex-wrap items-end gap-3">
                    <div className="grid gap-1"><Label htmlFor="limit">Group pax limit</Label><Input id="limit" type="number" min={1} className="w-28" value={o.limit || ''} onChange={e => opt({ limit: Math.max(0, Math.floor(Number(e.target.value) || 0)) })} /></div>
                    <Button disabled={!rows.length} onClick={addByLimit}>Make groups by the limit{pickedR.size ? ` (${pickedR.size} selected)` : ''}</Button>
                    <Button variant="outline" onClick={addEach}>Add each as its own group</Button>
                    <Button variant="outline" onClick={addBundle}>Add as one group</Button>
                </div>
                <p className="text-xs text-muted-foreground">The limit is how many perform umrah together: 52 pax at a limit of 20 go as 20, 20 and 12, and the 12 are put together with other groups. The sheet shows how many of each group are in it.</p>
            </CardContent></Card>

            {note && <p role="status" className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm font-semibold text-destructive">{note}</p>}

            <div className="grid min-w-0 items-start gap-3 xl:grid-cols-2">
                <Card><CardContent className="grid gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                        <b className="mr-auto">Umrah groups <span className="font-normal text-muted-foreground">{groups.length} groups, {people} people</span></b>
                        {over.length > 0 && <Button size="sm" onClick={splitOver}>Split {over.length} over the limit</Button>}
                        <Button size="sm" variant="outline" onClick={bundlePicked}>Bundle selected</Button>
                        <Button size="sm" variant="outline" disabled={!groups.length} onClick={() => void clear()}>Clear</Button>
                    </div>
                    <div className="overflow-x-auto rounded-lg border">
                        <Table>
                            <TableHeader><TableRow><TableHead className="w-11"><Checkbox aria-label="Select all groups" checked={groups.length > 0 && pickedG.size === groups.length} onCheckedChange={on => setPickedG(on === true ? new Set(groups.map(g => g.id)) : new Set())} /></TableHead><TableHead className="w-8">No.</TableHead><TableHead>Tour and leader</TableHead><TableHead className="text-right">People</TableHead><TableHead>Pax limit</TableHead><TableHead>Tools</TableHead></TableRow></TableHeader>
                            <TableBody>{groups.length ? groups.map((g, i) => {
                                const pax = paxOf(g), lim = limitOf(g, o.limit);
                                return (
                                    <TableRow key={g.id}>
                                        <TableCell><Checkbox aria-label={`Select group ${i + 1}`} checked={pickedG.has(g.id)} onCheckedChange={on => setPickedG(p => toggle(p, g.id, on === true))} /></TableCell>
                                        <TableCell>{i + 1}</TableCell>
                                        <TableCell className="whitespace-normal">{g.parts.map((p, k) => (
                                            <div key={k} className="mb-1.5 last:mb-0"><span className="font-semibold">{p.tour || p.leader || `SH ${p.sh}`}</span> ({p.pax}){p.pax < p.total && <span className="text-muted-foreground"> of {p.total}</span>}
                                                {p.leader && p.tour && <label className="flex items-center gap-2 text-xs text-muted-foreground"><Checkbox aria-label={`Show the leader ${p.leader}`} checked={!p.hideLeader} onCheckedChange={on => change(g.id, x => ({ ...x, parts: x.parts.map((y, j) => (j === k ? { ...y, hideLeader: on !== true } : y)) }))} />{p.leader}</label>}</div>))}</TableCell>
                                        <TableCell className={`text-right font-semibold ${lim > 0 && pax > lim ? 'text-destructive' : ''}`}>{pax}</TableCell>
                                        <TableCell><Input type="number" min={1} aria-label={`Pax limit of group ${i + 1}`} className="w-20" value={lim || ''} onChange={e => { const v = e.target.value; change(g.id, x => ({ ...x, limit: v === '' ? null : Math.max(0, Math.floor(Number(v) || 0)) })); }} /></TableCell>
                                        <TableCell className="whitespace-nowrap"><Button variant="ghost" size="sm" disabled={pax < 2} onClick={() => void split(g)}>Split</Button>
                                            {g.parts.length > 1 && <Button variant="ghost" size="sm" onClick={() => put(g.id, g.parts.map(p => groupOf([p])))}>Ungroup</Button>}
                                            <Button variant="ghost" size="sm" onClick={() => { setGroups(l => l.filter(x => x.id !== g.id)); setPickedG(p => toggle(p, g.id, false)); }}>Remove</Button></TableCell>
                                    </TableRow>);
                            }) : <TableRow><TableCell colSpan={6} className="text-muted-foreground">No groups yet.</TableCell></TableRow>}</TableBody>
                        </Table>
                    </div>
                </CardContent></Card>

                <Card><CardContent className="grid gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                        <b className="mr-auto">Sheets <span className="font-normal text-muted-foreground">{pages.length} {pages.length === 1 ? 'page' : 'pages'}, A4</span></b>
                        <Button disabled={!!busy || !pages.length} onClick={() => void make('print')}><Printer className="size-4" />Print</Button>
                        <Button disabled={!!busy || !pages.length} onClick={() => void make('pdf')}><FileDown className="size-4" />{busy === 'pdf' ? 'Making…' : 'PDF'}</Button>
                        <Button disabled={!!busy || !pages.length} onClick={() => void make('docx')}><FileText className="size-4" />{busy === 'docx' ? 'Making…' : 'Word'}</Button>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                        <select aria-label="Paper" className={SELECT} value={o.landscape ? 'l' : 'p'} onChange={e => opt({ landscape: e.target.value === 'l' })}><option value="l">Landscape</option><option value="p">Portrait</option></select>
                        <select aria-label="Groups on a page" className={SELECT} value={o.perPage} onChange={e => opt({ perPage: Number(e.target.value) })}>{[1, 2, 3, 4, 6].map(n => <option key={n} value={n}>{n === 1 ? '1 group a page' : `${n} groups a page`}</option>)}</select>
                        {tick('brackets', 'Pax in brackets')}{tick('leader', 'Leader')}{tick('showCount', 'Pax count')}{tick('number', 'Group number')}
                    </div>
                    {pages.length ? <div className="gp-pages">{pages.map((p, i) => <div key={i} role="img" aria-label={`Page ${i + 1}`} className="gp-page" dangerouslySetInnerHTML={{ __html: pageSvg(p) }} />)}</div>
                        : <p className="text-sm text-muted-foreground">The sheets appear here.</p>}
                </CardContent></Card>
            </div>
            {confirmDialog}{promptDialog}
        </div>
    );
}
