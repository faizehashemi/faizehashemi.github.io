// Monthly report forms ← PDF: a printed workbook (Excel → PDF) turned back into sheets (Grids) for importer.ts. Pure: the page reads the PDF
// with pdf.js and hands over, per page, the bits of text and the thin filled rectangles / lines Excel draws as cell borders.
// The borders give the cells, merged ones included: a column's horizontal borders say where its cells start, so a date centred in a merged
// block of rows lands in the block's first row — the same as reading the Excel file. A page with no header row continues the page before.

import type { Grid } from './importer';

export type PdfText = { str: string; x0: number; y0: number; x1: number; y1: number };   // top-left origin, y grows down
export type PdfBox = { x0: number; y0: number; x1: number; y1: number };
export type PdfPage = { text: PdfText[]; boxes: PdfBox[] };

function cluster(vals: number[], tol = 2.5): number[] {
    const s = [...vals].sort((a, b) => a - b), out: number[] = [];
    for (const v of s) if (!out.length || v - out[out.length - 1] > tol) out.push(v);
    return out;
}
const near = (list: number[], v: number, tol = 2.5) => list.findIndex(x => Math.abs(x - v) <= tol);
const slot = (edges: number[], v: number) => { for (let i = 0; i < edges.length - 1; i++) if (v >= edges[i] && v < edges[i + 1]) return i; return -1; };

/** one page → its table as rows of cells (merged cells: the text sits in the top-left cell), text outside the table first */
export function pageGrid(pg: PdfPage, name: string): Grid {
    const vert = pg.boxes.filter(b => b.x1 - b.x0 < 2.5 && b.y1 - b.y0 > 4);
    const horz = pg.boxes.filter(b => b.y1 - b.y0 < 2.5 && b.x1 - b.x0 > 4);
    const X = cluster(vert.map(b => (b.x0 + b.x1) / 2)), Y = cluster(horz.map(b => (b.y0 + b.y1) / 2));
    const outside: PdfText[] = [];
    if (X.length < 2 || Y.length < 2) return { name, rows: linesOf(pg.text).map(l => [l]) };
    const R = Y.length - 1, C = X.length - 1;
    // where each column's cells start: rows whose top border crosses the column
    const starts: Set<number>[] = Array.from({ length: C }, (_, j) => {
        const xm = (X[j] + X[j + 1]) / 2, set = new Set<number>([0]);
        for (const b of horz) if (b.x0 <= xm + 1 && b.x1 >= xm - 1) { const k = near(Y, (b.y0 + b.y1) / 2); if (k >= 0 && k < R) set.add(k); }
        return set;
    });
    const master = (j: number, r: number) => { while (r > 0 && !starts[j].has(r)) r--; return r; };
    // a column border drawn only on some rows (the Month / Venue row): where it is missing the cells either side are one (merged across)
    const drawn = (k: number, y: number) => vert.some(b => Math.abs((b.x0 + b.x1) / 2 - X[k]) <= 2.5 && b.y0 <= y + 1 && b.y1 >= y - 1);
    const left = (j: number, r: number) => { const y = (Y[r] + Y[r + 1]) / 2; while (j > 0 && !drawn(j, y)) j--; return j; };
    const right = (j: number, r: number) => { const y = (Y[r] + Y[r + 1]) / 2; let k = j + 1; while (k < C && !drawn(k, y)) k++; return k; };
    const bins = new Map<string, PdfText[]>();
    for (const t of pg.text) {
        if (!t.str.trim()) continue;
        const cx = (t.x0 + t.x1) / 2, cy = (t.y0 + t.y1) / 2, j = slot(X, cx), r = slot(Y, cy);
        // outside the table: only what is above it (a title); bare numbers there are dates cut by a page break, drawn hidden
        if (j < 0 || r < 0) { if (cy < Y[0] && !/^\d{1,2}$/.test(t.str.trim())) outside.push(t); continue; }
        const m = master(j, r), k = `${m}|${left(j, m)}`; bins.set(k, [...(bins.get(k) || []), t]);
    }
    const rows: string[][] = Array.from({ length: R }, () => Array(C).fill(''));
    // a date cut by the page break is still in the PDF, drawn hidden over the title or the header ("Date 12"): up to the header row,
    // a bare number in a cell that has words is dropped
    const headR = Math.min(Infinity, ...[...bins].filter(([, ts]) => ts.some(t => HEAD.test(t.str.trim()))).map(([k]) => +k.split('|')[0]));
    for (const [k, ts] of bins) {
        const [r, j] = k.split('|').map(Number);
        const bare = (t: PdfText) => /^\d{1,2}$/.test(t.str.trim());
        const keep = headR === Infinity ? ts : r < headR || (r === headR && ts.some(t => !bare(t))) ? ts.filter(t => !bare(t)) : ts;
        rows[r][j] = cellText(keep, X[right(j, r)] - X[j]);
    }
    const pre = linesOf(outside).map(l => [l]);
    return { name, rows: [...pre, ...rows] };
}

/** the text of one cell: words of a line joined by spaces; a wrapped line goes on with a space, a new line of its own with a line break */
function cellText(ts: PdfText[], width: number): string {
    const lines = groupLines(ts);
    let out = '';
    lines.forEach((l, i) => {
        const s = l.map(t => t.str.trim()).join(' ').replace(/\s+/g, ' ').trim();
        if (!s || s === '…' || s === '...') return;
        if (!out) { out = s; return; }
        const prev = lines[i - 1], w = prev ? Math.max(...prev.map(t => t.x1)) - Math.min(...prev.map(t => t.x0)) : 0;
        const wrapped = /[-,/&(]$/.test(out) || /^[-,/&)]/.test(s) || w > width * 0.62;
        out += (wrapped ? ' ' : '\n') + s;
    });
    return out;
}
function groupLines(ts: PdfText[]): PdfText[][] {
    const s = [...ts].sort((a, b) => (a.y0 + a.y1) / 2 - (b.y0 + b.y1) / 2), lines: PdfText[][] = [];
    for (const t of s) {
        const cy = (t.y0 + t.y1) / 2, last = lines[lines.length - 1];
        if (last && Math.abs((last[0].y0 + last[0].y1) / 2 - cy) < Math.max(3, (t.y1 - t.y0) * 0.45)) last.push(t); else lines.push([t]);
    }
    return lines.map(l => l.sort((a, b) => a.x0 - b.x0));
}
const linesOf = (ts: PdfText[]) => groupLines(ts).map(l => l.map(t => t.str.trim()).join(' ').trim()).filter(Boolean);

const HEAD = /^(date|sno\.?|s\.? ?no\.?|#)$/i;
const hasHeader = (g: Grid) => g.rows.slice(0, 10).some(r => r.some(c => HEAD.test(String(c).trim())));

/** the pages → sheets: a page without a header row (Date / Sno.) continues the sheet before it */
export function pdfGrids(pages: PdfPage[], file: string): Grid[] {
    const out: Grid[] = [];
    pages.forEach((pg, i) => {
        const g = pageGrid(pg, `${file} · page ${i + 1}`);
        if (!g.rows.some(r => r.some(c => String(c).trim()))) return;
        const prev = out[out.length - 1];
        if (prev && !hasHeader(g)) { prev.rows.push(...g.rows); prev.name = prev.name.replace(/(page \d+)(–\d+)?$/, `$1–${i + 1}`); return; }
        if (prev && sameSheet(prev, g)) { prev.rows.push(...g.rows.slice(headerAt(g) + 1)); prev.name = prev.name.replace(/(page \d+)(–\d+)?$/, `$1–${i + 1}`); return; }
        out.push(g);
    });
    return out;
}
/** Excel repeats the title and the header on every printed page of a long sheet: same header row = same sheet */
const headerAt = (g: Grid) => g.rows.findIndex(r => r.some(c => HEAD.test(String(c).trim())));
// the title compared by its letters only: pdf.js may give the words of an Arabic title in a different order on another page
const letters = (rows: string[][]) => rows.flat().join('').replace(/\s+/g, '').split('').sort().join('');
const sameSheet = (a: Grid, b: Grid) => { const ha = a.rows[headerAt(a)], hb = b.rows[headerAt(b)]; return !!ha && !!hb && ha.join('|') === hb.join('|') && letters(a.rows.slice(0, headerAt(a))) === letters(b.rows.slice(0, headerAt(b))); };
