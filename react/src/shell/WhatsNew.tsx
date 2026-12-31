import { useEffect, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';

// "What's new" pop-up. version.json's build id is a timestamp (e.g. 20261231T114547Z); core/update.js reloads every open page to a new build.
// After that reload this notes the build in localStorage (pms_seen_build). When the build the page runs is newer than the one last seen, it shows
// the change-log entries deployed since — so every update gives the user a short, read-once summary of what changed. The very first build a browser
// sees is remembered silently (no pop-up), so a fresh login is never greeted by a wall of history.

const SEEN = 'pms_seen_build';
type Change = { d: string; h?: string; f: string; m: string };
type Data = { FEATURES: Record<string, string>; CHANGES: Change[] };

const buildDate = (b: string | null) => (b && /^\d{8}/.test(b) ? `${b.slice(0, 4)}-${b.slice(4, 6)}-${b.slice(6, 8)}` : null);
const dmy = (d: string) => new Date(`${d}T12:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

async function liveBuild(): Promise<string | null> {
    try { const r = await fetch(`version.json?t=${Date.now()}`, { cache: 'no-store' }); return r.ok ? (await r.json()).web || null : null; } catch { return null; }
}

export function WhatsNew({ loadApp, siteId }: { loadApp: (p: string) => Promise<any>; siteId: string }) {
    const [state, setState] = useState<{ items: Change[]; features: Record<string, string> } | null>(null);
    useEffect(() => {
        let alive = true;
        void (async () => {
            const build = await liveBuild();
            if (!alive || !build) return;
            let seen: string | null = null;
            try { seen = localStorage.getItem(SEEN); } catch { /* private window: no pop-up, no harm */ return; }
            if (seen === build) return;                                   // already on this build
            try { localStorage.setItem(SEEN, build); } catch { /* ignore */ }
            if (!seen) return;                                            // first build this browser ever saw: remember it, no pop-up
            let data: Data | null = null;
            try { data = await loadApp('views/changelog/data.js'); } catch { /* show a plain note below */ }
            const fromD = buildDate(seen);
            const items = data ? data.CHANGES.filter(c => !fromD || c.d > fromD).slice(-40).reverse() : [];
            if (alive) setState({ items, features: data?.FEATURES || {} });
        })();
        return () => { alive = false; };
    }, []);   // once per page load   // eslint-disable-line react-hooks/exhaustive-deps

    if (!state) return null;
    const close = () => setState(null);
    return (
        <Dialog open onOpenChange={o => { if (!o) close(); }}>
            <DialogContent className="max-w-lg">
                <DialogHeader>
                    <DialogTitle>✨ What's new</DialogTitle>
                    <DialogDescription>The PMS was just updated — here's what changed.</DialogDescription>
                </DialogHeader>
                {state.items.length
                    ? <ul className="grid max-h-[55vh] gap-2 overflow-y-auto pr-1 text-sm">{state.items.map((c, i) =>
                        <li key={i} className="flex flex-wrap items-start gap-2 border-b pb-2 last:border-0">
                            <Badge variant="secondary" className="shrink-0">{state.features[c.f] || c.f}</Badge>
                            <span className="min-w-0 flex-1 break-words">{c.m}</span>
                            <time className="shrink-0 text-xs text-muted-foreground">{dmy(c.d)}</time>
                        </li>)}</ul>
                    : <p className="text-sm text-muted-foreground">You're now on the latest version of the PMS.</p>}
                <DialogFooter className="gap-2 sm:justify-between">
                    <Button variant="ghost" onClick={() => { close(); location.hash = `#/${siteId}/changelog`; }}>See full change log</Button>
                    <Button onClick={close}>Got it</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
