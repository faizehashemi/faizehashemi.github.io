// Monthly report forms ← Excel. Reads the monthly report workbook (FaizeHashimi_MonthlyReportForms, one sheet per form, as the offices keep it)
// or one downloaded from these pages, and works out for each sheet: which site (Makkah / Madina), which form, which Hijri month, and which
// column holds what. Pure: the page turns the Excel file into Grids (merged cells: only the top-left cell has the value) and saves the result.

import { formsFor, type FormData, type FormDef, type FormId, type Row } from './monthly';

export type Grid = { name: string; rows: string[][] };
export type Parsed = {
    sheet: string; site: string | null; form: FormId | null;
    /** the Hijri month written on the sheet (0–11) and year, when there is one */
    month: number | null; year: number | null;
    data: FormData; count: number; note: string[];
};

const norm = (s: string) => String(s ?? '').toLowerCase()
    .replace(/[ً-ْٰ]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/\s+/g, ' ').trim();
const filled = (v: unknown) => String(v ?? '').trim() !== '';

/** which site a text speaks of */
export function siteOf(text: string): string | null {
    const t = norm(text);
    const mk = /makk?ah|mecca|مكه/.test(t), md = /madinah?\b|medinah?\b|المدينه|مدينه منوره|المنوره/.test(t);
    return mk && !md ? 'makkah' : md && !mk ? 'medina' : null;
}

/** which form a sheet is, from its name and title (Madino before Arkaan, Thaal before Menu: their titles share words) */
const FORM_RX: [FormId, RegExp][] = [
    ['madino', /madino|مدينو/],
    ['namaz', /namaz|tawall?i|تولي|الصلوه/],
    ['arkaan', /arkaan|arkan|اركان|fakk?ul|فك الاحرام|balagh|بلاغ|ziyarat|زياره/],
    ['thaal', /thaal|thal\b|تهال/],
    ['menu', /menu|منيو/],
    ['majlis', /majlis|darees|shitabi|مجلس|دريس/],
    ['miqaat', /miqaat|ميقات/],
    ['elaqaat', /elaqaat|ilaqaat|علاقات/],
    ['nonregular', /non.?regular|غير دائمي/],
    ['challenges', /challenge|تحديات/],
];
export function formOf(text: string): FormId | null {
    const t = norm(text);
    for (const [id, rx] of FORM_RX) if (rx.test(t)) return id;
    return null;
}

const MONTH_AR = ['محرم', 'صفر', 'ربيع الاول', 'ربيع الاخر', 'جمادي الاولي', 'جمادي الاخر', 'رجب', 'شعبان', 'رمضان', 'شوال', 'ذو القعده', 'ذو الحجه'];
const MONTH_EN = [/moh?arr?am|muharram/, /safar/, /rabi.? ?al.? ?awwal|rabi.? ?ul.? ?awwal|rabi.? ?1|rabi.? ?i\b/, /rabi.? ?al.? ?aa?khar|rabi.? ?ul.? ?aa?khar|rabi.? ?al.? ?thani|rabi.? ?2/,
    /jumad[ai].? ?al.? ?(ula|oola|awwal)|jumad[ai].? ?1/, /jumad[ai].? ?al.? ?(ukhra|aakhar|akhir|thani)|jumad[ai].? ?2/, /rajab/, /sha.?ba.?an|shaban/, /rama[dz]h?aa?n/, /shawwal/, /zil.? ?qa.?dah?|dhu.? ?al.? ?qa/, /zil.? ?hajj?|dhu.? ?al.? ?hij/];
/** the Hijri month (and year) a text names */
export function monthOf(text: string): { m: number; y: number | null } | null {
    const t = norm(text);
    const y = (t.match(/\b(1[34]\d\d)\b/) || [])[1];
    for (let m = 0; m < 12; m++) if (t.includes(MONTH_AR[m]) || (m === 5 && /جمادي (الاخري|الثاني|الاخره)/.test(t)) || (m === 3 && /ربيع (الثاني|الاخري)/.test(t))) return { m, y: y ? +y : null };
    for (let m = 0; m < 12; m++) if (MONTH_EN[m].test(t)) return { m, y: y ? +y : null };
    return null;
}

/** each form's columns: what their headers look like */
const COL_RX: Record<string, RegExp> = {
    fajr: /faj|فجر/, zohr: /zoh|zuh|dhuh|ظهر/, asr: /asr|asar|عصر/, maghrib: /magh|مغرب/, isha: /isha|عشا/,
    its: /\bits\b|ejamaat|^id$/, name: /name|اسم/, groups: /group|count|عدد/,
    b: /break|ناشت|فطور/, l: /lun|luch|غدا/, d: /din|عشا/,
    majlis: /majlis|مجلس/, darees: /darees|dars|دريس/, shitabi: /shitabi|شتابي/,
    miqaat: /miqaat|ميقات/, amal: /amal|عمل/,
    date: /date|تاريخ/, agenda: /agenda|موضوع/, people: /people|اشخاص/, result: /result|نتيجه/,
    dept: /dep|قسم/, start: /start|بدا/, end: /end|expected|انتهاء/, work: /work|كام|مهينه/,
    challenge: /challenge|تحدي/, resolution: /resol|solution|حل/,
};
const isDateHead = (s: string) => /^(date|التاريخ|تاريخ)$/.test(norm(s)) || /^date\b/.test(norm(s));
const isNoHead = (s: string) => /^(sno\.?|s\.? ?no\.?|#|no\.?|sr\.? ?no\.?)$/.test(norm(s));

/** the header row: the first of the top rows with a Date / Sno. / # cell */
function headerRow(g: Grid): number {
    for (let r = 0; r < Math.min(12, g.rows.length); r++) if ((g.rows[r] || []).some(c => isDateHead(c) || isNoHead(c))) return r;
    return -1;
}

/** a Hijri day from a date cell: a day number (1–30), "12 · Sat 01 Dec", or a Gregorian date in the month */
export function dayOf(v: string, isoToDay: (iso: string) => number | null, nDays: number): number | null {
    const s = String(v ?? '').trim();
    if (!s) return null;
    const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (iso) return isoToDay(iso[0]);
    const dm = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/);   // 01/12/2026 (day first)
    if (dm) { const y = dm[3].length === 2 ? 2000 + +dm[3] : +dm[3]; return isoToDay(`${y}-${dm[2].padStart(2, '0')}-${dm[1].padStart(2, '0')}`); }
    const n = s.match(/^(\d{1,2})(?!\d)/);
    if (n && +n[1] >= 1 && +n[1] <= nDays) return +n[1];
    return null;
}

const join = (a: string | undefined, b: string) => (filled(a) ? `${a}\n${b}` : b);

/** read one sheet into a form's data for the month */
export function parseSheet(g: Grid, opt: { fallbackSite: string | null; isoToDay: (iso: string) => number | null; nDays: number; site?: string | null; form?: FormId | null }): Parsed {
    const top = g.rows.slice(0, 3).flat().join(' ');
    const title = `${g.name} ${(g.rows[0] || []).join(' ')} ${(g.rows[1] || []).join(' ')}`;
    const site = opt.site !== undefined ? opt.site : siteOf(`${g.name} ${top}`) || opt.fallbackSite;
    const form = opt.form !== undefined ? opt.form : formOf(title);
    const mo = monthOf(top);
    const out: Parsed = { sheet: g.name, site, form, month: mo?.m ?? null, year: mo?.y ?? null, data: {}, count: 0, note: [] };
    if (!form) { out.note.push('Not one of the report forms — skipped.'); return out; }
    const def: FormDef | undefined = formsFor(site || 'makkah').find(f => f.id === form) || formsFor(site === 'makkah' ? 'medina' : 'makkah').find(f => f.id === form);
    if (!def) return out;
    const h = headerRow(g);
    if (h < 0) { out.note.push('No header row (Date / Sno.) found.'); return out; }
    const head = g.rows[h].map(c => norm(c));
    const W = Math.max(...g.rows.map(r => r.length));
    // each form column → the header cell it sits under; its cells run to the next header cell (the Menu's Breakfast spans three columns)
    const used = new Set<number>(), at: Record<string, number> = {};
    const dateCol = def.shape === 'list' && !def.cols.some(c => c.key === 'date') ? -1 : head.findIndex(isDateHead);
    if (def.shape !== 'list' && dateCol >= 0) used.add(dateCol);
    for (const c of def.cols) {
        if (c.key === 'date' && dateCol >= 0) { at.date = dateCol; continue; }
        const rx = COL_RX[c.key] || new RegExp(norm(c.label).split(' ')[0]);
        const i = head.findIndex((x, j) => filled(x) && !used.has(j) && !isNoHead(x) && !isDateHead(x) && rx.test(x));
        if (i >= 0) { at[c.key] = i; used.add(i); }
    }
    // Namaz as the workbook keeps it: five rows a day, "1) Fajar" under Namaz and the name beside it
    const namazCol = form === 'namaz' ? head.findIndex(x => /^namaz|نماز|صلوه/.test(x)) : -1;
    const nameCol = form === 'namaz' ? head.findIndex(x => /name|اسم/.test(x)) : -1;
    const heads = head.map((x, j) => (filled(x) ? j : -1)).filter(j => j >= 0);
    const spanOf = (i: number) => { const nx = heads.find(j => j > i); return [i, (nx ?? W) - 1] as const; };
    const take = (row: string[], key: string) => {
        const i = at[key]; if (i === undefined) return '';
        const [a, z] = spanOf(i), parts: string[] = [];
        for (let j = a; j <= z; j++) if (filled(row[j]) && !parts.includes(String(row[j]).trim())) parts.push(String(row[j]).trim());
        return parts.join(def.cols.find(c => c.key === key)?.kind === 'long' ? '\n' : ' ');
    };
    const missing = def.cols.filter(c => at[c.key] === undefined && !(form === 'namaz' && namazCol >= 0 && nameCol >= 0)).map(c => c.label);
    if (missing.length) out.note.push(`No column for: ${missing.join(', ')}.`);

    // not the totals under the table (a downloaded sheet ends with the form's figures)
    const body = g.rows.slice(h + 1).filter(r => { const a = String(r[0] || ''); return !/^(total|المجموع)/.test(norm(a)) && !def.metrics.some(m => a.includes(m.label)); });
    if (def.shape === 'list') {
        // a row with the first column filled (Sno., #, or the Date of Elaqaat) starts an entry; rows under it (merged cells) add to it
        const first = Math.min(...[...Object.values(at), ...head.map((x, j) => (isNoHead(x) ? j : 99))]);
        const items: Row[] = [];
        let cur: Row | null = null;
        for (const row of body) {
            const vals = Object.fromEntries(def.cols.map(c => [c.key, take(row, c.key)]));
            const any = Object.values(vals).some(filled);
            if (filled(row[first]) || !cur) { cur = {}; items.push(cur); }
            if (any) for (const [k, v] of Object.entries(vals)) if (filled(v)) cur[k] = join(cur[k], v);
        }
        // an entry needs more than its date (the workbook numbers its Elaqaat blocks in the Date column)
        out.data.items = items.filter(r => Object.entries(r).some(([k, v]) => k !== 'date' && filled(v)));
        out.count = out.data.items.length;
        return out;
    }
    if (dateCol < 0) { out.note.push('No Date column found.'); return out; }
    const days: Record<string, Row | Row[]> = {};
    let d: number | null = null, skipped = 0, bad: string | null = null;
    for (const row of body) {
        const v = row[dateCol];
        if (filled(v)) { d = dayOf(v, opt.isoToDay, opt.nDays); bad = d == null ? v : null; }
        if (d == null) {   // a date outside the month: only worth a word when something is written under it
            if (bad && row.some((x, j) => j !== dateCol && !isNoHead(head[j] || '') && filled(x) && !/^\d+\)/.test(String(x)) && !(j < dateCol))) { skipped++; bad = null; }
            continue;
        }
        if (namazCol >= 0 && nameCol >= 0) {
            const k = (['fajr', 'zohr', 'asr', 'maghrib', 'isha'] as const).find(x => COL_RX[x].test(norm(row[namazCol] || '')));
            const [a, z] = spanOf(nameCol), name = row.slice(a, z + 1).filter(filled).join(' ').trim();
            if (k && name) { const r = (days[d] as Row) || (days[d] = {}); r[k] = join(r[k], name); }
            continue;
        }
        if (def.shape === 'day') {
            for (const c of def.cols) { const x = take(row, c.key); if (!filled(x)) continue; const r = (days[d] as Row) || (days[d] = {}); r[c.key] = c.kind === 'num' ? String(Number(x.replace(/[^\d.-]/g, '')) || x) : join(r[c.key], x); }
        } else {
            const r: Row = {}; for (const c of def.cols) { const x = take(row, c.key); if (filled(x)) r[c.key] = c.kind === 'num' ? (x.replace(/[^\d.]/g, '') || x) : x; }
            if (filled(r.name) || filled(r.its)) { const list = (days[d] as Row[]) || []; list.push(r); days[d] = list; }
        }
    }
    if (skipped) out.note.push(`${skipped} date${skipped > 1 ? 's' : ''} not in this month — skipped.`);
    out.data.days = days;
    out.count = Object.keys(days).length;
    return out;
}

/** put what was read over what is saved: read values win; a day of Arkaan / Madino and the lists are replaced; the rest is kept */
export function mergeInto(cur: FormData, add: FormData, def: FormDef): FormData {
    const next: FormData = structuredClone(cur || {});
    if (def.shape === 'list') { if (add.items?.length) next.items = add.items; return next; }
    const days = next.days || (next.days = {});
    for (const [d, v] of Object.entries(add.days || {})) {
        if (def.shape === 'daylist') days[d] = v;
        else days[d] = { ...((days[d] as Row) || {}), ...(v as Row) };
    }
    return next;
}
