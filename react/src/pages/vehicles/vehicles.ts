// Transport → Vehicles: the cars, H1s, Hiaces and buses the hotel hires for a group's airport arrival or departure. This replaces the desks' "ARRIVAL
// MAKKAH" sheet and its Apps Script: every group landing (or flying out) on a day comes from this site's slips, the desks pick the driver and vehicle,
// and the row shows the messages ready to copy or send. A trip whose guests use their own transport is deleted (and can be restored): it is left out
// of the day's counts and of the drivers' hisaab.

type Slip = Record<string, any>;
export type Kind = 'arr' | 'dep';
export const VEHICLES = ['CAR', 'H1', 'HIACE', 'COASTER', 'BUS'] as const;
/** the sheet's rule: 10 pax and more a bus, 7 to 9 a Hiace, 3 to 6 an H1, else a car */
export const vehicleFor = (pax: number) => (pax >= 10 ? 'BUS' : pax >= 7 ? 'HIACE' : pax >= 3 ? 'H1' : 'CAR');

export type Driver = { id: number; name: string; phone: string; active: number };
export type Info = { name: string; contact: string; when: string; flight: string; pax: number; dest: string; vehicle?: string; driver?: string; driver_no?: string; terminal?: string; pickup?: string };
export type Saved = { id: number; site: string; kind: Kind; sh: string; day: string; driver_id: number | null; vehicle: string; terminal: string; note: string; deleted: number; time: string; info: Info | null; updated_at: string; updated_by: string | null };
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
        const i = x.info, t0 = hm((/\d{1,2}:\d{2}/.exec(i.when || i.flight || '') || [''])[0]);
        out.push({ key: `${kind}|${x.sh}`, kind, sh: x.sh, day, slip: null, name: i.name, contact: i.contact, country: '', date: day, flightTime: t0, flight: i.flight, port: '',
            tripDate: day, baseTime: t0, time: x.time || t0, pax: num(i.pax), gents: 0, ladies: 0, children: 0, infants: 0, dest: i.dest, saved: x });
    }
    return out.sort((a, b) => (a.tripDate + a.time).localeCompare(b.tripDate + b.time) || a.sh.localeCompare(b.sh, undefined, { numeric: true }));
}

/** what a trip is set to: the saved choices, else the defaults */
export const choiceOf = (t: Trip) => ({ vehicle: t.saved?.vehicle || vehicleFor(t.pax), terminal: t.saved?.terminal || '1', driver_id: t.saved?.driver_id ?? null, note: t.saved?.note || '', deleted: !!t.saved?.deleted, time: t.saved?.time || '' });
export const isDeleted = (t: Trip) => !!t.saved?.deleted;
/** the trip's date and time as the messages write it */
export const whenOf = (t: Trip) => `${dmy(t.tripDate)}${t.time ? ` ${t.time}` : ''}`;
const flightOf = (t: Trip) => (t.slip ? `${t.flight}${t.port ? ` @ ${t.port}` : ''}` : t.flight);
/** what is kept with a saved trip, so the drivers' report can be made without the slips */
export const infoOf = (t: Trip, driver: Driver | undefined): Info => {
    const c = choiceOf(t);
    return { name: t.name, contact: t.contact, when: whenOf(t), flight: flightOf(t), pax: t.pax, dest: t.dest, vehicle: c.vehicle, driver: driver?.name, driver_no: driver ? phoneOf(driver.phone) : '', terminal: c.terminal };
};

const LINE = '-'.repeat(60);
/** The messages of a trip. Arrival: the driver's and the guest's message, the WhatsApp bulk line and, for a bus, the Ministry's bus form.
 *  Departure: the one message in the desks' format. */
export function messagesOf(t: Trip, driver: Driver | undefined, hotel: { makkah: string; madina: string; company: string; signoff: string }) {
    const c = choiceOf(t), dno = driver ? phoneOf(driver.phone) : 'N/A';
    if (t.kind === 'dep') {
        return { driverMsg: `Name: ${t.name}
SH No.: ${t.sh}
${LINE}

Terminal: ${c.terminal}
Pax: ${t.pax}
Pick-up date and time: ${whenOf(t)}
${LINE}
Vehicle type: ${c.vehicle}
Destination: ${t.dest}
${LINE}`, guestMsg: '', bulk: '', bus: '' };
    }
    const driverMsg = `Name: *${t.name}*
SH No.: *${t.sh}*
Contact: *${t.contact || 'N/A'}*
${LINE}
Arrival date & time: *${whenOf(t)}*
Flight details: *${flightOf(t) || 'N/A'}*
Terminal: *${c.terminal}*
Pax: *${t.pax}*
${LINE}
Driver name: *${driver?.name || 'N/A'}*
Driver no.: *${dno}*
Vehicle type: *${c.vehicle}*
Destination: *${t.dest}*
${LINE}
Please contact your driver on WhatsApp on arrival at the airport.`;
    const guestMsg = `Afzal Us Salam,
Kem Cho?

Below are the details we have received regarding your arrival:

Name: ${t.name}
SH No.: ${t.sh}
Arrival date & time: ${whenOf(t)}
Flight details: ${flightOf(t) || 'N/A'}
Terminal: ${c.terminal}
Pax: ${t.pax}

Your transportation arrangements have been made. The driver’s details will be shared with you soon. Kindly share your all visa and ticket details for further coordination.

Thank you,
${hotel.signoff}`;
    const bulk = `Name: ${t.name}\nContact: ${t.contact || 'N/A'}`;
    let bus = '';
    if (c.vehicle === 'BUS' || c.vehicle === 'COASTER') {
        const u = t.slip?.ums || {}, a = u.arrival, d = u.departure;
        const legOf = (x: any) => (x ? `${dmy(x.date)} ${x.time || ''}`.trim() : 'N/A'), fl = (x: any) => (x ? `${legOf(x)}, ${x.flight || ''} @ ${portName(x.port)}` : 'N/A');
        bus = `GROUP NUMBER :

NO OF PAX : ${t.pax}
NATIONALITY : ${t.country || 'N/A'}
HOTEL NAME MAKKA : ${hotel.makkah}

Check in : ${legOf(a)}
Check Out : ${legOf(d)}

HOTEL NAME MADEENA : ${hotel.madina}
Check in : ${u.madinaDate ? dmy(u.madinaDate) : 'N/A'}
Check out: ${u.makkahDate ? dmy(u.makkahDate) : u.depFromMadina && d ? dmy(d.date) : 'N/A'}

ENTRY DATE WITH FLIGHT NO : ${fl(a)}
Airport : ${a ? portName(a.port) : 'N/A'}

EXIT DATE WITH FLIGHT NO : ${fl(d)}
Airport : ${d ? portName(d.port) : 'N/A'}

The name of the transport company is present in the system: ${hotel.company}

Bus Plate Number:

Driver's name and
mobile number:${driver ? ` ${driver.name} ${dno}` : ''}

I pledge that the above-mentioned data is correct according to the instructions of the Ministry of Hajj`;
    }
    return { driverMsg, guestMsg, bulk, bus };
}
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
export type ReportRow = { driver: string; trips: Saved[]; arr: number; dep: number; pax: number; vehicles: [string, number][] };
export function reportOf(trips: Saved[], drivers: Driver[]): { rows: ReportRow[]; noDriver: number } {
    const live = trips.filter(t => !t.deleted), m = new Map<string, Saved[]>();
    for (const t of live) { if (!t.driver_id) continue; const d = drivers.find(x => x.id === t.driver_id)?.name || t.info?.driver || `Driver ${t.driver_id}`; m.set(d, [...(m.get(d) ?? []), t]); }
    const rows = [...m].map(([driver, ts]) => {
        ts.sort((a, b) => a.day.localeCompare(b.day) || (a.info?.when || '').localeCompare(b.info?.when || ''));
        const v = [...ts.reduce((mm, t) => { const k = t.vehicle || t.info?.vehicle || 'Not set'; return mm.set(k, (mm.get(k) || 0) + 1); }, new Map<string, number>())].sort((a, b) => b[1] - a[1]) as [string, number][];
        return { driver, trips: ts, arr: ts.filter(t => t.kind === 'arr').length, dep: ts.filter(t => t.kind === 'dep').length, pax: ts.reduce((n, t) => n + (Number(t.info?.pax) || 0), 0), vehicles: v };
    }).sort((a, b) => b.trips.length - a.trips.length || a.driver.localeCompare(b.driver));
    return { rows, noDriver: live.filter(t => !t.driver_id).length };
}
