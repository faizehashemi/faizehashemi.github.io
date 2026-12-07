// Monthly report forms → downloads: Excel (ExcelJS) and PDF (html2pdf: the page drawn as a picture, so Arabic keeps its shaping).
// English in Garamond (EB Garamond on the web, Garamond in Excel), Arabic in Al-Kanz (pms/assets/fonts/AlKanz.ttf; "AL-KANZ" in Excel).

import { esc } from '@/pages/reports/reports';
import { VENUE_AR, cell, dayGroup, dayRows, feText, summarize, type Auto, type FormData, type FormDef, type Row } from './monthly';

const KANZ_URL = new URL('../../assets/fonts/AlKanz.ttf', import.meta.url).href;
export const KANZ_FACE = `@font-face{font-family:"AlKanzAr";src:local("AL-KANZ"),url("${KANZ_URL}") format("truetype");unicode-range:U+0600-06FF,U+0750-077F,U+08A0-08FF,U+FB50-FDFF,U+FE70-FEFF;font-display:swap}`;
/** the type of these pages: Arabic letters in Al-Kanz, the rest in Garamond */
export const FONT = '"AlKanzAr", "EB Garamond", Garamond, Georgia, serif';
const GARAMOND = 'https://fonts.googleapis.com/css2?family=EB+Garamond:ital,wght@0,400;0,600;0,700;1,400&display=swap';
export function ensureFonts() {
    if (typeof document === 'undefined' || document.getElementById('mr-fonts')) return;
    const st = document.createElement('style'); st.id = 'mr-fonts'; st.textContent = KANZ_FACE; document.head.appendChild(st);
    const ln = document.createElement('link'); ln.rel = 'stylesheet'; ln.href = GARAMOND; document.head.appendChild(ln);
}
const hasAr = (s: string) => /[؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿]/.test(s);

/** a table to download: `null` in a cell = that cell continues the one above (merged); the first column says where a day starts */
export type Sheet = { name: string; title: string; ar: string; site: string; venueAr: string; month: string; monthAr: string; range: string; hue: string; head: string[]; rows: (string | null)[][]; foot: string[]; num?: number[] };
export type MonthInfoLite = { n: number; y: number; label: string; ar: string; key: string; days: { d: number; iso: string }[] };

// Misri Hijri dates only: a day is "12 Jumada al-Ukhra", the month "1 – 29 Jumada al-Ukhra 1448H"
const rangeOf = (info: MonthInfoLite) => `1 – ${info.n} ${info.label}`;
const dayLabel = (info: MonthInfoLite, d: number) => `${d} ${info.label.replace(/\s*\d+H$/, '')}`;

export function formSheet(def: FormDef, siteId: string, siteLabel: string, info: MonthInfoLite, data: FormData, auto: Auto | undefined): Sheet {
    const rows: (string | null)[][] = [];
    if (def.shape === 'day') for (const x of info.days) rows.push([dayLabel(info, x.d), ...def.cols.map(c => cell(data, auto, x.d, c.key).v)]);
    else if (def.shape === 'daylist') for (const x of info.days) {
        const r = dayRows(data, auto, x.d).rows, g = def.dayGroups ? dayGroup(data, x.d) : null;
        (r.length ? r : [{} as Row]).forEach((row, i) => rows.push([i === 0 ? dayLabel(info, x.d) : null, ...def.cols.map(c => {
            if (!g || c.key !== 'groups') return row[c.key] || '';
            return i > 0 ? null : [g.v, g.fe && g.fe.m + g.fe.e ? feText(g.fe) : ''].filter(Boolean).join('\n');   // one cell for the day
        })]));
    }
    else (data.items || []).filter(r => Object.values(r || {}).some(v => String(v).trim())).forEach((r, i) => rows.push([String(i + 1), ...def.cols.map(c => r[c.key] || '')]));
    const sums = summarize(def, data, auto, info.n);
    return {
        name: `${siteLabel} ${def.title}`.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31), title: def.title, ar: def.ar, site: siteLabel, venueAr: VENUE_AR[siteId] || '', month: info.label, monthAr: `${info.ar} ${info.y}`, range: rangeOf(info), hue: def.hue,
        head: [def.shape === 'list' ? '#' : 'Date', ...def.cols.map(c => c.label)], rows, foot: def.metrics.map(m => `${(sums[m.key] ?? 0).toLocaleString('en-US')} ${m.label}`),
        num: def.cols.map((c, i) => (c.kind === 'num' ? i + 1 : -1)).filter(i => i > 0),
    };
}
export function summarySheet(info: MonthInfoLite, sites: { label: string }[], rows: { title: string; ar: string; metrics: { label: string; v: (number | null)[] }[] }[]): Sheet {
    const out: (string | null)[][] = [];
    for (const r of rows) r.metrics.forEach((m, i) => out.push([i === 0 ? `${r.title}\n${r.ar}` : null, m.label, ...m.v.map(x => (x == null ? '—' : x.toLocaleString('en-US'))), m.v.reduce<number>((s, x) => s + (x || 0), 0).toLocaleString('en-US')]));
    return { name: 'Summary', title: 'Monthly report — summary', ar: 'الخلاصة الشهرية', site: sites.map(s => s.label).join(' & '), venueAr: 'مكة المكرمة · المدينة المنورة', month: info.label, monthAr: `${info.ar} ${info.y}`, range: rangeOf(info), hue: '#7c5a1c',
        head: ['Form', 'Figure', ...sites.map(s => s.label), 'Combined'], rows: out, foot: [], num: [2, 3, 4] };
}

const safe = (s: string) => s.replace(/[\\/:*?"<>|]+/g, '-');
function save(blob: Blob, name: string) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = safe(name);
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

/** Excel: one worksheet per sheet, title block, coloured header, merged date cells, Garamond / AL-KANZ */
export async function downloadXlsx(sheets: Sheet[], file: string, loadScript: (u: string) => Promise<void>) {
    await loadScript('https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js');
    const EX = (window as any).ExcelJS, wb = new EX.Workbook();
    wb.creator = 'Faiz E Hashemi PMS';
    const font = (s: string, extra: Record<string, unknown> = {}) => ({ name: hasAr(s) ? 'AL-KANZ' : 'Garamond', size: hasAr(s) ? 13 : 11, ...extra });
    const thin = { style: 'thin', color: { argb: 'FF8A8178' } }, box = { top: thin, left: thin, bottom: thin, right: thin };
    const used = new Set<string>();
    for (const sh of sheets) {
        let name = sh.name || 'Sheet', k = 2; while (used.has(name)) name = `${sh.name.slice(0, 28)} ${k++}`; used.add(name);
        const ws = wb.addWorksheet(name, { pageSetup: { paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: .3, right: .3, top: .4, bottom: .4, header: .2, footer: .2 } }, views: [{ state: 'frozen', ySplit: 5 }] });
        const W = sh.head.length, argb = 'FF' + sh.hue.replace('#', '').toUpperCase();
        const line = (r: number, text: string, f: Record<string, unknown>, align: 'left' | 'right' = 'left') => { ws.mergeCells(r, 1, r, W); const c = ws.getCell(r, 1); c.value = text; c.font = font(text, f); c.alignment = { horizontal: hasAr(text) ? 'right' : align, vertical: 'middle', readingOrder: hasAr(text) ? 'rtl' : 'ltr' }; };
        line(1, sh.title, { bold: true, size: 18, color: { argb } });
        line(2, sh.ar, { size: 16 });
        line(3, `Faiz e Hashemi · ${sh.site} · ${sh.month} · ${sh.monthAr} · ${sh.range}`, { size: 11, color: { argb: 'FF57534E' } });
        ws.getRow(1).height = 26; ws.getRow(2).height = 24;
        const hr = ws.getRow(5); hr.values = sh.head; hr.height = 22;
        hr.eachCell((c: any) => { c.font = font(String(c.value), { bold: true, color: { argb: 'FFFFFFFF' } }); c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb } }; c.border = box; c.alignment = { vertical: 'middle', wrapText: true, horizontal: hasAr(String(c.value)) ? 'right' : 'left' }; });
        let r = 6;
        const start: number[] = sh.head.map(() => 6);
        sh.rows.forEach((row, i) => {
            const xr = ws.getRow(r);
            row.forEach((v, j) => {
                const c = xr.getCell(j + 1);
                if (v !== null) { const isNum = sh.num?.includes(j) && v !== '' && !Number.isNaN(Number(String(v).replace(/,/g, ''))); c.value = isNum ? Number(String(v).replace(/,/g, '')) : v; }
                c.font = font(String(v ?? ''), j === 0 ? { bold: true } : {}); c.border = box;
                c.alignment = { vertical: 'top', wrapText: true, horizontal: hasAr(String(v ?? '')) ? 'right' : sh.num?.includes(j) ? 'right' : 'left', readingOrder: hasAr(String(v ?? '')) ? 'rtl' : 'ltr' };
                if (i % 2 === 1) c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF7F3EA' } };
            });
            const lines = Math.max(1, ...row.map(v => String(v ?? '').split('\n').length)); if (lines > 1) xr.height = 16 * lines;
            row.forEach((v, j) => {   // a cell followed by nulls is merged down over them
                if (v !== null) start[j] = r;
                if (sh.rows[i + 1]?.[j] !== null && r > start[j]) { ws.mergeCells(start[j], j + 1, r, j + 1); const c = ws.getCell(start[j], j + 1); c.alignment = { ...c.alignment, vertical: 'middle' }; }
            });
            r++;
        });
        if (sh.foot.length) { r++; line(r, sh.foot.join('   ·   '), { bold: true }); }
        ws.columns.forEach((col: any, i: number) => { let w = 10; col.eachCell?.({ includeEmpty: false }, (c: any) => { if (Number(c.row) < 5) return; for (const s of String(c.value ?? '').split('\n')) w = Math.max(w, Math.min(48, s.length + 3)); }); col.width = i === 0 ? Math.max(w, 16) : w; });
    }
    save(new Blob([await wb.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), file + '.xlsx');
}

/** the A4 page(s) of the sheets as HTML (also what the PDF is drawn from) */
export function sheetsHtml(sheets: Sheet[]) {
    // mixed Arabic and English: each word is its own element, so the PDF drawing (html2canvas) puts every word where the browser laid it out
    // (one text node of mixed directions gets its English words drawn over the Arabic)
    const words = (line: string) => line.split(/(\s+)/).map(w => (!w || /^\s+$/.test(w) ? w : `<span class="w">${esc(w)}</span>`)).join('');
    const nl = (v: string) => (hasAr(v) ? v.split('\n').map(words).join('<br>') : esc(v).replace(/\n/g, '<br>'));
    return sheets.map((sh, k) => {
        const body = sh.rows.map((row, i) => {
            const span = (j: number) => { let n = 1; while (sh.rows[i + n]?.[j] === null) n++; return n > 1 ? ` rowspan="${n}"` : ''; };
            return `<tr${i % 2 ? ' class="z"' : ''}>${row.map((v, j) => (v === null ? '' : j === 0 ? `<th${span(0)}>${nl(v)}</th>` : `<td${span(j)} class="${sh.num?.includes(j) ? 'n' : ''}${hasAr(v) ? ' ar' : ''}">${nl(v)}</td>`)).join('')}</tr>`;
        }).join('');
        return `<section class="sheet"${k ? ' style="page-break-before:always"' : ''}>
<div class="top" style="border-color:${sh.hue}"><div><h1 style="color:${sh.hue}">${esc(sh.title)}</h1><div class="arh">${nl(sh.ar)}</div></div>
<div class="r"><div class="arh">${nl(sh.venueAr)}</div><b>${esc(sh.month)}</b><div class="arh">${nl(sh.monthAr)}</div></div></div>
<div class="meta">Faiz e Hashemi · ${esc(sh.site)} · ${esc(sh.range)}</div>
<table><thead><tr>${sh.head.map(h => `<th style="background:${sh.hue}">${nl(h)}</th>`).join('')}</tr></thead><tbody>${body || `<tr><td colspan="${sh.head.length}">Nothing entered.</td></tr>`}</tbody></table>
${sh.foot.length ? `<div class="sum">${sh.foot.map(f => `<span>${esc(f)}</span>`).join('')}</div>` : ''}</section>`;
    }).join('');
}
export const SHEET_CSS = `.mrdoc{font:11pt/1.35 ${FONT};color:#1c1917;background:#fff;width:190mm;padding:0}
.mrdoc h1{font:700 19pt ${FONT};margin:0}.mrdoc .arh{font:400 16pt ${FONT};direction:rtl}.mrdoc .top{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:3px solid;padding-bottom:4px;margin-bottom:4px}
.mrdoc .r{text-align:right}.mrdoc .meta{font-size:10pt;color:#57534e;margin:2px 0 8px}.mrdoc table{width:100%;border-collapse:collapse}
.mrdoc th,.mrdoc td{border:1px solid #a8a29e;padding:3px 6px;vertical-align:top;text-align:left}.mrdoc thead th{color:#fff}.mrdoc tbody th{white-space:pre-line;width:40mm;font-weight:700}
.mrdoc tr.z td{background:#faf6ee}.mrdoc td[rowspan]{vertical-align:middle;background:#fff;text-align:center;white-space:pre-line}.mrdoc .w{display:inline-block;white-space:pre}.mrdoc td.n{text-align:right}.mrdoc td.ar{text-align:right;direction:rtl;font-size:13pt}.mrdoc tr{page-break-inside:avoid}.mrdoc .sum{margin-top:8px;display:flex;flex-wrap:wrap;gap:16px;font-weight:700}`;

/** PDF: the sheets drawn on A4 pages and downloaded */
export async function downloadPdf(sheets: Sheet[], file: string, loadScript: (u: string) => Promise<void>) {
    ensureFonts();
    await loadScript('https://cdn.jsdelivr.net/npm/html2pdf.js@0.10.2/dist/html2pdf.bundle.min.js');
    const host = document.createElement('div');
    host.style.cssText = 'position:fixed;left:0;top:0;z-index:-1;pointer-events:none;background:#fff';
    host.innerHTML = `<style>${SHEET_CSS}</style><div class="mrdoc">${sheetsHtml(sheets)}</div>`;
    document.body.appendChild(host);
    try {
        try { await document.fonts.load(`16px "AlKanzAr"`, 'ابت'); await document.fonts.load(`16px "EB Garamond"`); await document.fonts.ready; } catch { /* draw with what is there */ }
        await (window as any).html2pdf().set({
            margin: [8, 10, 10, 10], filename: safe(file + '.pdf'), image: { type: 'jpeg', quality: 0.95 },
            html2canvas: { scale: 2, useCORS: true, scrollX: 0, scrollY: 0, backgroundColor: '#ffffff' },
            jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }, pagebreak: { mode: ['css', 'legacy'], avoid: 'tr' },
        }).from(host.querySelector('.mrdoc')).save();
    } finally { host.remove(); }
}

/** the whole preview page (View): the same sheets and styles as the PDF, each A4 page on a grey desk */
export function previewHtml(sheets: Sheet[]) {
    return `<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="${GARAMOND}"><style>${KANZ_FACE}${SHEET_CSS}
body{margin:0;background:#e7e5e4;padding:18px 0}.mrdoc{margin:0 auto;background:transparent;width:210mm}
.mrdoc .sheet{background:#fff;padding:8mm 10mm 10mm;box-shadow:0 2px 12px rgba(0,0,0,.18);margin:0 auto 18px;min-height:277mm;box-sizing:border-box}</style></head>
<body><div class="mrdoc">${sheetsHtml(sheets)}</div></body></html>`;
}
