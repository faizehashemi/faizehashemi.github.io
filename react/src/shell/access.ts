// Request access: what there is in the PMS, what a login has of it, and what it may ask an admin for. The pages and cards are the ones of
// Setup → Page access: page ids, and 'rep-<card>' for one card of the Reports page (worker: askAccess / addPages).

export type AView = { id: string; label: string; hint?: string; hidden?: boolean; sites?: string[] };
export type ADesk = { id: number; name: string; site: string; role: string; pages?: string[] | null };
export type AItem = { id: string; label: string; hint: string; card: boolean; has: boolean; adminOnly: boolean };
export type AGroup = { label: string; items: AItem[] };
export type ARequest = { id: number; desk_id: number; desk?: string; site: string; role?: string; pages: string[]; reason: string; status: 'open' | 'approved' | 'refused' | 'withdrawn'; given: string[] | null; note: string; created_at: string; decided_at: string | null; decided_by: string | null };

/** the server answers these for admins only, whatever is ticked */
const ADMIN_ONLY = ['backups', 'performance'];
type Card = { id: string; title: string; blurb: string; sites?: string[] };

export function accessGroups(o: { NAV: { label: string; views: string[] }[]; VIEWS: AView[]; cards: Card[]; desk: ADesk; canOpen: (id: string, d: any) => boolean; canReport: (id: string, d: any) => boolean }): AGroup[] {
    const { desk } = o, admin = desk.role === 'admin', by = new Map(o.VIEWS.map(v => [v.id, v])), here = (x: { sites?: string[] }) => admin || !x.sites || x.sites.includes(desk.site);
    const item = (id: string): AItem[] => {
        const v = by.get(id); if (!v || !here(v)) return [];
        const only = ADMIN_ONLY.includes(id) && !(id === 'performance' && desk.role === 'siteadmin'), has = o.canOpen(id, desk) && (admin || !only);
        const page = { id, label: v.label, hint: id === 'home' ? 'The first page: today at a glance' : v.hint || '', card: false, has, adminOnly: only && !admin };
        return id !== 'reports' ? [page] : [page, ...o.cards.filter(here).map(c => ({ id: `rep-${c.id}`, label: c.title.replace(/ · /g, ', '), hint: c.blurb, card: true, has: has && o.canReport(c.id, desk), adminOnly: false }))];
    };
    const groups = [{ label: 'Start', views: ['home'] }, ...o.NAV].map(g => ({ label: g.label, items: g.views.flatMap(item) }));
    return groups.filter(g => g.items.length);
}

/** ticking Reports ticks its cards, ticking a card ticks Reports (when the login does not have it yet) */
export function toggle(sel: Set<string>, id: string, on: boolean, items: AItem[]): Set<string> {
    const n = new Set(sel), cards = items.filter(i => i.card && !i.has).map(i => i.id), page = items.find(i => i.id === 'reports');
    if (on) n.add(id); else n.delete(id);
    if (id === 'reports') cards.forEach(c => (on ? n.add(c) : n.delete(c)));
    if (on && id.startsWith('rep-') && page && !page.has) n.add('reports');
    return n;
}

/** the list to send: every missing card ticked = 'reports' without cards (all of them, new ones too); none = the page alone ('rep-none') */
export function toSend(sel: Set<string>, items: AItem[]): string[] {
    const cards = items.filter(i => i.card && !i.has).map(i => i.id), on = cards.filter(c => sel.has(c)), out = [...sel].filter(x => !x.startsWith('rep-') && x !== 'reports');
    if (on.length && on.length === cards.length) return [...out, 'reports'];
    if (on.length) return [...out, ...(sel.has('reports') ? ['reports'] : []), ...on];
    return sel.has('reports') ? [...out, 'reports', 'rep-none'] : out;
}

/** what an admin gives of a request when some are unticked; no card of the asked ones left = no Reports either (worker: pagesToGive) */
export function giving(pages: string[], off: string[]): string[] {
    const rep = (x: string) => x.startsWith('rep-') && x !== 'rep-none', give = pages.filter(p => !off.includes(p));
    return give.includes('reports') && pages.some(rep) && !give.some(rep) ? give.filter(p => p !== 'reports') : off.includes('reports') ? give.filter(p => p !== 'rep-none') : give;
}

/** the names of what was asked, as an admin or the login reads them */
export function names(pages: string[], VIEWS: AView[], cards: Card[]): { id: string; label: string }[] {
    const rep = pages.some(p => p.startsWith('rep-'));
    return pages.filter(p => p !== 'rep-none' && !(p === 'reports' && pages.some(x => x.startsWith('rep-') && x !== 'rep-none'))).map(id => ({
        id, label: id.startsWith('rep-') ? `Reports: ${cards.find(c => `rep-${c.id}` === id)?.title.replace(/ · /g, ', ') || id.slice(4)}`
            : id === 'reports' ? (rep ? 'Reports, the page only' : 'Reports, every card') : VIEWS.find(v => v.id === id)?.label || id,
    }));
}
