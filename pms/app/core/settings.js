// System-wide settings kept on the server (Setup page, admin only) and shared by every desk.
// A copy is cached for offline use; until the server has a value, the defaults in config.js apply.

import { UMS } from '../config.js';
import { request, OfflineError, ApiError } from './cloud.js';
import { track } from './analytics.js';
import { loadBuildings, builderCapacity } from './rooms.js';

const CACHE_KEY = 'pms_settings_cache';

// server key → default
export const DEFAULTS = {
    arrival_commute_hours: UMS.arrivalCommuteHours,
    // Arrival sheet (Transport): landing at the other city's airport (Jeddah for Medina) or coming by road from the other city → hours until the hotel
    arrival_other_hours: 5,
    departure_lead_hours: UMS.departureLeadHours,
    // Makkah only: a pax leaving Makkah straight to Madina airport (last stay in Makkah, flight from Madina) → check-out this many hours before the flight
    makkah_medina_dep_hours: UMS.makkahMedinaDepHours,
    transfer_checkin_time: UMS.transferCheckinTime,
    transfer_checkout_time: UMS.transferCheckoutTime,
    // KG page events (Setup → KG event times)
    kg_sessions: [
        { name: 'Aaje Raate Haram', time: '20:30' },
        { name: 'Kaale Fajare Haram', time: '07:00' },
        { name: 'Aaje Dupehre Atraaf', time: '15:00' },
    ],
    // Home → Fakkul Ehraam counts (Setup → Fakkul Ehraam windows): Morning = check-ins from morning_from the day
    // before to split today; Night = split to night_to today
    fe_windows: { morning_from: '20:00', split: '07:00', night_to: '20:00' },
    // Home → Balagh counts (Madina; Setup → Balagh times): gents who reach Madina before gents_by go to that evening's Balagh, ladies before
    // ladies_by to that night's; later arrivals go the next day
    balagh_windows: { gents_by: '13:00', ladies_by: '20:00' },
    // Delayed departures (Setup → Delayed departures): an "unknown" departure holds its rooms this many days from today
    delay_hold_days: 30,
    // SH number prefixes the Slip page accepts (Setup → SH prefixes): S44030, E44030, ES44030 …
    sh_prefixes: ['S', 'E', 'ES'],
    // GL copy ink per building (Setup → GL copy colours); a building not listed prints black
    gl_colors: { MOHAMMEDI: '#e8590c', MUFADDAL: '#7b2cbf', SNOOD: '#66bb6a', BAHA: '#808080', HUSN: '#8b5a2b' },
    // /<site>/signage (Setup → Signage window): from 'now' or 'HH:MM' today, until to_day (0 today, 1 tomorrow, 2) at to_time
    signage_window: { from: 'now', to_day: 1, to_time: '23:59' },
};

/** '20:30' → '08:30 PM' (the KG message format) */
export function to12h(hhmm) {
    const [h, m] = String(hhmm || '').split(':').map(Number);
    if (!Number.isFinite(h) || !Number.isFinite(m)) return '';
    return `${String(((h + 11) % 12) + 1).padStart(2, '0')}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

// the site on the page address (#/makkah/…): an owner admin gets that site's values; a login of one site always gets its own
const siteOfHash = () => { const m = String(globalThis.location?.hash || '').match(/^#\/([a-z]+)\//); return m ? m[1] : null; };
const cacheKey = (site) => `${CACHE_KEY}:${site || 'all'}`;
const readCache = (site) => { try { return JSON.parse(localStorage.getItem(cacheKey(site)) || 'null'); } catch { return null; } };
const cachedBy = {};

/** { settings: {…all keys, defaults filled in}, updated_at, updated_by, fromServer } */
export async function loadSettings(site = siteOfHash(), { global = false } = {}) {
    const scope = global ? null : site;   // global: the all-sites values (an owner admin editing them in Setup)
    let cached = cachedBy[scope || 'all'] ?? (cachedBy[scope || 'all'] = readCache(scope));
    try {
        const r = await request('GET', `/api/settings${scope ? `?site=${scope}` : ''}`);
        cached = cachedBy[scope || 'all'] = r;
        try { localStorage.setItem(cacheKey(scope), JSON.stringify(r)); } catch { }
    } catch (e) {
        if (!(e instanceof OfflineError) && !(e instanceof ApiError)) throw e; // offline or old server: use the copy / defaults
    }
    return { settings: { ...DEFAULTS, ...(cached?.settings || {}) }, overrides: cached?.overrides || [], site: cached?.site || null, updated_at: cached?.updated_at || null, updated_by: cached?.updated_by || null, fromServer: !!cached };
}

/** scope: a site id = this site only (a site admin is always held to its own); null / undefined = every site (owner admin only) */
export async function saveSettings(settings, scope = null, reset = null) {
    const r = await request('PUT', '/api/settings', { settings, ...(scope ? { site: scope } : {}), ...(reset ? { reset } : {}) });
    cachedBy[r.site || 'all'] = r;
    try { localStorage.setItem(cacheKey(r.site || null), JSON.stringify(r)); } catch { }
    track('settings_saved', { keys: Object.keys(settings).join(',') });
    return { settings: { ...DEFAULTS, ...r.settings }, overrides: r.overrides || [], site: r.site || null, updated_at: r.updated_at, updated_by: r.updated_by, fromServer: true };
}

/** The UMS import rules with the current settings applied (see staysOf in ums.js). */
export async function umsConfig() {
    const { settings: s } = await loadSettings();
    // room capacities from Rooms & Buildings, for the import guard (a date change must not overfill a room)
    let capOf = () => 0;
    try { const list = await loadBuildings(); capOf = (b, room) => builderCapacity(list, b, room) || 0; } catch { }
    return {
        ...UMS,
        capOf,
        arrivalCommuteHours: s.arrival_commute_hours,
        departureLeadHours: s.departure_lead_hours,
        makkahMedinaDepHours: s.makkah_medina_dep_hours ?? UMS.makkahMedinaDepHours,
        transferCheckinTime: s.transfer_checkin_time,
        transferCheckoutTime: s.transfer_checkout_time,
    };
}

/** The same rules at once, from the copy of the settings this computer last loaded (no room capacities) — for the itinerary letter, which is
 *  drawn while printing and cannot wait for the server. Each call also refreshes the copy in the background for the next letter. */
export function umsConfigNow(site = siteOfHash()) {
    const pick = (scope) => cachedBy[scope || 'all'] ?? (cachedBy[scope || 'all'] = readCache(scope));
    const s = { ...DEFAULTS, ...(pick(site)?.settings || pick(null)?.settings || {}) };
    if (!umsConfigNow.busy && globalThis.window && globalThis.document) { umsConfigNow.busy = true; loadSettings(site).catch(() => { }).finally(() => { setTimeout(() => { umsConfigNow.busy = false; }, 60000); }); }
    return {
        ...UMS,
        arrivalCommuteHours: Number(s.arrival_commute_hours ?? UMS.arrivalCommuteHours),
        departureLeadHours: Number(s.departure_lead_hours ?? UMS.departureLeadHours),
        makkahMedinaDepHours: Number(s.makkah_medina_dep_hours ?? UMS.makkahMedinaDepHours),
        transferCheckinTime: s.transfer_checkin_time || UMS.transferCheckinTime,
        transferCheckoutTime: s.transfer_checkout_time || UMS.transferCheckoutTime,
    };
}

/** Local date/time shifted by a number of hours: shiftTime('2026-11-25', '23:00', 3) → 2026-11-26 02:00 */
export function shiftTime(date, time, hours) {
    const [y, m, d] = String(date).split('-').map(Number);
    const [hh, mm] = String(time || '00:00').split(':').map(Number);
    const t = new Date(Date.UTC(y, m - 1, d, hh || 0, mm || 0) + Math.round(hours * 60) * 60000);
    return { date: t.toISOString().slice(0, 10), time: t.toISOString().slice(11, 16) };
}

/** The prefixes of the numbers the PMS itself gives new slips (worker.js PMS_SH_PREFIX): MP1001 at Makkah, DP1001 at Medina */
export const PMS_SH_PREFIXES = ['MP', 'DP'];

/** A pattern for a valid SH No.: digits, optionally after one of the prefixes (longest first, so ES wins over E); PMS-made numbers always count. */
export function shPattern(prefixes = DEFAULTS.sh_prefixes) {
    const list = [...new Set([...(prefixes || []), ...PMS_SH_PREFIXES].map(p => String(p).trim().toUpperCase()).filter(p => /^[A-Z]{1,4}$/.test(p)))]
        .sort((a, b) => b.length - a.length);
    return new RegExp(`^(?:${list.length ? `(?:${list.join('|')})` : ''})?\\d+$`, 'i');
}
