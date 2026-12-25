// Check-ins & Check-outs (Front desk): the data side of the page (moved unchanged from pms/app/views/checkins/view.js): the slips arriving and leaving in a window
// (a delayed group leaves in parts), the split by where a stay comes from / goes to, the totals row, the CSV and the printed table.
// Default window today 03:00 → tomorrow 03:00; "Date to" follows "Date from" unless edited; presets span 03:00 → 03:00 of the next day; an empty or reversed
// range becomes 24 h. The live flight status panel stays switched off (FLIGHT_API in the legacy page): only the Check 1 / Check 2 links are shown.
import type { CoreModules } from '@/pms/types';

type Slip = Record<string, any>;
type Stay = Pick<CoreModules['stay'], 'isDelayed' | 'departuresOf' | 'paxAt'>;
export type Row = Slip & { _dep?: { rooms: any[]; status: string; last: boolean; pax: number } };

const pad = (n: number) => String(n).padStart(2, '0');
export const num = (v: unknown) => { const x = Number(v); return Number.isFinite(x) ? x : 0; };
export const parseDT = (d?: string, t?: string) => { if (!d) return null; const v = new Date(`${d}T${t && t.length ? t : '00:00'}`); return isNaN(v.getTime()) ? null : v; };
export const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export function plusOneDay(s: string) { if (!s) return ''; const [y, m, d] = s.split('-').map(Number); const dt = new Date(y, (m || 1) - 1, d || 1); dt.setDate(dt.getDate() + 1); return ymd(dt); }
export const fmtDT = (dt: Date | null) => { if (!dt) return ''; try { return dt.toLocaleString([], { year: '2-digit', month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit' }); } catch { return dt.toISOString().slice(0, 16).replace('T', ' '); } };
const within = (dt: Date | null, a: Date, b: Date) => !!dt && dt >= a && dt <= b;
const byRoom = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });   // 2, 10, 101; 12A after 12

// a partial departure (delayed group, core/stay.js) lists only the rooms leaving then
// an Exclusive room (one group has the whole room) is marked "1203 Excl"; its building is added ("1203 Excl · MOHAMMEDI") when the desk ticks "Show building on Excl rooms"
const roomLabel = (x: any, slip: Row): string => {
    const no = String(x.room_no || '').trim();
    if (!no) return no;
    if (x.gl) return `${roomLabel({ ...x, gl: false }, slip)} [GL]`;   // the group leader's room
    if (!x.exclusive) return no;
    let show = false; try { show = localStorage.getItem('pms_excl_building') === '1'; } catch { /* hidden */ }   // the "Show building on Excl rooms" tick
    return show ? `${no} Excl · ${String(x.building || x.rowBuilding || slip.building || '').trim().toUpperCase()}`.replace(/ · $/, '') : `${no} Excl`;
};
export function roomsFromSlip(r: Row): string[] {
    if (r._dep) return [...new Set(r._dep.rooms.map((x: any) => roomLabel(x, r)))].filter(Boolean).sort(byRoom);
    const bag: string[] = [];
    (r.rooms?.gents || []).forEach((x: any) => bag.push(roomLabel(x, r)));
    (r.rooms?.ladies || []).forEach((x: any) => bag.push(roomLabel(x, r)));
    return Array.from(new Set(bag.filter(Boolean))).sort(byRoom);
}
/** "1203 Excl · MOHAMMEDI" → room "1203" and the boxed tag "EXCL · MOHAMMEDI" (screen and print show the tag in a box beside the room number) */
export const splitExcl = (label: string) => {
    const gl = / \[GL\]$/.test(label); label = label.replace(/ \[GL\]$/, '');
    const m = /^(.*?) Excl(?: · (.*))?$/.exec(label);
    return m ? { room: m[1], tag: `EXCL${m[2] ? ' · ' + m[2] : ''}`, gl } : { room: label, tag: '', gl };
};
const roomsHtml = (r: Row) => roomsFromSlip(r).map(l => { const x = splitExcl(l); return `${escH(x.room)}${x.tag ? ` <span class="excl">${escH(x.tag)}</span>` : ''}${x.gl ? ' <span class="excl">GL</span>' : ''}`; }).join(', ') || '-';
/** Group and Group Leader names in capitals, however the slip has them (screen, CSV and Print table; the slip itself is not changed) */
export const groupName = (r: Row) => String(r.tour_name ?? '').trim().toUpperCase();
export const leaderName = (r: Row) => String(r.group_leader ?? '').trim().toUpperCase() || '-';
export function guests(r: Row) { if (r._dep) return r._dep.pax; const tot = num(r.total); if (tot) return tot; return num(r.gents) + num(r.ladies) + num(r.children ?? r.child) + num(r.infants ?? r.infant); }
// Assigned guests: explicit numeric field -> per-room sum -> headcount total
export function assignedCount(r: Row) {
    const direct = Number(r.assigned ?? r.assigned_count ?? r.assignedGuests ?? r.assignedRoomsCount);
    if (Number.isFinite(direct) && direct >= 0) return direct;
    if (r.rooms && (Array.isArray(r.rooms.gents) || Array.isArray(r.rooms.ladies))) {
        const sumAssigned = (arr: any[]) => (Array.isArray(arr) ? arr.reduce((s, x) => s + (Number(x?.assigned) || 0), 0) : 0);
        return sumAssigned(r.rooms.gents) + sumAssigned(r.rooms.ladies);
    }
    return num(r.total) || (num(r.gents) + num(r.ladies) + num(r.children ?? r.child) + num(r.infants ?? r.infant));
}

export function computeWindow(slips: Slip[], start: Date, end: Date, stay: Stay) {
    const ins: Row[] = [], outs: Row[] = [];
    for (const r of slips) {
        const ci = parseDT(r.checkin_date, r.checkin_time), co = parseDT(r.checkout_date, r.checkout_time);
        if (within(ci, start, end)) ins.push(r);
        if (!stay.isDelayed(r)) { if (within(co, start, end)) outs.push(r); continue; }
        // delayed: one check-out row per departure (the rooms and guests leaving then)
        for (const d of stay.departuresOf(r) as any[]) {
            const at = new Date(d.at);
            if (!within(at, start, end)) continue;
            outs.push({ ...r, checkout_date: ymd(at), checkout_time: `${pad(at.getHours())}:${pad(at.getMinutes())}`, _dep: { rooms: d.rooms, status: d.status, last: d.last, pax: stay.paxAt(r, d.at - 1).total - stay.paxAt(r, d.at).total } });
        }
    }
    const t = (r: Row, k: 'checkin' | 'checkout') => +(parseDT(r[`${k}_date`], r[`${k}_time`]) ?? 0);
    ins.sort((a, b) => t(a, 'checkin') - t(b, 'checkin'));
    outs.sort((a, b) => t(a, 'checkout') - t(b, 'checkout'));
    return { ins, outs };
}

/* ===== Split view: where a stay comes from and goes to ===== */
// UMS slips: the stay's place in the group's itinerary (e.g. MAKKAH→MADINA→MAKKAH, 2nd Makkah stay = from Madina, to the airport). Slips made by hand: an SH
// starting with S came from the other city; it leaves for the other city when the same group has a stay there starting within a day of this check-out, else
// for the airport.
const CITY: Record<string, string> = { MAKKAH: 'makkah', MADINA: 'medina' };
export type Place = 'airport' | 'makkah' | 'medina';
/** What a slip's From / To names: the airport, a city, or nothing certain ('By car', empty) */
export function placeOf(v: unknown): Place | null {
    const p = String(v ?? '').trim();
    if (!p) return null;
    if (/air ?port|\bapt\b/i.test(p)) return 'airport';
    if (/^(makkah|mecca|makka)\b/i.test(p)) return 'makkah';
    if (/^(madina|medina|madinah|medinah)\b/i.test(p)) return 'medina';
    return null;
}
export function legOf(r: Row, siteId: string, other: Slip[], baseSh: (s: unknown) => string): { from: Place; to: Place } {
    const otherSite = (siteId === 'makkah' ? 'medina' : 'makkah') as Place;
    // the slip's own From / To first: the UMS itinerary kept on a slip can be an old one (44791, Nov 2026: MAKKAH→MADINA kept after UMS made it MADINA→MAKKAH)
    const own = (x: Place | null) => (x === siteId ? null : x);   // "Makkah" on a Makkah slip says nothing about the leg
    const f = own(placeOf(r.from_place)), t = own(placeOf(r.to_place));
    if (f && t) return { from: f, to: t };
    const it = String(r.ums?.itinerary || '');
    const fromIt = it ? (() => {
        const legs = it.split('→').map(c => CITY[c.trim()]);
        const seg = Number(r.ums?.seg) || 1;
        let idx = -1, n = 0;
        for (let i = 0; i < legs.length; i++) if (legs[i] === siteId && ++n === seg) { idx = i; break; }
        return idx >= 0 ? { from: (idx === 0 ? 'airport' : legs[idx - 1]) as Place, to: (idx === legs.length - 1 ? 'airport' : legs[idx + 1]) as Place } : null;
    })() : null;
    if (fromIt) return { from: f ?? fromIt.from, to: t ?? fromIt.to };
    const from: Place = /^S/i.test(String(r.sh_no ?? '').trim()) ? otherSite : 'airport';
    const co = r.checkout_date, key = baseSh(r.sh_no);
    const day = (d: string, n: number) => { const x = new Date(`${d}T12:00`); x.setDate(x.getDate() + n); return ymd(x); };
    const next = key && co && other.some(o => !o.deleted && baseSh(o.sh_no) === key && o.checkin_date >= day(co, -1) && o.checkin_date <= day(co, 1));
    return { from: f ?? from, to: t ?? (next ? otherSite : 'airport') };
}

/** [[title, rows]]: one untitled part, or (split view) arrivals by where from / departures by where to. The table, the CSV and Print table all use it. */
export function partsOf(rows: Row[], key: 'checkin' | 'checkout', split: boolean, leg: (r: Row) => { from: Place; to: Place }, otherSite: string, otherLabel: string): [string | null, Row[]][] {
    if (!split) return [[null, rows]];
    const side = key === 'checkin' ? 'from' : 'to';
    const pick = (w: string) => rows.filter(r => leg(r)[side] === w);
    const head = key === 'checkin' ? 'From' : 'Departing to';
    return [...airportParts(pick('airport'), key), [`${head} ${otherLabel}`, pick(otherSite)]];
}

// The airport part, one per airport as the slip names it (From / To: "Jeddah Airport", "Madina Airport", "Taif Airport"), biggest first.
// A slip that names no airport ("By car", empty) gets its own part, so nothing is dropped.
const MADINA_AIRPORT = /\b(madina|medina|madinah|medinah)\b/i;
export function airportName(place: unknown): string {
    const p = String(place ?? '').trim().replace(/\s+/g, ' ');
    if (!p) return '';
    if (/air ?port|\bapt\b/i.test(p) || /^(jeddah|jed|taif|tif|med|madina|medina)$/i.test(p)) {
        const city = p.replace(/\b(international|intl|air ?port|apt)\b/gi, '').trim();
        const nm = MADINA_AIRPORT.test(city) || /^med$/i.test(city) ? 'Madina' : /^jed/i.test(city) ? 'Jeddah' : /^(taif|tif)$/i.test(city) ? 'Taif'
            : city.toLowerCase().replace(/\b\w/g, c => c.toUpperCase());
        return `${nm || 'The'} Airport`;
    }
    return '';
}
function airportParts(rows: Row[], key: 'checkin' | 'checkout'): [string, Row[]][] {
    const head = key === 'checkin' ? 'From' : 'Departing to';
    const byName = new Map<string, Row[]>();
    for (const r of rows) {
        const place = key === 'checkin' ? r.from_place : r.to_place;
        const name = airportName(place);
        const other = String(place ?? '').trim();
        const label = name ? `${head} ${name}` : /^by /i.test(other) ? `${key === 'checkin' ? 'Arriving' : 'Departing'} ${other.toLowerCase()} (airport leg)` : `${head} the airport (no airport on the slip)`;
        byName.set(label, [...(byName.get(label) || []), r]);
    }
    if (!byName.size) return [[`${head} the airport`, []]];
    return [...byName].sort((a, b) => b[1].length - a[1].length);
}

// Totals of what the table shows, as a row: As. (assigned), T (guests), G, L, C, I — the same numbers as the rows above it
export const countsOf = (list: Row[]) => ({
    n: list.length, as: list.reduce((s, r) => s + assignedCount(r), 0), t: list.reduce((s, r) => s + guests(r), 0),
    g: list.reduce((s, r) => s + num(r.gents), 0), l: list.reduce((s, r) => s + num(r.ladies), 0),
    c: list.reduce((s, r) => s + num(r.children ?? r.child), 0), i: list.reduce((s, r) => s + num(r.infants ?? r.infant), 0),
});
// The pax columns in the order the site's desks read them: Madina puts Children before Ladies (As. T G C L I); Makkah keeps As. T G L C I
export const paxOrder = (site: string) => (site === 'medina' ? ['as', 't', 'g', 'c', 'l', 'i'] : ['as', 't', 'g', 'l', 'c', 'i']);
const paxVal = (r: Row, id: string) => (id === 'as' ? assignedCount(r) : id === 't' ? guests(r) : id === 'g' ? num(r.gents) : id === 'l' ? num(r.ladies) : id === 'c' ? num(r.children ?? r.child) : num(r.infants ?? r.infant));
const PAX_HEAD: Record<string, string> = { as: 'As.', t: 'T', g: 'G', l: 'L', c: 'C', i: 'I' };
export const partSum = (list: Row[]) => `${list.length} slip${list.length === 1 ? '' : 's'} · ${list.reduce((s, r) => s + guests(r), 0)} guests`;

/* ===== First accommodation (where the luggage is) ===== */
// A group's second stay here has the SH with prefix S (S44030); its luggage stays in the building of its first stay (44030) — the earliest stay of that SH
// without the S that has a building. (Moved from the Movement page, which was folded into this one.)
const LUGGAGE_PREFIX = 'S';
export function luggageIndex(rows: Slip[]) {
    const idx = new Map<string, Slip[]>();
    for (const r of rows) {
        const key = String(r.sh_no ?? '').trim().toUpperCase();
        if (!key || r.deleted) continue;
        if (!idx.has(key)) idx.set(key, []);
        idx.get(key)!.push(r);
    }
    for (const list of idx.values()) list.sort((a, b) => `${a.checkin_date}T${a.checkin_time}`.localeCompare(`${b.checkin_date}T${b.checkin_time}`));
    return idx;
}
export function luggageAt(idx: Map<string, Slip[]>, sh: unknown) {
    const s = String(sh ?? '').trim().toUpperCase();
    if (!(s.startsWith(LUGGAGE_PREFIX) && /^\d+$/.test(s.slice(LUGGAGE_PREFIX.length)))) return '';
    const first = (idx.get(s.slice(LUGGAGE_PREFIX.length)) || []).find(r => String(r.building || '').trim());
    return first ? String(first.building).trim() : '';
}

/* ===== Makkah check-ins: how a group comes from Madina ===== */
// UMS knows only the flight into the country and the one out of it, never the leg between the cities. Madina's desk has it: the group's trip to Makkah on
// Madina's Transport day, else "By car / By bus / By train" as the To of its Madina slip.
export type CityTrip = { sh: string; day: string; at?: string; bus?: unknown; vehicle?: string; vehicle_label?: string };
/** The trips to Makkah of Madina's Transport days, each with the vehicle it really rides in (grouped trips take their main trip's) */
export function tripsToMakkah(days: any[][], resolve: (rows: any[]) => Map<string, any>, baseSh: (s: unknown) => string): CityTrip[] {
    return days.flatMap(list => {
        const info = resolve(list);
        return list.flatMap(t => {
            const i = info.get(t.key) || {}, sh = baseSh(t.ref);
            if (!sh || !/-\s*MAKKAH\s*$/i.test(String(i.route || t.route || ''))) return [];   // not a Ziyarat outing or an airport trip
            return [{ sh, day: t.day, at: t.at, bus: i.bus ?? t.bus, vehicle: i.vehicle || t.vehicle, vehicle_label: i.vlabel || t.vehicle_label }];
        });
    });
}
const dayPlus = (d: string, n: number) => { const x = new Date(`${d}T12:00`); x.setDate(x.getDate() + n); return ymd(x); };
/** The Madina stay a Makkah check-in comes from: the same SH, leaving Madina that day or the day before (the latest one) */
export function madinaStay(r: Row, other: Slip[], baseSh: (s: unknown) => string): Slip | undefined {
    const k = baseSh(r.sh_no), d = String(r.checkin_date || '');
    if (!k || !d) return undefined;
    const y = dayPlus(d, -1);
    return other.filter(o => !o.deleted && baseSh(o.sh_no) === k && (o.checkout_date === d || o.checkout_date === y))
        .sort((a, b) => `${b.checkout_date}${b.checkout_time}`.localeCompare(`${a.checkout_date}${a.checkout_time}`))[0];
}
/** Every vehicle of the group on the day it leaves Madina (a group can split over a bus and a car), else the mode on its slips; [] = not known */
export function fromMadina(r: Row, trips: CityTrip[], stay: Slip | undefined, baseSh: (s: unknown) => string, tripMode: (t: any) => string): { mode: string; detail: string }[] {
    const k = baseSh(r.sh_no), d = String(r.checkin_date || '');
    if (!k || !d) return [];
    for (const day of [...new Set([String(stay?.checkout_date || d), d, dayPlus(d, -1)])]) {
        const mine = trips.filter(t => t.sh === k && t.day === day);
        if (!mine.length) continue;
        const out = mine.map(t => {
            const when = [day === d ? '' : new Date(`${day}T12:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }), String(t.at || '').slice(11, 16)].filter(Boolean).join(' ');
            const word = t.vehicle === 'car' ? 'Car' : t.vehicle === 'other' ? (t.vehicle_label || 'Vehicle') : 'Bus';
            return { mode: tripMode(t), detail: [`from Madina${when ? ` ${when}` : ''}`, t.bus != null && t.bus !== '' ? `${word} ${t.bus}` : ''].filter(Boolean).join(', ') };
        });
        return out.filter((x, i) => out.findIndex(y => y.mode === x.mode && y.detail === x.detail) === i);
    }
    for (const p of stay ? [stay.to_place, r.from_place] : []) {   // no Madina stay before it: "By car" on the slip is the way from the airport
        const m = /^by (car|bus|train)$/i.exec(String(p ?? '').trim());
        if (m) return [{ mode: `By ${m[1].toLowerCase()}`, detail: 'from the slip' }];
    }
    return [];
}

/* ===== CSV ===== */
export const COL_IDS = ['time', 'fl', 'sh', 'lug', 'group', 'leader', 'building', 'rooms', 'as', 't', 'g', 'l', 'c', 'i', 'other'] as const;
export function toCSV(kind: 'in' | 'out', parts: [string | null, Row[]][], opts: { flights: boolean; hidden: string[]; flightText: (r: Row) => string; luggage: (r: Row) => string; pax?: string[] }) {
    const pax = opts.pax || paxOrder('');
    const head = kind === 'in'
        ? ['Check-in', ...(opts.flights ? ['Flight'] : []), 'SH No', 'First accommodation', 'Group', 'Group Leader', 'Building', 'Rooms', ...pax.map(id => PAX_HEAD[id]), 'Check-out']
        : ['Check-out', ...(opts.flights ? ['Flight'] : []), 'SH No', 'First accommodation', 'Group', 'Group Leader', 'Building', 'Rooms', ...pax.map(id => PAX_HEAD[id]), 'Check-in'];
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    // the same columns as the table on screen (Settings → Check-ins page)
    const ids = ['time', ...(opts.flights ? ['fl'] : []), 'sh', 'lug', 'group', 'leader', 'building', 'rooms', ...pax, 'other'];
    const keep = (i: number) => !opts.hidden.includes(ids[i]);
    const lines: string[] = [];
    for (const [title, list] of parts) {
        if (title) { if (lines.length) lines.push(''); lines.push(esc(`${title} — ${partSum(list)}`)); }
        lines.push(head.filter((_, i) => keep(i)).join(','));
        for (const r of list) {
            const ci = parseDT(r.checkin_date, r.checkin_time), co = parseDT(r.checkout_date, r.checkout_time);
            const mid = [r.sh_no || '', opts.luggage(r), groupName(r), leaderName(r), (r.building || '').trim(), roomsFromSlip(r).join(' '), ...pax.map(id => paxVal(r, id))];
            const fl = opts.flights ? [opts.flightText(r)] : [];
            const row = kind === 'in' ? [fmtDT(ci), ...fl, ...mid, fmtDT(co)] : [fmtDT(co), ...fl, ...mid, fmtDT(ci)];
            lines.push(row.filter((_, i) => keep(i)).map(esc).join(','));
        }
        const k = countsOf(list), fl = opts.flights ? [''] : [];
        lines.push(['Total', ...fl, '', '', `${k.n} slips`, '', '', '', ...pax.map(id => k[id as keyof typeof k]), ''].filter((_, i) => keep(i)).map(esc).join(','));
    }
    return lines.join('\r\n');
}

/* ===== Print table: A4 landscape, 1 cm margins, in a tab of its own ===== */
const escH = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]!));
export function printTableHtml(kind: 'in' | 'out', rows: Row[], parts: [string | null, Row[]][], siteLabel: string, rangeLabel: string, luggage: (r: Row) => string = () => '', glci = false, paxCols?: string[]) {
    const lug = rows.some(r => luggage(r));   // the First accommodation column only when a group in the table has luggage elsewhere
    // the pax columns: Total Pax, plus G L C I when ticked (Makkah), or the site's own list (Madina: As. T G C L I, always) — a totals row under each table when more than Total Pax
    const pax = paxCols && paxCols.length ? paxCols : glci ? ['t', 'g', 'l', 'c', 'i'] : ['t'];
    const many = pax.length > 1;
    const n = (lug ? 7 : 6) + pax.length;
    const paxTd = (r: Row) => pax.map(id => id === 't' ? `<td><b>${guests(r)}</b></td>` : `<td>${paxVal(r, id)}</td>`).join('');
    const title = `${kind === 'in' ? 'Check-ins' : 'Check-outs'} · ${siteLabel}`;
    const total = rows.reduce((s, r) => s + guests(r), 0);
    const rowHtml = (r: Row) => {
        const ci = parseDT(r.checkin_date, r.checkin_time), co = parseDT(r.checkout_date, r.checkout_time);
        return `<tr><td>${escH(r.sh_no ?? '')}</td>${lug ? `<td>${escH(luggage(r) || '-')}</td>` : ''}<td><b>${escH(groupName(r) || '-')}</b><br><span class="gl">${escH(leaderName(r))}</span></td><td>${escH((r.building || '').trim() || '-')}</td><td class="rooms">${roomsHtml(r)}</td>${paxTd(r)}<td>${escH(fmtDT(ci))}</td><td>${escH(fmtDT(co))}</td></tr>`;
    };
    const thead = `<thead><tr><th>SH No</th>${lug ? '<th>First accommodation</th>' : ''}<th>Group / Group Leader</th><th>Building</th><th>Rooms</th>${pax.map(id => `<th>${id === 't' ? 'Total Pax' : PAX_HEAD[id]}</th>`).join('')}<th>Check-in</th><th>Check-out</th></tr></thead>`;
    const extra = pax.filter(id => id !== 't').length;   // 4% each; Rooms gives up the room past G L C I
    const colgroup = many ? `<colgroup><col style="width:7%">${lug ? '<col style="width:9%">' : ''}<col style="width:${lug ? 18 : 22}%"><col style="width:9%"><col style="width:${(lug ? 17 : 22) - 4 * (extra - 4)}%">${pax.map(id => `<col style="width:${id === 't' ? 6 : 4}%">`).join('')}<col style="width:9%"><col style="width:9%"></colgroup>` : lug ? '<colgroup><col style="width:8%"><col style="width:10%"><col style="width:22%"><col style="width:10%"><col style="width:20%"><col style="width:8%"><col style="width:11%"><col style="width:11%"></colgroup>' : '<colgroup><col style="width:8%"><col style="width:25%"><col style="width:10%"><col style="width:25%"><col style="width:8%"><col style="width:12%"><col style="width:12%"></colgroup>';
    const totRow = (list: Row[]) => { const c = countsOf(list); return `<tfoot><tr class="tot"><td colspan="${lug ? 5 : 4}">Total · ${c.n} group${c.n === 1 ? '' : 's'}</td>${pax.map(id => `<td>${c[id as keyof typeof c]}</td>`).join('')}<td colspan="2"></td></tr></tfoot>`; };
    const tables = parts.map(([t, list]) => (t ? `<h2>${escH(t)} <small>${escH(partSum(list))}</small></h2>` : '') + `<table>${colgroup}${thead}<tbody>${list.length ? list.map(rowHtml).join('') : `<tr><td colspan="${n}">None in this range.</td></tr>`}</tbody>${many && list.length ? totRow(list) : ''}</table>`).join('');
    return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>${escH(title)}</title>
<style>
@page { size: A4 landscape; margin: 10mm; }
html, body { margin: 0; background: #fff; color: #000; font: 11px/1.3 Arial, Helvetica, sans-serif; }
body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
h1 { font-size: 15px; margin: 0 0 2px; text-align: center; }
h2 { font-size: 13px; margin: 10px 0 4px; break-after: avoid; page-break-after: avoid; }
h2 small { font-weight: normal; font-size: 11px; margin-left: 6px; }
.sub { text-align: center; font-size: 11px; margin: 0 0 6px; }
table { width: 100%; border-collapse: collapse; table-layout: fixed; }
th, td { border: 1px solid #000; padding: 3px 4px; text-align: center; vertical-align: middle; overflow-wrap: anywhere; }
th { background: #eee; font-size: 11px; }
thead { display: table-header-group; }
tr { break-inside: avoid; page-break-inside: avoid; }
td .gl { font-size: 10px; }
td.rooms { font-size: 10px; }
tr.tot td { background: #e8e8e8; font-weight: 700; border-top: 2px solid #000; }
.excl { display: inline-block; border: 1px solid #000; border-radius: 2px; padding: 0 2px; font-size: .85em; font-weight: 700; white-space: nowrap; }
.bar { position: sticky; top: 0; display: flex; gap: 10px; align-items: center; padding: 8px 12px; background: #fffaf1; border-bottom: 1px solid #dcc7a4; font: 13px system-ui, sans-serif; }
.bar button { font: inherit; padding: 5px 14px; border: 1px solid #d4af37; border-radius: 8px; background: #d4af37; color: #fff; font-weight: 700; cursor: pointer; }
@media screen { body { background: #e9e6df; } .page { width: 277mm; margin: 10mm auto; padding: 10mm; background: #fff; box-shadow: 0 4px 16px rgba(0,0,0,.15); } }
@media print { .bar { display: none; } }
</style></head>
<body>
<div class="bar"><button type="button" onclick="window.print()">Print</button><span>A4 landscape · 1 cm margins — choose A4 and Landscape if the printer asks</span></div>
<div class="page">
<h1>${escH(title)}</h1>
<p class="sub">${escH(rangeLabel)} · ${rows.length} group${rows.length === 1 ? '' : 's'} · ${total} pax</p>
${tables}
</div>
<script>
window.addEventListener('load', function () { setTimeout(function () { window.focus(); window.print(); }, 250); });
</script>
</body></html>`;
}
