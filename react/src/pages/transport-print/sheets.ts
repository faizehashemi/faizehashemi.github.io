// The printed bus sign, the luggage sheet and the day's summary as HTML — the same markup as the old page (views/transport-print/view.js), so the
// paper output (sheets.css) does not change. They are drawn into the page with dangerouslySetInnerHTML; every value goes through esc().
type Row = Record<string, any>;
export const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));

/** "3, 5-7" → Set {3,5,6,7}; empty → null (all) */
export function parseOnly(text: string): Set<number> | null {
    const out = new Set<number>();
    for (const part of String(text).split(/[,\s]+/).filter(Boolean)) {
        const m = part.match(/^(\d+)(?:-(\d+))?$/);
        if (!m) continue;
        const a = Number(m[1]), b = Number(m[2] || m[1]);
        for (let n = Math.min(a, b); n <= Math.max(a, b) && out.size < 1000; n++) out.add(n);
    }
    return out.size ? out : null;
}

type T = { vehicleWord: (v: string, l?: string) => string; sheetDate: (d: string) => string; time12: (a: string) => string };

// "Departs from SNOOD" — plus the pick-ups of grouped trips given another building on the Transport day page
function fromLine(b: Row) {
    const other = (b.rows as Row[]).slice(1).filter(r => r.building && r.building !== b.building);
    if (!b.building && !other.length) return '';
    return `<b class="from">${b.building ? `Departs from ${esc(b.building)}` : 'Departs from —'}${other.length
        ? `<small> · pick up ${other.map(r => `SH ${esc(r.ref)} at ${esc(r.building)}`).join(', ')}</small>` : ''}</b>`;
}

export function sheet(T: T, day: string, dest: Row, b: Row) {
    const many = b.rows.length > 3;
    return `<section class="sheet${many ? ' many' : ''}">
      <table>
        <colgroup><col style="width:24%"><col style="width:46%"><col style="width:17%"><col style="width:13%"></colgroup>
        <tr><td class="h date">${esc(T.sheetDate(day))}</td>
            <td class="h bus${T.vehicleWord(b.vehicle, b.vlabel).length > 5 ? ' long' : ''}" rowspan="2"><span class="w">${esc(T.vehicleWord(b.vehicle, b.vlabel))}</span><span class="n">${esc(b.bus ?? '')}</span></td>
            <td class="h dest${(dest.label + (b.rows[0]?.part ? ' X GENTS' : '')).length > 8 ? ' long' : ''}" colspan="2">${esc(dest.label)}${b.rows[0]?.part ? `<br>${b.rows[0].part === 'gents' ? 'GENTS' : 'LADIES'}` : ''}</td></tr>
        <tr><td class="h time">${esc(T.time12(b.at))}</td><td class="h col">SH REF</td><td class="h col">PAX NO</td></tr>
        ${b.rows.map((r: Row) => `<tr class="row"><td>${esc(r.operator || '')}</td><td>${esc(r.leader || '')}</td><td>${esc(r.ref)}</td><td>${esc(r.pax)}</td></tr>`).join('')}
      </table>
      <div class="foot"><span>${fromLine(b)}${esc([b.transporter, b.vch && `Vch ${b.vch}`].filter(Boolean).join(' · '))}</span>
        ${b.rows.length > 1 ? `<span>Total pax <span class="total">${esc(b.pax)}</span></span>` : ''}</div>
    </section>`;
}

// Format two: A4 portrait — the route as the title, a very large bus number, and a plain SH No / Group / Pax table under it (group name large, leader small).
// Used by default at the Medina site; Makkah keeps format one (the landscape sign above).
// wm: the Hajj Mishkat emblem (assets/mishkat.svg) as a light watermark behind the sheet — switched on and its opacity set on the page.
export function sheet2(T: T, day: string, dest: Row, b: Row, from: string, wm?: { src: string; opacity: number } | null) {   // from: the site's name, used only if a destination has no route
    const word = T.vehicleWord(b.vehicle, b.vlabel);
    return `<section class="sheet sheet2">${wm ? `<img class="s2-wm" src="${esc(wm.src)}" alt="" style="opacity:${Math.min(1, Math.max(0, wm.opacity))}">` : ''}
      <div class="s2-date">Date - ${esc(T.sheetDate(day))}</div>
      <div class="s2-title">${esc(String(dest.route || `${from}-${dest.label}`).replace('-', ' TO ').replace(/ MAKKAH$/, ' MECCA'))}${b.rows[0]?.part ? ` · ${b.rows[0].part === 'gents' ? 'GENTS' : 'LADIES'}` : ''}</div>
      <div class="s2-word">${esc(word)} NO.${b.at ? ` <small>${esc(T.time12(b.at))}</small>` : ''}</div>
      <div class="s2-num"><span class="n">${esc(b.bus ?? '')}</span></div>
      <table class="s2-tbl"><colgroup><col style="width:17%"><col><col style="width:12%"></colgroup>
        <thead><tr><th>SH No.</th><th>GROUP</th><th>PAX</th></tr></thead>
        <tbody>${b.rows.map((r: Row) => `<tr><td class="n">${esc(r.ref)}</td><td><b>${esc(r.operator || '')}</b>${r.leader ? `<span>${esc(r.leader)}</span>` : ''}</td><td class="n">${esc(r.pax)}</td></tr>`).join('')}</tbody>
        ${b.rows.length > 1 ? `<tfoot><tr><td colspan="2">TOTAL</td><td class="n">${esc(b.pax)}</td></tr></tfoot>` : ''}
      </table>
      ${fromLine(b) ? `<div class="s2-from">${fromLine(b)}</div>` : ''}
    </section>`;
}

// Luggage sheet: A4 landscape, one per bus. The bus number and the day and date small on top, the groups in a table of big bold black type, and the total.
const DAYS = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
/** "2026-11-04T08:00" → "WEDNESDAY 04-11-2026 · 08:00" */
const lugDate = (at: string) => { const d = String(at || ''); if (!/^\d{4}-\d{2}-\d{2}/.test(d)) return ''; const w = DAYS[new Date(`${d.slice(0, 10)}T12:00`).getDay()]; return `${w} ${d.slice(8, 10)}-${d.slice(5, 7)}-${d.slice(0, 4)}${d.length >= 16 ? ` · ${d.slice(11, 16)}` : ''}`; };
export function luggageSheet(T: T, b: Row) {
    const n = b.rows.length, size = n <= 3 ? 'l1' : n <= 6 ? 'l2' : n <= 10 ? 'l3' : 'l4';
    return `<section class="lug ${size}">
      <div class="lug-head"><div class="lug-no">${esc(T.vehicleWord(b.vehicle, b.vlabel))} No. ${esc(b.bus ?? '')}</div><div class="lug-date">${esc(lugDate(b.at || b.rows[0]?.at))}</div></div>
      <table class="lug-tbl">
        <thead><tr><th>GROUP NAME</th><th>GROUP LEADER</th><th>SH NO.</th><th>PAX</th></tr></thead>
        <tbody>${b.rows.map((r: Row) => `<tr><td>${esc(r.operator || '')}</td><td>${esc(r.leader || '')}</td><td class="n">${esc(r.ref)}</td><td class="n">${esc(r.pax)}</td></tr>`).join('')}</tbody>
        ${n > 1 ? `<tfoot><tr><td colspan="3">TOTAL</td><td class="n">${esc(b.pax)}</td></tr></tfoot>` : ''}
      </table>
    </section>`;
}

export type Libs = T & { tripRows: (buses: Row[]) => { r: Row; b: Row; rider: boolean }[]; ziyaratSummary: (day: string, g: Row, opts?: { rooms?: boolean }) => { html: string; rest: Row[] } };
/** a group's room numbers on the Transport day (Madina: Bus sheets → Include room numbers) */
const roomsOf = (r: Row) => (Array.isArray(r.rooms) ? r.rooms.join(', ') : String(r.rooms || ''));

// plain = the "Umrah normal" format: no BUS NO, BUILDING, TRANSPORTER or VEHICLE columns (print, picture and Excel)
function table(L: Libs, day: string, { dest, buses }: { dest: Row; buses: Row[] }, rooms = false, plain = false) {
    const pax = buses.reduce((s, b) => s + b.pax, 0);
    if (plain) return `<table class="sum plain">
      <colgroup><col style="width:30%"><col style="width:${rooms ? 26 : 34}%"><col style="width:12%"><col style="width:9%"><col style="width:15%">${rooms ? '<col style="width:8%">' : ''}</colgroup>
      <thead>
        <tr class="band"><th class="d" colspan="2">${esc(L.sheetDate(day))}</th><th class="t" colspan="${rooms ? 4 : 3}">${esc(dest.label)}</th></tr>
        <tr class="cols"><th>GROUP</th><th>GROUP LEADER</th><th>SH REF</th><th>PAX</th><th>TIME</th>${rooms ? '<th>ROOM NO</th>' : ''}</tr>
      </thead>
      <tbody>${L.tripRows(buses).map(({ r, b, rider }) => `<tr${rider ? ' class="rider"' : ''}>
        <td>${esc(r.operator || '')}</td><td>${esc(r.leader || '')}</td><td class="n">${esc(r.ref)}</td><td class="n">${esc(r.pax)}</td>
        <td class="n">${esc(L.time12(b.at))}</td>${rooms ? `<td>${esc(roomsOf(r))}</td>` : ''}</tr>`).join('')}</tbody>
      <tfoot><tr><td colspan="3">${buses.reduce((s, b) => s + b.rows.length, 0)} groups</td><td class="n">${pax}</td><td colspan="${rooms ? 2 : 1}"></td></tr></tfoot>
    </table>`;
    return `<table class="sum">
      <colgroup><col style="width:6%"><col style="width:17%"><col style="width:22%"><col style="width:9%"><col style="width:6%"><col style="width:9%"><col style="width:11%"><col style="width:12%"><col style="width:8%">${rooms ? '<col style="width:10%">' : ''}</colgroup>
      <thead>
        <tr class="band"><th class="d" colspan="2">${esc(L.sheetDate(day))}</th><th class="t" colspan="${rooms ? 8 : 7}">${esc(dest.label)}</th></tr>
        <tr class="cols"><th>BUS NO</th><th>GROUP</th><th>GROUP LEADER</th><th>SH REF</th><th>PAX</th><th>TIME</th><th>BUILDING</th><th>TRANSPORTER</th><th>VEHICLE</th>${rooms ? '<th>ROOM NO</th>' : ''}</tr>
      </thead>
      <tbody>${L.tripRows(buses).map(({ r, b, rider }) => `<tr${rider ? ' class="rider"' : ''}>
        <td class="n">${esc(b.bus ?? '')}</td><td>${esc(r.operator || '')}</td><td>${esc(r.leader || '')}</td><td class="n">${esc(r.ref)}</td><td class="n">${esc(r.pax)}</td>
        <td class="n">${esc(L.time12(b.at))}</td><td>${esc(r.building || b.building || '')}</td><td>${esc(r.transporter || b.transporter || '')}</td><td>${esc(L.vehicleWord(b.vehicle, b.vlabel))}</td>${rooms ? `<td>${esc(roomsOf(r))}</td>` : ''}</tr>`).join('')}</tbody>
      <tfoot><tr><td colspan="4">${buses.length} vehicle${buses.length === 1 ? '' : 's'} · ${buses.reduce((s, b) => s + b.rows.length, 0)} groups</td><td class="n">${pax}</td><td colspan="${rooms ? 5 : 4}"></td></tr></tfoot>
    </table>`;
}

/** The day's summary: per destination, in the sheet yellows — every chosen trip with its time, vehicle and number */
export function summary(L: Libs, day: string, groups: Row[], rooms = false, plain = false) {
    return groups.map(g => {
        // Medina Ziyarat split into gents / ladies: the desks' Ziyarat sheets, then any bus not split as usual
        if (g.dest.id === 'mdziyarat' && !plain) { const z = L.ziyaratSummary(day, g, { rooms }); return z.html + (z.rest.length ? table(L, day, { dest: g.dest, buses: z.rest }, rooms) : ''); }
        return table(L, day, g as { dest: Row; buses: Row[] }, rooms, plain);
    }).join('');
}

/** A sheet is one fixed page: with many groups, step its text down (fit1 → fit4) until nothing runs past the bottom edge. */
export function fitSheets(root: ParentNode) {
    // format two: the bus number takes the room the groups table leaves, as large as fits
    for (const s of root.querySelectorAll<HTMLElement>('.sheet2')) {
        const box = s.querySelector<HTMLElement>('.s2-num'), n = box?.firstElementChild as HTMLElement | null;
        if (!box || !n) continue;
        const rows = s.querySelectorAll('tbody tr').length;
        s.style.setProperty('--s2-row', rows > 12 ? '9pt' : rows > 8 ? '11pt' : rows > 5 ? '14pt' : '18pt');
        let lo = 40, hi = 520;
        for (let i = 0; i < 12; i++) { const mid = (lo + hi) / 2; n.style.fontSize = mid + 'pt'; if (n.scrollHeight <= box.clientHeight + 1 && n.scrollWidth <= box.clientWidth + 1) lo = mid; else hi = mid; }
        n.style.fontSize = lo + 'pt';
    }
    for (const s of root.querySelectorAll<HTMLElement>('.sheet:not(.sheet2)')) {
        s.classList.remove('fit1', 'fit2', 'fit3', 'fit4');
        for (let k = 1; k <= 4 && s.scrollHeight > s.clientHeight + 1; k++) { if (k > 1) s.classList.remove(`fit${k - 1}`); s.classList.add(`fit${k}`); }
    }
}

/** A luggage sheet is one fixed page: step the table text down until the groups and the total fit above the bottom edge (needs the sheets on screen / in print mode). */
export function fitLuggage(root: ParentNode) {
    for (const l of root.querySelectorAll<HTMLElement>('.lug')) {
        const cells = [...l.querySelectorAll<HTMLElement>('.lug-tbl td')];
        let pt = parseFloat(getComputedStyle(cells[0] ?? l).fontSize) * 0.75 || 14;
        while (pt > 6 && l.scrollHeight > l.clientHeight + 1) { pt -= 0.5; for (const c of cells) { c.style.fontSize = `${pt}pt`; c.style.padding = `${Math.max(0.4, pt / 12)}mm`; } }
    }
}
