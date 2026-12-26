// Transport → Vehicles: the cars, H1s, Hiaces and buses the hotel hires for a group's airport arrival or departure. This replaces the desks' "ARRIVAL
// MAKKAH" sheet and its Apps Script: every group landing (or flying out) on a day comes from this site's slips, the desks pick the driver and vehicle,
// and the row shows the messages ready to copy or send. A trip whose guests use their own transport is deleted (and can be restored): it is left out
// of the day's counts and of the drivers' hisaab.

type Slip = Record<string, any>;
export type Kind = 'arr' | 'dep';
export const VEHICLES = ['CAR', 'H1', 'HIACE', 'COASTER', 'BUS'] as const;
/** the sheet's rule: 10 pax and more a bus, 7 to 9 a Hiace, 3 to 6 an H1, else a car */
export const vehicleFor = (pax: number) => (pax >= 10 ? 'BUS' : pax >= 7 ? 'HIACE' : pax >= 3 ? 'H1' : 'CAR');

/** how the trip's driver is paid: for the desks and the report, never in a message */
export const PAYMENTS = ['Voucher', 'Cash'] as const;

export type Driver = { id: number; name: string; phone: string; active: number };
export type Info = { name: string; contact: string; when: string; flight: string; pax: number; dest: string; vehicle?: string; driver?: string; driver_no?: string; terminal?: string; pickup?: string; xl?: Xl };
/** a group taken from a UMS Excel (Import Excel): it has no check-in at this site, so what the row and its messages need is kept with the trip */
export type Xl = { ums: Record<string, any>; gents: number; ladies: number; children: number; infants: number; total: number };
export type Saved = { id: number; site: string; kind: Kind; sh: string; day: string; driver_id: number | null; vehicle: string; terminal: string; note: string; deleted: number; time: string; payment: string; info: Info | null; updated_at: string; updated_by: string | null };
export type Trip = {
    key: string; kind: Kind; sh: string; day: string; slip: Slip | null;
    name: string; contact: string; country: string;
    /** the flight: date, time, number, airport */
    date: string; flightTime: string; flight: string; port: string;
    /** the trip: arrival = the landing; departure = the pick-up from the hotel (the checkout). baseTime is the time from the slip, time the one in use */
    tripDate: string; baseTime: string; time: string;
    pax: number; gents: number; ladies: number; children: number; infants: number; dest: string; saved: Saved | null;
};

const p2 = (n: number) => String(n).padStart(2, '0');
const addDays = (iso: string, n: number) => { const [y, m, d] = iso.split('-').map(Number), t = new Date(y, m - 1, d + n); return `${t.getFullYear()}-${p2(t.getMonth() + 1)}-${p2(t.getDate())}`; };
export const dmy = (iso: string) => (/^\d{4}-\d{2}-\d{2}/.test(iso || '') ? `${iso.slice(8, 10)}-${iso.slice(5, 7)}-${iso.slice(0, 4)}` : iso || '');
const base = (sh: unknown) => String(sh ?? '').trim().replace(/^S(?=\d)/i, '');
const hm = (t: unknown) => { const m = /^(\d{1,2}):(\d{2})/.exec(String(t || '').trim()); return m ? `${m[1].padStart(2, '0')}:${m[2]}` : ''; };
export const portName = (p: string) => { const u = String(p || '').trim().toUpperCase(); return /^MAD|^MED/.test(u) ? 'MADINA' : u || 'JEDDAH'; };
export const SITE_CITY: Record<string, string> = { makkah: 'MAKKAH', medina: 'MADINA' };
export const phoneOf = (s: string) => { const d = String(s || '').replace(/[^\d+]/g, ''); return !d ? '' : d.startsWith('+') ? d : `+${d}`; };
const num = (v: unknown) => Number(v) || 0;

/** Every group that lands (arr) on a day, or is picked up from the hotel (dep: checks out) on a day, and whose stay at this site begins (ends) with
 *  that flight: a departure is listed on its pick-up day, so a flight after midnight is with the evening before. A group coming by road is not this
 *  site's to collect. Saved trips of the day without a slip (the old sheet) are kept as they were. Deleted trips are in the list too. */
export function tripsOf({ kind, day, site, slips, saved, byRoad }: { kind: Kind; day: string; site: string; slips: Slip[]; saved: Saved[]; byRoad: (leg: Slip) => boolean }): Trip[] {
    const city = SITE_CITY[site] || site.toUpperCase();
    const pick = new Map<string, Slip>();
    for (const s of slips) {
        if (s.deleted) continue;
        const leg = kind === 'arr' ? s.ums?.arrival : s.ums?.departure;
        if (!leg?.date || byRoad(leg)) continue;
        // arrival: lands that day and this site's stay begins then (or the day after a night flight); departure: checks out that day for a flight
        // the same day or the next
        const ok = kind === 'arr' ? leg.date === day && [day, addDays(day, 1)].includes(s.checkin_date) : s.checkout_date === day && [day, addDays(day, 1)].includes(leg.date);
        if (!ok) continue;
        const sh = base(s.sh_no), was = pick.get(sh);
        if (!was || (kind === 'arr' ? s.checkin_date < was.checkin_date : s.checkout_date > was.checkout_date)) pick.set(sh, s);
    }
    const out: Trip[] = [];
    for (const [sh, s] of pick) {
        const leg = kind === 'arr' ? s.ums.arrival : s.ums.departure, port = portName(leg.port), u = s.ums || {}, sv = saved.find(x => x.kind === kind && x.sh === sh) ?? null;
        const pax = num(s.total) || num(s.gents) + num(s.ladies) + num(s.children) + num(s.infants);
        const baseTime = kind === 'arr' ? hm(leg.time) : hm(s.checkout_time);
        out.push({
            key: `${kind}|${sh}`, kind, sh, day, slip: s, name: String(u.operator || s.tour_name || '').trim(), contact: phoneOf(u.phone || u.glPhone || ''), country: String(u.country || ''),
            date: leg.date, flightTime: hm(leg.time), flight: String(leg.flight || '').trim(), port,
            tripDate: kind === 'arr' ? leg.date : s.checkout_date || leg.date, baseTime, time: sv?.time || baseTime,
            pax, gents: num(s.gents), ladies: num(s.ladies), children: num(s.children), infants: num(s.infants),
            dest: kind === 'arr' ? `${port} AIRPORT TO ${city}` : `${city} TO ${port} AIRPORT`, saved: sv,
        });
    }
    // trips kept from before (the old sheet, or a group no longer on this day in the PMS)
    for (const x of saved) {
        if (x.kind !== kind || x.day !== day || pick.has(x.sh) || !x.info) continue;
        if (x.info.xl) {   // from Excel: complete, as if from a slip
            const e = x.info.xl, leg = e.ums.arrival;
            out.push({ key: `${kind}|${x.sh}`, kind, sh: x.sh, day, slip: { ...e, sh_no: x.sh }, name: x.info.name, contact: x.info.contact, country: String(e.ums.country || ''), date: leg.date, flightTime: hm(leg.time), flight: leg.flight, port: portName(leg.port),
                tripDate: leg.date, baseTime: hm(leg.time), time: x.time || hm(leg.time), pax: num(e.total), gents: num(e.gents), ladies: num(e.ladies), children: num(e.children), infants: num(e.infants), dest: x.info.dest, saved: x });
            continue;
        }
        const i = x.info, t0 = hm((/\d{1,2}:\d{2}/.exec(i.when || i.flight || '') || [''])[0]);
        out.push({ key: `${kind}|${x.sh}`, kind, sh: x.sh, day, slip: null, name: i.name, contact: i.contact, country: '', date: day, flightTime: t0, flight: i.flight, port: '',
            tripDate: day, baseTime: t0, time: x.time || t0, pax: num(i.pax), gents: 0, ladies: 0, children: 0, infants: 0, dest: i.dest, saved: x });
    }
    return out.sort((a, b) => (a.tripDate + a.time).localeCompare(b.tripDate + b.time) || a.sh.localeCompare(b.sh, undefined, { numeric: true }));
}

/** what a trip is set to: the saved choices, else the defaults */
export const choiceOf = (t: Trip) => ({ vehicle: t.saved?.vehicle || vehicleFor(t.pax), terminal: t.saved?.terminal || '1', driver_id: t.saved?.driver_id ?? null, note: t.saved?.note || '', deleted: !!t.saved?.deleted, time: t.saved?.time || '', payment: t.saved?.payment || '' });
export const isDeleted = (t: Trip) => !!t.saved?.deleted;
/** the trip's date and time as the messages write it */
export const whenOf = (t: Trip) => `${dmy(t.tripDate)}${t.time ? ` ${t.time}` : ''}`;
const flightOf = (t: Trip) => (t.slip ? `${t.flight}${t.port ? ` @ ${t.port}` : ''}` : t.flight);
/** what is kept with a saved trip, so the drivers' report can be made without the slips */
export const infoOf = (t: Trip, driver: Driver | undefined): Info => {
    const c = choiceOf(t);
    return { name: t.name, contact: t.contact, when: whenOf(t), flight: flightOf(t), pax: t.pax, dest: t.dest, vehicle: c.vehicle, driver: driver?.name, driver_no: driver ? phoneOf(driver.phone) : '', terminal: c.terminal, ...(t.saved?.info?.xl ? { xl: t.saved.info.xl } : {}) };
};

/* ---- Import Excel: the groups of a UMS Group List that land at Jeddah and go straight to Madina. They are kept on this page only: no slip, no check-in. ---- */
export const JED_MAD = 'JEDDAH TO MADINA';
export type XlTrip = { sh: string; day: string; info: Info };
export type XlPlan = { add: XlTrip[]; update: XlTrip[]; same: XlTrip[]; skipped: { sh: string; name: string; why: string }[] };
/** the SHs whose airport arrival this page lists from this site's slips, whatever the day */
export function listedArrivals(slips: Slip[], site: string, byRoad: (leg: Slip) => boolean): Set<string> {
    return new Set(slips.flatMap(s => (s.ums?.arrival?.date ? tripsOf({ kind: 'arr', day: s.ums.arrival.date, site, slips: [s], saved: [], byRoad }).map(t => t.sh) : [])));
}
/** groups = parseUms().groups; listed = the SHs whose arrival this page already has from a slip (listedArrivals); saved = this site's saved trip of an SH, if any */
export function planExcel(groups: Slip[], listed: Set<string>, saved: (sh: string) => Saved | undefined, byRoad: (leg: Slip) => boolean): XlPlan {
    const out: XlPlan = { add: [], update: [], same: [], skipped: [] };
    for (const g of groups) {
        const a = g.arrival, o = g.operator || {}, sh = base(g.sh), name = String(o.name || '').trim(), skip = (why: string) => out.skipped.push({ sh, name, why });
        if (byRoad(a)) { skip('comes by road'); continue; }
        if (!/^JED/i.test(String(a.port || '').trim())) { skip(`lands at ${portName(a.port)}`); continue; }
        if (g.noMadina || g.firstArrival !== 'MADINA') { skip('goes to Makkah first'); continue; }
        const leg = (x: any) => (x ? { date: x.date, time: x.time, flight: x.flight, port: x.port } : undefined), contact = phoneOf(o.phone || o.glPhone || '');
        const xl: Xl = { gents: num(g.gents), ladies: num(g.ladies), children: num(g.children), infants: num(g.infants), total: num(g.total), ums: { operator: name, country: g.country || '', arrival: leg(a), departure: leg(g.departure), madinaDate: g.madinaDate || undefined, makkahDate: g.makkahDate || undefined, depFromMadina: !!g.depFromMadina } };
        const t: XlTrip = { sh, day: a.date, info: { name, contact, when: `${dmy(a.date)} ${hm(a.time)}`.trim(), flight: `${a.flight} @ ${portName(a.port)}`, pax: xl.total, dest: JED_MAD, xl } };
        const was = saved(sh);
        if (listed.has(sh) || (was && !was.info?.xl)) out.same.push(t);
        else if (!was) out.add.push(t);
        else (was.day === t.day && was.info!.name === name && was.info!.contact === contact && JSON.stringify(was.info!.xl) === JSON.stringify(xl) ? out.same : out.update).push(t);
    }
    return out;
}

const LINE = '-'.repeat(60);
/** The messages a site can write in its own format (Message format tab; kept in the site's settings). {field} is filled in from the trip. */
export type FormatId = 'driver' | 'guest' | 'bulk' | 'bus' | 'departure';
export type Formats = Partial<Record<FormatId, string>>;
export const FORMAT_NAMES: [FormatId, string][] = [['driver', 'Driver’s message'], ['guest', 'Guest’s message'], ['bulk', 'WhatsApp bulk'], ['bus', 'Bus form (Ministry)'], ['departure', 'Departure message']];
export const DEFAULT_FORMATS: Record<FormatId, string> = {
    driver: `Name: *{name}*
SH No.: *{sh}*
Contact: *{contact}*
${LINE}
Arrival date & time: *{when}*
Flight details: *{flight}*
Terminal: *{terminal}*
Pax: *{pax}*
${LINE}
Driver name: *{driver}*
Driver no.: *{driver_no}*
Vehicle type: *{vehicle}*
Destination: *{destination}*
${LINE}
Please contact your driver on WhatsApp on arrival at the airport.`,
    guest: `Afzal Us Salam,
Kem Cho?

Below are the details we have received regarding your arrival:

Name: {name}
SH No.: {sh}
Arrival date & time: {when}
Flight details: {flight}
Terminal: {terminal}
Pax: {pax}

Your transportation arrangements have been made. The driver’s details will be shared with you soon. Kindly share your all visa and ticket details for further coordination.

Thank you,
{hotel}`,
    bulk: `Name: {name}\nContact: {contact}`,
    bus: `GROUP NUMBER :

NO OF PAX : {pax}
NATIONALITY : {nationality}
HOTEL NAME MAKKA : {makkah_hotel}

Check in : {entry}
Check Out : {exit}

HOTEL NAME MADEENA : {madina_hotel}
Check in : {madina_in}
Check out: {madina_out}

ENTRY DATE WITH FLIGHT NO : {entry_flight}
Airport : {entry_airport}

EXIT DATE WITH FLIGHT NO : {exit_flight}
Airport : {exit_airport}

The name of the transport company is present in the system: {company}

Bus Plate Number:

Driver's name and
mobile number: {driver_and_no}

I pledge that the above-mentioned data is correct according to the instructions of the Ministry of Hajj`,
    departure: `Name: {name}
SH No.: {sh}
${LINE}

Terminal: {terminal}
Pax: {pax}
Pick-up date and time: {when}
${LINE}
Vehicle type: {vehicle}
Destination: {destination}
${LINE}`,
};
/** The fields a format can use, with their names on the buttons. Voucher or cash and the note are the desks' own and are not offered here. */
export const FIELDS: [string, string][] = [['name', 'Name'], ['sh', 'SH No.'], ['contact', 'Contact'], ['nationality', 'Nationality'], ['when', 'Trip date and time'], ['date', 'Trip date'], ['time', 'Trip time'], ['flight', 'Flight details'], ['flight_time', 'Flight time'],
    ['terminal', 'Terminal'], ['pax', 'Pax'], ['gents', 'Gents'], ['ladies', 'Ladies'], ['children', 'Children'], ['infants', 'Infants'], ['driver', 'Driver name'], ['driver_no', 'Driver no.'], ['vehicle', 'Vehicle type'], ['destination', 'Destination'], ['hotel', 'Hotel (sign-off)']];
export const BUS_FIELDS: [string, string][] = [['entry', 'Entry date and time'], ['entry_flight', 'Entry flight'], ['entry_airport', 'Entry airport'], ['exit', 'Exit date and time'], ['exit_flight', 'Exit flight'], ['exit_airport', 'Exit airport'],
    ['makkah_hotel', 'Makkah hotel'], ['madina_hotel', 'Madina hotel'], ['madina_in', 'Madina check in'], ['madina_out', 'Madina check out'], ['company', 'Transport company'], ['driver_and_no', 'Driver name and no. (blank if none)']];
const KNOWN = new Set([...FIELDS, ...BUS_FIELDS].map(([k]) => k));
const FIELD_RX = /\{\s*([^{}\n]*?)\s*\}/g;
const keyOf = (f: string) => f.toLowerCase().replace(/\s+/g, '_');
/** {…} that is not a field (a spelling mistake): such a format is not saved */
export const unknownFields = (text: string) => [...new Set([...text.matchAll(FIELD_RX)].filter(m => !KNOWN.has(keyOf(m[1]))).map(m => m[0]))];
export const fillFormat = (text: string, v: Record<string, string>) => text.replace(FIELD_RX, (all, f) => v[keyOf(f)] ?? all).replace(/[ \t]+$/gm, '');

type Hotels = { makkah: string; madina: string; company: string; signoff: string };
function fieldsOf(t: Trip, driver: Driver | undefined, hotel: Hotels): Record<string, string> {
    const c = choiceOf(t), dno = driver ? phoneOf(driver.phone) : '', u = t.slip?.ums || {}, a = u.arrival, d = u.departure, NA = 'N/A';
    const legOf = (x: any) => (x ? `${dmy(x.date)} ${x.time || ''}`.trim() : NA), fl = (x: any) => (x ? `${legOf(x)}, ${x.flight || ''} @ ${portName(x.port)}` : NA), air = (x: any) => (x ? portName(x.port) : NA);
    return {
        name: t.name, sh: t.sh, contact: t.contact || NA, nationality: t.country || NA, when: whenOf(t), date: dmy(t.tripDate), time: t.time || NA, flight: flightOf(t) || NA, flight_time: t.flightTime || NA,
        terminal: c.terminal, pax: String(t.pax), gents: String(t.gents), ladies: String(t.ladies), children: String(t.children), infants: String(t.infants),
        driver: driver?.name || NA, driver_no: dno || NA, vehicle: c.vehicle, destination: t.dest, hotel: hotel.signoff,
        entry: legOf(a), entry_flight: fl(a), entry_airport: air(a), exit: legOf(d), exit_flight: fl(d), exit_airport: air(d), makkah_hotel: hotel.makkah, madina_hotel: hotel.madina, company: hotel.company,
        madina_in: u.madinaDate ? dmy(u.madinaDate) : NA, madina_out: u.makkahDate ? dmy(u.makkahDate) : u.depFromMadina && d ? dmy(d.date) : NA, driver_and_no: driver ? `${driver.name} ${dno}`.trim() : '',
    };
}
/** One message of a trip, in the given format */
export const messageOf = (t: Trip, driver: Driver | undefined, hotel: Hotels, format: string) => fillFormat(format, fieldsOf(t, driver, hotel));
/** The messages of a trip, in the site's formats (else the defaults). Arrival: the driver's and the guest's message, the WhatsApp bulk line and, for a
 *  bus, the Ministry's bus form. Departure: the one departure message. */
export function messagesOf(t: Trip, driver: Driver | undefined, hotel: Hotels, formats: Formats = {}) {
    const v = fieldsOf(t, driver, hotel), make = (id: FormatId) => fillFormat(formats[id] || DEFAULT_FORMATS[id], v), veh = choiceOf(t).vehicle;
    if (t.kind === 'dep') return { driverMsg: make('departure'), guestMsg: '', bulk: '', bus: '' };
    return { driverMsg: make('driver'), guestMsg: make('guest'), bulk: make('bulk'), bus: veh === 'BUS' || veh === 'COASTER' ? make('bus') : '' };
}
/** a made-up trip for the preview, when the day has none */
export const sampleTrip = (kind: Kind, site: string, day: string): Trip => {
    const leg = { date: day, time: '14:30', flight: 'SAUDIA -SV000', port: 'JEDDAH' };
    const t = tripsOf({ kind, day, site, saved: [], byRoad: () => false, slips: [{ sh_no: '00000', gents: 6, ladies: 5, children: 1, infants: 0, total: 12, checkin_date: day, checkout_date: day, checkout_time: '09:00',
        ums: { operator: 'SAMPLE GROUP', phone: '910000000000', country: 'INDIA', arrival: leg, departure: leg } }] });
    return t[0];
};
/** the names in the messages (as on the sheet); the guest's message is signed by the site's hotel */
export const hotelsFor = (site: string) => ({ makkah: 'MOHAMMEDI MAKAN', madina: 'HOTEL ATRAAL TAIBA', company: 'MUASSAH NASIR ALI MEHDI', signoff: site === 'medina' ? 'Faiz e Hashemi, Madina' : 'Mohammedi Makan, Makkah' });
/** a WhatsApp link that opens a chat with the message typed in */
export const waLink = (phone: string, text: string) => `https://wa.me/${String(phone || '').replace(/[^\d]/g, '')}?text=${encodeURIComponent(text)}`;

/** The day's figures for the summary: groups and pax by arrival / departure, deleted (own transport), without a driver, by vehicle and by driver */
export function summaryOf(arr: Trip[], dep: Trip[], driverName: (id: number | null) => string) {
    const one = (ts: Trip[]) => {
        const live = ts.filter(t => !isDeleted(t));
        const by = (f: (t: Trip) => string) => [...live.reduce((m, t) => m.set(f(t), (m.get(f(t)) || 0) + 1), new Map<string, number>())].sort((a, b) => b[1] - a[1]);
        return { groups: live.length, pax: live.reduce((n, t) => n + t.pax, 0), deleted: ts.length - live.length, noDriver: live.filter(t => !choiceOf(t).driver_id).length,
            vehicles: by(t => choiceOf(t).vehicle), drivers: by(t => (choiceOf(t).driver_id ? driverName(choiceOf(t).driver_id) : '')).filter(([d]) => d) };
    };
    return { arr: one(arr), dep: one(dep) };
}

/** The drivers' hisaab from the saved trips of a period: only trips with a driver that are not deleted */
export type ReportRow = { driver: string; trips: Saved[]; arr: number; dep: number; pax: number; voucher: number; cash: number; notChosen: number; vehicles: [string, number][] };
export function reportOf(trips: Saved[], drivers: Driver[]): { rows: ReportRow[]; noDriver: number } {
    const live = trips.filter(t => !t.deleted), m = new Map<string, Saved[]>();
    for (const t of live) { if (!t.driver_id) continue; const d = drivers.find(x => x.id === t.driver_id)?.name || t.info?.driver || `Driver ${t.driver_id}`; m.set(d, [...(m.get(d) ?? []), t]); }
    const rows = [...m].map(([driver, ts]) => {
        ts.sort((a, b) => a.day.localeCompare(b.day) || (a.info?.when || '').localeCompare(b.info?.when || ''));
        const v = [...ts.reduce((mm, t) => { const k = t.vehicle || t.info?.vehicle || 'Not set'; return mm.set(k, (mm.get(k) || 0) + 1); }, new Map<string, number>())].sort((a, b) => b[1] - a[1]) as [string, number][];
        return { driver, trips: ts, arr: ts.filter(t => t.kind === 'arr').length, dep: ts.filter(t => t.kind === 'dep').length, pax: ts.reduce((n, t) => n + (Number(t.info?.pax) || 0), 0), vehicles: v,
            voucher: ts.filter(t => t.payment === 'Voucher').length, cash: ts.filter(t => t.payment === 'Cash').length, notChosen: ts.filter(t => !t.payment).length };
    }).sort((a, b) => b.trips.length - a.trips.length || a.driver.localeCompare(b.driver));
    return { rows, noDriver: live.filter(t => !t.driver_id).length };
}
