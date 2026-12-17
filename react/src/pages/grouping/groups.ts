// Umrah groups: which tour groups go together, and how a group's sheet is laid out. No page code here, so all of it is tested (groups.test.ts).
// Two numbers that must not be mixed up:
//   total  how many people a tour group really has; the number in brackets after its name, always the whole group, also when it is split
//   limit  the group pax limit: how many may perform umrah together. A bigger tour group is split by it, smaller ones are put together up to it
export type Part = { tour: string; leader: string; sh: string; total: number; pax: number; hideLeader?: boolean };   // pax: how many of its people are in this umrah group
export type Group = { id: string; parts: Part[]; limit: number | null; of?: { n: number; k: number } };                // limit null: the limit of the page; of: part n of k of a split group
export type Arrival = { tour_name: string; group_leader: string; sh_no: string; total: number };

const N = (v: unknown) => Math.max(0, Math.floor(Number(v) || 0));
/** names as stored carry stray dashes and spaces ("ALZAHRA-", "-") */
export const tidy = (s: unknown) => String(s ?? '').replace(/\s+/g, ' ').replace(/^[\s-]+|[\s-]+$/g, '').toUpperCase();
let seq = 0;
export const newId = () => `G${++seq}-${Math.random().toString(36).slice(2, 7)}`;
export const partOf = (a: Arrival): Part => ({ tour: tidy(a.tour_name), leader: tidy(a.group_leader), sh: String(a.sh_no || '').trim(), total: N(a.total), pax: N(a.total) });
export const groupOf = (parts: Part[]): Group => ({ id: newId(), parts: parts.map(p => ({ ...p })), limit: null });
export const paxOf = (g: Group) => g.parts.reduce((s, p) => s + p.pax, 0);
export const limitOf = (g: Group, limit: number) => (g.limit == null ? limit : g.limit);

/** Split into parts of these sizes: its people are dealt out in order, so a tour group may lie in two of them. */
export function splitInto(g: Group, sizes: number[]): Group[] {
    const left = g.parts.map(p => ({ ...p }));
    const out = sizes.map((size, i) => {
        let room = i === sizes.length - 1 ? Infinity : size;
        const parts: Part[] = [];
        for (const p of left) {
            const take = Math.min(p.pax, room);
            if (take <= 0) continue;
            parts.push({ ...p, pax: take }); p.pax -= take; room -= take;
        }
        return { id: newId(), parts, limit: g.limit } as Group;
    }).filter(x => x.parts.length);
    if (g.parts.length === 1) out.forEach((x, i) => { x.of = { n: i + 1, k: out.length }; });
    return out;
}
/** As few equal parts as the limit allows: 120 at 50 → 40, 40, 40. */
export const evenSizes = (pax: number, limit: number) => { const k = Math.max(1, Math.ceil(pax / limit)); return Array.from({ length: k }, (_, i) => Math.floor(pax / k) + (i < pax % k ? 1 : 0)); };
export const splitByLimit = (g: Group, limit: number): Group[] => (limit > 0 && paxOf(g) > limit ? splitInto(g, evenSizes(paxOf(g), limit)) : [g]);
export const bundle = (gs: Group[]): Group => ({ id: newId(), parts: gs.flatMap(g => g.parts.map(p => ({ ...p }))), limit: null });

/** The groups for umrah, in order of arrival: a tour group over the limit is split, smaller ones are put together while they fit. */
export function arrange(arrivals: Arrival[], limit: number): Group[] {
    const out: Group[] = [];
    let open: Part[] = [], at = -1;
    const close = () => { if (open.length) out.splice(at, 0, groupOf(open)); open = []; };
    for (const a of arrivals) {
        const p = partOf(a);
        if (limit > 0 && p.pax > limit) { out.push(...splitByLimit(groupOf([p]), limit)); continue; }   // the open group stays open: the next small ones may still fit
        if (open.length && limit > 0 && open.reduce((s, x) => s + x.pax, 0) + p.pax > limit) close();
        if (!open.length) at = out.length;
        open.push(p);
    }
    close();
    return out;
}

/** What a sheet says for each tour group: the same tour and leader once, with everyone it has (a split group: its whole total). */
export type Line = { name: string; total: number; leader: string };
export function linesOf(g: Group, o: { leader: boolean }): Line[] {
    const m = new Map<string, Line>();
    for (const p of g.parts) {
        const k = `${p.tour}|${p.leader}`, had = m.get(k), leader = o.leader && !p.hideLeader ? p.leader : '';
        if (had) had.total += p.total; else m.set(k, { name: p.tour || p.leader || `SH ${p.sh}`, total: p.total, leader: p.tour ? leader : '' });
    }
    return [...m.values()];
}

/* ===== the layout, in mm: the preview, the print, the PDF and the Word file are all drawn from it ===== */
// Widths of Helvetica / Arial bold (1/1000 em) for the characters from space to ~
const W = [278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975,
    722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333,
    556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584];
/** width of a text in bold Helvetica at 1 mm of type */
export const textW = (s: string) => { let t = 0; for (const c of s) t += c === '\u00a0' ? 278 : W[c.charCodeAt(0) - 32] ?? 700; return t / 1000; };
/** Best break of a text into n lines: the longest line as short as possible. */
function breakIn(words: string[], n: number): string[] {
    let lo = Math.max(...words.map(textW)), hi = textW(words.join(' '));
    const fill = (max: number) => { const L: string[] = []; let cur = ''; for (const w of words) { const t = cur ? `${cur} ${w}` : w; if (cur && textW(t) > max + 1e-6) { L.push(cur); cur = w; } else cur = t; } L.push(cur); return L; };
    for (let i = 0; i < 24; i++) { const mid = (lo + hi) / 2; if (fill(mid).length <= n) hi = mid; else lo = mid; }
    return fill(hi);
}
const LEAD = 1.14, SMALL = 0.62, GAP = 0.28;      // line height; leader size and the space above it, as parts of the name's size
export type Text = { t: string; x: number; y: number; size: number; bold: boolean };      // centred on x, y = baseline, size in mm
export type Box = { x: number; y: number; w: number; h: number };
export type CellBox = Box & { name: string[]; leader: string[]; size: number };
export type Sheet = Box & { cells: CellBox[]; band: (Box & { text: string; size: number }) | null; cols: number };
export type Page = { w: number; h: number; sheets: Sheet[]; cols: number };

/** A name and its leader broken into lines for a cell, and the biggest type they fit in. */
function fit(l: Line, w: number, h: number, max: number, brackets: boolean) {
    const tail = brackets && l.total > 0 ? ` (${l.total})` : '';
    const words = l.name.split(' ').filter(Boolean); if (!words.length) words.push('');
    words[words.length - 1] += tail ? ` ${tail.trim()}` : '';                          // the number never stands alone on a line
    const lead = l.leader ? l.leader.split(' ') : [];
    let best = { size: 0, name: [''], leader: [] as string[] };
    for (let n = 1; n <= Math.min(5, words.length); n++) {
        const name = breakIn(words, n), nw = Math.max(...name.map(textW));
        for (let m = lead.length ? 1 : 0; m <= Math.min(3, lead.length); m++) {
            const leader = m ? breakIn(lead, m) : [], lw = m ? Math.max(...leader.map(textW)) * SMALL : 0;
            const tall = name.length * LEAD + (leader.length ? GAP + leader.length * LEAD * SMALL : 0);
            const size = Math.min(max, w / Math.max(nw, lw, 0.01), h / tall);
            if (size > best.size + 0.01) best = { size, name, leader };
        }
    }
    return best;
}
/** n equal cells: every grid that holds them is tried and the one with the largest type wins; a grid with no empty place is preferred. */
function cellsIn(lines: Line[], box: Box, o: LayoutOpts): { cells: CellBox[]; cols: number } {
    let best: { cells: CellBox[]; cols: number; score: number } | null = null;
    const n = lines.length, pad = Math.min(10, box.w * 0.035);
    for (let cols = 1; cols <= Math.min(n, 4); cols++) {
        const rows = Math.ceil(n / cols), over = cols * rows - n;
        if (over >= cols) continue;
        const h = box.h / rows, pv = Math.min(3, h * 0.09);
        const places = lines.map((_, i) => {
            const r = Math.floor(i / cols), inRow = r === rows - 1 ? cols - over : cols, w = box.w / inRow;   // a shorter last row shares its width equally
            return { x: box.x + (i - r * cols) * w, y: box.y + r * h, w, h };
        });
        const fits = lines.map((l, i) => fit(l, places[i].w - 2 * pad, h - 2 * pv, o.max, o.brackets));
        const size = Math.min(...fits.map(f => f.size));
        // one size for all; the lines are broken again for it, so a short name is not broken without need
        const cells = lines.map((l, i) => ({ ...places[i], ...again(l, places[i].w - 2 * pad, h - 2 * pv, size, o.brackets, fits[i]), size }));
        const score = size * (over ? 0.85 : 1);
        if (!best || score > best.score * 1.02) best = { cells, cols, score };
    }
    return best!;
}
function again(l: Line, w: number, h: number, size: number, brackets: boolean, had: { name: string[]; leader: string[] }) {
    const f = fit(l, w, h, size, brackets);                                                 // the first (fewest lines) that reaches this size
    return f.size >= size - 0.02 ? { name: f.name, leader: f.leader } : { name: had.name, leader: had.leader };
}

type LayoutOpts = { max: number; brackets: boolean };
export type SheetOpts = { landscape: boolean; perPage: number; leader: boolean; brackets: boolean; showLimit: boolean; part: boolean; limit: number };
export const MARGIN = 8, SHEET_GAP = 6, MM_PT = 72 / 25.4;
/** How the sheets of one page share it: equal fields, side by side first on a landscape page. */
const gridFor = (n: number, landscape: boolean) => { const across = n <= 1 ? 1 : n <= 3 ? (landscape ? n : 1) : n === 4 ? 2 : landscape ? 3 : 2; return { cols: across, rows: Math.ceil(n / across) }; };

export function layout(groups: Group[], o: SheetOpts): Page[] {
    const W0 = o.landscape ? 297 : 210, H0 = o.landscape ? 210 : 297, pages: Page[] = [];
    const list = groups.filter(g => g.parts.length), per = Math.max(1, o.perPage);
    for (let i = 0; i < list.length; i += per) {
        const here = list.slice(i, i + per), { cols, rows } = gridFor(here.length, o.landscape);
        const iw = W0 - 2 * MARGIN, ih = H0 - 2 * MARGIN, h = (ih - SHEET_GAP * (rows - 1)) / rows;
        const sheets = here.map((g, k) => {
            const r = Math.floor(k / cols), inRow = r === rows - 1 ? here.length - r * cols : cols, w = (iw - SHEET_GAP * (inRow - 1)) / inRow;
            const box = { x: MARGIN + (k - r * cols) * (w + SHEET_GAP), y: MARGIN + r * (h + SHEET_GAP), w, h };
            const say = [o.part && g.of && g.of.k > 1 ? `GROUP ${g.of.n} OF ${g.of.k}` : '', o.showLimit && limitOf(g, o.limit) > 0 ? `PAX LIMIT: ${limitOf(g, o.limit)}` : ''].filter(Boolean).join('     ');
            const bh = say ? Math.max(9, Math.min(26, h * 0.13)) : 0;
            const { cells, cols: c } = cellsIn(linesOf(g, o), { ...box, h: h - bh }, { max: 34 * Math.min(1, w / 200), brackets: o.brackets });
            return { ...box, cells, cols: c, band: say ? { x: box.x, y: box.y + h - bh, w, h: bh, text: say, size: Math.min(bh * 0.58, (w - 8) / textW(say)) } : null };
        });
        pages.push({ w: W0, h: H0, sheets, cols });
    }
    return pages;
}
const CAP = 0.72;                                                                           // height of a capital, for centring
/** The lines of a cell with their baselines, the block centred in the cell. */
export function textsOf(c: CellBox): Text[] {
    const s = c.size, tall = c.name.length * LEAD * s + (c.leader.length ? GAP * s + c.leader.length * LEAD * SMALL * s : 0), x = c.x + c.w / 2, out: Text[] = [];
    let y = c.y + (c.h - tall) / 2;
    const put = (t: string, size: number, bold: boolean) => { out.push({ t, x, y: y + (LEAD * size + CAP * size) / 2, size, bold }); y += LEAD * size; };
    c.name.forEach(t => put(t, s, true));
    if (c.leader.length) { y += GAP * s; c.leader.forEach(t => put(t, s * SMALL, false)); }
    return out;
}
export const bandText = (b: NonNullable<Sheet['band']>): Text => ({ t: b.text, x: b.x + b.w / 2, y: b.y + (b.h + CAP * b.size) / 2, size: b.size, bold: true });
export const CONSTS = { LEAD, SMALL, GAP };
