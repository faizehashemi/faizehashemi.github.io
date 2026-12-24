import { useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { RotateCcw, Save } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useCore, useGuard } from '@/pms/PmsContext';
import { BUS_FIELDS, DEFAULT_FORMATS, FIELDS, FORMAT_NAMES, messageOf, sampleTrip, unknownFields, type Driver, type FormatId, type Formats, type Trip, type hotelsFor } from './vehicles';

// Vehicles → Message format: the site's own wording of each message. {name}, {pax} … are filled in from the trip; the buttons put them in at the
// cursor, and the preview shows the message of a real trip of the day (else a sample).
export function MessageFormat({ siteId, formats, canEdit, hotels, arr, dep, driverOf, day }: { siteId: string; formats: Formats; canEdit: boolean; hotels: ReturnType<typeof hotelsFor>; arr?: Trip; dep?: Trip; driverOf: (id: number | null | undefined) => Driver | undefined; day: string }) {
    const { cloud } = useCore() as any, guard = useGuard(), qc = useQueryClient();
    const [id, setId] = useState<FormatId>('driver'), [draft, setDraft] = useState<Formats>({}), [busy, setBusy] = useState(false);
    const box = useRef<HTMLTextAreaElement>(null);
    const saved = formats[id] || DEFAULT_FORMATS[id], text = draft[id] ?? saved, bad = unknownFields(text), changed = text !== saved;
    const real = id === 'departure' ? dep : arr, trip = real ?? sampleTrip(id === 'departure' ? 'dep' : 'arr', siteId, day);
    const set = (v: string | undefined) => setDraft(d => ({ ...d, [id]: v }));
    function insert(f: string) {
        const el = box.current, a = el?.selectionStart ?? text.length, b = el?.selectionEnd ?? a, put = `{${f}}`;
        set(text.slice(0, a) + put + text.slice(b));
        requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(a + put.length, a + put.length); });
    }
    async function save(value: string | null) {
        setBusy(true);
        try {
            const r = (await guard(cloud.request('PUT', '/api/vehicles/format', { site: siteId, format: id, text: value }))) as { formats: Formats };
            qc.setQueriesData<any>({ queryKey: ['vehicles', siteId] }, (d: any) => d && { ...d, formats: r.formats });
            set(undefined); toast(value === null ? 'Back to the default format.' : 'Format saved. Every trip uses it now.');
        } catch (e: any) { toast.error(e?.message || String(e)); } finally { setBusy(false); }
    }
    return (
        <section className="grid gap-3 border bg-card p-3">
            <div><h2 className="text-lg font-bold">Message format</h2><p className="text-sm text-muted-foreground">Change the wording as you like. The words in brackets, such as {'{name}'}, are filled in for each trip. *Stars* make the text bold in WhatsApp.</p></div>
            <div className="flex flex-wrap gap-2">{FORMAT_NAMES.map(([k, l]) => <button key={k} type="button" aria-pressed={id === k} onClick={() => setId(k)} className={cn('border px-3 py-1.5 text-sm font-semibold', id === k && 'border-primary bg-primary text-primary-foreground')}>{l}{draft[k] !== undefined && draft[k] !== (formats[k] || DEFAULT_FORMATS[k]) ? ' (not saved)' : ''}</button>)}</div>
            {canEdit && <div className="grid gap-1"><p className="text-xs font-semibold">Put in at the cursor</p><div className="flex flex-wrap gap-1.5">{[...FIELDS, ...(id === 'bus' ? BUS_FIELDS : [])].map(([k, l]) =>
                <button key={k} type="button" className="border bg-background px-2 py-1 text-xs hover:bg-muted" onMouseDown={e => e.preventDefault()} onClick={() => insert(k)}>{l}</button>)}</div></div>}
            <div className="grid gap-3 lg:grid-cols-2">
                <label className="grid content-start gap-1 text-sm font-bold">Format<textarea ref={box} readOnly={!canEdit} rows={20} maxLength={4000} value={text} onChange={e => set(e.target.value)} className="w-full resize-y border bg-background p-2 font-mono text-xs font-normal leading-snug" /></label>
                <label className="grid content-start gap-1 text-sm font-bold">Preview, {real ? `SH ${real.sh}` : 'a sample trip'}<textarea readOnly rows={20} value={messageOf(trip, driverOf(trip.saved?.driver_id), hotels, text)} className="w-full resize-y border bg-muted/40 p-2 font-mono text-xs font-normal leading-snug" /></label>
            </div>
            {!!bad.length && <p role="alert" className="text-sm font-semibold text-destructive">Not a field: {bad.join(', ')}. Use the buttons above.</p>}
            {canEdit && <div className="flex flex-wrap gap-2">
                <Button disabled={busy || !changed || !!bad.length || !text.trim()} onClick={() => void save(text)}><Save className="size-4" />Save</Button>
                <Button variant="ghost" disabled={busy || !changed} onClick={() => set(undefined)}>Undo my changes</Button>
                <Button variant="outline" disabled={busy || !formats[id]} onClick={() => { if (window.confirm('Go back to the default format? Your saved wording of this message is removed.')) void save(null); }}><RotateCcw className="size-4" />Default format</Button>
            </div>}
        </section>);
}
