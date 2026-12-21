// Menu planner → Excel (the layout of the kitchen's sheets, which the page also imports) and PDF (a page per week).
import { esc } from '@/pages/reports/reports';
import { addDays, dateOf, dayBlock, isEmpty, lines, mealLabels, weekStart, type HijriLib, type MenuDay } from './planner';

type Load = (u: string) => Promise<void>;
const EXCELJS = 'https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js';
export type Info = { title: string; note: (iso: string) => string };   // note: the miqaats and events of a date

/** each worksheet as rows of text; a merged cell has its value in the top-left one only */
export async function readWorkbook(file: File, loadScript: Load): Promise<string[][][]> {
    await loadScript(EXCELJS);
    const wb = new (window as any).ExcelJS.Workbook();
    await wb.xlsx.load(await file.arrayBuffer());
    const text = (c: any): string => {
        if (c.master && c.master.address !== c.address) return '';
        let v = c.value;
        if (v && typeof v === 'object' && !(v instanceof Date)) v = Array.isArray(v.richText) ? v.richText.map((x: any) => x.text).join('') : 'result' in v ? v.result : 'text' in v ? v.text : '';
        return v instanceof Date ? v.toISOString().slice(0, 10) : String(v ?? '');
    };
    return wb.worksheets.map((ws: any) => Array.from({ length: ws.rowCount }, (_, r) => { const row = ws.getRow(r + 1); return Array.from({ length: Math.min(14, ws.columnCount) }, (_x, c) => text(row.getCell(c + 1))); }));
}

function save(blob: Blob, name: string) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

export async function menusXlsx(days: MenuDay[], H: HijriLib, info: Info, file: string, loadScript: Load) {
    await loadScript(EXCELJS);
    const wb = new (window as any).ExcelJS.Workbook(), ws = wb.addWorksheet('MENU', { pageSetup: { paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: .3, right: .3, top: .4, bottom: .4, header: .2, footer: .2 } } });
    ws.columns = [20, 30, 32, 36, 36, 22, 34].map(width => ({ width }));
    const thin = { style: 'thin', color: { argb: 'FF9A9A9A' } }, box = { top: thin, left: thin, bottom: thin, right: thin };
    ws.mergeCells(1, 1, 1, 7); ws.getCell(1, 1).value = info.title; ws.getCell(1, 1).font = { bold: true, size: 15 }; ws.getRow(1).height = 24;
    let r = 2;
    for (const m of days) {
        const top = r;
        dayBlock(m, H, info.note(m.day)).forEach((row, i) => {
            row.forEach((v, c) => {
                const x = ws.getCell(r, c + 1); x.value = c === 0 && /^\d+$/.test(v) ? Number(v) : v; x.border = box;
                x.alignment = { vertical: c === 1 || c === 6 ? 'middle' : 'top', horizontal: c < 2 ? 'center' : 'left', wrapText: true }; x.font = { size: 11, bold: i === 0 || c === 1 };
                if (i === 0) x.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE8E1CF' } };
            });
            r++;
        });
        for (const c of [2, 7]) ws.mergeCells(top + 1, c, r - 1, c);
    }
    save(new Blob([await wb.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `${file}.xlsx`);
}

const CSS = `.mpdoc{width:194mm;background:#fff;color:#1c1917;font:9.5pt/1.32 Arial,Helvetica,sans-serif}.mpdoc h1{font:700 15pt Arial,sans-serif;margin:0 0 2px}.mpdoc .sub{font-size:10pt;margin:0 0 6px;color:#44403c}
.mpdoc table{width:100%;border-collapse:collapse;table-layout:fixed}.mpdoc th,.mpdoc td{border:1px solid #8a8178;padding:4px 6px;vertical-align:top;text-align:left;overflow-wrap:anywhere}.mpdoc thead th{background:#3f2d12;color:#fff;font-size:9.5pt}
.mpdoc tr{page-break-inside:avoid}.mpdoc td.d{width:44mm}.mpdoc td.d b{display:block;font-size:10.5pt}.mpdoc td.d span{display:block}.mpdoc td.d .q{margin-top:3px;font-size:8.5pt;font-weight:700;color:#7c4a03}.mpdoc .tea{margin-top:3px;font-size:8.5pt}`;
/** one part per week, each on its own page */
export function menusHtml(days: MenuDay[], H: HijriLib & { formatHijri: (h: any) => string }, info: Info): string[] {
    const weeks = new Map<string, MenuDay[]>();
    for (const m of days) { const w = weekStart(m.day); weeks.set(w, [...(weeks.get(w) ?? []), m]); }
    const long = (iso: string, o: Intl.DateTimeFormatOptions) => dateOf(iso).toLocaleDateString('en-GB', o);
    const cell = (s: string) => `<td>${lines(s).map(esc).join('<br>')}</td>`;
    return [...weeks].map(([w, list]) => {
        const ram = list.some(m => H.toHijri(dateOf(m.day)).month === 8), L = mealLabels(ram ? 8 : 0);
        return `<h1>${esc(info.title)}</h1><p class="sub">${long(w, { day: 'numeric', month: 'long', year: 'numeric' })} to ${long(addDays(w, 6), { day: 'numeric', month: 'long', year: 'numeric' })}</p>
<table><colgroup><col style="width:44mm"><col><col><col></colgroup><thead><tr><th>Day</th><th>${L.breakfast}</th><th>${L.lunch}</th><th>Dinner</th></tr></thead><tbody>${list.map(m => { const q = info.note(m.day); return `<tr><td class="d"><b>${long(m.day, { weekday: 'long' })}</b><span>${long(m.day, { day: 'numeric', month: 'long', year: 'numeric' })}</span><span>${esc(H.formatHijri(H.toHijri(dateOf(m.day))))}</span>${q ? `<span class="q">${esc(q)}</span>` : ''}${m.tea ? `<span class="tea">${esc(m.tea)}</span>` : ''}</td>${cell(m.breakfast)}${cell(m.lunch)}${cell(m.dinner)}</tr>`; }).join('')}</tbody></table>`;
    });
}
export async function menusPdf(days: MenuDay[], H: any, info: Info, file: string, loadScript: Load) {
    await loadScript('https://cdn.jsdelivr.net/npm/html2pdf.js@0.10.2/dist/html2pdf.bundle.min.js');
    const host = document.createElement('div');
    host.style.cssText = 'position:fixed;left:0;top:0;z-index:-1;pointer-events:none;background:#fff';
    host.innerHTML = `<style>${CSS}</style>${menusHtml(days.filter(m => !isEmpty(m)), H, info).map(h => `<div class="mpdoc">${h}</div>`).join('')}`;
    document.body.appendChild(host);
    try {
        const parts = [...host.querySelectorAll<HTMLElement>(':scope > .mpdoc')];
        let w = (window as any).html2pdf().set({ margin: [8, 8, 8, 8], filename: `${file}.pdf`, image: { type: 'jpeg', quality: 0.95 }, html2canvas: { scale: 2, scrollX: 0, scrollY: 0, backgroundColor: '#ffffff' },
            jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }, pagebreak: { mode: ['css', 'legacy'], avoid: 'tr' } }).from(parts[0]).toPdf();
        for (const el of parts.slice(1)) w = w.get('pdf').then((pdf: any) => pdf.addPage()).from(el).toContainer().toCanvas().toPdf();
        await w.save();
    } finally { host.remove(); }
}
