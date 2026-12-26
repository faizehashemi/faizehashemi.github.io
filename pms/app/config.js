// Single source of truth for everything that differs between sites.
// Views never hardcode a building list or endpoint — they read it from here.

// The PMS cloud API (worker/worker.js). Set this to your Worker's address after deploying it
// (see worker/README.md). Tests can point one browser elsewhere with localStorage "pms_api_url" (no login field).
export const API_URL = 'https://pms-api.tkamlapur.workers.dev';

export const SITES = {
    makkah: {
        id: 'makkah',
        label: 'Makkah',
        brand: 'PMS',
        buildings: ['MOHAMMEDI', 'MUFADDAL', 'SNOOD', 'BAHA', 'HUSN'],
        umsCity: 'MAKKAH', // how UMS names this city
    },
    medina: {
        id: 'medina',
        label: 'Medina',
        brand: 'Medina',
        buildings: ['RUBAT', 'ONARA', 'ARTAL'],
        umsCity: 'MADINA',
    },
};

export const DEFAULT_SITE = 'makkah';

// Pages that run as React (react/ → pms/react/) for every login, approved 2026-10-27 (the laundry POS too, 2026-10-27). Back to the standard page: add ?legacy=1 to the address (e.g. …/#/makkah/slip?legacy=1), set localStorage pms_react_off=1 in one browser, or remove the page here.
// One login can be given a page early with prefs.reactPages (canary), this browser with localStorage pms_react_pages (see react-bridge.js).
// The menu bar, router and page frame as React (react/src/shell) instead of core/nav.js + legacy-shell.js. On for everybody since 2026-11-02 (approved after staging);
// one browser: localStorage pms_react_shell = 1 (on) / 0 (off); one visit: ?shell=react / ?shell=legacy in the address (see main.js).
export const REACT_SHELL = true;
export const REACT_PAGES = (localStorage.getItem('pms_react_off') ? [] : ['paxchart','blank','slip-search','backups','changelog','key-cards','pending-checkouts','building-hisaab','slip-builder','reports','mr-summary','mr-namaz','mr-arkaan','mr-madino','mr-istiqbaal','mr-wada','mr-thaal','mr-menu','mr-majlis','mr-miqaat','mr-elaqaat','mr-nonregular','mr-challenges','mr-taabbudaat','hr','services','lost-found','menu-card','performance','occupancy','housekeeping','departures','tosha','roza','card-config','menu-planner','grouping','kg','mawaid','timeline','grid','checkins','transport','vehicles','store-requisition','transport-print','arrival','passport','transport-import','laundry-admin','signage-builder','notice-screens','laundry','admin','ums','login','settings','builder','setup','home','forecast','slip']);

// Every page. `key` is its default Alt+<key> shortcut (each browser can change them in Settings);
// `hint` shows in the menus.
export const VIEWS = [
    { id: 'slip',         label: 'Slip',               title: 'Slip',                  key: '1', hint: 'Create and edit accommodation slips' },
    { id: 'forecast',     label: 'Forecast',           title: 'Forecast',              key: '2', hint: 'Free and occupied rooms at a time' },
    { id: 'grid',         label: 'Grid',               title: 'Grid',                  key: '3', hint: 'Floor-by-floor occupancy map' },
    { id: 'timeline',     label: 'Timeline',           title: 'Room Timeline',         key: '4', hint: 'Who stays in a room over time' },
    { id: 'occupancy',    label: 'Occupancy details',  title: 'Occupancy Details',     hint: 'Beds in use per night — totals, buildings, rooms and beds for a period' },
    { id: 'checkins',     label: 'Check-ins',          title: 'Checkins',              key: '5', hint: 'Arrivals and departures for a period' },
    { id: 'paxchart',     label: 'Pax Counts Chart',   title: 'Pax Counts Chart',      hint: 'Guests in house and arrivals per day for a year' },
    { id: 'departures',   label: 'Delayed departures', title: 'Delayed Departures',    hint: 'Groups that could not leave: rooms, dates, clashes with incoming groups' },
    { id: 'grouping',     label: 'Grouping',           title: 'Groups',                key: '6', hint: 'Umrah groups by pax limit; sheets to print, PDF and Word' },
    { id: 'kg',           label: 'KG',                 title: 'FEA',                   key: '7', hint: 'Duty roster. Makkah: Fakkul Ehraam & Atraaf. Madina: Istiqbaal, Balagh, Ziyarat & Wada' },
    { id: 'print',        label: 'Print slips',        title: 'Print — GL Copy',       key: '8', hint: 'A5 slips and group-leader copies' },
    { id: 'slip-builder',  label: 'Slip builder',       title: 'Slip Builder',          hint: 'Madina: arrange the accommodation slip (rows, labels, colours, sizes)', sites: ['medina'] },
    { id: 'admin',        label: 'Slip admin',         title: 'Admin',                 key: '9', hint: 'Search, delete, back up slips' },
    { id: 'mawaid',       label: 'Mawaid',             title: 'Mawaid Stats',          key: '0', hint: 'Meal counts and thals per building' },
    { id: 'tosha',        label: 'Tosha summary',      title: 'Tosha Summary',         hint: 'Travel refreshments for tomorrow’s and today’s buses' },
    { id: 'menu-planner', label: 'Menu planner',       title: 'Menu planner',          hint: 'Plan the menus by week with the Misri calendar; past menus, Excel and PDF' },
    { id: 'store-requisition', label: 'Store requisition', title: 'Store requisition', hint: 'The items each meal needs from the store, from the planned menu, the recipes and the thaal counts' },
    { id: 'roza',         label: 'Roza',               title: 'Roza',                  hint: 'Guests who are fasting, the dates it is open, and what is taken off Mawaid' },
    { id: 'menu-card',    label: 'Menu Card',          title: 'Menu Card',             hint: 'Breakfast, lunch & dinner menu image to download or copy' },
    { id: 'housekeeping', label: 'Room cleaning',      title: 'Room Cleaning',         hint: 'Which rooms housekeeping does first today, from check-ins and check-outs' },
    { id: 'key-cards',    label: 'Room Key Cards',     title: 'Room Key Cards',        hint: 'Key cards given to the rooms of each group and how many came back' },
    { id: 'card-config',  label: 'Card configuration', title: 'Room Card Configuration', hint: 'Issue the hotel\'s own door cards on the existing locks; the desk-PC bridge download and setup' },
    { id: 'services',     label: 'Maintenance & services', title: 'Maintenance & Services', hint: 'Guest helpline and staff bot requests, live — waiting, being handled, done' },
    { id: 'lost-found',   label: 'Lost & Found',       title: 'Lost & Found',          hint: 'Items left in rooms: photo, custodian, hand-overs, returned to the guest' },
    { id: 'builder',      label: 'Rooms & Buildings',  title: 'Rooms & Buildings',     hint: 'Buildings, rooms and bed counts' },
    { id: 'ums',          label: 'UMS import',         title: 'UMS Import',            hint: 'Bring in the UMS group list' },
    { id: 'slip-search',  label: 'Search slips',       title: 'Search Slips',          hint: 'Find a slip and see its details — view only' },
    { id: 'performance',  label: 'Performance',        title: 'Performance',           hint: 'Page speed on the desks and their feedback (admins)' },
    { id: 'backups',      label: 'Backups',            title: 'Backups',               hint: 'Hourly database backups: health, download, and restore a slip as it was (admins)' },
    { id: 'hr',           label: 'HRM',                title: 'HRM',                   hint: 'Staff by department, face check-in, attendance, roster, leave and tasks' },
    { id: 'reports',      label: 'Reports',            title: 'Reports',               hint: 'Mawaid, occupancy, transport, website, development, KG and laundry reports as PDF' },
    // Monthly report forms (Reports menu) — one page per form of the monthly report workbook, per Misri Hijri month; open to every login that may open Reports
    { id: 'mr-summary', label: 'Monthly summary', title: 'Monthly Summary', hint: 'All the monthly report forms — each site and both together' },
    { id: 'mr-namaz', label: 'Namaz (Tawalli)', title: 'Namaz', hint: 'تولي الصلوة في الحرم — who led each namaz, day by day' },
    { id: 'mr-arkaan', label: 'Arkaan', title: 'Arkaan', hint: 'Makkah: Fakkul Ehraam khidmat (from KG) · Madina: Balagh (from KG)' },
    { id: 'mr-madino', label: 'Arkaan — Madino', title: 'Arkaan Madino', hint: 'مدينو: Ziyarat (from KG), names and group counts', sites: ['medina'] },
    { id: 'mr-istiqbaal', label: 'Arkaan — Istiqbaal', title: 'Arkaan Istiqbaal', hint: 'استقبال: Istiqbaal (from KG), names and group counts', sites: ['medina'] },
    { id: 'mr-wada', label: 'Arkaan — Wada', title: 'Arkaan Wada', hint: 'وداع: Wada and Wada Masjidul Shajara (from KG), names and group counts', sites: ['medina'] },
    { id: 'mr-thaal', label: 'Thaal count', title: 'Thaal Count', hint: 'Breakfast, lunch and dinner thaals per day — from Mawaid, editable' },
    { id: 'mr-menu', label: 'Daily menu', title: 'Daily Menu', hint: 'Breakfast, lunch and dinner menu per day — from the Menu Card, editable' },
    { id: 'mr-majlis', label: 'Majlis / Darees / Shitabi', title: 'Majlis Darees', hint: 'Majlis, darees and shitabi counts per day' },
    { id: 'mr-miqaat', label: 'Deeni Miqaat', title: 'Deeni Miqaat', hint: 'ديني ميقات — the miqaat and its amal per day' },
    { id: 'mr-elaqaat', label: 'Elaqaat Amma', title: 'Elaqaat Amma', hint: 'علاقات عامة — agenda, people met and the result' },
    { id: 'mr-nonregular', label: 'Non-regular work', title: 'Non-regular Work', hint: 'غير دائمي كامو — department, start, expected end, work this month' },
    { id: 'mr-challenges', label: 'Challenges', title: 'Challenges', hint: 'تحديات — department, challenge and resolution' },
    { id: 'mr-taabbudaat', label: 'Taabbudaat', title: 'Taabbudaat', hint: 'Guests’ tawaf, balagh, umra mufradah, khatmul Quran and roza for araz in Huzurala TUS — from the QR on the Makkah itinerary letter' },
    { id: 'changelog',    label: 'Change log',         title: 'Change Log',            hint: 'Every deployed change, by feature or day by day' },
    { id: 'setup',        label: 'Setup',              title: 'Setup',                 hint: 'This desk, old data upload, desk logins' },
    { id: 'laundry',      label: 'Laundry POS',        title: 'Laundry POS',           hint: 'New bill, staff only, building linen, logs, pending cash' },
    { id: 'laundry-admin', label: 'Laundry admin',     title: 'Laundry admin',         hint: 'Sales, reports, bills, prices, staff' },
    { id: 'passport', label: 'Passport slip', title: 'Passport Slip', hint: 'Print the note asking reception to release a group\'s passports' },
    { id: 'pending-checkouts', label: 'Pending checkouts', title: 'Pending Checkouts',    hint: 'UMS checkout list: zero-advance groups and their rooms' },
    { id: 'building-hisaab',  label: 'Building Hisaab',    title: 'Building Hisaab',       hint: 'Charge per room per night; occupied / vacant chart and payable for a period' },
    { id: 'transport',    label: 'Transport day',      title: 'Transport',             hint: 'The day\'s trips, bus numbers, signage link' },
    { id: 'vehicles',     label: 'Vehicles',           title: 'Vehicles',              hint: 'Drivers for airport arrivals and departures; their messages and trips' },
    { id: 'transport-import', label: 'Transport import', title: 'Transport Import',    hint: 'Paste the transport list; review changes before saving' },
    { id: 'arrival', label: 'Arrival sheet', title: 'Arrival Sheet', hint: 'Buses and flights arriving on a day, with time and floor' },
    { id: 'transport-print', label: 'Bus sheets',      title: 'Bus Sheets',            hint: 'One printout per bus to stick on it' },
    { id: 'notice-screens', label: 'Notice screens',   title: 'Notice Screens',        hint: 'The portrait notice TVs: posters, pictures, videos, PDF and PowerPoint' },
    { id: 'signage-builder', label: 'Signage Builder', title: 'Signage Builder',       hint: 'Design the transport board; template per trip type' },
    { id: 'blank',       label: 'No pages',           title: 'PMS', hidden: true },
    { id: 'settings',     label: 'Settings',           title: 'Settings',              hint: 'Your look, quick links, shortcuts — follow your login' },
    { id: 'home',         label: 'Home',               title: 'PMS', hidden: true },
    { id: 'login',        label: 'Log in',             title: 'Log in', hidden: true },
];

// Menu categories (top bar on laptops, drawer sections on phones)
export const NAV = [
    { id: 'desk',   label: 'Front desk',     views: ['slip', 'checkins', 'departures', 'paxchart', 'print', 'slip-builder'] },
    { id: 'rooms',  label: 'Rooms',          views: ['forecast', 'grid', 'timeline', 'occupancy', 'housekeeping', 'services', 'key-cards', 'card-config', 'lost-found', 'builder'] },
    { id: 'groups', label: 'Groups & meals', views: ['grouping', 'kg', 'mawaid', 'roza', 'tosha', 'menu-planner', 'store-requisition', 'menu-card'] },
    { id: 'transport', label: 'Transport',   views: ['transport', 'vehicles', 'transport-import', 'transport-print', 'arrival', 'notice-screens', 'signage-builder'] },
    { id: 'laundry', label: 'Laundry',       views: ['laundry', 'laundry-admin'] },
    { id: 'accounts', label: 'Accounts',     views: ['pending-checkouts', 'building-hisaab', 'passport'] },
    { id: 'hr',      label: 'HRM',           views: ['hr'] },
    { id: 'reports', label: 'Reports',       views: ['reports', 'mr-summary', 'mr-namaz', 'mr-arkaan', 'mr-madino', 'mr-istiqbaal', 'mr-wada', 'mr-thaal', 'mr-menu', 'mr-majlis', 'mr-miqaat', 'mr-elaqaat', 'mr-nonregular', 'mr-challenges', 'mr-taabbudaat'] },
    { id: 'data',   label: 'Data',           views: ['slip-search', 'ums', 'admin', 'setup', 'performance', 'backups', 'changelog'] },
];

// Product analytics (PostHog). Empty key = analytics off. The project API key (phc_…) is meant
// to be public. Host: https://us.i.posthog.com or https://eu.i.posthog.com, matching your project.
// PostHog disconnected 2026-10-03: no key = analytics never loads or sends anything.
export const POSTHOG = { key: '', host: 'https://us.i.posthog.com' };

// Old standalone pages → view ids (used for redirects and for links inside view markup)
export const LEGACY_PAGES = {
    'index.html': 'home',
    'accommodation_slip.html': 'slip',
    'vacancy_forecast.html': 'forecast',
    'building_legend_grid.html': 'grid',
    'timeline_db.html': 'timeline',
    'checkins_checkouts.html': 'checkins',
    'fega.html': 'grouping',
    'fea.html': 'kg',
    'print_slip_a5.html': 'print',
    'slip_admin.html': 'admin',
    'mawaid.html': 'mawaid',
    'pms_instructions.html': 'home', // the Help page was removed
    'movement.html': 'checkins',   // the Movement page was folded into Check-ins
    'only-pdf.html': 'grouping',
    'only-docx.html': 'grouping',
};

// UMS Group List import (app/core/ums.js)
export const UMS = {
    // Travel times. These are only the defaults: an admin sets the live values on the Setup page
    // (stored on the server, the same for every desk — see core/settings.js).
    arrivalCommuteHours: 3,          // hotel check-in  = flight landing + this (airport → hotel)
    departureLeadHours: 6,           // hotel check-out = flight departure − this (hotel → airport)
    makkahMedinaDepHours: 8,         // Makkah only: last stay in Makkah, flight from Madina airport → check-out = flight − this (Makkah → Madina airport by road)
    // UMS gives only a date when a group moves between cities; these are the hotel times used then.
    transferCheckinTime: '14:00',
    transferCheckoutTime: '07:00',
    // An existing slip with the same SH but no UMS link yet (typed in by hand, or an older list)
    // is adopted if its check-in is within this many days of the UMS stay.
    matchWindowDays: 7,
    // Automatic imports are held for review if the file has fewer rows than this share of the
    // previous import (protects against a half-loaded or filtered export).
    minRowShare: 0.5,
};

// Which site a building belongs to (null when unknown)
export function siteOfBuilding(building) {
    const b = String(building || '').trim().toUpperCase();
    if (!b) return null;
    for (const s of Object.values(SITES)) if (s.buildings.includes(b)) return s.id;
    return null;
}
