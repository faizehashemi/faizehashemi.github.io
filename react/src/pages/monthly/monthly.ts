// Monthly report forms (Reports menu): the forms of the monthly report workbook (FaizeHashimi_MonthlyReportForms), one page each, filled per
// site and Misri Hijri month. Three shapes:
//   day      one row per day (Namaz, Thaal count, Menu, Majlis / Darees / Shitabi, Deeni Miqaat)  → data.days[d][col]
//   daylist  any number of rows per day (Arkaan, Madino, Istiqbaal, Wada)                                             → data.days[d] = rows
//   list     rows for the month (Elaqaat Amma, Non-regular work, Challenges)                       → data.items = rows
// Some forms fill themselves (Thaal count from Mawaid, Menu from the Menu Card, Arkaan, Arkaan Madino, Istiqbaal and Wada from the KG log): what someone
// typed always comes first; the automatic value shows where nothing was typed. This file is the pure part (no React, no network).

export type Row = Record<string, string>;
export type Col = { key: string; label: string; kind: 'text' | 'num' | 'long' };
export type FormId = 'namaz' | 'arkaan' | 'madino' | 'istiqbaal' | 'wada' | 'thaal' | 'menu' | 'majlis' | 'miqaat' | 'elaqaat' | 'nonregular' | 'challenges';
export type Metric = { key: string; label: string };
/** dayGroups: the Group count column is one merged cell per day (the day's Fakkul Ehraam groups, morning + evening), not one per name */
export type FormDef = { id: FormId; view: string; title: string; ar: string; icon: string; hue: string; shape: 'day' | 'daylist' | 'list'; cols: Col[]; metrics: Metric[]; auto?: string; sites?: string[]; blankRows?: number; dayGroups?: boolean };
/** gc: typed group counts per day (dayGroups forms); fe: the Fakkul Ehraam groups per day as last worked out (so the summary has them on any site) */
export type FormData = { days?: Record<string, Row | Row[]>; items?: Row[]; auto?: Record<string, Row>; gc?: Record<string, string>; fe?: Record<string, Fe> };
export type Fe = { m: number; e: number };
/** the automatic values of a form, per Hijri day: one row (day shape) or rows (daylist) */
export type Auto = Record<string, Row | Row[]>;

export const HIJRI_AR = ['محرم الحرام', 'صفر المظفر', 'ربيع الأول', 'ربيع الآخر', 'جمادى الأولى', 'جمادى الأخرى', 'رجب الأصب', 'شعبان الكريم', 'رمضان المعظم', 'شوال المكرم', 'ذو القعدة الحرام', 'ذو الحجة الحرام'];
export const VENUE_AR: Record<string, string> = { makkah: 'مكة المكرمة', medina: 'المدينة المنورة' };

const t = (key: string, label: string): Col => ({ key, label, kind: 'text' });
const n = (key: string, label: string): Col => ({ key, label, kind: 'num' });
const l = (key: string, label: string): Col => ({ key, label, kind: 'long' });

export function formsFor(siteId: string): FormDef[] {
    const mk = siteId === 'makkah';
    const all: FormDef[] = [
        { id: 'namaz', view: 'mr-namaz', title: 'Namaz (Tawalli)', ar: 'تولي الصلوة في الحرم', icon: '🕌', hue: '#065f46', shape: 'day',
            cols: [t('fajr', 'Fajar'), t('zohr', 'Zohar'), t('asr', 'Asar'), t('maghrib', 'Maghrib'), t('isha', 'Isha')],
            metrics: [{ key: 'filled', label: 'Namaz with a name' }, { key: 'of', label: 'Namaz in the month' }] },
        mk
            ? { id: 'arkaan', view: 'mr-arkaan', title: 'Arkaan — Fakkul Ehraam khidmat', ar: 'فك الاحرام خدمة', icon: '🕋', hue: '#0f766e', shape: 'daylist', dayGroups: true,
                auto: 'Names from the KG log (FE1 + FE2 duties); the group count is the day’s Fakkul Ehraam groups, morning + evening, as on Home. Type over either to change it.',
                cols: [t('name', 'Name'), n('groups', 'Group count')], metrics: [{ key: 'entries', label: 'Khidmat entries' }, { key: 'groups', label: 'Groups' }] }
            : { id: 'arkaan', view: 'mr-arkaan', title: 'Arkaan — Balagh', ar: 'بلاغ', icon: '🕋', hue: '#0f766e', shape: 'daylist', auto: 'Names from the KG log (Balagh duty). Type over them to change.',
                cols: [t('its', 'ITS Id'), t('name', 'Name'), n('groups', 'Group count')], metrics: [{ key: 'entries', label: 'Khidmat entries' }, { key: 'groups', label: 'Groups' }] },
        { id: 'madino', view: 'mr-madino', title: 'Arkaan — Madino', ar: 'مدينو', icon: '🌴', hue: '#15803d', shape: 'daylist', sites: ['medina'], auto: 'Names from the KG log (Ziyarat duty). Type over them to change.',
            cols: [t('its', 'ITS Id'), t('name', 'Name'), n('groups', 'Group count')], metrics: [{ key: 'entries', label: 'Khidmat entries' }, { key: 'groups', label: 'Groups' }] },
        { id: 'istiqbaal', view: 'mr-istiqbaal', title: 'Arkaan — Istiqbaal', ar: 'استقبال', icon: '🕌', hue: '#0369a1', shape: 'daylist', sites: ['medina'], auto: 'Names from the KG log (Istiqbaal duty). Type over them to change.',
            cols: [t('its', 'ITS Id'), t('name', 'Name'), n('groups', 'Group count')], metrics: [{ key: 'entries', label: 'Khidmat entries' }, { key: 'groups', label: 'Groups' }] },
        { id: 'wada', view: 'mr-wada', title: 'Arkaan — Wada (Ehraam Masjidul Shajara)', ar: 'وداع (احرام مسجد الشجرة)', icon: '🕌', hue: '#4d7c0f', shape: 'daylist', sites: ['medina'], auto: 'Names from the KG log (Wada and Wada Masjidul Shajara duties). Type over them to change.',
            cols: [t('its', 'ITS Id'), t('name', 'Name'), n('groups', 'Group count')], metrics: [{ key: 'entries', label: 'Khidmat entries' }, { key: 'groups', label: 'Groups' }] },
        { id: 'thaal', view: 'mr-thaal', title: 'Thaal count', ar: 'موائد / جمن - تهال ني ككنتي', icon: '🍽️', hue: '#b45309', shape: 'day', auto: 'From Mawaid (the slips). Type a number to change it; clear it to go back to Mawaid.',
            cols: [n('b', 'Breakfast'), n('l', 'Lunch'), n('d', 'Dinner')], metrics: [{ key: 'b', label: 'Breakfast thaals' }, { key: 'l', label: 'Lunch thaals' }, { key: 'd', label: 'Dinner thaals' }, { key: 'all', label: 'All thaals' }] },
        { id: 'menu', view: 'mr-menu', title: 'Daily menu', ar: 'موائد / جمن - Daily Menu', icon: '📜', hue: '#a16207', shape: 'day', auto: 'From the Menu Card. Type over it to change.',
            cols: [l('b', 'Breakfast'), l('l', 'Lunch'), l('d', 'Dinner')], metrics: [{ key: 'days', label: 'Days with a menu' }] },
        mk   // Makkah has no Shitabi
            ? { id: 'majlis', view: 'mr-majlis', title: 'Majlis / Darees', ar: 'مجلس / دريس تهئي اهني ككنتي', icon: '📖', hue: '#7c3aed', shape: 'day',
                cols: [l('majlis', 'Majlis'), l('darees', 'Darees')], metrics: [{ key: 'majlis', label: 'Majlis' }, { key: 'darees', label: 'Darees' }] }
            : { id: 'majlis', view: 'mr-majlis', title: 'Majlis / Darees / Shitabi', ar: 'مجلس / دريس / شتابي تهئي اهني ككنتي', icon: '📖', hue: '#7c3aed', shape: 'day',
                cols: [n('majlis', 'Majlis'), n('darees', 'Darees'), n('shitabi', 'Shitabi')], metrics: [{ key: 'majlis', label: 'Majlis' }, { key: 'darees', label: 'Darees' }, { key: 'shitabi', label: 'Shitabi' }] },
        { id: 'miqaat', view: 'mr-miqaat', title: 'Deeni Miqaat', ar: 'ديني ميقات', icon: '🌙', hue: '#1d4ed8', shape: 'day',
            cols: [t('miqaat', 'Miqaat'), l('amal', 'عمل (Amal)')], metrics: [{ key: 'days', label: 'Miqaat days' }] },
        { id: 'elaqaat', view: 'mr-elaqaat', title: 'Elaqaat Amma', ar: 'علاقات عامة', icon: '🤝', hue: '#be123c', shape: 'list', blankRows: 4,
            cols: [l('agenda', 'Agenda'), l('people', 'اشخاص (People, one per line)'), l('result', 'نتيجة (Result)')], metrics: [{ key: 'meetings', label: 'Meetings' }, { key: 'people', label: 'People met' }] },
        { id: 'nonregular', view: 'mr-nonregular', title: 'Non-regular work', ar: 'غير دائمي كامو', icon: '🛠️', hue: '#0369a1', shape: 'list', blankRows: 10,
            // the public form pms.raajsoftware.com/makkah/forms/1 (Report → Non-regular) adds rows here, with the masool / HOD and photos
            cols: [t('dept', 'Department'), t('masool', 'Masool'), t('start', 'Work started on'), t('end', 'Expected end date'), l('work', 'Work done this month')], metrics: [{ key: 'works', label: 'Works' }] },
        { id: 'challenges', view: 'mr-challenges', title: 'Challenges', ar: 'تحديات', icon: '⚠️', hue: '#c2410c', shape: 'list', blankRows: 6,
            // the public form pms.raajsoftware.com/makkah/forms/1 (Report → Challenges, either site) adds rows here, with the masool / HOD and photos
            cols: [t('dept', 'Department'), t('masool', 'Masool'), l('challenge', 'Challenge'), l('resolution', 'Resolution')], metrics: [{ key: 'challenges', label: 'Challenges' }, { key: 'resolved', label: 'With a resolution' }] },
    ];
    return all.filter(f => !f.sites || f.sites.includes(siteId));
}
export const formOfView = (siteId: string, view: string) => formsFor(siteId).find(f => f.view === view) || null;

const filled = (v: unknown) => String(v ?? '').trim() !== '';
const num = (v: unknown) => { const x = Number(String(v ?? '').trim()); return Number.isFinite(x) ? x : 0; };

/** day shape: the value of a cell — typed first, else automatic */
export function cell(data: FormData, auto: Auto | undefined, d: number, key: string): { v: string; auto: boolean } {
    const own = (data.days?.[d] as Row | undefined)?.[key];
    if (filled(own)) return { v: String(own), auto: false };
    const a = (auto?.[d] as Row | undefined)?.[key];
    return filled(a) ? { v: String(a), auto: true } : { v: '', auto: false };
}
/** daylist shape: the rows of a day — the typed ones when there are any (even emptied on purpose: []), else the automatic ones */
export function dayRows(data: FormData, auto: Auto | undefined, d: number): { rows: Row[]; auto: boolean } {
    const own = data.days?.[d];
    if (Array.isArray(own)) return { rows: own, auto: false };
    const a = auto?.[d];
    return Array.isArray(a) && a.length ? { rows: a, auto: true } : { rows: [], auto: false };
}

/** dayGroups forms: a day's group count — typed first, else the Fakkul Ehraam groups (morning + evening) */
export function dayGroup(data: FormData, d: number): { v: string; auto: boolean; fe?: Fe } {
    const own = data.gc?.[d], fe = data.fe?.[d];
    if (filled(own)) return { v: String(own), auto: false, fe };
    return fe && fe.m + fe.e > 0 ? { v: String(fe.m + fe.e), auto: true, fe } : { v: '', auto: false, fe };
}

/** Fakkul Ehraam count of a day, as the Home cards count it: guests (pax) of Makkah check-ins from morning_from the day before to split, and split to night_to */
export function feGroups(slips: Record<string, any>[], day: string, win: { morning_from: string; split: string; night_to: string }): Fe {
    const at = (h: string, off = 0) => { const d = new Date(`${day}T${h || '00:00'}`); d.setDate(d.getDate() + off); return +d; };
    const ci = (r: Record<string, any>) => { if (!r.checkin_date) return NaN; return +new Date(`${r.checkin_date}T${r.checkin_time || '00:00'}`); };
    const pax = (r: Record<string, any>) => num(r.total) || (num(r.gents) + num(r.ladies) + num(r.children) + num(r.infants));
    const mk = slips.filter(r => !r.deleted && r.site === 'makkah').map(r => ({ t: ci(r), p: pax(r) })).filter(x => Number.isFinite(x.t));
    const a = at(win.morning_from, -1), b = at(win.split), c = at(win.night_to);
    const sum = (f: number, tt: number) => mk.filter(x => x.t >= f && x.t < tt).reduce((s, x) => s + x.p, 0);
    return { m: sum(a, b), e: sum(b, c) };
}

/** a form's figures for the month (the Summary page) */
export function summarize(def: FormDef, data: FormData, auto: Auto | undefined, nDays: number): Record<string, number> {
    const days = Array.from({ length: nDays }, (_, i) => i + 1);
    const items = (data.items || []).filter(r => Object.values(r || {}).some(filled));
    switch (def.id) {
        case 'namaz': return { filled: days.reduce((s, d) => s + def.cols.filter(c => filled(cell(data, auto, d, c.key).v)).length, 0), of: nDays * 5 };
        case 'arkaan': case 'madino': case 'istiqbaal': case 'wada': {
            const rows = days.flatMap(d => dayRows(data, auto, d).rows).filter(r => filled(r.name) || filled(r.its));
            if (def.dayGroups) return { entries: rows.length, groups: days.reduce((s, d) => s + num(dayGroup(data, d).v), 0) };
            return { entries: rows.length, groups: rows.reduce((s, r) => s + num(r.groups), 0) };
        }
        case 'thaal': { const s = (k: string) => days.reduce((a, d) => a + num(cell(data, auto, d, k).v), 0); const b = s('b'), lu = s('l'), di = s('d'); return { b, l: lu, d: di, all: b + lu + di }; }
        case 'menu': return { days: days.filter(d => def.cols.some(c => filled(cell(data, auto, d, c.key).v))).length };
        case 'majlis': {   // a cell counts as its number, or as one when a name is written in it (Makkah writes who held it)
            const one = (v: string) => (!filled(v) ? 0 : /^\s*\d+(\.\d+)?\s*$/.test(v) ? num(v) : 1);
            return Object.fromEntries(['majlis', 'darees', 'shitabi'].map(k => [k, days.reduce((a, d) => a + one(cell(data, auto, d, k).v), 0)]));
        }
        case 'miqaat': return { days: days.filter(d => filled(cell(data, auto, d, 'miqaat').v) || filled(cell(data, auto, d, 'amal').v)).length };
        case 'elaqaat': return { meetings: items.length, people: items.reduce((s, r) => s + String(r.people || '').split(/\r?\n|,/).filter(filled).length, 0) };
        case 'nonregular': return { works: items.length };
        case 'challenges': return { challenges: items.filter(r => filled(r.challenge) || filled(r.dept)).length, resolved: items.filter(r => filled(r.resolution)).length };
    }
}

/** the KG duties (pages/kg/kg.ts) that fill a form: Makkah Arkaan = Fakkul Ehraam; Madina Arkaan = Balagh, Arkaan Madino = Ziyarat, Istiqbaal and Wada have a form each */
export const KG_FORM_DUTIES: Record<string, Partial<Record<FormId, string[]>>> = {
    makkah: { arkaan: ['FE1', 'FE2'] },
    medina: { arkaan: ['Balagh'], madino: ['Ziyarat'], istiqbaal: ['Istiqbaal'], wada: ['Wada', 'Wada Masjidul Shajara'] },
};
/** From the KG log: per Hijri day, who did one of these duties that day (each name once) */
export function kgAuto(log: { ts: string; person: string; type: string }[], isoOfDay: (d: number) => string, nDays: number, duties: string[] = ['FE1', 'FE2']): Auto {
    const pad = (x: number) => String(x).padStart(2, '0');
    const local = (ts: string) => { const x = new Date(ts); return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`; };
    const byDay = new Map<string, Map<string, number>>();
    for (const e of log || []) {
        if (!duties.includes(e.type)) continue;
        const k = local(e.ts), m = byDay.get(k) || new Map<string, number>();
        m.set(e.person, (m.get(e.person) || 0) + 1); byDay.set(k, m);
    }
    const out: Auto = {};
    for (let d = 1; d <= nDays; d++) {
        const m = byDay.get(isoOfDay(d));
        if (m) out[d] = [...m].sort((a, z) => a[0].localeCompare(z[0])).map(([name]) => ({ name }));
    }
    return out;
}
