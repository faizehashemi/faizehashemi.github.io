// Monthly report forms → downloads: Excel (ExcelJS) and PDF (html2pdf: the page drawn as a picture, so Arabic keeps its shaping).
// English in Garamond (EB Garamond on the web, Garamond in Excel), Arabic in Al-Kanz (pms/assets/fonts/AlKanz.ttf; "AL-KANZ" in Excel).

import { esc } from '@/pages/reports/reports';
import { VENUE_AR, cell, dayGroup, dayRows, summarize, type Auto, type FormData, type FormDef, type Row } from './monthly';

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
export type Sheet = { name: string; title: string; ar: string; site: string; venueAr: string; month: string; monthAr: string; range: string; hue: string; head: string[]; rows: (string | null)[][]; foot: string[]; num?: number[];
    sr?: boolean;   // the first column is a serial number (Sr. No.): kept narrow
    pics?: { n: string; src: string }[];   // photos sent with rows (public form 1), under the table in View / PDF (not in Excel)
    cover?: { sites: { en: string; ar: string }[]; contents: string[] } };   // a front page instead of a table
export type MonthInfoLite = { n: number; y: number; label: string; ar: string; key: string; days: { d: number; iso: string }[] };

// Misri Hijri dates only: a day is "12 Jumada al-Ukhra", the month "1 – 29 Jumada al-Ukhra 1448H"
const rangeOf = (info: MonthInfoLite) => `1 – ${info.n} ${info.label}`;
const dayLabel = (info: MonthInfoLite, d: number) => `${d} ${info.label.replace(/\s*\d+H$/, '')}`;

export function formSheet(def: FormDef, siteId: string, siteLabel: string, info: MonthInfoLite, data: FormData, auto: Auto | undefined, photos?: Record<number, string[]>): Sheet {
    const rows: (string | null)[][] = [], pics: { n: string; src: string }[] = [];
    const has = (v: unknown) => String(v ?? '').trim() !== '';
    // a day with nothing written is left out of the files
    if (def.shape === 'day') for (const x of info.days) { const v = def.cols.map(c => cell(data, auto, x.d, c.key).v); if (v.some(has)) rows.push([dayLabel(info, x.d), ...v]); }
    else if (def.shape === 'daylist') for (const x of info.days) {
        const r = dayRows(data, auto, x.d).rows.filter(row => def.cols.some(c => has(row[c.key]))), g = def.dayGroups ? dayGroup(data, x.d) : null;
        if (!r.length && !(g && has(g.v))) continue;
        (r.length ? r : [{} as Row]).forEach((row, i) => rows.push([i === 0 ? dayLabel(info, x.d) : null, ...def.cols.map(c => {
            if (!g || c.key !== 'groups') return row[c.key] || '';
            return i > 0 ? null : g.v;   // one cell for the day
        })]));
    }
    else (data.items || []).filter(r => Object.entries(r || {}).some(([k, v]) => !['sid', 'photos', 'at'].includes(k) && String(v).trim())).forEach((r, i) => {
        rows.push([String(i + 1), ...def.cols.map(c => r[c.key] || '')]);
        for (const src of (r.sid && photos?.[Number(r.sid)]) || []) pics.push({ n: String(i + 1), src });
    });
    const sums = summarize(def, data, auto, info.n);
    return {
        name: `${siteLabel} ${def.title}`.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31), title: def.title, ar: def.ar, site: siteLabel, venueAr: VENUE_AR[siteId] || '', month: info.label, monthAr: `${info.ar} ${info.y}`, range: rangeOf(info), hue: def.hue,
        head: [def.shape === 'list' ? 'Sr. No.' : 'Date', ...def.cols.map(c => c.label)], rows, sr: def.shape === 'list', foot: def.metrics.map(m => `${(sums[m.key] ?? 0).toLocaleString('en-US')} ${m.label}`),
        num: def.cols.map((c, i) => (c.kind === 'num' ? i + 1 : -1)).filter(i => i > 0), ...(pics.length ? { pics } : {}),
    };
}
export function summarySheet(info: MonthInfoLite, sites: { label: string }[], rows: { title: string; ar: string; metrics: { label: string; v: (number | null)[] }[] }[]): Sheet {
    const out: (string | null)[][] = [];
    for (const r of rows) r.metrics.forEach((m, i) => out.push([i === 0 ? `${r.title}\n${r.ar}` : null, m.label, ...m.v.map(x => (x == null ? '—' : x.toLocaleString('en-US'))), m.v.reduce<number>((s, x) => s + (x || 0), 0).toLocaleString('en-US')]));
    return { name: 'Summary', title: 'Monthly report — summary', ar: 'الخلاصة الشهرية', site: sites.map(s => s.label).join(' & '), venueAr: 'مكة المكرمة · المدينة المنورة', month: info.label, monthAr: `${info.ar} ${info.y}`, range: rangeOf(info), hue: '#7c5a1c',
        head: ['Form', 'Figure', ...sites.map(s => s.label), 'Combined'], rows: out, foot: [], num: [2, 3, 4] };
}

export const SITE_EN: Record<string, string> = { makkah: 'Makkah al-Mukarramah', medina: 'Madinah al-Munawwarah' };
/** the front page of a report: the site(s), the month, what is inside */
export function coverSheet(info: MonthInfoLite, siteIds: string[], contents: string[]): Sheet {
    return { name: siteIds.length > 1 ? 'Cover' : `Cover ${siteIds[0] === 'makkah' ? 'Makkah' : 'Madina'}`, title: 'Monthly Report', ar: 'التقرير الشهري', site: siteIds.map(s => SITE_EN[s] || s).join(' & '), venueAr: siteIds.map(s => VENUE_AR[s] || '').join(' · '),
        month: info.label, monthAr: `${info.ar} ${info.y}`, range: rangeOf(info), hue: '#0b1020', head: [], rows: [], foot: [],
        cover: { sites: siteIds.map(s => ({ en: SITE_EN[s] || s, ar: VENUE_AR[s] || '' })), contents } };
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
    const gold = { argb: 'FFC9A54A' }, navy = { argb: 'FF0B1020' };
    for (const sh of sheets) {
        let name = sh.name || 'Sheet', k = 2; while (used.has(name)) name = `${sh.name.slice(0, 28)} ${k++}`; used.add(name);
        if (sh.cover) {   // the front page: navy, gold letters, centred
            const ws = wb.addWorksheet(name, { pageSetup: { paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 1 }, views: [{ showGridLines: false }] });
            ws.columns = Array.from({ length: 8 }, () => ({ width: 12 }));
            const lines: [string, Record<string, unknown>, number][] = [['', {}, 30], ['✦  ✦  ✦', { size: 16, color: gold }, 30], ['FAIZ E HASHEMI', { size: 30, bold: true, color: gold }, 48], ['', {}, 14],
                [sh.title.toUpperCase(), { size: 24, color: { argb: 'FFFFFFFF' } }, 40], [sh.ar, { size: 24, color: { argb: 'FFFFFFFF' } }, 40], ['', {}, 20],
                ...sh.cover.sites.flatMap(x => [[x.en, { size: 22, bold: true, color: gold }, 34], [x.ar, { size: 22, color: gold }, 34]] as [string, Record<string, unknown>, number][]), ['', {}, 20],
                [sh.month, { size: 20, color: { argb: 'FFFFFFFF' } }, 32], [sh.monthAr, { size: 20, color: { argb: 'FFFFFFFF' } }, 32], [sh.range, { size: 12, italic: true, color: { argb: 'FFD6D3D1' } }, 22], ['', {}, 20],
                ...sh.cover.contents.map(c => [c, { size: 12, color: { argb: 'FFE7E5E4' } }, 20] as [string, Record<string, unknown>, number]), ['', {}, 20], ['✦  ✦  ✦', { size: 16, color: gold }, 30], ['', {}, 30]];
            lines.forEach(([text, f, h], i) => { const r = i + 1; ws.mergeCells(r, 1, r, 8); const c = ws.getCell(r, 1); c.value = text; c.font = font(text, f); c.alignment = { horizontal: 'center', vertical: 'middle', readingOrder: hasAr(text) ? 'rtl' : 'ltr' }; ws.getRow(r).height = h;
                for (let j = 1; j <= 8; j++) ws.getCell(r, j).fill = { type: 'pattern', pattern: 'solid', fgColor: navy }; });
            continue;
        }
        const ws = wb.addWorksheet(name, { pageSetup: { paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: .3, right: .3, top: .4, bottom: .4, header: .2, footer: .2 } }, views: [{ state: 'frozen', ySplit: 5 }] });
        const W = sh.head.length, argb = 'FF' + sh.hue.replace('#', '').toUpperCase();
        const line = (r: number, text: string, f: Record<string, unknown>, align: 'left' | 'right' = 'left') => { ws.mergeCells(r, 1, r, W); const c = ws.getCell(r, 1); c.value = text; c.font = font(text, f); c.alignment = { horizontal: hasAr(text) ? 'right' : align, vertical: 'middle', readingOrder: hasAr(text) ? 'rtl' : 'ltr' }; };
        line(1, sh.title, { bold: true, size: 18, color: { argb } });
        line(2, sh.ar, { size: 16 });
        line(3, `Faiz e Hashemi · ${sh.site} · ${sh.month} · ${sh.monthAr} · ${sh.range}`, { size: 11, color: { argb: 'FF57534E' } });
        ws.getRow(1).height = 26; ws.getRow(2).height = 24;
        const hr = ws.getRow(5); hr.values = sh.head; hr.height = 22;
        hr.eachCell((c: any) => { c.font = font(String(c.value), { bold: true, color: { argb: 'FFFFFFFF' } }); c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb } }; c.border = box; c.alignment = { vertical: 'middle', wrapText: true, horizontal: 'center' }; });
        let r = 6;
        const start: number[] = sh.head.map(() => 6);
        sh.rows.forEach((row, i) => {
            const xr = ws.getRow(r);
            row.forEach((v, j) => {
                const c = xr.getCell(j + 1);
                if (v !== null) { const isNum = sh.num?.includes(j) && v !== '' && !Number.isNaN(Number(String(v).replace(/,/g, ''))); c.value = isNum ? Number(String(v).replace(/,/g, '')) : v; }
                c.font = font(String(v ?? ''), j === 0 ? { bold: true } : {}); c.border = box;
                c.alignment = { vertical: 'middle', wrapText: true, horizontal: 'center', readingOrder: hasAr(String(v ?? '')) ? 'rtl' : 'ltr' };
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
        ws.columns.forEach((col: any, i: number) => { let w = 10; col.eachCell?.({ includeEmpty: false }, (c: any) => { if (Number(c.row) < 5) return; for (const s of String(c.value ?? '').split('\n')) w = Math.max(w, Math.min(48, s.length + 3)); }); col.width = i === 0 ? (sh.sr ? 8 : Math.max(w, 16)) : w; });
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
        const brk = k ? ' style="page-break-before:always"' : '';
        if (sh.cover) return `<section class="sheet cover"${brk}><div class="frame"><div class="in">
<div class="orn">✦ &nbsp;✦ &nbsp;✦</div><div class="org">Faiz e Hashemi</div><div class="rule"></div>
<h1>${esc(sh.title)}</h1><div class="arh big">${nl(sh.ar)}</div>
<div class="sites">${sh.cover.sites.map(x => `<div class="site">${esc(x.en)}</div><div class="arh">${nl(x.ar)}</div>`).join('<div class="amp">&amp;</div>')}</div>
<div class="rule"></div><div class="month">${esc(sh.month)}</div><div class="arh">${nl(sh.monthAr)}</div><div class="range">${esc(sh.range)}</div>
${sh.cover.contents.length ? `<div class="toc">${sh.cover.contents.map(c => `<span>${nl(c)}</span>`).join('')}</div>` : ''}
<div class="orn">✦ &nbsp;✦ &nbsp;✦</div></div></div></section>`;
        const body = sh.rows.map((row, i) => {
            const span = (j: number) => { let n = 1; while (sh.rows[i + n]?.[j] === null) n++; return n > 1 ? ` rowspan="${n}"` : ''; };
            return `<tr${i % 2 ? ' class="z"' : ''}>${row.map((v, j) => (v === null ? '' : j === 0 ? `<th${span(0)}>${nl(v)}</th>` : `<td${span(j)} class="${sh.num?.includes(j) ? 'n' : ''}${hasAr(v) ? ' ar' : ''}">${nl(v)}</td>`)).join('')}</tr>`;
        }).join('');
        return `<section class="sheet"${brk}>
<div class="top" style="border-color:${sh.hue}"><div><h1 style="color:${sh.hue}">${esc(sh.title)}</h1><div class="arh">${nl(sh.ar)}</div></div>
<div class="r"><div class="arh">${nl(sh.venueAr)}</div><b>${esc(sh.month)}</b><div class="arh">${nl(sh.monthAr)}</div></div></div>
<div class="meta">Faiz e Hashemi · ${esc(sh.site)} · ${esc(sh.range)}</div>
<table${sh.sr ? ' class="sr"' : ''}><thead><tr>${sh.head.map(h => `<th style="background:${sh.hue}">${nl(h)}</th>`).join('')}</tr></thead><tbody>${body || `<tr><td colspan="${sh.head.length}">Nothing entered.</td></tr>`}</tbody></table>
${sh.foot.length ? `<div class="sum">${sh.foot.map(f => `<span>${esc(f)}</span>`).join('')}</div>` : ''}
${sh.pics?.length ? `<div class="pics"><h3 style="color:${sh.hue}">Photos</h3><div class="pg">${sh.pics.map(x => `<figure><img src="${esc(x.src)}" alt="Photo of Sr. No. ${esc(x.n)}"><figcaption>Sr. No. ${esc(x.n)}</figcaption></figure>`).join('')}</div></div>` : ''}</section>`;
    }).join('');
}
export const SHEET_CSS = `.mrdoc{font:11pt/1.35 ${FONT};color:#1c1917;background:#fff;width:190mm;padding:0}
.mrdoc .pics{margin-top:5mm}.mrdoc .pics h3{font:700 13pt ${FONT};margin:0 0 2mm}.mrdoc .pics .pg{display:grid;grid-template-columns:repeat(3,1fr);gap:3mm}
.mrdoc .pics figure{margin:0;page-break-inside:avoid;text-align:center}.mrdoc .pics img{width:100%;height:48mm;object-fit:contain;border:1px solid #d6d3d1;background:#fafaf9}.mrdoc .pics figcaption{font-size:9.5pt;color:#57534e}
.mrdoc h1{font:700 19pt ${FONT};margin:0}.mrdoc .arh{font:400 16pt ${FONT};direction:rtl}.mrdoc .top{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:3px solid;padding-bottom:4px;margin-bottom:4px}
.mrdoc .cover .frame{height:272mm;box-sizing:border-box;background:#0b1020;padding:7mm;color:#fff}
.mrdoc .cover .in{height:100%;box-sizing:border-box;border:2px solid #c9a54a;outline:1px solid #c9a54a;outline-offset:-6px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:3mm;padding:10mm}
.mrdoc .cover .orn{color:#c9a54a;font-size:16pt;letter-spacing:4px}.mrdoc .cover .org{font:700 34pt ${FONT};color:#e5c672;letter-spacing:5px;text-transform:uppercase}
.mrdoc .cover .rule{width:60%;height:0;border-top:1px solid #c9a54a;border-bottom:1px solid #c9a54a;padding-top:2px;margin:3mm 0}
.mrdoc .cover h1{font:400 30pt ${FONT};color:#fff;letter-spacing:3px;text-transform:uppercase}.mrdoc .cover .arh{font-size:22pt;color:#f5e6b8}.mrdoc .cover .arh.big{font-size:28pt;color:#fff}
.mrdoc .cover .sites{margin:5mm 0}.mrdoc .cover .site{font:700 24pt ${FONT};color:#e5c672}.mrdoc .cover .amp{font:italic 18pt ${FONT};color:#c9a54a;margin:2mm 0}
.mrdoc .cover .month{font:600 22pt ${FONT};color:#fff}.mrdoc .cover .range{font:italic 12pt ${FONT};color:#d6d3d1}
.mrdoc .cover .toc{margin-top:6mm;display:flex;flex-wrap:wrap;justify-content:center;gap:2mm 6mm;max-width:150mm;font-size:11pt;color:#e7e5e4}.mrdoc .cover .toc span{white-space:nowrap}
.mrdoc .r{text-align:right}.mrdoc .meta{font-size:10pt;color:#57534e;margin:2px 0 8px}.mrdoc table{width:100%;border-collapse:collapse}
.mrdoc th,.mrdoc td{border:1px solid #a8a29e;padding:3px 6px;vertical-align:middle;text-align:center}.mrdoc thead th{color:#fff}.mrdoc tbody th{white-space:pre-line;width:40mm;font-weight:700}
.mrdoc table.sr tbody th,.mrdoc table.sr thead th:first-child{width:1%;white-space:nowrap}
.mrdoc tr.z td{background:#faf6ee}.mrdoc td[rowspan]{vertical-align:middle;background:#fff;text-align:center;white-space:pre-line}.mrdoc .w{display:inline-block;white-space:pre}.mrdoc td.ar{direction:rtl;font-size:13pt}.mrdoc tr{page-break-inside:avoid}.mrdoc .sum{margin-top:8px;display:flex;flex-wrap:wrap;gap:16px;font-weight:700}`;

/** PDF: the sheets drawn on A4 pages and downloaded */
export async function downloadPdf(sheets: Sheet[], file: string, loadScript: (u: string) => Promise<void>) {
    ensureFonts();
    await loadScript('https://cdn.jsdelivr.net/npm/html2pdf.js@0.10.2/dist/html2pdf.bundle.min.js');
    const host = document.createElement('div');
    host.style.cssText = 'position:fixed;left:0;top:0;z-index:-1;pointer-events:none;background:#fff';
    // one sheet at a time: the whole report drawn as one picture is taller than a browser canvas may be, and comes out blank
    host.innerHTML = `<style>${SHEET_CSS}</style>${sheets.map(sh => `<div class="mrdoc">${sheetsHtml([sh])}</div>`).join('')}`;
    document.body.appendChild(host);
    try {
        try { await document.fonts.load(`16px "AlKanzAr"`, 'ابت'); await document.fonts.load(`16px "EB Garamond"`); await document.fonts.ready; } catch { /* draw with what is there */ }
        const parts = [...host.querySelectorAll<HTMLElement>(':scope > .mrdoc')];
        let w = (window as any).html2pdf().set({
            margin: [8, 10, 10, 10], filename: safe(file + '.pdf'), image: { type: 'jpeg', quality: 0.95 },
            html2canvas: { scale: 2, useCORS: true, scrollX: 0, scrollY: 0, backgroundColor: '#ffffff' },
            jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }, pagebreak: { mode: ['css', 'legacy'], avoid: 'tr' },
        }).from(parts[0]).toPdf();
        for (const el of parts.slice(1)) w = w.get('pdf').then((pdf: any) => pdf.addPage()).from(el).toContainer().toCanvas().toPdf();
        await w.save();
    } finally { host.remove(); }
}

/** the whole preview page (View): the same sheets and styles as the PDF, each A4 page on a grey desk */
export function previewHtml(sheets: Sheet[]) {
    return `<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="${GARAMOND}"><style>${KANZ_FACE}${SHEET_CSS}
body{margin:0;background:#e7e5e4;padding:18px 0}.mrdoc{margin:0 auto;background:transparent;width:210mm}
.mrdoc .sheet{background:#fff;padding:8mm 10mm 10mm;box-shadow:0 2px 12px rgba(0,0,0,.18);margin:0 auto 18px;min-height:277mm;box-sizing:border-box}.mrdoc .sheet.cover{padding:8mm 10mm}</style></head>
<body><div class="mrdoc">${sheetsHtml(sheets)}</div></body></html>`;
}
