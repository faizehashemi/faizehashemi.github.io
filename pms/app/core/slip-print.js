// The accommodation slip as printed (Print slips page) — one source for every page that shows slips:
//   slipHTML(rec, rows)       one copy of the slip (same markup the Print page always used)
//   printSlips(recs)          print A5 landscape, two copies per page, one page per slip
//   openGlCopies(recs, opts)  a window with each slip as an A5 card in its building colour, to snip
//                             or copy as an image for the group leader
// The Print page keeps its own stylesheet; other pages get SLIP_CSS (scoped to .pms-slips).

import { tripOf, itineraryHTML, ITINERARY_CSS, fitItineraries } from './itinerary.js';
import { arriveMode, leaveMode } from './travel-mode.js';
import { loadScript } from './lib.js';
import { loadSettings, DEFAULTS } from './settings.js';
import { getPrefs } from './prefs.js';
import { taabbudaatQr } from './forms-qr.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function ymdToDMY(ymd) { if (!ymd) return ''; const [y, m, d] = ymd.split('-'); return `${d}/${m}/${y}`; }
// group leader as printed: a dash when there is none
const glName = (rec) => String(rec.group_leader ?? '').trim() || '-';
function hhmmToHMS(hhmm) { if (!hhmm) return ''; const [h, m] = hhmm.split(':'); return `${h}:${m}:00`; }

// GL copy ink per building (Setup → GL copy colours, setting gl_colors). The building's own entry, else one whose
// name is part of it (old slips say "BAHA 2"), else black.
export async function glColors() {
    try { return { ...DEFAULTS.gl_colors, ...((await loadSettings()).settings.gl_colors || {}) }; }
    catch { return { ...DEFAULTS.gl_colors }; }
}
export function glColor(rec, colors) {
    const b = String(rec.building || '').trim().toUpperCase();
    if (!b) return '#000000';
    const keys = Object.keys(colors || {});
    const k = keys.find(x => x.toUpperCase() === b) || keys.find(x => x && b.includes(x.toUpperCase()));
    return k ? colors[k] : '#000000';
}
const inkStyle = (c) => `--ink:${c};--border:${c}`;

// SNOOD rooms that share an entrance (x02+x03, x08+x09, x12+x13, x18+x19)
export function findCombinedRooms(rec, rows) {
    const pairs = [['2', '3'], ['8', '9'], ['12', '13'], ['18', '19']];
    const g = (rec.rooms?.gents || []).slice(0, rows);
    const l = (rec.rooms?.ladies || []).slice(0, rows);
    const rooms = new Set([...g, ...l].map(r => String(r?.room_no || '').trim()).filter(Boolean));
    const combos = new Set();
    for (const room of rooms) {
        if (!/^\d+$/.test(room)) continue;
        for (const [a, b] of pairs) {
            for (const [s1, s2] of [[a, b], [b, a]]) {
                if (room.endsWith(s1)) {
                    const prefix = room.slice(0, room.length - s1.length);
                    if (rooms.has(prefix + s2)) combos.add(`${prefix + a} & ${prefix + b}`);
                }
            }
        }
    }
    return Array.from(combos).sort((x, y) => x.localeCompare(y, undefined, { numeric: true }));
}

/** Room rows a slip needs so that none is cut off (at least `min`). */
export const rowsFor = (rec, min = 8) => Math.max(min, (rec.rooms?.gents || []).length, (rec.rooms?.ladies || []).length);

// Exclusive rooms say "EXCL"; their building shows only when this is ticked (Check-ins and Print pages, kept in this browser)
export const EXCL_BLD_KEY = 'pms_excl_building';
export const showExclBuilding = () => { try { return localStorage.getItem(EXCL_BLD_KEY) === '1'; } catch { return false; } };
export const setShowExclBuilding = (on) => { try { localStorage.setItem(EXCL_BLD_KEY, on ? '1' : '0'); } catch { } };

// the group leader's room (Pick rooms marks it, or the GL button on the slip) says GL — on the slip, the printed slip and the GL copy
const glTag = (r) => (r && r.room_no && r.gl ? `<small class="gl-room" style="display:inline-block;margin-top:.5mm;padding:0 1.2mm;border:1.2px solid currentColor;border-radius:1mm;margin-left:1.2mm;font-size:1em;font-weight:900;line-height:1.15;letter-spacing:.4px;vertical-align:baseline">GL</small>` : '');
/** One copy of the slip. */
// Printed slips (not the GL copy) end with a checkout box for the desk — stamp or sign — and the note that the slip is needed later
const ADMIN_BOX = `<table class="grid pair slip-adm" style="margin-top:2mm"><tbody><tr><th style="line-height:1.15">CHECKOUT<small style="display:block;font-size:7.5px;font-weight:700;letter-spacing:.3px">ADMIN USE ONLY</small></th>
      <td style="height:13mm;vertical-align:bottom!important;font-size:8px!important;color:#666">Stamp / Sign</td></tr></tbody></table>`;
const SLIP_NOTE = `<div class="slip-req" style="margin-top:1.5mm;border:1px dashed #111;border-left:3px solid #111;padding:1mm 1.8mm;font-size:9px;line-height:1.25;text-align:left">
      <b>Note:</b> This slip is required during Hisaab / Passport collection / Key card submission and Checkout.</div>`;
// at the foot of every slip: the guests' Taabbudaat form (pms/makkah/forms/2) as a QR code, for the araz in Huzurala TUS
const ARAZ_CARD = `<div class="slip-araz" style="margin-top:1.5mm;display:flex;gap:2mm;align-items:center;border:1px solid #111;border-radius:1.5mm;padding:1mm 1.8mm;text-align:left">
      ${taabbudaatQr('15mm')}<div style="font-size:9px;line-height:1.3"><b style="font-size:10.5px">🤲 Taabbudaat — for araz in Huzurala TUS</b><br>Scan with your phone camera to write the tawaf and khatmul Quran (siparaa) you do (your ITS number is needed).</div></div>`;

/** One copy of the slip; opts.admin = the printed slip (checkout box for the desk) */
export function slipHTML(rec, rows, opts = {}) {
    if (rec.site === 'medina') return layoutSlip(rec, rows, opts, slipLayout('medina'));
    const gents = (rec.rooms?.gents || []).slice(0, rows);
    const ladies = (rec.rooms?.ladies || []).slice(0, rows);
    const fillRows = (arr) => {
        const out = [];
        for (let i = 0; i < rows; i++) {
            const r = arr[i];
            const room = r && r.room_no ? r.room_no : '-';
            const beds = r && (r.assigned !== '' && r.assigned != null) ? r.assigned
                : (r && (r.capacity !== '' && r.capacity != null) ? r.capacity : 0);
            // an Exclusive room says so, with its building (the row's own, else the slip's)
            const exB = r && showExclBuilding() ? ` · ${esc(String(r.building || rec.building || '').toUpperCase())}` : '';   // empty rows have no room (and no building)
            const excl = r && r.room_no && r.exclusive ? `<small style="display:block;font-size:8px;font-weight:700;line-height:1.1">EXCL${exB}</small>` : '';
            out.push(`<tr><td>${esc(room)}${excl}${glTag(r)}</td><td>${esc(beds)}</td></tr>`);
        }
        return out.join('');
    };
    let noteHTML = '';
    if (String(rec.building || '').toUpperCase().includes('SNOOD')) {
        const combos = findCombinedRooms(rec, rows);
        if (combos.length) noteHTML = `<div class="gl-note">Please note: these rooms have combined entrance: ${esc(combos.join(', '))}</div>`;
    }
    return `
  <div class="slip" data-rec-id="${esc(rec.id)}">
    <div class="title">ACCOMODATION DETAILS</div>
    <table class="grid pair">
      <tbody>
        <tr><th>TOUR NAME</th><td colspan="3">${esc(rec.tour_name)}</td></tr>
        <tr><th>GRP LEADER</th><td colspan="3">${esc(glName(rec))}</td></tr>
        <tr><th>CHECK IN</th><td>${ymdToDMY(rec.checkin_date || '')}</td><td>${hhmmToHMS(rec.checkin_time || '')}</td><td></td></tr>
        <tr><th>CHECK OUT</th><td>${ymdToDMY(rec.checkout_date || '')}</td><td>${hhmmToHMS(rec.checkout_time || '')}</td><td></td></tr>
        <tr><th>BUILDING</th><td colspan="3">${esc(rec.building)}</td></tr>
        ${getPrefs().slipFromTo ? `<tr><th>FROM</th><td>${esc(rec.from_place || '-')}</td><th>TO</th><td>${esc(rec.to_place || '-')}</td></tr>` : ''}   <!-- only with Settings → Slip page → From / To -->
        ${rec.site === 'medina' ? `<tr><th>MODE</th><td>${esc(arriveMode(rec).mode || '-')}</td><th>MODE</th><td>${esc(rec._leave || leaveMode(rec).mode || '-')}</td></tr>` : ''}   <!-- Madina: how the group came and leaves (core/travel-mode.js) -->
        <tr><th>SH NO.</th><td>${esc(rec.sh_no)}</td><th>TOTAL</th><td>${esc(rec.total)}</td></tr>
        <tr><th>GENTS</th><td>${esc(rec.gents)}</td><th>LADIES</th><td>${esc(rec.ladies)}</td></tr>
        <tr><th>CHILDREN</th><td>${esc(rec.children)}</td><th>INFANTS</th><td>${esc(rec.infants)}</td></tr>
      </tbody>
    </table>
    ${String(rec.notes || '').trim() ? `<table class="grid pair" style="margin-top:2mm"><tbody><tr><th>NOTES</th><td colspan="3" class="slip-notes" style="text-align:left!important;white-space:pre-wrap">${esc(String(rec.notes).trim())}</td></tr></tbody></table>` : ''}
    <div class="subtables">
      <table class="mini"><caption>GENTS</caption><thead><tr><th>Room No</th><th>Assigned Beds</th></tr></thead><tbody>${fillRows(gents)}</tbody></table>
      <table class="mini"><caption>LADIES</caption><thead><tr><th>Room No</th><th>Assigned Beds</th></tr></thead><tbody>${fillRows(ladies)}</tbody></table>
    </div>
    ${noteHTML}
    ${opts.admin ? ADMIN_BOX : ''}${SLIP_NOTE}${ARAZ_CARD}
  </div>`;
}

/* ------------------------------ slip layout (Madina) ------------------------------ */
// Front desk → Slip builder: the Madina slip is drawn from a layout the desk arranges — which rows, in what order and pairs, each field's label, colour,
// weight and size, the room tables and the footer. Kept as the site setting slip_layout; DEFAULT_LAYOUT is the slip as it was (with the highlights).
export const SLIP_FIELDS = {
    tour: ['TOUR NAME', (r) => r.tour_name],
    leader: ['GRP LEADER', (r) => glName(r)],
    gl_phone: ['GL PHONE', (r) => r.ums?.glPhone || r.ums?.phone || ''],
    checkin: ['CHECK IN', (r) => [ymdToDMY(r.checkin_date || ''), hhmmToHMS(r.checkin_time || '')], 'dt'],
    checkout: ['CHECK OUT', (r) => [ymdToDMY(r.checkout_date || ''), hhmmToHMS(r.checkout_time || '')], 'dt'],
    checkin_date: ['CHECK IN', (r) => ymdToDMY(r.checkin_date || '')],
    checkout_date: ['CHECK OUT', (r) => ymdToDMY(r.checkout_date || '')],
    building: ['BUILDING', (r) => r.building],
    from: ['FROM', (r) => r.from_place || '-'],
    to: ['TO', (r) => r.to_place || '-'],
    mode_from: ['MODE', (r) => arriveMode(r).mode || '-'],
    mode_to: ['MODE', (r) => r._leave || leaveMode(r).mode || '-'],
    sh: ['SH NO.', (r) => r.sh_no],
    total: ['TOTAL', (r) => r.total],
    gents: ['GENTS', (r) => r.gents],
    ladies: ['LADIES', (r) => r.ladies],
    children: ['CHILDREN', (r) => r.children],
    infants: ['INFANTS', (r) => r.infants],
    // key cards handed to the group: gents + ladies (children and infants usually get none)
    cards: ['CARDS GIVEN', (r) => cardsOf(r)],
    arrival: ['ARRIVAL', (r) => { const a = r.ums?.arrival; return a ? `${ymdToDMY(a.date)} ${a.time || ''} ${a.flight || ''}`.trim() : '-'; }],
    departure: ['DEPARTURE', (r) => { const d = r.ums?.departure; return d ? `${ymdToDMY(d.date)} ${d.time || ''} ${d.flight || ''}`.trim() : '-'; }],
};
export const cardsOf = (r) => (Math.max(0, parseInt(r.gents, 10) || 0) + Math.max(0, parseInt(r.ladies, 10) || 0));
const HL = (color) => ({ color, bold: true, size: 13.5 });
export const DEFAULT_LAYOUT = {
    title: 'ACCOMODATION DETAILS', titleSize: 14, size: 11,
    rows: [['tour'], ['leader'], ['checkin'], ['checkout'], ['building'], ['from', 'to'], ['mode_from', 'mode_to'], ['sh', 'total'], ['gents', 'ladies'], ['children', 'infants'], ['cards']],
    fields: { checkin: HL('#0a8a3a'), checkout: HL('#0a8a3a'), sh: HL('#c8102e'), total: HL('#1a3fc4'), cards: HL('#7a4b00') },
    rooms: { show: true, gentsTitle: 'GENTS', ladiesTitle: 'LADIES', roomLabel: 'Room No', bedsLabel: 'Assigned Beds', color: '#c8102e', bold: true, size: 15 },
    notes: true, adminBox: true, note: 'This slip is required during Hisaab / Passport collection / Key card submission and Checkout.',
};
const LAYOUTS = {};
/** The layout a site's slips are drawn with (the saved one, else the default) */
export const slipLayout = (site) => LAYOUTS[site] || DEFAULT_LAYOUT;
/** Use this layout from now on in this tab (the builder's preview and after a save) */
export const setSlipLayout = (site, layout) => { LAYOUTS[site] = layout || null; };
/** Read the saved layout of a site (called when this module loads, and by the builder) */
export async function loadSlipLayout(site = 'medina') {
    try { const v = (await loadSettings(site)).settings.slip_layout; if (v && Array.isArray(v.rows)) LAYOUTS[site] = v; } catch { }
    return slipLayout(site);
}
loadSlipLayout('medina');

const cssOf = (st, base) => {
    if (!st) return '';
    const p = [];
    if (st.color) p.push(`color:${st.color}!important`);
    if (st.bold) p.push('font-weight:800!important');
    if (st.size && st.size !== base) p.push(`font-size:${Number(st.size)}px!important`);
    return p.length ? ` style="${p.join(';')}"` : '';
};
/** A slip drawn from a layout (Madina) */
export function layoutSlip(rec, rows, opts, L) {
    const base = Number(L.size) || 11, F = L.fields || {}, R = L.rooms || {};
    const lab = (id) => esc((F[id] && F[id].label) || SLIP_FIELDS[id]?.[0] || id);
    const val = (id) => { const f = SLIP_FIELDS[id]; return f ? f[1](rec) : ''; };
    const td = (id, extra = '') => `<td${extra}${cssOf(F[id], base)}>${esc(val(id) ?? '')}</td>`;
    let rowsL = L.rows || [];
    if (!rowsL.some(r => r && r.includes('cards'))) { const i = rowsL.findIndex(r => r && (r.includes('children') || r.includes('infants'))); rowsL = [...rowsL]; rowsL.splice(i < 0 ? rowsL.length : i + 1, 0, ['cards']); }
    const body = rowsL.filter(r => r && r.length && SLIP_FIELDS[r[0]]).map(r => {
        const [a, b] = r;
        if (!b || !SLIP_FIELDS[b]) {
            if (SLIP_FIELDS[a][2] === 'dt') { const [d, t] = val(a); return `<tr><th>${lab(a)}</th><td${cssOf(F[a], base)}>${esc(d)}</td><td>${esc(t)}</td><td></td></tr>`; }
            return `<tr><th>${lab(a)}</th>${td(a, ' colspan="3"')}</tr>`;
        }
        const one = (id) => SLIP_FIELDS[id][2] === 'dt' ? `<th>${lab(id)}</th><td${cssOf(F[id], base)}>${esc(val(id).join(' '))}</td>` : `<th>${lab(id)}</th>${td(id)}`;
        return `<tr>${one(a)}${one(b)}</tr>`;
    }).join('');
    const roomCss = cssOf({ color: R.color, bold: R.bold, size: R.size }, base);
    const fill = (arr) => {
        const out = [];
        for (let i = 0; i < rows; i++) {
            const r = arr[i];
            const room = r && r.room_no ? r.room_no : '-';
            const beds = r && (r.assigned !== '' && r.assigned != null) ? r.assigned : (r && (r.capacity !== '' && r.capacity != null) ? r.capacity : 0);
            const exB = r && showExclBuilding() ? ` · ${esc(String(r.building || rec.building || '').toUpperCase())}` : '';   // empty rows have no room (and no building)
            const excl = r && r.room_no && r.exclusive ? `<small style="display:block;font-size:8px;font-weight:700;line-height:1.1">EXCL${exB}</small>` : '';
            out.push(`<tr><td${r && r.room_no ? roomCss : ''}>${esc(room)}${excl}${glTag(r)}</td><td>${esc(beds)}</td></tr>`);
        }
        return out.join('');
    };
    const mini = (title, list) => `<table class="mini"><caption>${esc(title)}</caption><thead><tr><th>${esc(R.roomLabel || 'Room No')}</th><th>${esc(R.bedsLabel || 'Assigned Beds')}</th></tr></thead><tbody>${fill(list)}</tbody></table>`;
    const notes = L.notes !== false && String(rec.notes || '').trim();
    const sz = base !== 11 ? ` style="--slip-size:${base}px"` : '';
    return `
  <div class="slip slip-l" data-rec-id="${esc(rec.id)}"${sz}>
    <div class="title"${L.titleSize && L.titleSize !== 14 ? ` style="font-size:${Number(L.titleSize)}px"` : ''}>${esc(L.title ?? 'ACCOMODATION DETAILS')}</div>
    <table class="grid pair"><tbody>${body}</tbody></table>
    ${notes ? `<table class="grid pair" style="margin-top:2mm"><tbody><tr><th>NOTES</th><td colspan="3" class="slip-notes" style="text-align:left!important;white-space:pre-wrap">${esc(String(rec.notes).trim())}</td></tr></tbody></table>` : ''}
    ${R.show !== false ? `<div class="subtables">${mini(R.gentsTitle || 'GENTS', (rec.rooms?.gents || []).slice(0, rows))}${mini(R.ladiesTitle || 'LADIES', (rec.rooms?.ladies || []).slice(0, rows))}</div>` : ''}
    ${opts.admin && L.adminBox !== false ? ADMIN_BOX : ''}${L.note ? `<div class="slip-req" style="margin-top:1.5mm;border:1px dashed #111;border-left:3px solid #111;padding:1mm 1.8mm;font-size:9px;line-height:1.25;text-align:left"><b>Note:</b> ${esc(L.note)}</div>` : ''}
  </div>`;
}

/* ------------------------------ shared styles ------------------------------ */

export const SLIP_CSS = `
.pms-slips { --ink:#111; --border:#111; font-family: Arial, Helvetica, sans-serif; color: var(--ink); }
.pms-slips .sheet { display: flex; gap: 6mm; }
.pms-slips .slip { flex: 1 1 0; border: 1px solid var(--border); padding: 2mm; color: var(--ink); background: #fff; }
.pms-slips .title { text-align: center; font-weight: 700; font-size: 14px; letter-spacing: .3px; border-bottom: 1px solid var(--border);
  padding: 1mm 0 1.5mm; margin-bottom: 1.5mm; text-transform: uppercase; color: var(--ink); }
.pms-slips table.grid, .pms-slips .mini { width: 100%; border-collapse: collapse; color: var(--ink); background: #fff; }
/* host pages may style .grid / th themselves (e.g. Check-ins lays out with .grid) */
.pms-slips table.grid { display: table; margin: 0; gap: 0; }
.pms-slips th, .pms-slips td { box-shadow: none; }
.pms-slips table.grid th, .pms-slips table.grid td, .pms-slips .mini th, .pms-slips .mini td {
  border: 1px solid var(--border); padding: 1.2mm 1.6mm; font-size: 11px; vertical-align: middle; text-align: center !important; color: var(--ink); background: #fff; }
.pms-slips table.grid th { font-weight: 700; white-space: nowrap; }
.pms-slips .slip-l table.grid th, .pms-slips .slip-l table.grid td, .pms-slips .slip-l .mini th, .pms-slips .slip-l .mini td { font-size: var(--slip-size, 11px); }
.pms-slips .pair th { width: 28%; }
.pms-slips .subtables { display: grid; grid-template-columns: 1fr 1fr; gap: 2mm; margin-top: 2mm; }
.pms-slips .mini caption { caption-side: top; text-align: left; font-weight: 700; font-size: 11px; margin-bottom: 1mm; color: var(--ink); }
.pms-slips.gl .slip-notes, .gl-dlg .gl-card .slip-notes { color: #c00000 !important; font-weight: 800 !important; }   /* GL copy: the notes stand out in bold red */
.pms-slips .gl-note { display: none; font-size: 10px; margin-top: 4px; color: var(--ink); }
.pms-slips.gl .gl-note { display: block; }
`;

// A <style> in <head>; the router removes it when the page is left, so check each time
function ensureCss() {
    if (document.getElementById('pms-slip-css')) return;
    const st = document.createElement('style');
    st.id = 'pms-slip-css';
    st.textContent = SLIP_CSS + GL_CSS;
    document.head.appendChild(st);
}

/* --------------------------------- printing --------------------------------- */

/**
 * Print only the itinerary letters of these slips: one A4 page each, in a tab of its own that opens the print dialog (as printSlips does).
 * @param {object[]} recs  slips
 * @param {object[]} all   every slip of this site (the other stays of a trip are read from them)
 */
export function printItineraries(recs, all, opts = {}) {
    if (!recs.length) { alert('No slips to print itineraries for.'); return; }
    const w = window.open('', '_blank');
    if (!w) { alert('The browser blocked the new tab. Allow pop-ups for this site, then press Print itinerary again.'); return; }
    const title = `Itineraries${opts.title ? ' — ' + opts.title : ''}`;
    const pages = recs.map(rec => `<div class="pg">${itineraryHTML(tripOf(rec, all))}</div>`).join('');
    w.document.open();
    w.document.write(`<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>${esc(title)}</title>
<style>
${ITINERARY_CSS}
@page { size: A4 portrait; margin: 0; }
.pg { width: 210mm; height: 297mm; overflow: hidden; break-after: page; page-break-after: always; }
.pg:last-child { break-after: auto; page-break-after: auto; }
* { box-sizing: border-box; }
html, body { margin: 0; background: #fff; }
body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.bar { position: sticky; top: 0; display: flex; gap: 10px; align-items: center; padding: 10px 16px; background: #fffaf1; border-bottom: 1px solid #dcc7a4; font: 14px system-ui, sans-serif; color: #2b1e15; z-index: 1; }
.bar button { font: inherit; padding: 6px 14px; border: 1px solid #d4af37; border-radius: 8px; background: #d4af37; color: #fff; font-weight: 700; cursor: pointer; }
.bar span { color: #3d3226; font-size: 12px; }
@media screen { body { background: #e9e6df; } .pg { margin: 10mm auto; background: #fff; box-shadow: 0 4px 16px rgba(0,0,0,.15); } }
@media print { .bar { display: none; } }
</style></head>
<body>
<div class="bar"><button type="button" onclick="window.print()">Print</button><span>${recs.length} itinerar${recs.length === 1 ? 'y' : 'ies'} · A4 portrait, one per page</span></div>
${pages}
<script>
window.addEventListener('load', function () {
  (${fitItineraries.toString()})(document);   // shrink each letter until it fits its A4 page
  var go = function () { window.focus(); window.print(); };
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { setTimeout(go, 200); }); else setTimeout(go, 300);
});
</script>
</body></html>`);
    w.document.close();
}

/**
 * Print the slips: A5 landscape, two copies side by side, one page per slip (like the Print page).
 * They open in a tab of their own that holds nothing but the slips (no page background, menus or page
 * styles to leak into the print); that tab opens the print dialog itself. Call it straight from the
 * click, so the browser allows the new tab.
 */
export function printSlips(recs, opts = {}) {
    if (!recs.length) { alert('No slips to print in this table.'); return; }
    const w = window.open('', '_blank');
    if (!w) { alert('The browser blocked the new tab. Allow pop-ups for this site, then press Print slips again.'); return; }
    const title = `Slips${opts.title ? ' — ' + opts.title : ''}`;
    // opts.itinerary = this site's slips: every slip is followed by its itinerary letter. Every page is A4 (the slip's A5 sits at the top of a dummy A4 page,
    // the letter fills one), so slips on A5 paper and letters on A4 paper can be loaded in the tray one after the other.
    const withIt = Array.isArray(opts.itinerary);
    const sheets = recs.map(rec => {
        const rows = rowsFor(rec);
        const pair = `<div class="sheet">${slipHTML(rec, rows, { admin: true })}${slipHTML(rec, rows, { admin: true })}</div>`;
        return withIt ? `<div class="pg slip-pg">${pair}</div><div class="pg">${itineraryHTML(tripOf(rec, opts.itinerary))}</div>` : pair;
    }).join('');
    w.document.open();
    w.document.write(`<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>${esc(title)}</title>
<style>
${SLIP_CSS}
${withIt ? ITINERARY_CSS : ''}
@page { size: ${withIt ? 'A4 portrait; margin: 0' : 'A5 landscape; margin: 6mm'}; }
.pg { width: 210mm; height: 297mm; overflow: hidden; break-after: page; page-break-after: always; }
.pg:last-child { break-after: auto; page-break-after: auto; }
.slip-pg .sheet { padding: 6mm; height: 148mm; }
* { box-sizing: border-box; }
html, body { margin: 0; background: #fff; }
body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.sheet { break-inside: avoid; page-break-inside: avoid; }
.sheet + .sheet { break-before: page; page-break-before: always; }
.bar { position: sticky; top: 0; display: flex; gap: 10px; align-items: center; padding: 10px 16px; background: #fffaf1;
  border-bottom: 1px solid #dcc7a4; font: 14px system-ui, sans-serif; color: #2b1e15; z-index: 1; }
.bar button { font: inherit; padding: 6px 14px; border: 1px solid #d4af37; border-radius: 8px; background: #d4af37; color: #fff; font-weight: 700; cursor: pointer; }
.bar span { color: #3d3226; font-size: 12px; }
@media screen {
  body { background: #e9e6df; }
  /* each page as it will print: A5 landscape */
  .sheet { width: 210mm; min-height: 148mm; padding: 6mm; margin: 10mm auto; background: #fff; box-shadow: 0 4px 16px rgba(0,0,0,.15); }
  .pg { margin: 10mm auto; background: #fff; box-shadow: 0 4px 16px rgba(0,0,0,.15); }
  .pg .sheet { margin: 0; box-shadow: none; }
}
@media print { .bar { display: none; } }
</style></head>
<body class="pms-slips">
<div class="bar"><button type="button" onclick="window.print()">Print</button>
<span>${recs.length} slip${recs.length === 1 ? '' : 's'} · ${withIt ? 'each slip (A5, two copies, at the top of an A4 page) is followed by its A4 itinerary' : 'A5 landscape, two copies per page · choose paper size A5 and orientation Landscape if the printer asks'}</span></div>
${sheets}
<script>
window.addEventListener('load', function () {
  (${fitItineraries.toString()})(document);   // shrink each letter until it fits its A4 page
  (${fitSlips.toString()})(document);         // and each slip until it fits its half of the A5 page
  var go = function () { window.focus(); window.print(); };
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { setTimeout(go, 200); }); else setTimeout(go, 300);
});
</script>
</body></html>`);
    w.document.close();
}

/**
 * A slip copy stays inside its half of the A5 page (136 mm tall inside the margins): a slip with many rooms, notes and the checkout box is drawn
 * smaller until it fits. Self-contained, so the print window can carry its source.
 */
export function fitSlips(root) {
    var H = 136 * 96 / 25.4;   // mm → CSS px
    root.querySelectorAll('.sheet > .slip').forEach(function (s) {
        var z = 1;
        s.parentElement.style.alignItems = 'flex-start';   // measure each copy at its own height, not stretched to its neighbour
        s.style.zoom = z;
        // a smaller slip lays out a little differently: step down until it fits
        while (z > 0.6 && s.getBoundingClientRect().height > H) { z = Math.round((z - 0.02) * 100) / 100; s.style.zoom = z; }
    });
}

/* --------------------------------- GL copies --------------------------------- */

const GL_CSS = `
dialog.gl-dlg { width: min(1180px, 96vw); height: 92vh; max-width: none; max-height: none; padding: 0; border: 0; border-radius: 12px;
  box-shadow: 0 20px 60px rgba(0,0,0,.35); background: #efe9dc; font: 14px/1.4 system-ui, -apple-system, "Segoe UI", sans-serif; color: #1c2430; }
dialog.gl-dlg::backdrop { background: rgba(15, 23, 42, .55); }
.gl-dlg .gl-wrap { display: flex; flex-direction: column; height: 100%; }
.gl-dlg .gl-head { display: flex; align-items: center; gap: 12px; padding: 12px 16px; background: #fffaf1; border-bottom: 1px solid #dcc7a4; }
.gl-dlg .gl-head h2 { margin: 0; font-size: 17px; flex: 1; }
.gl-dlg .gl-head p { margin: 2px 0 0; font-size: 12px; color: #3d3226; }
.gl-dlg button { font: inherit; cursor: pointer; border: 1px solid #d4af37; background: #fffdf5; color: #7a5b13; border-radius: 8px; padding: 6px 12px; }
.gl-dlg button:hover { background: #fff6dd; }
.gl-dlg button:disabled { opacity: .5; cursor: progress; }
.gl-dlg .gl-list { flex: 1; overflow: auto; padding: 18px; display: flex; flex-wrap: wrap; gap: 22px; justify-content: center; align-content: flex-start; }
.gl-dlg .gl-item { display: grid; gap: 8px; justify-items: center; }
.gl-dlg .gl-bar { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; justify-content: center; font-size: 12px; }
.gl-dlg .gl-bar b { color: #2b1e15; }
.gl-dlg .gl-msg { font-size: 12px; min-height: 16px; color: #1f6f43; }
.gl-dlg .gl-msg.bad { color: #a12a2a; }
/* the card: A5 portrait, sized for a phone screen when sent as a picture */
.gl-dlg .gl-card { width: 148mm; min-height: 210mm; background: #fff; padding: 8mm; box-shadow: 0 6px 20px rgba(0,0,0,.18); display: flex; flex-direction: column; }
.gl-dlg .gl-card .slip { flex: 1; padding: 4mm; }
.gl-dlg .gl-card .title { font-size: 20px; padding: 2mm 0 3mm; margin-bottom: 3mm; }
.gl-dlg .gl-card table.grid th, .gl-dlg .gl-card table.grid td, .gl-dlg .gl-card .mini th, .gl-dlg .gl-card .mini td { font-size: 14px; padding: 2mm 2mm; }
.gl-dlg .gl-card .mini caption { font-size: 14px; margin-bottom: 1.5mm; }
.gl-dlg .gl-card .subtables { gap: 4mm; margin-top: 4mm; }
.gl-dlg .gl-card .gl-note { font-size: 13px; margin-top: 3mm; }
@media (max-width: 700px) {
  dialog.gl-dlg { width: 100vw; height: 100dvh; max-height: 100dvh; border-radius: 0; margin: 0; }
  .gl-dlg .gl-head { flex-wrap: wrap; }
  .gl-dlg .gl-list { padding: 10px; }
  .gl-dlg .gl-card { zoom: .62; }
}
@media print { dialog.gl-dlg { display: none; } }
`;

const HTML2CANVAS = 'https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js';

async function cardToCanvas(card) {
    await loadScript(HTML2CANVAS);
    // rendered at 2x so the picture stays sharp on a phone
    return window.html2canvas(card, { scale: 2, backgroundColor: '#ffffff', logging: false, useCORS: true });
}
const canvasBlob = (canvas, type, q) => new Promise((res, rej) => canvas.toBlob(b => b ? res(b) : rej(new Error('Could not make the picture.')), type, q));

/**
 * One A5 card per slip in its building colour, each with "Copy picture" (PNG to the clipboard, ready
 * to paste into WhatsApp) and "Save JPEG". Snipping Tool works on the cards as they are.
 * @param {object[]} recs  slips
 * @param {{title?: string, host?: Element}} opts
 */
export async function openGlCopies(recs, opts = {}) {
    if (!recs.length) { alert('No slips in this table.'); return; }
    const colors = await glColors();
    ensureCss();
    const dlg = document.createElement('dialog');
    dlg.className = 'gl-dlg';
    const canCopy = !!(navigator.clipboard && window.ClipboardItem);
    dlg.innerHTML = `
      <div class="gl-wrap">
        <header class="gl-head">
          <div style="flex:1"><h2>GL copy — ${esc(opts.title || '')} (${recs.length} slip${recs.length === 1 ? '' : 's'})</h2>
            <p>Each slip is an A5 card in its building colour. Snip it, or use <b>Copy picture</b> and paste it into the group leader's chat.</p></div>
          <button type="button" data-close>Close</button>
        </header>
        <div class="gl-list pms-slips gl">
          ${recs.map((rec, i) => `
            <div class="gl-item">
              <div class="gl-bar"><b>SH ${esc(rec.sh_no)}</b> · ${esc(String(rec.group_leader ?? '').trim() || rec.tour_name || '-')}
                ${canCopy ? `<button type="button" data-copy="${i}">Copy picture</button>` : ''}
                <button type="button" data-jpeg="${i}">Save JPEG</button></div>
              <div class="gl-card" data-card="${i}">${slipHTML(rec, rowsFor(rec)).replace('class="slip"', `class="slip" style="${inkStyle(glColor(rec, colors))}"`)}</div>
              <div class="gl-msg" data-msg="${i}"></div>
            </div>`).join('')}
        </div>
      </div>`;
    (opts.host || document.body).appendChild(dlg);
    const msg = (i, text, bad = false) => { const m = dlg.querySelector(`[data-msg="${i}"]`); m.textContent = text; m.className = `gl-msg${bad ? ' bad' : ''}`; };

    dlg.addEventListener('click', async (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        if ('close' in b.dataset) { dlg.close(); return; }
        const i = b.dataset.copy ?? b.dataset.jpeg;
        if (i == null) return;
        const rec = recs[Number(i)];
        const card = dlg.querySelector(`[data-card="${i}"]`);
        b.disabled = true;
        msg(i, 'Making the picture…');
        try {
            // phones show the card smaller; the picture is always full A5
            const zoom = card.style.zoom; card.style.zoom = '1';
            const canvas = await cardToCanvas(card);
            card.style.zoom = zoom;
            if (b.dataset.copy != null) {
                // browsers put only PNG pictures on the clipboard; chat apps take it the same way
                await navigator.clipboard.write([new ClipboardItem({ 'image/png': canvasBlob(canvas, 'image/png') })]);
                msg(i, 'Copied — paste it into the chat (Ctrl+V).');
            } else {
                const blob = await canvasBlob(canvas, 'image/jpeg', 0.92);
                const a = document.createElement('a');
                a.href = URL.createObjectURL(blob);
                a.download = `GL-${String(rec.sh_no || rec.id)}.jpg`;
                a.click();
                setTimeout(() => URL.revokeObjectURL(a.href), 2000);
                msg(i, 'Saved as JPEG.');
            }
        } catch (err) {
            msg(i, `Could not ${b.dataset.copy != null ? "copy" : "save"}: ${String(err.message || err).replace(/\.+$/, "")}. Use Save JPEG or the Snipping Tool instead.`, true);
        } finally { b.disabled = false; }
    });
    dlg.addEventListener('close', () => dlg.remove());
    dlg.showModal();
    return dlg;
}
