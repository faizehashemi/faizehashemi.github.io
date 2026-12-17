// The sheets of the umrah groups as SVG (preview and print), PDF and Word, all drawn from layout() in groups.ts. They say only what belongs on the sheet:
// the groups, the people of each in this umrah group, the leader and the pax count; no notes, no dates, no file details.
import { CONSTS, MM_PT, bandText, textsOf, type CellBox, type Page, type Sheet, type Text } from './groups';

type Lib = { loadScript: (url: string) => Promise<unknown>; LIBS: Record<string, string> };
const INK = '#111111', NAVY = '#14213D', LINE = '#9AA3B2';
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const pad2 = (n: number) => String(n).padStart(2, '0');
export const fileName = (d = new Date()) => `Umrah groups ${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}${pad2(d.getMinutes())}`;

/** the lines between the cells of a sheet (none on its outer edge) */
function rules(s: Sheet): [number, number, number, number][] {
    const out: [number, number, number, number][] = [], bottom = s.band ? s.band.y : s.y + s.h;
    for (const c of s.cells) {
        if (c.x > s.x + 0.1) out.push([c.x, c.y, c.x, c.y + c.h]);
        if (c.y > s.y + 0.1 && c.x < s.x + 0.1) out.push([s.x, c.y, s.x + s.w, c.y]);
    }
    return out.filter(l => l[1] < bottom + 0.1);
}

export function pageSvg(p: Page): string {
    const f = (n: number) => n.toFixed(2);
    const text = (t: Text, fill: string) => `<text x="${f(t.x)}" y="${f(t.y)}" font-size="${f(t.size)}" font-weight="${t.bold ? 700 : 400}" fill="${fill}" text-anchor="middle">${esc(t.t)}</text>`;
    const body = p.sheets.map(s => [
        s.band ? `<rect x="${f(s.band.x)}" y="${f(s.band.y)}" width="${f(s.band.w)}" height="${f(s.band.h)}" fill="${NAVY}"/>${text(bandText(s.band), '#fff')}` : '',
        ...rules(s).map(l => `<line x1="${f(l[0])}" y1="${f(l[1])}" x2="${f(l[2])}" y2="${f(l[3])}" stroke="${LINE}" stroke-width=".3"/>`),
        ...s.cells.flatMap(c => textsOf(c).map(t => text(t, INK))),
        `<rect x="${f(s.x)}" y="${f(s.y)}" width="${f(s.w)}" height="${f(s.h)}" fill="none" stroke="${NAVY}" stroke-width=".7"/>`,
    ].join('')).join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${p.w} ${p.h}" font-family="Arial, Helvetica, sans-serif">${body}</svg>`;
}

/** Print the sheets from a hidden frame: one page each, the paper turned the way the sheets are. */
export function printPages(pages: Page[]) {
    const { w, h } = pages[0];
    document.getElementById('groupsPrint')?.remove();
    const fr = document.createElement('iframe');
    fr.id = 'groupsPrint'; fr.setAttribute('aria-hidden', 'true'); fr.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0';
    document.body.appendChild(fr);
    const d = fr.contentDocument!;
    d.open();
    d.write(`<!doctype html><html><head><meta charset="utf-8"><title>${fileName()}</title><style>@page{size:${w}mm ${h}mm;margin:0}html,body{margin:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}
        svg{display:block;width:${w}mm;height:${h - 0.2}mm;break-after:page}svg:last-child{break-after:auto}</style></head><body>${pages.map(pageSvg).join('')}</body></html>`);
    d.close();
    setTimeout(() => { fr.contentWindow!.focus(); fr.contentWindow!.print(); }, 200);
}

export async function makePdf(pages: Page[], lib: Lib) {
    try { await lib.loadScript(lib.LIBS.jspdf); } catch { /* said below */ }
    const J = (window as any).jspdf?.jsPDF;
    if (!J) throw new Error('The PDF could not be made: no connection.');
    const o = (p: Page) => (p.w > p.h ? 'landscape' : 'portrait');
    const doc = new J({ orientation: o(pages[0]), unit: 'mm', format: 'a4' });
    const put = (t: Text, color: string) => { doc.setFont('helvetica', t.bold ? 'bold' : 'normal'); doc.setFontSize(t.size * MM_PT); doc.setTextColor(color); doc.text(t.t.replace(/\u00a0/g, ' '), t.x, t.y, { align: 'center' }); };
    pages.forEach((p, i) => {
        if (i) doc.addPage('a4', o(p));
        for (const s of p.sheets) {
            if (s.band) { doc.setFillColor(NAVY); doc.rect(s.band.x, s.band.y, s.band.w, s.band.h, 'F'); put(bandText(s.band), '#FFFFFF'); }
            doc.setDrawColor(LINE); doc.setLineWidth(0.3); for (const l of rules(s)) doc.line(...l);
            for (const c of s.cells) for (const t of textsOf(c)) put(t, INK);
            doc.setDrawColor(NAVY); doc.setLineWidth(0.7); doc.rect(s.x, s.y, s.w, s.h);
        }
    });
    return doc;
}
export async function downloadPdf(pages: Page[], lib: Lib) { (await makePdf(pages, lib)).save(`${fileName()}.pdf`); }

/* ===== Word: the sheets that stand side by side are one table with fixed heights (no table inside a table: Word and LibreOffice draw those differently),
   so the page is filled as in the PDF and every word can still be edited ===== */
export function makeDocx(pages: Page[], D: any) {
    const tw = (mm: number) => Math.round(mm * 56.6929), hp = (mm: number) => Math.max(2, Math.round(mm * MM_PT * 2));
    const hex = (c: string) => c.slice(1), none = { style: D.BorderStyle.NONE, size: 0, color: 'auto' };
    const flat = { top: 0, bottom: 0, left: 0, right: 0 };
    const para = (t: string, size: number, bold: boolean, color: string, before = 0) => new D.Paragraph({
        alignment: D.AlignmentType.CENTER, spacing: { before: tw(before), after: 0, line: tw(size * CONSTS.LEAD), lineRule: 'exact' },
        children: [new D.TextRun({ text: t, bold, size: hp(size), font: 'Arial', color: hex(color) })] });
    const tiny = () => new D.Paragraph({ spacing: { before: 0, after: 0, line: 20, lineRule: 'exact' }, children: [] });
    const edge = { style: D.BorderStyle.SINGLE, size: 16, color: hex(NAVY) }, thin = { style: D.BorderStyle.SINGLE, size: 4, color: hex(LINE) };
    const inCell = (c: CellBox) => [...c.name.map(t => para(t, c.size, true, INK)), ...c.leader.map((t, i) => para(t, c.size * CONSTS.SMALL, false, INK, i ? 0 : c.size * CONSTS.GAP))];

    type Field = { x: number; y: number; w: number; h: number; borders: any; children: any[]; fill?: string };
    function fields(s: Sheet): Field[] {
        const bottom = s.y + s.h, near = (a: number, b: number) => Math.abs(a - b) < 0.1;
        const borders = (c: { x: number; y: number; w: number; h: number }) => ({ top: near(c.y, s.y) ? edge : thin, left: near(c.x, s.x) ? edge : thin, right: near(c.x + c.w, s.x + s.w) ? edge : thin, bottom: near(c.y + c.h, bottom) ? edge : thin });
        const out: Field[] = s.cells.map(c => ({ x: c.x, y: c.y, w: c.w, h: c.h, borders: borders(c), children: inCell(c) }));
        if (s.band) out.push({ ...s.band, borders: { top: edge, bottom: edge, left: edge, right: edge }, children: [para(s.band.text, s.band.size, true, '#FFFFFF')], fill: hex(NAVY) });
        return out;
    }
    /** one row of sheets: every edge of every field is a line of the table, and a field takes the rows and columns between its edges */
    function table(sheets: Sheet[]) {
        const all = sheets.flatMap(fields), top = sheets[0].y, h = sheets[0].h;
        sheets.slice(1).forEach((s, i) => { const p = sheets[i]; all.push({ x: p.x + p.w, y: top, w: s.x - p.x - p.w, h, borders: { top: none, bottom: none, left: edge, right: edge }, children: [tiny()] }); });
        const cuts = (v: number[]) => v.sort((a, b) => a - b).filter((x, i, l) => !i || x - l[i - 1] > 0.05);
        const xs = cuts(all.flatMap(f => [f.x, f.x + f.w])), ys = cuts(all.flatMap(f => [f.y, f.y + f.h]));
        const at = (l: number[], v: number) => l.reduce((b, x, i) => (Math.abs(x - v) < Math.abs(l[b] - v) ? i : b), 0);
        const widths = xs.slice(1).map((x, i) => tw(x) - tw(xs[i])), short = (h - 1.5) / h;                           // a little lower than the space, so Word never starts another page
        const rows = ys.slice(1).map((y, r) => new D.TableRow({ cantSplit: true, height: { value: Math.round(tw(y - ys[r]) * short), rule: D.HeightRule.EXACT },
            children: all.filter(f => at(ys, f.y) === r).sort((a, b) => a.x - b.x).map(f => {
                const c0 = at(xs, f.x), c1 = at(xs, f.x + f.w), rs = at(ys, f.y + f.h) - r;
                return new D.TableCell({ ...(c1 - c0 > 1 ? { columnSpan: c1 - c0 } : {}), ...(rs > 1 ? { rowSpan: rs } : {}), width: { size: widths.slice(c0, c1).reduce((a, b) => a + b, 0), type: D.WidthType.DXA }, margins: flat,
                    verticalAlign: D.VerticalAlign.CENTER, borders: f.borders, ...(f.fill ? { shading: { type: D.ShadingType.CLEAR, fill: f.fill, color: 'auto' } } : {}), children: f.children });
            }) }));
        return new D.Table({ layout: D.TableLayoutType.FIXED, width: { size: widths.reduce((a, b) => a + b, 0), type: D.WidthType.DXA }, columnWidths: widths, margins: flat, rows });
    }
    function pageBody(p: Page): any[] {
        const rows = new Map<string, Sheet[]>();
        for (const s of p.sheets) { const k = s.y.toFixed(2); rows.set(k, [...(rows.get(k) || []), s]); }
        const list = [...rows.values()];
        return list.flatMap((r, i) => (i ? [new D.Paragraph({ spacing: { before: 0, after: 0, line: tw(r[0].y - list[i - 1][0].y - list[i - 1][0].h), lineRule: 'exact' }, children: [] }), table(r)] : [table(r)]));
    }
    return new D.Document({
        styles: { default: { document: { run: { size: 2, font: 'Arial' }, paragraph: { spacing: { before: 0, after: 0, line: 20, lineRule: 'exact' } } } } },
        sections: pages.map(p => ({
            properties: { page: { size: { width: tw(Math.min(p.w, p.h)), height: tw(Math.max(p.w, p.h)), orientation: p.w > p.h ? D.PageOrientation.LANDSCAPE : D.PageOrientation.PORTRAIT },
                margin: { top: tw(p.sheets[0].y), bottom: tw(p.sheets[0].y - 1), left: tw(p.sheets[0].x), right: tw(p.sheets[0].x - 1), header: 0, footer: 0 } } },
            children: [...pageBody(p), tiny()],
        })),
    });
}
export async function downloadDocx(pages: Page[], lib: Lib) {
    try { await Promise.all([lib.loadScript(lib.LIBS.docx), lib.loadScript(lib.LIBS.fileSaver)]); } catch { /* said below */ }
    const w: any = window;
    if (!(w.docx && w.saveAs)) throw new Error('The Word file could not be made: no connection.');
    w.saveAs(await w.docx.Packer.toBlob(makeDocx(pages, w.docx)), `${fileName()}.docx`);
}
