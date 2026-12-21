// Transport → Vehicles: the cars, H1s, Hiaces and buses the hotel hires for a group's airport arrival or departure. This replaces the desks' "ARRIVAL
// MAKKAH" sheet and its Apps Script: the groups come from this site's slips (their UMS flights), the desks pick a driver and the status, and the page
// writes the driver's message (with its REF number), the guest's message, the WhatsApp bulk line and, for a bus, the Ministry's bus form.
// Departures work the same way from the hotel to the airport.

type Slip = Record<string, any>;
export type Kind = 'arr' | 'dep';
export const STATUSES = ['Not Confirmed', 'Not Coming', 'Confirmed, TV Pending', 'Confirmed, TV received', 'Driver Message sent'] as const;
export const STATUS_TONE: Record<string, string> = {   // the sheet's colours, kept light
    'Not Confirmed': 'border-l-red-500 bg-red-50', 'Not Coming': 'border-l-orange-400 bg-orange-50', 'Confirmed, TV Pending': 'border-l-yellow-400 bg-yellow-50',
    'Confirmed, TV received': 'border-l-green-600 bg-green-50', 'Driver Message sent': 'border-l-sky-500 bg-sky-50',
};
export const VEHICLES = ['CAR', 'H1', 'HIACE', 'COASTER', 'BUS'] as const;
/** the sheet's rule: 10 pax and more a bus, 7 to 9 a Hiace, 3 to 6 an H1, else a car */
export const vehicleFor = (pax: number) => (pax >= 10 ? 'BUS' : pax >= 7 ? 'HIACE' : pax >= 3 ? 'H1' : 'CAR');

export type Driver = { id: number; name: string; phone: string; active: number };
export type Info = { name: string; contact: string; when: string; flight: string; pax: number; dest: string; vehicle?: string; driver?: string; driver_no?: string; terminal?: string; pickup?: string };
export type Saved = { id: number; site: string; kind: Kind; sh: string; day: string; driver_id: number | null; vehicle: string; terminal: string; status: string; ref: number | null; note: string; info: Info | null; updated_at: string; updated_by: string | null };
export type Trip = {
    key: string; kind: Kind; sh: string; day: string; slip: Slip | null;
    name: string; contact: string; country: string; date: string; time: string; flight: string; port: string; pax: number;
    gents: number; ladies: number; children: number; infants: number; pickup: string; dest: string; saved: Saved | null;
};

const p2 = (n: number) => String(n).padStart(2, '0');
const addDays = (iso: string, n: number) => { const [y, m, d] = iso.split('-').map(Number), t = new Date(y, m - 1, d + n); return `${t.getFullYear()}-${p2(t.getMonth() + 1)}-${p2(t.getDate())}`; };
export const dmy = (iso: string) => (/^\d{4}-\d{2}-\d{2}/.test(iso || '') ? `${iso.slice(8, 10)}-${iso.slice(5, 7)}-${iso.slice(0, 4)}` : iso || '');
const base = (sh: unknown) => String(sh ?? '').trim().replace(/^S(?=\d)/i, '');
export const portName = (p: string) => { const u = String(p || '').trim().toUpperCase(); return /^MAD|^MED/.test(u) ? 'MADINA' : u || 'JEDDAH'; };
export const SITE_CITY: Record<string, string> = { makkah: 'MAKKAH', medina: 'MADINA' };
export const phoneOf = (s: string) => { const d = String(s || '').replace(/[^\d+]/g, ''); return !d ? '' : d.startsWith('+') ? d : `+${d}`; };
const num = (v: unknown) => Number(v) || 0;

/** The groups that land (arr) or fly out (dep) on a day and whose stay at this site begins (ends) with that flight. A group that comes by road, or
 *  whose first (last) city is the other site, is not this site's to collect. Saved trips of the day without a slip (old sheets) are kept as they are. */
export function tripsOf({ kind, day, site, slips, saved, byRoad }: { kind: Kind; day: string; site: string; slips: Slip[]; saved: Saved[]; byRoad: (leg: Slip) => boolean }): Trip[] {
    const city = SITE_CITY[site] || site.toUpperCase();
    const pick = new Map<string, Slip>();
    for (const s of slips) {
        if (s.deleted) continue;
        const leg = kind === 'arr' ? s.ums?.arrival : s.ums?.departure;
        if (!leg?.date || leg.date !== day || byRoad(leg)) continue;
        // this site's stay begins on the landing day (or the day after a night flight); a departure ends it that day or the day before
        const ok = kind === 'arr' ? [day, addDays(day, 1)].includes(s.checkin_date) : [day, addDays(day, -1)].includes(s.checkout_date);
        if (!ok) continue;
        const sh = base(s.sh_no), was = pick.get(sh);
        if (!was || (kind === 'arr' ? s.checkin_date < was.checkin_date : s.checkout_date > was.checkout_date)) pick.set(sh, s);
    }
    const out: Trip[] = [];
    for (const [sh, s] of pick) {
        const leg = kind === 'arr' ? s.ums.arrival : s.ums.departure, port = portName(leg.port), u = s.ums || {};
        const pax = num(s.total) || num(s.gents) + num(s.ladies) + num(s.children) + num(s.infants);
        out.push({
            key: `${kind}|${sh}`, kind, sh, day, slip: s, name: String(u.operator || s.tour_name || '').trim(), contact: phoneOf(u.phone || u.glPhone || ''), country: String(u.country || ''),
            date: leg.date, time: leg.time || '', flight: String(leg.flight || '').trim(), port, pax, gents: num(s.gents), ladies: num(s.ladies), children: num(s.children), infants: num(s.infants),
            pickup: kind === 'dep' && s.checkout_time ? `${dmy(s.checkout_date)} ${s.checkout_time}` : '',
            dest: kind === 'arr' ? `${port} AIRPORT TO ${city}` : `${city} TO ${port} AIRPORT`, saved: saved.find(x => x.kind === kind && x.sh === sh) ?? null,
        });
    }
    // trips kept from before (the old sheet, or a group no longer on this day in the PMS)
    for (const x of saved) {
        if (x.kind !== kind || x.day !== day || pick.has(x.sh) || !x.info) continue;
        const i = x.info;
        out.push({ key: `${kind}|${x.sh}`, kind, sh: x.sh, day, slip: null, name: i.name, contact: i.contact, country: '', date: day, time: (/\d{1,2}:\d{2}/.exec(i.when || i.flight || '') || [''])[0],
            flight: i.flight, port: '', pax: num(i.pax), gents: 0, ladies: 0, children: 0, infants: 0, pickup: i.pickup || '', dest: i.dest, saved: x });
    }
    return out.sort((a, b) => a.time.localeCompare(b.time) || a.sh.localeCompare(b.sh, undefined, { numeric: true }));
}

/** what a trip is set to: the saved choices, else the defaults */
export const choiceOf = (t: Trip) => ({ vehicle: t.saved?.vehicle || vehicleFor(t.pax), terminal: t.saved?.terminal || '1', status: t.saved?.status || 'Not Confirmed', driver_id: t.saved?.driver_id ?? null, note: t.saved?.note || '' });
export const infoOf = (t: Trip, driver: Driver | undefined): Info => {
    const c = choiceOf(t);
    return { name: t.name, contact: t.contact, when: whenOf(t), flight: flightOf(t), pax: t.pax, dest: t.dest, vehicle: c.vehicle, driver: driver?.name, driver_no: driver ? phoneOf(driver.phone) : '', terminal: c.terminal, pickup: t.pickup };
};
const whenOf = (t: Trip) => `${dmy(t.date)}${t.time ? ` ${t.time}` : ''}`;
const flightOf = (t: Trip) => (t.slip ? `${t.flight}${t.port ? ` @ ${t.port}` : ''}` : t.flight);

/** The four messages of the sheet's "Generate Templates", for an arrival or a departure */
export function messagesOf(t: Trip, driver: Driver | undefined, ref: number | null, hotel: { makkah: string; madina: string; company: string; signoff: string }) {
    const c = choiceOf(t), dno = driver ? phoneOf(driver.phone) : 'N/A', arr = t.kind === 'arr', line = '-'.repeat(60);
    const refLine = ref ? `_#REF${ref}_\n` : '';
    const driverMsg = `${refLine}Name: *${t.name}*
SH No.: *${t.sh}*
Contact: *${t.contact || 'N/A'}*
${line}
${arr ? 'Arrival' : 'Departure'} date & time: *${whenOf(t)}*
Flight details: *${flightOf(t) || 'N/A'}*
Terminal: *${c.terminal}*
Pax: *${t.pax}*${arr ? '' : `\nPick-up from the hotel: *${t.pickup || 'N/A'}*`}
${line}
Driver name: *${driver?.name || 'N/A'}*
Driver no.: *${dno}*
Vehicle type: *${c.vehicle}*
Destination: *${t.dest}*
${line}
${arr ? 'Please contact your driver on WhatsApp on arrival at the airport.' : 'Please be ready in the hotel lobby at the pick-up time.'}`;
    const guestMsg = `Afzal Us Salam,
Kem Cho?

Below are the details we have received regarding your ${arr ? 'arrival' : 'departure'}:

Name: ${t.name}
SH No.: ${t.sh}
${arr ? 'Arrival' : 'Departure'} date & time: ${whenOf(t)}
Flight details: ${flightOf(t) || 'N/A'}
Terminal: ${c.terminal}
Pax: ${t.pax}${arr ? '' : `\nPick-up from the hotel: ${t.pickup || 'N/A'}`}

${arr ? 'Your transportation arrangements have been made. The driver’s details will be shared with you soon. Kindly share your all visa and ticket details for further coordination.'
        : 'Your transportation to the airport has been arranged. The driver’s details will be shared with you soon. Kindly confirm your flight details for further coordination.'}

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
