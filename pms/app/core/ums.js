// UMS "Group List" import: parse → split into per-city stays → plan changes → apply.
//
// The UMS export (GroupList*.xls) is an HTML <table>, not a real spreadsheet. One row = one group
// (keyed by SH Ref). A group's itinerary becomes one PMS slip per stay per city, e.g.
//   arrive Makkah → Madina → back to Makkah   =  Makkah #1, Medina #1, Makkah #2
//
// Ownership: UMS owns group data (name, leader, pax, dates/times). PMS owns building and rooms,
// which an import never touches. Nothing is ever deleted: slips whose stay vanished from the
// export are only reported. A hand edit to a UMS-managed field is kept until UMS itself changes
// that field (three-way merge against the values the previous import applied).

import { SITES, UMS } from '../config.js';
import { shiftTime } from './settings.js';
import { roomConflicts } from './stay.js';

/* --------------------------------- parse --------------------------------- */

const norm = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const key = (s) => norm(s).toLowerCase().replace(/[^a-z0-9]/g, '');

// header text (normalised) → field. "First Arrrival" is misspelled in UMS; accept any number of r's.
const COLUMNS = [
    ['sr', k => k === 'srno'],
    ['sh', k => k === 'shref'],
    ['operator', k => k === 'touroperator'],
    ['country', k => k === 'country'],
    ['arrival', k => k === 'arrival'],
    ['firstArrival', k => /^firstar+ival$/.test(k)],
    ['madinaDate', k => k === 'madinadate'],
    ['madinaMakkah', k => k === 'madinamakkah'],
    ['departure', k => k === 'departure'],
    ['gents', k => k === 'g'],
    ['ladies', k => k === 'l'],
    ['children', k => k === 'ch'],
    ['infants', k => k === 'inf'],
    ['total', k => k === 'tot'],
    ['depAirport', k => k === 'depairport'],
    ['status', k => k === 'status'],
];
const REQUIRED = ['sh', 'operator', 'arrival', 'firstArrival', 'madinaDate', 'madinaMakkah', 'departure', 'gents', 'ladies', 'children', 'infants', 'total'];

// "25-11-2026 10:20 FLYNAS AIR-0000 @ JEDDAH"
function parseFlight(text) {
    const m = norm(text).match(/(\d{1,2})-(\d{1,2})-(\d{4})\s+(\d{1,2}):(\d{2})\s*(.*?)\s*(?:@\s*(.*))?$/);
    if (!m) return null;
    const p2 = (n) => String(n).padStart(2, '0');
    return { date: `${m[3]}-${p2(m[2])}-${p2(m[1])}`, time: `${p2(m[4])}:${m[5]}`, flight: norm(m[6]), port: norm(m[7] || '') };
}

// "10/12/2026" → "2026-12-10"
function parseDay(text) {
    const m = norm(text).match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : null;
}

// "[FAMILY]-NAME[+923003487052] Group Pax Limit: 1 Visa Holders:- Umrah Visa:1, Tourist Visa:2, GL:NAME-+91…"
function parseOperator(text) {
    const t = norm(text);
    const out = { family: false, name: '', phone: '', paxLimit: null, visas: {}, glName: '', glPhone: '' };
    const nm = t.match(/^(\[FAMILY\]\s*-\s*)?(.*?)\s*\[\s*(\+?[\d\s-]*?)\s*\]/i);
    if (nm) {
        out.family = !!nm[1];
        out.name = norm(nm[2]);
        out.phone = nm[3].replace(/[\s-]/g, '');
    } else {
        const before = t.split(/Group\s*Pax\s*Limit/i)[0];
        out.family = /^\[FAMILY\]/i.test(before);
        out.name = norm(before.replace(/^\[FAMILY\]\s*-\s*/i, ''));
    }
    const pax = t.match(/Group\s*Pax\s*Limit:\s*(\d+)/i);
    if (pax) out.paxLimit = Number(pax[1]);
    const vis = t.match(/Visa\s*Holders:-?\s*(.*?)(?:\bGL:|$)/i);
    if (vis) for (const v of vis[1].matchAll(/([A-Za-z][A-Za-z ]*?)\s*Visa:\s*(\d+)/g)) out.visas[norm(v[1])] = Number(v[2]);
    const gl = t.match(/\bGL:\s*(.*)$/i);
    if (gl) {
        const g = norm(gl[1]);
        const gp = g.match(/^(.*?)\s*-\s*(\+?\d[\d ]*)$/);
        out.glName = gp ? norm(gp[1]) : g;
        out.glPhone = gp ? gp[2].replace(/\s/g, '') : '';
    }
    return out;
}

const int = (v) => { const n = parseInt(norm(v), 10); return Number.isFinite(n) ? n : 0; };

/**
 * Parse the UMS export. Never throws for bad rows; returns them in `errors`.
 * @returns {{ groups: object[], errors: string[], warnings: string[], fatal: string|null, rowCount: number }}
 */
export function parseUms(html) {
    const res = { groups: [], errors: [], warnings: [], fatal: null, rowCount: 0 };
    const doc = new DOMParser().parseFromString(String(html || ''), 'text/html');
    const table = [...doc.querySelectorAll('table')].find(t => [...t.querySelectorAll('th')].some(th => key(th.textContent) === 'shref'));
    if (!table) { res.fatal = 'This is not a UMS Group List export (no table with an "SH Ref" column). If it came from the extension, the UMS session may have expired.'; return res; }

    const trs = [...table.querySelectorAll('tr')];
    const headerRow = trs.find(tr => tr.querySelector('th'));
    const headers = [...headerRow.querySelectorAll('th')].map(th => key(th.textContent));
    const col = {};
    for (const [field, test] of COLUMNS) {
        const i = headers.findIndex(test);
        if (i >= 0) col[field] = i; // first match wins ("Arrival" appears twice)
    }
    const missing = REQUIRED.filter(f => col[f] === undefined);
    if (missing.length) { res.fatal = `UMS layout changed: column(s) not found: ${missing.join(', ')}. Nothing was imported.`; return res; }

    const seen = new Set();
    for (const tr of trs) {
        if (tr === headerRow || !tr.querySelector('td')) continue;
        // expand colspans so later columns keep their index ("Will Not Travel Madina" spans two)
        const cells = [];
        for (const td of tr.querySelectorAll(':scope > td')) {
            const span = Math.max(1, parseInt(td.getAttribute('colspan') || '1', 10) || 1);
            for (let i = 0; i < span; i++) cells.push(td);
        }
        const text = (f) => cells[col[f]] ? norm(cells[col[f]].textContent) : '';
        if (/GRAND\s*TOTAL/i.test(tr.textContent)) {
            res.grandTotal = { gents: int(text('gents')), ladies: int(text('ladies')), children: int(text('children')), infants: int(text('infants')), total: int(text('total')) };
            continue;
        }
        const sh = text('sh');
        if (!/^\d+$/.test(sh)) { if (norm(tr.textContent)) res.warnings.push(`Skipped a row without an SH Ref: "${norm(tr.textContent).slice(0, 60)}…"`); continue; }
        res.rowCount++;
        if (seen.has(sh)) { res.warnings.push(`SH ${sh} appears twice; the first row was used.`); continue; }
        seen.add(sh);

        const arrival = parseFlight(text('arrival'));
        const departure = parseFlight(text('departure'));
        if (!arrival || !departure) { res.errors.push(`SH ${sh}: could not read the ${!arrival ? 'arrival' : 'departure'} date/time ("${text(!arrival ? 'arrival' : 'departure')}").`); continue; }

        const md = text('madinaDate'), mm = text('madinaMakkah');
        const noMadina = /will\s*not\s*travel/i.test(md) || /will\s*not\s*travel/i.test(mm);
        const op = parseOperator(text('operator'));
        const g = {
            sh, operator: op, country: text('country'),
            arrival, departure,
            firstArrival: text('firstArrival').toUpperCase(),
            noMadina,
            madinaDate: noMadina ? null : parseDay(md),
            makkahDate: noMadina ? null : parseDay(mm),          // date they move Madina → Makkah
            depFromMadina: !noMadina && /dep\s*from\s*madina/i.test(mm),
            gents: int(text('gents')), ladies: int(text('ladies')), children: int(text('children')), infants: int(text('infants')),
            total: int(text('total')),
            depAirport: text('depAirport'), status: text('status'),
        };
        if (g.gents + g.ladies + g.children + g.infants !== g.total) res.warnings.push(`SH ${sh}: G+L+CH+INF (${g.gents + g.ladies + g.children + g.infants}) ≠ Tot (${g.total}).`);
        if (!noMadina && !g.madinaDate) res.warnings.push(`SH ${sh}: unreadable Madina Date "${md}".`);
        res.groups.push(g);
    }
    if (!res.groups.length && !res.errors.length) res.fatal = 'The export has no group rows.';
    // UMS prints a GRAND TOTAL row; if our per-group sums disagree, rows were lost or misread
    if (res.grandTotal && !res.errors.length) {
        const off = ['gents', 'ladies', 'children', 'infants', 'total']
            .map(f => [f, res.groups.reduce((n, g) => n + g[f], 0), res.grandTotal[f]])
            .filter(([, got, want]) => got !== want);
        if (off.length) res.warnings.unshift(`Totals differ from the UMS GRAND TOTAL row: ${off.map(([f, got, want]) => `${f} ${got} vs ${want}`).join(', ')}.`);
    }
    return res;
}

/* -------------------------------- itinerary -------------------------------- */

/** UMS writes the travel mode before the number: "CAR-CAR", "BUS-BUS", "TRAIN-TRN-" (a flight is "SAUDIA -SV 771"). */
export const byRoad = (leg) => /^(CAR|BUS|TRAIN)\b/i.test(String(leg?.flight || '').trim());
/** A departure flight from Madina airport (the leg's port, else the group's Dep Airport) */
export const fromMadinaAirport = (leg, depAirport = '') => /^(MADINA|MEDINA|MADINAH|MED)\b/i.test(String(leg?.port || depAirport || '').trim());
/** Hotel check-out for the group's departure: by road = the UMS time; a flight = its time − the lead time, or − the Makkah → Madina airport
 *  time (Setup → Travel times, Makkah only) when the last stay is in Makkah and the flight leaves from Madina airport */
export function departAt(dep, lastCity, cfg = UMS, depAirport = '') {
    if (byRoad(dep)) return { date: dep.date, time: dep.time };
    const lead = lastCity === 'MAKKAH' && fromMadinaAirport(dep, depAirport) ? Number(cfg.makkahMedinaDepHours ?? UMS.makkahMedinaDepHours) : Number(cfg.departureLeadHours);
    return shiftTime(dep.date, dep.time, -lead);
}

/**
 * Split a group into hotel stays per city. Hotel times, not flight times: check-in is the landing
 * time plus the airport→hotel travel time, the last check-out is the flight time minus the lead
 * time (both admin settings), and moves between cities use the transfer times.
 * Arriving or leaving by car, bus or train: the UMS time is used as it is (no travel time either way).
 * @returns {{ stays: {site, start:{date,time}, end:{date,time}, n}[], warnings: string[] }}
 */
export function staysOf(g, cfg = UMS) {
    const city = (c) => Object.values(SITES).find(s => s.umsCity === c)?.id;
    const makkah = city('MAKKAH'), medina = city('MADINA');
    // by car, bus or train the UMS time is the hotel time itself: no airport travel added or taken off
    const A = byRoad(g.arrival) ? { date: g.arrival.date, time: g.arrival.time } : shiftTime(g.arrival.date, g.arrival.time, +cfg.arrivalCommuteHours);
    // the last stay's city: Madina when the trip ends there (Dep from Madina, or no move back to Makkah), else Makkah
    const lastMadina = !g.noMadina && (g.madinaDate ? (g.depFromMadina || !g.makkahDate) : g.firstArrival === 'MADINA');
    const D = departAt(g.departure, lastMadina ? 'MADINA' : 'MAKKAH', cfg, g.depAirport);
    const outOf = (date) => ({ date, time: cfg.transferCheckoutTime }); // leave a city mid-trip
    const into = (date) => ({ date, time: cfg.transferCheckinTime }); // arrive in the next city
    const warnings = [];
    let legs;

    if (g.noMadina) {
        if (g.firstArrival === 'MADINA') warnings.push(`SH ${g.sh}: first arrival is MADINA but "Will Not Travel Madina" — treated as a Makkah-only stay.`);
        legs = [[makkah, A, D]];
    } else if (!g.madinaDate) {
        legs = [[g.firstArrival === 'MADINA' ? medina : makkah, A, D]];
        warnings.push(`SH ${g.sh}: no usable Madina date — imported as a single stay.`);
    } else if (g.firstArrival === 'MADINA') {
        legs = g.depFromMadina || !g.makkahDate
            ? [[medina, A, D]]
            : [[medina, A, outOf(g.makkahDate)], [makkah, into(g.makkahDate), D]];
    } else {
        legs = [[makkah, A, outOf(g.madinaDate)]];
        if (g.depFromMadina || !g.makkahDate) legs.push([medina, into(g.madinaDate), D]);
        else legs.push([medina, into(g.madinaDate), outOf(g.makkahDate)], [makkah, into(g.makkahDate), D]);
    }

    const stays = [];
    const count = {};
    const at = (x) => `${x.date}T${x.time}`;
    for (let i = 0; i < legs.length; i++) {
        const [site, start] = legs[i];
        let end = legs[i][2];
        // a city left the same day the group gets there (e.g. lands in Makkah in the morning, moves to Madina that day): the usual
        // mid-trip check-out time can fall before the check-in. Keep the stay: it ends at the next city's check-in time, or 4 hours
        // after this check-in when that is earlier still. Only the last stay (ending with the flight home) is still skipped.
        if (at(end) <= at(start) && i < legs.length - 1 && end.date === start.date) {
            const next = legs[i + 1][1];
            end = at(next) > at(start) ? { date: next.date, time: next.time } : shiftTime(start.date, start.time, 4);
            warnings.push(`SH ${g.sh}: ${SITES[site].label} stay starts and ends on ${start.date} — check-out set to ${end.date} ${end.time}.`);
        }
        if (at(end) <= at(start)) {
            warnings.push(`SH ${g.sh}: ${SITES[site].label} stay ${start.date} ${start.time} → ${end.date} ${end.time} has no length — skipped.`);
            continue;
        }
        count[site] = (count[site] || 0) + 1;
        stays.push({ site, start, end, n: count[site] });
    }
    return { stays, warnings };
}

/**
 * From / To for slips already in the database, worked out from what the import stored on each (arrival, departure,
 * itinerary, which stay it is). Only blank fields are filled; a place already there is kept.
 * @returns {{ slip, patch: {from_place?, to_place?} }[]}
 */
export function placesForSlips(slips) {
    const CITY = { MAKKAH: 'makkah', MADINA: 'medina' };
    const out = [];
    for (const s of slips) {
        const u = s.ums;
        if (s.deleted || !u?.arrival || !u?.departure || !u.itinerary) continue;
        const cities = String(u.itinerary).split('→').map(c => CITY[c.trim()]);
        const site = s.site || String(u.key || '').split('|')[1];
        let seen = 0, i = -1;
        cities.forEach((c, k) => { if (c === site && ++seen === (u.seg || 1) && i < 0) i = k; });
        if (i < 0) continue;
        const from = i === 0 ? legPlace(u.arrival) : CITY_PLACE(cities[i - 1]);
        const to = i === cities.length - 1 ? legPlace(u.departure) : CITY_PLACE(cities[i + 1]);
        const patch = {};
        if (from && !String(s.from_place ?? '').trim()) patch.from_place = from;
        if (to && !String(s.to_place ?? '').trim()) patch.to_place = to;
        if (Object.keys(patch).length) out.push({ slip: s, patch });
    }
    return out;
}

/* ----------------------------------- plan ----------------------------------- */

// Fields UMS owns. building / rooms and anything else on a slip belong to the PMS.
export const MANAGED = ['tour_name', 'group_leader', 'sh_no', 'checkin_date', 'checkin_time', 'checkout_date', 'checkout_time', 'gents', 'ladies', 'children', 'infants', 'total', 'from_place', 'to_place'];
const DATE_FIELDS = ['checkin_date', 'checkin_time', 'checkout_date', 'checkout_time'];
const eq = (a, b) => String(a ?? '').trim() === String(b ?? '').trim();
const dayNo = (ymd) => { const [y, m, d] = String(ymd || '').split('-').map(Number); return y ? Date.UTC(y, m - 1, d) / 864e5 : NaN; };

export const secondSh = (sh) => `S${baseSh(sh)}`;
/** The UMS SH without the second-check-in S: "S44030" → "44030", 44030 → "44030" */
export const baseSh = (sh) => String(sh ?? '').trim().toUpperCase().replace(/^S+(?=\d)/, '');

// The slip's From / To (Slip page, Settings → From / To) from the itinerary. The first stay comes from where the group
// arrived (flight port JEDDAH / MADINA → airport; CAR / BUS / TRAIN → by car / bus / train), a later one from the city
// before; the last stay goes to the departure point, an earlier one to the next city. '' when UMS names nothing known.
const LEG_WORD = { CAR: 'By car', BUS: 'By bus', TRAIN: 'By train' };
const PORT_PLACE = { JEDDAH: 'Jeddah Airport', MADINA: 'Madina Airport', MEDINA: 'Madina Airport', MADINAH: 'Madina Airport' };
function legPlace(leg) {
    const word = String(leg?.flight || '').trim().match(/^(CAR|BUS|TRAIN)\b/i);
    if (word) return LEG_WORD[word[1].toUpperCase()];
    return PORT_PLACE[String(leg?.port || '').trim().toUpperCase()] || '';
}
const CITY_PLACE = (site) => ({ makkah: 'Makkah', medina: 'Medina' }[site] || '');
function placesOf(g, stays, stay) {
    const i = stays.indexOf(stay);
    if (i < 0) return { from_place: '', to_place: '' };
    return {
        from_place: i === 0 ? legPlace(g.arrival) : CITY_PLACE(stays[i - 1].site),
        to_place: i === stays.length - 1 ? legPlace(g.departure) : CITY_PLACE(stays[i + 1].site),
    };
}

function umsValues(g, stay, stays = []) {
    const op = g.operator;
    return {
        ...placesOf(g, stays, stay),
        tour_name: op.name || `${op.family ? 'FAMILY' : 'GROUP'} SH ${g.sh}`,
        group_leader: op.glName,
        // a group's second stay at the same site (e.g. Makkah again after Madina) is S44030, so the two
        // check-ins are told apart everywhere the SH shows; the first stays plain 44030
        sh_no: stay.n > 1 ? secondSh(g.sh) : Number(g.sh),
        checkin_date: stay.start.date, checkin_time: stay.start.time,
        checkout_date: stay.end.date, checkout_time: stay.end.time,
        gents: g.gents, ladies: g.ladies, children: g.children, infants: g.infants, total: g.total,
    };
}

function umsMeta(g, stay, now) {
    const op = g.operator;
    return {
        key: `${g.sh}|${stay.site}|${stay.n}`, ref: g.sh, seg: stay.n,
        family: op.family, operator: op.name, phone: op.phone, paxLimit: op.paxLimit, visas: op.visas,
        glName: op.glName, glPhone: op.glPhone, country: g.country,
        arrival: g.arrival, departure: g.departure, firstArrival: g.firstArrival,
        itinerary: g.noMadina ? 'MAKKAH' : (g.firstArrival === 'MADINA'
            ? (g.depFromMadina ? 'MADINA' : 'MADINA→MAKKAH')
            : (g.depFromMadina ? 'MAKKAH→MADINA' : 'MAKKAH→MADINA→MAKKAH')),
        status: g.status, importedAt: now,
        // the Madina legs as UMS gave them — a later "Will Not Travel To Madina" keeps them (compliance, planImport)
        madinaDate: g.madinaDate || null, makkahDate: g.makkahDate || null, depFromMadina: !!g.depFromMadina,
        ...(g.compliance ? { compliance: true } : {}),
    };
}

/**
 * Makkah: a group whose Madina dates were proper in an earlier import but now read "Will Not Travel To Madina" keeps them —
 * its Makkah legs stay as they were and only the last one follows the new DEPARTURE. Its slips are tagged compliance (ums.compliance).
 * The earlier dates come from what the last import stored on the slips (ums.madinaDate / makkahDate), or — for slips imported before
 * that was stored — from the legs themselves: the first Makkah stay ends on the Madina date, the second begins on the Madina → Makkah date.
 * Returns the group with those dates put back, or null when it never had them (a Makkah-only group from the start).
 */
export function complianceGroup(g, existing, siteId) {
    if (siteId !== 'makkah' || !g.noMadina) return null;
    const mine = existing.filter(s => !s.deleted && s.ums && String(s.ums.ref) === String(g.sh));
    if (!mine.length) return null;
    const at = (n) => mine.find(s => s.ums.key === `${g.sh}|makkah|${n}`);
    const stored = mine.find(s => s.ums.madinaDate || s.ums.makkahDate)?.ums;
    // the itinerary they had: an earlier import may already have written MAKKAH on the first leg while the second leg still says how it was
    const it = String([at(2), at(1), ...mine].find(s => s && s.ums.itinerary && s.ums.itinerary !== 'MAKKAH')?.ums.itinerary || 'MAKKAH');
    if (it === 'MAKKAH' && !stored) return null;   // Makkah only before as well: nothing to keep
    let madinaDate = stored?.madinaDate || null, makkahDate = stored?.makkahDate || null, depFromMadina = stored ? !!stored.depFromMadina : false;
    const firstArrival = String(stored ? ((at(1) || mine[0]).ums.firstArrival || g.firstArrival) : (it.startsWith('MADINA') ? 'MADINA' : 'MAKKAH')).toUpperCase();
    if (!stored) {
        if (it === 'MAKKAH→MADINA→MAKKAH') { madinaDate = at(1)?.checkout_date || null; makkahDate = at(2)?.checkin_date || null; }
        else if (it === 'MAKKAH→MADINA') { madinaDate = at(1)?.checkout_date || null; depFromMadina = true; }
        else if (it === 'MADINA→MAKKAH') { makkahDate = at(1)?.checkin_date || null; madinaDate = g.arrival.date; }
    }
    if (firstArrival === 'MAKKAH' ? !madinaDate : !makkahDate) return null;
    if (madinaDate && makkahDate && makkahDate <= madinaDate) return null;   // the legs no longer make sense (the first was stretched): leave it to UMS
    if (firstArrival === 'MADINA' && !madinaDate) madinaDate = g.arrival.date;
    return { ...g, noMadina: false, madinaDate, makkahDate, depFromMadina, firstArrival, compliance: true };
}

const hasRooms = (s) => [...(s.rooms?.gents || []), ...(s.rooms?.ladies || [])].some(r => String(r.room_no || '').trim());
const assignedBeds = (s) => [...(s.rooms?.gents || []), ...(s.rooms?.ladies || [])].reduce((n, r) => n + (Number(r.assigned) || 0), 0);

/**
 * Work out what an import would do for one site. Pure: reads `existing`, writes nothing.
 * @param parsed   result of parseUms()
 * @param existing this site's slips (db.all())
 */
export function planImport(parsed, existing, siteId, cfg = UMS) {
    const now = new Date().toISOString();
    const plan = { siteId, create: [], update: [], kept: [], unchanged: 0, missing: [], warnings: [], stays: 0, groups: 0, otherSiteStays: 0, compliance: 0 };

    const byKey = new Map();
    const unlinkedBySh = new Map();
    for (const s of existing) {
        if (s.ums?.key) byKey.set(s.ums.key, s);
        else if (String(s.sh_no ?? '').trim()) {
            const k = baseSh(s.sh_no); // S44030 typed by hand still belongs to SH 44030
            if (!unlinkedBySh.has(k)) unlinkedBySh.set(k, []);
            unlinkedBySh.get(k).push(s);
        }
    }
    const claimed = new Set();
    const seenKeys = new Set();
    const fileShs = new Set();   // every SH in the file (any site)
    let fromDay = null, toDay = null; // check-in dates this file covers for this site

    for (const g0 of parsed.groups) {
        fileShs.add(String(g0.sh));
        const g = complianceGroup(g0, existing, siteId) || g0;
        if (g.compliance) plan.compliance++;
        const { stays, warnings } = staysOf(g, cfg);
        plan.warnings.push(...warnings);
        const mine = stays.filter(st => st.site === siteId);
        plan.otherSiteStays += stays.length - mine.length;
        if (mine.length) plan.groups++;

        for (const stay of mine) {
            plan.stays++;
            const vals = umsValues(g, stay, stays);
            const meta = umsMeta(g, stay, now);
            seenKeys.add(meta.key);
            if (!fromDay || vals.checkin_date < fromDay) fromDay = vals.checkin_date;
            if (!toDay || vals.checkin_date > toDay) toDay = vals.checkin_date;

            // 1) slip already linked to this stay; 2) adopt an unlinked slip with the same SH and a
            //    close check-in (hand-typed or from an older list); 3) otherwise create a new one.
            let slip = byKey.get(meta.key);
            if (!slip) {
                const cands = (unlinkedBySh.get(g.sh) || [])
                    .filter(s => !claimed.has(s.id))
                    .map(s => ({ s, d: Math.abs(dayNo(s.checkin_date) - dayNo(vals.checkin_date)) }))
                    .filter(c => c.d <= cfg.matchWindowDays)
                    .sort((a, b) => a.d - b.d || String(b.s.createdAt).localeCompare(String(a.s.createdAt)));
                slip = cands[0]?.s;
                if (slip) claimed.add(slip.id);
            }

            if (!slip) {
                plan.create.push({
                    key: meta.key,
                    rec: { ...vals, building: '', rooms: { gents: [], ladies: [] }, createdAt: now, site: siteId, ums: { ...meta, applied: vals } },
                });
                continue;
            }

            const base = slip.ums?.applied;
            const changes = {}, kept = {}, notes = [];
            for (const f of MANAGED) {
                const u = vals[f];
                if ((f === 'group_leader' || f === 'from_place' || f === 'to_place') && !u) continue; // UMS often has no GL yet / no known port; keep whatever the desk typed
                const cur = slip[f];
                if ((f === 'from_place' || f === 'to_place') && !(slip.ums?.applied && f in slip.ums.applied) && String(cur ?? '').trim()) continue;   // a place the desk set before UMS filled these: keep it
                if (eq(cur, u)) continue;
                // a delayed departure (Slip page / Delayed departures) keeps its check-out: old flight data must not shorten it
                if (slip.delayed?.on && (f === 'checkout_date' || f === 'checkout_time')) { kept[f] = { yours: cur, ums: u, delayed: true }; continue; }
                if (!base || !(f in base)) changes[f] = { from: cur, to: u, kind: 'link' };
                else if (eq(cur, base[f])) changes[f] = { from: cur, to: u, kind: 'ums' };
                else if (eq(u, base[f])) kept[f] = { yours: cur, ums: u };            // desk edit, UMS unchanged
                else changes[f] = { from: cur, to: u, kind: 'override', was: base[f] }; // both changed: UMS wins
            }
            const changed = Object.keys(changes);
            if (hasRooms(slip)) {
                if (changed.some(f => DATE_FIELDS.includes(f))) notes.push('dates changed — rooms are assigned; re-check availability');
                const beds = assignedBeds(slip);
                if (changes.total && Number(changes.total.to) > beds) notes.push(`pax ${changes.total.to} is more than the ${beds} bed(s) assigned`);
            }
            for (const [f, c] of Object.entries(changes)) if (c.kind === 'override') notes.push(`your edit to ${f} (${c.from}) replaced — UMS changed it from ${c.was} to ${c.to}`);

            if (Object.keys(kept).length) plan.kept.push({ key: meta.key, slip, kept });
            const linkChanged = slip.ums?.key !== meta.key || !eq(slip.site, siteId) || !!slip.ums?.compliance !== !!meta.compliance;   // also: the compliance tag comes or goes
            if (!changed.length && !linkChanged) { plan.unchanged++; continue; }

            const next = { ...slip, site: slip.site || siteId, updatedAt: now, ums: { ...meta, applied: vals } };
            for (const f of changed) next[f] = changes[f].to;
            plan.update.push({ key: meta.key, id: slip.id, before: slip, rec: next, changes, kept, notes, relinkOnly: !changed.length });
        }
    }

    // Slips in the PMS checking in within the dates this file covers but not in it — the SH may have been cancelled or
    // postponed in UMS. From UMS before (its stay is gone now), or made in the PMS with an SH the file doesn't have.
    // A slip the admin chose to keep for this reason (ums_absent_kept) is not listed again.
    // Import guard: a rooms-assigned slip never gets a UMS date change that would put a room over its capacity
    // (an extended stay running into the next group booked in the same room). Its dates stay as they are, the slip is
    // listed under "Needs a decision" with the room and the group in the way, and the change is offered again by every
    // later import until the room is sorted out (UMS's new dates are not recorded as applied).
    guardRooms(plan, existing, cfg);

    plan.missingRange = fromDay ? { from: fromDay, to: toDay } : null;
    for (const s of existing) {
        if (s.deleted || s.site !== siteId || !fromDay || s.ums_absent_kept) continue;
        if (/^S\d/i.test(String(s.sh_no ?? '').trim()) || s.ums?.compliance) continue;   // a second stay (S…) and compliance slips are not listed
        if (!s.checkin_date || s.checkin_date < fromDay || s.checkin_date > toDay) continue;
        if (s.ums?.key) { if (!seenKeys.has(s.ums.key)) plan.missing.push({ slip: s, why: 'ums' }); }
        else if (!claimed.has(s.id) && String(s.sh_no ?? '').trim() && !fileShs.has(baseSh(s.sh_no))) plan.missing.push({ slip: s, why: 'pms' });
    }
    return plan;
}

const clashKeys = (list) => new Set(list.filter(x => x.clash).map(x => `${String(x.row.building).trim().toUpperCase()}|${x.row.room_no.toUpperCase()}`));
const dmyT = (d, t) => `${String(d || '').split('-').reverse().join('/')} ${t || ''}`.trim();

function guardRooms(plan, existing, cfg) {
    const capOf = cfg.capOf || (() => 0);
    const now = cfg.nowMs ?? Date.now();
    const planned = new Map(plan.update.map(u => [u.id, u]));
    const world = () => existing.map(s => planned.get(s.id)?.rec || s);
    plan.held = [];
    for (const u of plan.update) {
        const dateFields = Object.keys(u.changes).filter(f => DATE_FIELDS.includes(f));
        if (!dateFields.length || !hasRooms(u.before)) continue;
        const others = world();
        const before = clashKeys(roomConflicts(u.before, others, capOf, now));
        const now_ = roomConflicts(u.rec, others, capOf, now).filter(x => x.clash && !before.has(`${String(x.row.building).trim().toUpperCase()}|${x.row.room_no.toUpperCase()}`));
        if (!now_.length) continue;
        const wanted = {};
        for (const f of dateFields) { wanted[f] = u.changes[f].to; u.rec[f] = u.before[f]; delete u.changes[f]; if (u.rec.ums?.applied) u.rec.ums.applied[f] = u.before[f]; }
        const clashes = now_.map(x => ({ room: x.row.room_no, building: x.row.building, peak: x.peak, cap: x.cap, who: x.who.map(w => w.sh) }));
        const was = u.before.ums?.held;
        const same = was && JSON.stringify(was.wanted) === JSON.stringify(wanted) && JSON.stringify(was.clashes) === JSON.stringify(clashes);
        u.rec.ums = { ...u.rec.ums, held: { at: same ? was.at : new Date().toISOString(), wanted, clashes } };
        u.relinkOnly = !Object.keys(u.changes).length;
        u.notes.push('UMS date change held: room over capacity');
        plan.held.push({ key: u.key, slip: u.before, wanted, clashes });
    }
    // a slip no longer held (its room was sorted out): drop the marker
    for (const u of plan.update) if (!plan.held.some(h => h.key === u.key) && u.rec.ums?.held) { u.rec.ums = { ...u.rec.ums }; delete u.rec.ums.held; }
    // a hold that is the same as last hour's changes nothing: no write, no new slip version
    const core = (m) => { const { importedAt, ...rest } = m || {}; return JSON.stringify(rest); };
    plan.update = plan.update.filter(u => {
        if (!(u.relinkOnly && plan.held.some(h => h.key === u.key) && u.before.ums?.held && core(u.rec.ums) === core(u.before.ums))) return true;
        plan.unchanged++;
        return false;
    });
}
export const heldText = (h) => `${h.clashes.map(c => `room ${c.room} (${c.building}) would hold ${c.peak}/${c.cap}${c.who.length ? ` with SH ${c.who.join(', SH ')}` : ''}`).join('; ')}`;
export const wantedText = (s, h) => `${dmyT(h.wanted.checkin_date ?? s.checkin_date, h.wanted.checkin_time ?? s.checkin_time)} → ${dmyT(h.wanted.checkout_date ?? s.checkout_date, h.wanted.checkout_time ?? s.checkout_time)}`;

/** Write a plan (chunked bulk writes to the server). Returns { created, updated, skipped }. */
export async function applyPlan(db, plan) {
    return db.bulkWrite({ add: plan.create.map(c => c.rec), put: plan.update.map(u => u.rec) }, 'ums-import');
}

export function summarize(plan) {
    const attention = plan.update.filter(u => u.notes.length).length;
    return { created: plan.create.length, updated: plan.update.filter(u => !u.relinkOnly).length, relinked: plan.update.filter(u => u.relinkOnly).length, unchanged: plan.unchanged, attention, held: (plan.held || []).length, missing: plan.missing.length, stays: plan.stays, groups: plan.groups };
}

// FNV-1a — identifies a file so the same export is not applied twice
export function hashText(text) {
    let h = 0x811c9dc5;
    for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return (h >>> 0).toString(16).padStart(8, '0') + ':' + text.length;
}

/* ------------------------------- import log ------------------------------- */

const LOG_KEY = (siteId) => `pms_ums_log_${siteId}`;
const LAST_KEY = (siteId) => `pms_ums_last_${siteId}`;

export function readLog(siteId) {
    try { return JSON.parse(localStorage.getItem(LOG_KEY(siteId)) || '[]'); } catch { return []; }
}
export function writeLog(siteId, entry) {
    const log = [entry, ...readLog(siteId)].slice(0, 30);
    try { localStorage.setItem(LOG_KEY(siteId), JSON.stringify(log)); } catch { }
}
export function lastApplied(siteId) {
    try { return JSON.parse(localStorage.getItem(LAST_KEY(siteId)) || 'null'); } catch { return null; }
}
export function setLastApplied(siteId, info) {
    try { localStorage.setItem(LAST_KEY(siteId), JSON.stringify(info)); } catch { }
}
