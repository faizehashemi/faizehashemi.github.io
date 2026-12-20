// Meal counts (Mawaid rules) — one source for the Mawaid page and the Home page.
// Delayed departures (core/stay.js): a group stays until its last room leaves, and a meal counts only the guests still
// in house when it starts (or when they arrive, if later).
// A guest counts for a meal when the stay overlaps the meal window ([check-in, check-out) vs [start, end));
// a group checking in at exactly 15:00 gets no lunch that day. Thals = pax ÷ thal size, rounded up per row.

// The Mawaid page's starting values (its inputs can change them for the page)
export const MEAL_DEFAULTS = {
    ranges: { B: { start: '04:00', end: '09:30' }, L: { start: '11:00', end: '16:00' }, D: { start: '18:00', end: '23:00' } },
    thal: 8,
    incAdults: true, incChildren: false, incInfants: false,
};

import { isDelayed, slipEnd, paxAt } from './stay.js';

// guest counts present for a meal window [start, end) — the slip itself unless its departure is delayed
function atMeal(rec, ci, start) {
    if (!isDelayed(rec)) return rec;
    const p = paxAt(rec, Math.max(+ci, +start));
    return { ...rec, gents: p.gents, ladies: p.ladies, children: p.children, infants: p.infants, total: p.total };
}

export function parseLocalDateTime(d, t) {
    if (!d) return null;
    const s = t && t.length ? t : '00:00';
    const [y, m, dd] = d.split('-').map(Number);
    const [hh, mi] = s.split(':').map(Number);
    const dt = new Date(y, (m || 1) - 1, (dd || 1), hh || 0, mi || 0, 0, 0);
    return isNaN(dt) ? null : dt;
}
function overlap(aStart, aEnd, bStart, bEnd) {
    return aStart < bEnd && bStart < aEnd; // proper interval overlap on [start, end)
}
function uniq(a) { return Array.from(new Set(a)); }

/* Pax totals controlled by include toggles */
export function paxOf(rec, incA, incC, incI) {
    const total = Number(rec.total);
    const g = Number(rec.gents) || 0, l = Number(rec.ladies) || 0, c = Number(rec.children) || 0, i = Number(rec.infants) || 0;
    const wantAll = incA && incC && incI;
    if (Number.isFinite(total) && total > 0 && wantAll) return total;
    let s = 0; if (incA) s += g + l; if (incC) s += c; if (incI) s += i;
    return s || (Number.isFinite(total) ? total : 0);
}

function parseRange(dateStr, tStart, tEnd) {
    const start = parseLocalDateTime(dateStr, tStart);
    const end = parseLocalDateTime(dateStr, tEnd);
    if (!start || !end || end <= start) return null;
    return [start, end];
}

export function computeByBuilding(slips, dateStr, ranges, thal, incA, incC, incI) {
    const bR = parseRange(dateStr, ranges.B.start, ranges.B.end);
    const lR = parseRange(dateStr, ranges.L.start, ranges.L.end);
    const dR = parseRange(dateStr, ranges.D.start, ranges.D.end);
    if (!bR || !lR || !dR) return null;

    const buildings = uniq(
        slips.map(r => (r.building || '').trim()).filter(Boolean)
    ).sort((a, b) => a.localeCompare(b));

    const agg = new Map();
    for (const b of buildings) {
        agg.set(b, {
            bp: 0, lp: 0, dp: 0,
            b: { g: 0, l: 0, c: 0, i: 0 },
            l: { g: 0, l: 0, c: 0, i: 0 },
            d: { g: 0, l: 0, c: 0, i: 0 }
        });
    }

    // guests whose slip has no building yet: counted apart (never in the building rows or the totals the kitchen counts use), so they are not lost
    const none = { bp: 0, lp: 0, dp: 0, b: { g: 0, l: 0, c: 0, i: 0 }, l: { g: 0, l: 0, c: 0, i: 0 }, d: { g: 0, l: 0, c: 0, i: 0 } };

    for (const rec of slips) {
        const b = (rec.building || '').trim();
        if (b ? !agg.has(b) : rec.deleted) continue;

        const ci = parseLocalDateTime(rec.checkin_date, rec.checkin_time);
        const co = isDelayed(rec) ? new Date(slipEnd(rec)) : parseLocalDateTime(rec.checkout_date, rec.checkout_time);
        if (!ci || !co) continue;

        const a = b ? agg.get(b) : none;
        const add = (key, R) => { // one meal: the guests here at its start
            const r = atMeal(rec, ci, R[0]);
            a[key + 'p'] += paxOf(r, incA, incC, incI);
            const m = a[key]; m.g += Number(r.gents) || 0; m.l += Number(r.ladies) || 0; m.c += Number(r.children) || 0; m.i += Number(r.infants) || 0;
        };

        // Breakfast
        if (overlap(ci, co, bR[0], bR[1])) add('b', bR);

        // Lunch: skip only if today is the check-in date AND time is exactly 15:00
        const skipLunchToday =
            dateStr === (rec.checkin_date || '').trim() &&
            ((rec.checkin_time || '').trim() === '15:00');

        if (!skipLunchToday && overlap(ci, co, lR[0], lR[1])) add('l', lR);

        // Dinner
        if (overlap(ci, co, dR[0], dR[1])) add('d', dR);
    }

    let tBP = 0, tLP = 0, tDP = 0;
    const rows = [];
    for (const [b, v] of agg.entries()) {
        tBP += v.bp; tLP += v.lp; tDP += v.dp;
        rows.push({
            building: b,
            bp: v.bp, bt: Math.ceil(v.bp / thal),
            lp: v.lp, lt: Math.ceil(v.lp / thal),
            dp: v.dp, dt: Math.ceil(v.dp / thal),
            b: v.b, l: v.l, d: v.d
        });
    }

    rows.sort((a, b) => a.building.localeCompare(b.building, undefined, { numeric: true }));

    return {
        rows,
        totals: {
            tBP,
            tLP,
            tDP,
            tBT: Math.ceil(tBP / thal),
            tLT: Math.ceil(tLP / thal),
            tDT: Math.ceil(tDP / thal)
        },
        when: { B: bR, L: lR, D: dR },
        unassigned: none.bp + none.lp + none.dp ? { building: 'No building yet', ...none, bt: Math.ceil(none.bp / thal), lt: Math.ceil(none.lp / thal), dt: Math.ceil(none.dp / thal), thal } : null
    };
}

export function buildFirstMerged(stats, thal) {
    const byName = new Map(stats.rows.map(r => [r.building, r]));

    // keep everyone except BAHA/HUSN
    const rows = [];
    const skip = new Set(['BAHA', 'HUSN']);
    for (const r of stats.rows) {
        if (skip.has(r.building)) continue;
        rows.push(JSON.parse(JSON.stringify(r)));
    }

    // merge BAHA + HUSN into one row
    const parts = ['BAHA', 'HUSN'].map(n => byName.get(n)).filter(Boolean);
    if (parts.length) {
        const sum = (get) => parts.reduce((a, p) => a + get(p), 0);

        const merged = {
            building: 'BAHA+HUSN',
            bp: sum(p => p.bp),
            lp: sum(p => p.lp),
            dp: sum(p => p.dp),
            bt: 0, lt: 0, dt: 0,
            b: { g: sum(p => p.b.g), l: sum(p => p.b.l), c: sum(p => p.b.c), i: sum(p => p.b.i) },
            l: { g: sum(p => p.l.g), l: sum(p => p.l.l), c: sum(p => p.l.c), i: sum(p => p.l.i) },
            d: { g: sum(p => p.d.g), l: sum(p => p.d.l), c: sum(p => p.d.c), i: sum(p => p.d.i) }
        };

        rows.push(merged);
    }

    // recompute thals per row using current thal size
    for (const r of rows) {
        r.bt = Math.ceil(r.bp / thal);
        r.lt = Math.ceil(r.lp / thal);
        r.dt = Math.ceil(r.dp / thal);
    }

    // recompute table totals
    const totals = rows.reduce((t, r) => {
        t.tBP += r.bp; t.tLP += r.lp; t.tDP += r.dp;
        t.tBT += r.bt; t.tLT += r.lt; t.tDT += r.dt;
        return t;
    }, { tBP: 0, tLP: 0, tDP: 0, tBT: 0, tLT: 0, tDT: 0 });

    return { rows, totals };
}

/** Guests who fast (Roza, forms/2) taken off a breakfast or lunch. Their building is not known, so it comes off the total; only whole thals are
 *  taken off (7 guests at a thal of 8 = none), so the kitchen is never short. Dinner is not changed. Returns { pax, thals } to take off. */
export function rozaOff(n, pax, thals, thal) {
    const p = Math.min(Math.max(0, Number(n) || 0), pax);
    return { pax: p, thals: p && p === pax ? thals : Math.min(Math.floor(p / thal), thals) };
}

/** Thals per meal for one day with the Mawaid page's default settings (the Mawaid page's first table total).
 *  opts.roza: { 'YYYY-MM-DD': guests fasting } (GET /api/roza counts) is taken off breakfast and lunch. */
export function mealThalsFor(slips, dateStr, opts = MEAL_DEFAULTS) {
    const stats = computeByBuilding(slips, dateStr, opts.ranges, opts.thal, opts.incAdults, opts.incChildren, opts.incInfants);
    if (!stats) return null;
    const m = buildFirstMerged(stats, opts.thal);
    const t = m.totals, roza = Number(opts.roza?.[dateStr]) || 0, b = rozaOff(roza, t.tBP, t.tBT, opts.thal), l = rozaOff(roza, t.tLP, t.tLT, opts.thal);
    return { breakfast: t.tBT - b.thals, lunch: t.tLT - l.thals, dinner: t.tDT, pax: { breakfast: t.tBP - b.pax, lunch: t.tLP - l.pax, dinner: t.tDP }, roza };
}

/** The groups behind each meal's count for one day (same rules as computeByBuilding): { B, L, D } of { r, pax }. */
export function mealGuestsFor(slips, dateStr, opts = MEAL_DEFAULTS) {
    const R = opts.ranges;
    const bR = parseRange(dateStr, R.B.start, R.B.end), lR = parseRange(dateStr, R.L.start, R.L.end), dR = parseRange(dateStr, R.D.start, R.D.end);
    if (!bR || !lR || !dR) return null;
    const out = { B: [], L: [], D: [] };
    for (const r of slips) {
        if (!(r.building || '').trim()) continue;
        const ci = parseLocalDateTime(r.checkin_date, r.checkin_time);
        const co = isDelayed(r) ? new Date(slipEnd(r)) : parseLocalDateTime(r.checkout_date, r.checkout_time);
        if (!ci || !co) continue;
        const pax = (R) => paxOf(atMeal(r, ci, R[0]), opts.incAdults, opts.incChildren, opts.incInfants);
        if (overlap(ci, co, bR[0], bR[1])) out.B.push({ r, pax: pax(bR) });
        const skipLunchToday = dateStr === (r.checkin_date || '').trim() && (r.checkin_time || '').trim() === '15:00';
        if (!skipLunchToday && overlap(ci, co, lR[0], lR[1])) out.L.push({ r, pax: pax(lR) });
        if (overlap(ci, co, dR[0], dR[1])) out.D.push({ r, pax: pax(dR) });
    }
    return out;
}
