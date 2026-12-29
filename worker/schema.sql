-- PMS cloud database (Cloudflare D1 / SQLite). Safe to run more than once.

-- One login per desk. site = the desk's own site (the only one it may change).
-- role: desk (read all, write own site) · viewer (read only) · admin (everything + manage desks)
CREATE TABLE IF NOT EXISTS desks (
    id          INTEGER PRIMARY KEY,
    name        TEXT NOT NULL UNIQUE COLLATE NOCASE,
    site        TEXT NOT NULL CHECK (site IN ('makkah', 'medina')),
    role        TEXT NOT NULL DEFAULT 'desk' CHECK (role IN ('desk', 'viewer', 'admin')),
    pw_hash     TEXT NOT NULL,              -- PBKDF2-SHA256, hex
    pw_salt     TEXT NOT NULL,              -- hex
    pw_iter     INTEGER NOT NULL,
    site_only   INTEGER NOT NULL DEFAULT 0,   -- 1 with role 'admin' = site admin: manages the logins of its own site only
    disabled    INTEGER NOT NULL DEFAULT 0,
    created_at  TEXT NOT NULL,
    seen_activity INTEGER                    -- live changes: the last activity row this login has seen (null = never looked)
);

-- Login sessions. Only a SHA-256 of the token is stored.
CREATE TABLE IF NOT EXISTS sessions (
    token_hash  TEXT PRIMARY KEY,
    desk_id     INTEGER NOT NULL REFERENCES desks(id),
    created_at  TEXT NOT NULL,
    expires_at  TEXT NOT NULL,
    user_agent  TEXT
);
CREATE INDEX IF NOT EXISTS sessions_desk ON sessions(desk_id);

CREATE TABLE IF NOT EXISTS login_failures (
    name  TEXT NOT NULL COLLATE NOCASE,
    at    TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS login_failures_name ON login_failures(name, at);

-- Slips. `data` is the whole slip as JSON (same shape the pages always used); the other columns
-- are copies for querying. `seq` increases on every change and drives incremental sync.
-- Deletes are soft (deleted = 1) so other desks learn about them.
CREATE TABLE IF NOT EXISTS slips (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    site          TEXT NOT NULL CHECK (site IN ('makkah', 'medina')),
    sh_no         TEXT,
    building      TEXT,
    checkin_date  TEXT,
    checkout_date TEXT,
    ums_key       TEXT,                     -- "SH|site|n" for slips created by the UMS import
    origin        TEXT UNIQUE,              -- "<device>:<local id>" for slips uploaded from a browser's old database
    data          TEXT NOT NULL,
    version       INTEGER NOT NULL DEFAULT 1,
    seq           INTEGER NOT NULL,
    updated_at    TEXT NOT NULL,
    updated_by    INTEGER,
    deleted       INTEGER NOT NULL DEFAULT 0,
    active_version INTEGER                  -- slip_versions.id whose content is slips.data (the version in use)
);
CREATE INDEX IF NOT EXISTS slips_seq ON slips(seq, id);
CREATE INDEX IF NOT EXISTS slips_site_sh ON slips(site, sh_no);
CREATE INDEX IF NOT EXISTS slips_ums ON slips(ums_key);

-- Full version history for every slip (Slip page → History): one append-only snapshot per real change (create / UMS
-- import / hand edit / delete), never removed. slips.data is always the ACTIVE snapshot (slips.active_version), so every
-- page and calculation reads the active version with no extra wiring. Marking an older snapshot active moves the
-- pointer and writes its content live; the next edit then branches from it (parent = the snapshot it was based on).
CREATE TABLE IF NOT EXISTS slip_versions (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    slip_id       INTEGER NOT NULL,
    site          TEXT NOT NULL,
    n             INTEGER NOT NULL,         -- v1, v2 … per slip
    parent        INTEGER,                  -- slip_versions.id this one was based on (NULL for the first)
    action        TEXT NOT NULL,            -- create | import | edit | delete | snapshot
    data          TEXT NOT NULL,            -- the full cleaned slip JSON at this point
    sh_no         TEXT,
    note          TEXT,
    at            TEXT NOT NULL,
    by            INTEGER                   -- desk id (joined to desks / deleted_desks for the name)
);
CREATE INDEX IF NOT EXISTS slip_versions_slip ON slip_versions(slip_id, id);
-- every new snapshot becomes the active one (activating an OLDER snapshot only moves the pointer, see activateSlipVersion)
CREATE TRIGGER IF NOT EXISTS slip_versions_active AFTER INSERT ON slip_versions
BEGIN
    UPDATE slips SET active_version = NEW.id WHERE id = NEW.slip_id;
END;

-- Buildings and their rooms (the Rooms & Buildings builder). One row per building; `data` holds
-- {"rooms":[{"room_no","floor","capacity","type","notes","active"}], "notes": ""}.
CREATE TABLE IF NOT EXISTS buildings (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    site        TEXT NOT NULL CHECK (site IN ('makkah', 'medina')),
    name        TEXT NOT NULL COLLATE NOCASE,
    sort        INTEGER NOT NULL DEFAULT 0,
    data        TEXT NOT NULL,
    version     INTEGER NOT NULL DEFAULT 1,
    updated_at  TEXT NOT NULL,
    updated_by  INTEGER,
    deleted     INTEGER NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX IF NOT EXISTS buildings_site_name ON buildings(site, name) WHERE deleted = 0;

-- Which pages a login may open (the admin ticks them on Setup). No row = every page.
-- Admin logins always see every page.
CREATE TABLE IF NOT EXISTS desk_pages (
    desk_id     INTEGER PRIMARY KEY REFERENCES desks(id),
    pages       TEXT NOT NULL,              -- JSON list of page ids, e.g. ["slip","checkins"]
    updated_at  TEXT NOT NULL
);

-- Each login's own Settings (look, quick links, shortcuts, Slip defaults…) so they follow it to any device.
-- Only what differs from the defaults is stored.
CREATE TABLE IF NOT EXISTS desk_prefs (
    desk_id     INTEGER PRIMARY KEY REFERENCES desks(id),
    prefs       TEXT NOT NULL,              -- JSON object
    updated_at  TEXT NOT NULL
);

-- KG page (Fakkul Ehraam & Atraaf duty roster), one per site: the name list + FE1 bookmark,
-- and one row per saved assignment.
CREATE TABLE IF NOT EXISTS kg_meta (
    site        TEXT PRIMARY KEY CHECK (site IN ('makkah', 'medina')),
    people      TEXT NOT NULL DEFAULT '[]', -- JSON list of active names, in list order
    archived    TEXT NOT NULL DEFAULT '[]', -- JSON list of archived names: kept with their history, hidden from assignment
    bookmark    TEXT NOT NULL DEFAULT '',
    version     INTEGER NOT NULL DEFAULT 1,
    updated_at  TEXT NOT NULL,
    updated_by  INTEGER
);
CREATE TABLE IF NOT EXISTS kg_log (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    site        TEXT NOT NULL CHECK (site IN ('makkah', 'medina')),
    ts          TEXT NOT NULL,              -- when the duty is (ISO)
    person      TEXT NOT NULL,
    type        TEXT NOT NULL,              -- Makkah: FE1 | FE2 | Atraaf; Madina: Istiqbaal | Balagh | Ziyarat | Wada | Wada Masjidul Shajara
    location    TEXT NOT NULL DEFAULT '',
    created_at  TEXT NOT NULL,
    created_by  INTEGER
);
CREATE UNIQUE INDEX IF NOT EXISTS kg_log_entry ON kg_log(site, ts, person, type, location);

-- Logins deleted on the Setup page: the name stays so the change log can still show who did what
CREATE TABLE IF NOT EXISTS deleted_desks (
    id          INTEGER PRIMARY KEY,
    name        TEXT NOT NULL,
    site        TEXT,
    role        TEXT,
    deleted_at  TEXT NOT NULL,
    deleted_by  INTEGER
);

-- Jeddah airport flight board — no longer used (Airlabs disconnected 2026-10-03); kept so old data is not lost.
CREATE TABLE IF NOT EXISTS flight_board (
    id             TEXT PRIMARY KEY,           -- 'JED'
    data           TEXT NOT NULL,              -- JSON { arrivals: [...], departures: [...] }
    fetched_at     TEXT,
    next_fetch_at  TEXT,
    calls_month    TEXT,                       -- 'YYYY-MM' the counter belongs to
    calls_used     INTEGER NOT NULL DEFAULT 0, -- Airlabs calls this month
    calls_last     INTEGER NOT NULL DEFAULT 0, -- calls the last refresh took
    last_error     TEXT
);

-- Laundry (Laundry + Laundry admin pages). Money in halalas (SAR × 100).
CREATE TABLE IF NOT EXISTS laundry_items (          -- price master; bills keep the price at billing time
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    site        TEXT NOT NULL,
    name        TEXT NOT NULL,
    name_local  TEXT NOT NULL DEFAULT '',            -- optional second-language name
    price       INTEGER NOT NULL,
    image       TEXT NOT NULL DEFAULT '',            -- small data: URL picture, or one emoji
    sort        INTEGER NOT NULL DEFAULT 0,
    active      INTEGER NOT NULL DEFAULT 1,
    category    TEXT NOT NULL DEFAULT 'guest',       -- guest (clothes) | building (linen: towels, bedsheets…)
    updated_at  TEXT NOT NULL,
    updated_by  INTEGER
);
CREATE TABLE IF NOT EXISTS laundry_staff (          -- free (complimentary) laundry profiles
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    site        TEXT NOT NULL,
    name        TEXT NOT NULL,
    staff_code  TEXT NOT NULL DEFAULT '',
    room        TEXT NOT NULL DEFAULT '',
    department  TEXT NOT NULL DEFAULT '',
    contact     TEXT NOT NULL DEFAULT '',
    category    TEXT NOT NULL DEFAULT '',            -- staff category (settings laundry_staff_categories); '' = none
    photo       TEXT NOT NULL DEFAULT '',            -- data: URL
    free        INTEGER NOT NULL DEFAULT 1,
    active      INTEGER NOT NULL DEFAULT 1,
    started_on  TEXT,
    remarks     TEXT NOT NULL DEFAULT '',
    limits      TEXT NOT NULL DEFAULT '{}',          -- JSON: per_bill_items, per_day_items, per_week_items, per_month_value, per_month_bills, enforce
    deleted     INTEGER NOT NULL DEFAULT 0,          -- 1 = deleted by the admin: hidden, but kept with its history
    charged     INTEGER NOT NULL DEFAULT 0,          -- 1 = paid mode: 1 SAR a piece, own receipt series NAME-ROOM-01, shows in unpaid / paid
    archived    INTEGER NOT NULL DEFAULT 0,          -- 1 = archived: off the laundry screen, kept (restore any time)
    created_at  TEXT NOT NULL,
    updated_at  TEXT NOT NULL,
    updated_by  INTEGER
);
-- added 2026-11-17: ALTER TABLE laundry_staff ADD COLUMN charged INTEGER NOT NULL DEFAULT 0; ALTER TABLE laundry_staff ADD COLUMN archived INTEGER NOT NULL DEFAULT 0;
CREATE TABLE IF NOT EXISTS laundry_bills (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    site        TEXT NOT NULL,
    receipt_no  TEXT NOT NULL UNIQUE,                -- MM-LD-20260929-001
    client_uid  TEXT NOT NULL UNIQUE,                -- made on the device: an offline bill sent twice is stored once
    kind        TEXT NOT NULL,                       -- paid (cash) | free (staff only) | building (linen)
    customer    TEXT NOT NULL,                       -- JSON { name, room, building, contact, group }
    staff_id    INTEGER,
    staff_name  TEXT,
    lines       TEXT NOT NULL,                       -- JSON [{ item_id, name, price, qty, amount }]
    items       INTEGER NOT NULL,
    value       INTEGER NOT NULL,                    -- laundry value (price list)
    paid        INTEGER NOT NULL,                    -- collected (0 for free laundry)
    method      TEXT NOT NULL DEFAULT '',            -- cash | card | other
    received    INTEGER NOT NULL DEFAULT 0,          -- cash handed over (change = received − paid)
    status      TEXT NOT NULL,                       -- received | ready | collected
    voided      INTEGER NOT NULL DEFAULT 0,
    void_reason TEXT,
    given_at    TEXT NOT NULL,
    ready_at    TEXT,
    collected_at TEXT,
    collected_by INTEGER,
    worker_id   INTEGER NOT NULL,
    worker_name TEXT NOT NULL,
    day         TEXT NOT NULL,                       -- Jeddah date of the bill
    approval_by TEXT,
    warnings    TEXT NOT NULL DEFAULT '[]',
    version     INTEGER NOT NULL DEFAULT 1,
    created_at  TEXT NOT NULL,
    updated_at  TEXT NOT NULL,
    updated_by  INTEGER,
    settled_at  TEXT,                                -- cash bill marked paid by the admin (worker handed the cash over)
    settled_by  INTEGER,
    settlement_id INTEGER,                           -- the laundry_settlements row that marked it paid
    old_receipt_no TEXT                              -- its number before the 2026-10-04 renumbering (separate series per kind)
);
CREATE TABLE IF NOT EXISTS laundry_settlements (     -- payment log: each "mark paid" / "mark unpaid" with the bills it covered
    id        INTEGER PRIMARY KEY AUTOINCREMENT,
    site      TEXT NOT NULL,
    day       TEXT NOT NULL,                         -- Jeddah date of the action
    at        TEXT NOT NULL,
    by_id     INTEGER,
    by_name   TEXT NOT NULL,
    action    TEXT NOT NULL,                         -- paid | unpaid
    bills     TEXT NOT NULL,                         -- JSON [{ id, receipt_no, amount, day, worker, room }]
    count     INTEGER NOT NULL,
    total     INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS laundry_settlements_day ON laundry_settlements(site, day);
-- added 2026-10-02 on existing databases with: ALTER TABLE laundry_items ADD COLUMN category TEXT NOT NULL DEFAULT 'guest';
--   ALTER TABLE laundry_bills ADD COLUMN settled_at TEXT; ALTER TABLE laundry_bills ADD COLUMN settled_by INTEGER;
-- added 2026-10-03: ALTER TABLE laundry_staff ADD COLUMN category TEXT NOT NULL DEFAULT '';
-- added 2026-10-04: ALTER TABLE laundry_bills ADD COLUMN settlement_id INTEGER; ALTER TABLE laundry_bills ADD COLUMN old_receipt_no TEXT;
--   receipt counters are now keyed site|kind|day (worker/migrations/2026-10-04-receipt-series.sql renumbered the old bills)
-- 2026-10-05: counters keyed site|kind (a running serial; worker/migrations/2026-10-05-receipt-continuous.sql)
CREATE INDEX IF NOT EXISTS laundry_bills_day ON laundry_bills(site, day);
CREATE INDEX IF NOT EXISTS laundry_bills_staff ON laundry_bills(staff_id, day);
CREATE TABLE IF NOT EXISTS laundry_counters (key TEXT PRIMARY KEY, n INTEGER NOT NULL);   -- receipt serials, key site|kind
CREATE TABLE IF NOT EXISTS laundry_closings (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    site          TEXT NOT NULL,
    day           TEXT NOT NULL,
    worker_id     INTEGER NOT NULL,
    worker_name   TEXT NOT NULL,
    bills         INTEGER NOT NULL,
    sales         INTEGER NOT NULL,
    cash_expected INTEGER NOT NULL,
    cash_actual   INTEGER NOT NULL,
    diff          INTEGER NOT NULL,
    note          TEXT NOT NULL DEFAULT '',
    created_at    TEXT NOT NULL,
    UNIQUE (site, day, worker_id)
);

-- System-wide settings an admin changes on the Setup page (e.g. travel buffers)
CREATE TABLE IF NOT EXISTS settings (
    key         TEXT PRIMARY KEY,
    value       TEXT NOT NULL,              -- JSON
    updated_at  TEXT NOT NULL,
    updated_by  INTEGER
);

-- Who changed what
CREATE TABLE IF NOT EXISTS audit (
    id       INTEGER PRIMARY KEY AUTOINCREMENT,
    at       TEXT NOT NULL,
    desk_id  INTEGER,
    action   TEXT NOT NULL,
    slip_id  INTEGER,
    detail   TEXT
);
CREATE INDEX IF NOT EXISTS audit_at ON audit(id);

-- Live changes (toasts on every open PMS, and "since you were last here"): one plain-language line per slip change, or one row per
-- bulk write (UMS import, room allocation …) with its slips in `items`. Kept 30 days. desks.seen_activity = the last row a login has seen.
CREATE TABLE IF NOT EXISTS activity (
    id        INTEGER PRIMARY KEY AUTOINCREMENT,
    at        TEXT NOT NULL,
    site      TEXT NOT NULL,
    desk_id   INTEGER,
    desk_name TEXT NOT NULL DEFAULT '',
    kind      TEXT NOT NULL,                       -- slip-create | slip-update | slip-delete | bulk:<reason>
    slip_id   INTEGER,
    sh        TEXT NOT NULL DEFAULT '',
    grp       TEXT NOT NULL DEFAULT '',            -- the group (tour name)
    text      TEXT NOT NULL DEFAULT '',
    items     TEXT                                 -- bulk: JSON [{ sh, grp, text }]
);
CREATE INDEX IF NOT EXISTS activity_site ON activity(site, id);

-- Lost & Found (Rooms → Lost & Found): an item left in a room, its photo, and every hand-over until it is back with the guest.
-- status: found (registered, awaiting collection) | handed (with an authorised custodian) | returned (back with the guest: completed).
-- history: JSON [{ at, action: found|handed|returned|edit|reopen, from, to, by, remarks, desk }] — never shortened.
CREATE TABLE IF NOT EXISTS lost_items (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    site       TEXT NOT NULL,
    ref        TEXT NOT NULL,                     -- LF-MM-0001 (per site)
    building   TEXT NOT NULL DEFAULT '',
    floor      TEXT NOT NULL DEFAULT '',
    room       TEXT NOT NULL DEFAULT '',
    place      TEXT NOT NULL DEFAULT 'room',      -- where it was found: room | bus | other
    spot       TEXT NOT NULL DEFAULT '',          -- bus: its number / trip; other: the place, as typed
    item       TEXT NOT NULL,
    photo      TEXT NOT NULL DEFAULT '',          -- data: URL (JPEG, ~1000 px)
    thumb      TEXT NOT NULL DEFAULT '',          -- data: URL (small, for lists)
    found_at   TEXT NOT NULL,                     -- YYYY-MM-DDTHH:MM (local)
    found_by   TEXT NOT NULL DEFAULT '',
    custodian  TEXT NOT NULL DEFAULT '',
    remarks    TEXT NOT NULL DEFAULT '',
    status     TEXT NOT NULL DEFAULT 'found',
    history    TEXT NOT NULL DEFAULT '[]',
    deleted    INTEGER NOT NULL DEFAULT 0,
    version    INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    created_by INTEGER,
    updated_at TEXT NOT NULL,
    updated_by INTEGER
);
CREATE INDEX IF NOT EXISTS lost_items_site ON lost_items(site, status);
-- added 2026-11-20: ALTER TABLE lost_items ADD COLUMN place TEXT NOT NULL DEFAULT 'room'; ALTER TABLE lost_items ADD COLUMN spot TEXT NOT NULL DEFAULT '';
-- added 2026-11-19: ALTER TABLE desks ADD COLUMN seen_activity INTEGER;

-- Transport: the day's vehicle list from the transport system, one JSON document per site and day
-- (Transport import page; app/core/transport.js). n / pax only for the list of days.
CREATE TABLE IF NOT EXISTS transport_days (
    site        TEXT NOT NULL,
    day         TEXT NOT NULL,                       -- YYYY-MM-DD (the trips' date)
    rows        TEXT NOT NULL,                       -- JSON [{ key, ref, at, route, operator, leader, pax, bus, … }]
    n           INTEGER NOT NULL DEFAULT 0,
    pax         INTEGER NOT NULL DEFAULT 0,
    version     INTEGER NOT NULL DEFAULT 1,
    updated_at  TEXT NOT NULL,
    updated_by  INTEGER,
    PRIMARY KEY (site, day)
);

-- Signage (Transport → Signage Builder; the public board /<site>/signage)
CREATE TABLE IF NOT EXISTS signage_config (
    site        TEXT PRIMARY KEY,
    data        TEXT NOT NULL,                       -- JSON { window: { from, to_day, to_time }, slides: [{ type, template, seconds }] }
    version     INTEGER NOT NULL DEFAULT 1,
    updated_at  TEXT NOT NULL,
    updated_by  INTEGER
);
CREATE TABLE IF NOT EXISTS signage_templates (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    site        TEXT NOT NULL,
    name        TEXT NOT NULL,
    data        TEXT NOT NULL,                       -- JSON { bg, elements: [text | image | table …] }
    version     INTEGER NOT NULL DEFAULT 1,
    updated_at  TEXT NOT NULL,
    updated_by  INTEGER
);
CREATE INDEX IF NOT EXISTS signage_templates_site ON signage_templates(site);

-- Forecast page: each bulk "Write building" / "Apply allocations", with every slip's building and rooms before and
-- after, so it can be shown and undone (the undo restores the slips that were not changed since).
CREATE TABLE IF NOT EXISTS alloc_log (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    site        TEXT NOT NULL CHECK (site IN ('makkah', 'medina')),
    kind        TEXT NOT NULL,              -- planner | allocate-day
    note        TEXT NOT NULL DEFAULT '',
    count       INTEGER NOT NULL,
    changes     TEXT NOT NULL,              -- JSON [{ id, sh, before: { building, rooms }, after: { building, rooms } }]
    created_at  TEXT NOT NULL,
    created_by  INTEGER,
    undone_at   TEXT,
    undone_by   INTEGER,
    undo_note   TEXT
);
CREATE INDEX IF NOT EXISTS alloc_log_site ON alloc_log(site, id);

-- Tosha (travel refreshments) choices per site and day (Mawaid → Tosha summary)
CREATE TABLE IF NOT EXISTS tosha_days (
    site        TEXT NOT NULL,
    day         TEXT NOT NULL,
    data        TEXT NOT NULL,                       -- JSON { madina: { time, biryani, burger, packet }, buses: { <trip key>: { packet, burger } } }
    updated_at  TEXT NOT NULL,
    updated_by  INTEGER,
    PRIMARY KEY (site, day)
);

-- Live flight status of our guests' flights (Flightradar24 Flight summary). FR24 rules: kept at most 30 days.
CREATE TABLE IF NOT EXISTS flight_status (
    key                 TEXT PRIMARY KEY,            -- 'arr|2026-10-15|SV701' (direction | UMS date | flight number)
    dir                 TEXT NOT NULL,               -- arr | dep
    airport             TEXT NOT NULL,               -- JED | MED
    code                TEXT NOT NULL,
    sched               TEXT NOT NULL,               -- UMS date and time (Riyadh) 'YYYY-MM-DDTHH:MM'
    status              TEXT NOT NULL,               -- scheduled | airborne | landed | diverted | boarding | departed | arrived | elsewhere
    fr24_id             TEXT,
    callsign            TEXT,
    origin              TEXT,
    destination         TEXT,
    destination_actual  TEXT,
    takeoff             TEXT,                        -- UTC ISO
    landed              TEXT,                        -- UTC ISO
    ended               INTEGER NOT NULL DEFAULT 0,
    eta                 TEXT,                        -- UTC ISO, arrivals in the air (Live flight positions)
    eta_checked         TEXT,
    delay_min           INTEGER,                     -- vs the UMS time: + late / − early (worked out, FR24 has no schedules)
    flag                TEXT,                        -- late | no_sign (looked up, never seen long past its time: possibly cancelled) | unchecked
    detail              TEXT,                        -- JSON: type, reg, hex, first/last seen, alt, speed, position …
    vf                  TEXT,                        -- JSON: airline schedule / status from VariFlight (state, sched/est/act times, gate, belt …)
    vf_checked          TEXT,
    checked_at          TEXT,
    updated_at          TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS flight_status_sched ON flight_status(sched);
CREATE TABLE IF NOT EXISTS flight_meta (
    id            TEXT PRIMARY KEY,                 -- 'fr24'
    month         TEXT,                             -- 'YYYY-MM' the credit count belongs to
    credits_used  INTEGER NOT NULL DEFAULT 0,
    last_run      TEXT,
    next_run      TEXT,
    last_credits  INTEGER NOT NULL DEFAULT 0,
    last_error    TEXT,
    bank          REAL NOT NULL DEFAULT 0            -- VariFlight: credits saved up for look-ups (spread over the month)
);

-- The last days of each flight number on Flightradar24 (route, times, registration of each flight; the flight that
-- brings a departure's plane in). Deleted 25 days after its last check (FR24: keep data at most 30 days).
CREATE TABLE IF NOT EXISTS flight_history (
    code     TEXT PRIMARY KEY,                       -- SV701
    checked  TEXT NOT NULL,                          -- last top-up (ISO)
    data     TEXT NOT NULL                           -- JSON: { rows: [{ id, code, orig, dest, dest_actual, off, on, seen, ended, reg }], from, inbound, inbound_checked }
);

-- Performance page (Data): one row per page opened / full load / error in a desk's browser (pms/app/core/telemetry.js).
-- Timings in ms; device, browser and connection as the browser reports them; colo/country from Cloudflare. Kept 90 days.
CREATE TABLE IF NOT EXISTS perf_events (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    at          TEXT NOT NULL,
    desk_id     INTEGER, desk TEXT, site TEXT, role TEXT,
    kind        TEXT NOT NULL,              -- route | load | error
    page        TEXT,
    ms_total    INTEGER, ms_server INTEGER, server_calls INTEGER, long_ms INTEGER,
    lcp INTEGER, inp INTEGER, cls REAL, ttfb INTEGER, dom_ready INTEGER, load_ms INTEGER,
    device TEXT, os TEXT, browser TEXT, browser_ver TEXT, app TEXT, screen TEXT, mem REAL, cores INTEGER,
    net_type TEXT, downlink REAL, rtt INTEGER, save_data INTEGER,
    colo TEXT, country TEXT, build TEXT, err TEXT
);
CREATE INDEX IF NOT EXISTS perf_events_at ON perf_events(at);

-- In-page feedback (pms/app/core/feedback.js): 1–5 stars and what made them say it; read on the Performance page.
CREATE TABLE IF NOT EXISTS feedback (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    at          TEXT NOT NULL,
    desk_id     INTEGER, desk TEXT, site TEXT, role TEXT,
    page        TEXT, trigger TEXT,
    rating      INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
    tags        TEXT, text TEXT,
    page_ms     INTEGER, device TEXT, browser TEXT, net_type TEXT, colo TEXT, country TEXT, build TEXT,
    status      TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'seen', 'handled'))
);
CREATE INDEX IF NOT EXISTS feedback_at ON feedback(at);

-- Slip saves the PMS refused (pms/app/views/slip/view.js → POST /api/slip-denials): every condition that stopped the save
-- (detail = JSON), read on the Performance page. Kept 90 days.
CREATE TABLE IF NOT EXISTS slip_denials (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    at          TEXT NOT NULL,
    desk_id     INTEGER, desk TEXT, site TEXT, role TEXT,
    action      TEXT,                       -- save | update | copy
    sh_no       TEXT, slip_id INTEGER, building TEXT,
    kinds       TEXT,                       -- blocked,nocap,badtime,window,server
    rooms       TEXT,
    detail      TEXT,
    device TEXT, browser TEXT, build TEXT
);
CREATE INDEX IF NOT EXISTS slip_denials_at ON slip_denials(at);

-- Room key cards (Rooms → Room Key Cards): how many of the cards given to a group's rooms came back, per slip, room and
-- departure day. Issued = the room's assigned beds (computed by the page from the slip); only the returned count is kept.
CREATE TABLE IF NOT EXISTS key_cards (
    slip_id     INTEGER NOT NULL,
    room_no     TEXT NOT NULL,
    day         TEXT NOT NULL,              -- the departure day (YYYY-MM-DD)
    site        TEXT NOT NULL,
    returned    INTEGER NOT NULL DEFAULT 0,
    given       INTEGER,                    -- cards really given, when a desk wrote another number than the beds; NULL = one card per bed
    updated_at  TEXT NOT NULL,
    updated_by  INTEGER,
    PRIMARY KEY (slip_id, room_no, day)
);
CREATE INDEX IF NOT EXISTS key_cards_site_day ON key_cards(site, day);

-- "Rooms checked by" for each arrival / departure card (Madina Cards management → Arrivals / Departures). One checker name per
-- site, slip, kind ('arrival' | 'departure') and day; shown on every device, saved for look-back, and fed into a shared name dropdown.
CREATE TABLE IF NOT EXISTS card_checks (
    site        TEXT NOT NULL,
    slip_id     INTEGER NOT NULL,
    kind        TEXT NOT NULL,              -- 'arrival' | 'departure'
    day         TEXT NOT NULL,              -- the arrival day or the departure day (YYYY-MM-DD)
    checked_by  TEXT NOT NULL,              -- the person who checked the rooms
    updated_at  TEXT NOT NULL,
    updated_by  INTEGER,
    PRIMARY KEY (site, slip_id, kind, day)
);
CREATE INDEX IF NOT EXISTS card_checks_site ON card_checks(site);

-- "Facing an issue?" reports (pms/app/core/issue-report.js → POST /api/issues): the desk's words, a JPEG of the screen and a diagnostics record (JSON);
-- read on the Performance page. The Worker also creates this table on first use. Kept 180 days.
CREATE TABLE IF NOT EXISTS issue_reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, desk_id INTEGER, desk TEXT, site TEXT, role TEXT, page TEXT, url TEXT, text TEXT,
    viewport TEXT, device TEXT, browser TEXT, build TEXT, shot TEXT, diag TEXT, colo TEXT, country TEXT,
    status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'seen', 'handled'))
);
CREATE INDEX IF NOT EXISTS issue_reports_at ON issue_reports(at);

-- Passport release slips printed on Accounts → Passport slip (POST/GET /api/passport-log). The Worker also creates this table on first use.
CREATE TABLE IF NOT EXISTS passport_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, site TEXT NOT NULL, sh_no TEXT, tour TEXT, leader TEXT, pax INTEGER, building TEXT, rooms TEXT, desk_id INTEGER, desk TEXT
);
CREATE INDEX IF NOT EXISTS passport_log_site_at ON passport_log(site, at);

-- Arrival sheet edits (Transport → Arrival sheet): the desks' own changes to one site's sheet for one day (cells, added / hidden rows,
-- headings) — JSON in data; never applied to slips or transport. The Worker also creates this table on first use.
CREATE TABLE IF NOT EXISTS arrival_sheets (
    site TEXT NOT NULL, day TEXT NOT NULL, data TEXT NOT NULL, updated_at TEXT NOT NULL, updated_by INTEGER, updated_name TEXT,
    PRIMARY KEY (site, day)
);

-- HR (main menu → HR; worker.js hrRoute / hrPublic). Per site. Faces: 128-number descriptors made in the browser (face-api); pictures as data: URLs.
CREATE TABLE IF NOT EXISTS hr_staff (
    id INTEGER PRIMARY KEY AUTOINCREMENT, site TEXT NOT NULL, name TEXT NOT NULL, name_local TEXT NOT NULL DEFAULT '', phone TEXT NOT NULL DEFAULT '', emp_no TEXT NOT NULL DEFAULT '',
    role_id INTEGER, dept TEXT NOT NULL DEFAULT '', photo TEXT NOT NULL DEFAULT '', face TEXT, pin_hash TEXT, wage REAL NOT NULL DEFAULT 0, shift_id INTEGER,
    active INTEGER NOT NULL DEFAULT 1, deleted INTEGER NOT NULL DEFAULT 0, joined_on TEXT, nationality TEXT NOT NULL DEFAULT '', notes TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL, updated_at TEXT NOT NULL, device_pin TEXT, face_photos TEXT, email TEXT, iqama_no TEXT, iqama_expiry TEXT, iqama_photo TEXT, entry_date TEXT, exit_date TEXT, lang TEXT, bio_at TEXT, work_start TEXT, work_end TEXT, off_days TEXT, sub_dept TEXT, name_ar TEXT, week_hours TEXT, leave_days INTEGER
);
CREATE INDEX IF NOT EXISTS hr_staff_site ON hr_staff(site, pin_hash);
CREATE TABLE IF NOT EXISTS hr_shifts (id INTEGER PRIMARY KEY AUTOINCREMENT, site TEXT NOT NULL, name TEXT NOT NULL, start TEXT NOT NULL, "end" TEXT NOT NULL, break_min INTEGER NOT NULL DEFAULT 0, grace_min INTEGER NOT NULL DEFAULT 10, days TEXT NOT NULL DEFAULT '[]', color TEXT NOT NULL DEFAULT '#2563eb');
CREATE TABLE IF NOT EXISTS hr_roles (id INTEGER PRIMARY KEY AUTOINCREMENT, site TEXT NOT NULL, title TEXT NOT NULL, title_local TEXT NOT NULL DEFAULT '', duties TEXT NOT NULL DEFAULT '[]', skills TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS hr_schedule (site TEXT NOT NULL, day TEXT NOT NULL, staff_id INTEGER NOT NULL, shift_id INTEGER, start TEXT, "end" TEXT, PRIMARY KEY (site, day, staff_id));
CREATE TABLE IF NOT EXISTS hr_attendance (
    id INTEGER PRIMARY KEY AUTOINCREMENT, site TEXT NOT NULL, staff_id INTEGER NOT NULL, kind TEXT NOT NULL,   -- in | out | refused (a check that failed: kept as a record)
    at TEXT NOT NULL, day TEXT NOT NULL, lat REAL, lng REAL, acc INTEGER, dist INTEGER, face_dist REAL, blink INTEGER, selfie TEXT NOT NULL DEFAULT '', device TEXT, ip TEXT,
    source TEXT NOT NULL DEFAULT 'selfie', flags TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '', by_id INTEGER
);
CREATE INDEX IF NOT EXISTS hr_attendance_day ON hr_attendance(site, day);
CREATE INDEX IF NOT EXISTS hr_attendance_staff ON hr_attendance(staff_id, day);
CREATE TABLE IF NOT EXISTS hr_leaves (
    id INTEGER PRIMARY KEY AUTOINCREMENT, site TEXT NOT NULL, staff_id INTEGER NOT NULL, type TEXT NOT NULL, from_day TEXT NOT NULL, to_day TEXT NOT NULL, days INTEGER NOT NULL,
    reason TEXT NOT NULL DEFAULT '', photo TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'pending', via TEXT NOT NULL DEFAULT 'desk', decided_by INTEGER, decided_at TEXT, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS hr_tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT, site TEXT NOT NULL, day TEXT NOT NULL, title TEXT NOT NULL, title_local TEXT NOT NULL DEFAULT '', details TEXT NOT NULL DEFAULT '', place TEXT NOT NULL DEFAULT '',
    staff_ids TEXT NOT NULL DEFAULT '[]', due TEXT NOT NULL DEFAULT '', minutes INTEGER NOT NULL DEFAULT 0, priority TEXT NOT NULL DEFAULT 'normal', need_photo INTEGER NOT NULL DEFAULT 0,
    checklist TEXT NOT NULL DEFAULT '[]', status TEXT NOT NULL DEFAULT 'open', started_at TEXT, done_at TEXT, done_by INTEGER, photo TEXT NOT NULL DEFAULT '', verified_by INTEGER, verified_at TEXT,
    note TEXT NOT NULL DEFAULT '', created_by INTEGER, created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS hr_tasks_day ON hr_tasks(site, day);
CREATE TABLE IF NOT EXISTS hr_tokens (token TEXT PRIMARY KEY, staff_id INTEGER NOT NULL, site TEXT NOT NULL, exp TEXT NOT NULL, scan TEXT);
CREATE TABLE IF NOT EXISTS hr_pin_fails (key TEXT PRIMARY KEY, n INTEGER NOT NULL DEFAULT 0, until TEXT);

-- HR punching machines (ZKTeco ADMS push: worker.js iclock / hrDevRoute). hr_staff.device_pin = the person's user number on the machine.
-- added 2026-11-25: ALTER TABLE hr_staff ADD COLUMN device_pin TEXT;
CREATE TABLE IF NOT EXISTS hr_devices (sn TEXT PRIMARY KEY, site TEXT, name TEXT NOT NULL DEFAULT '', last_seen TEXT, ip TEXT, info TEXT NOT NULL DEFAULT '', from_day TEXT,
    att_stamp TEXT NOT NULL DEFAULT '0', op_stamp TEXT NOT NULL DEFAULT '0', created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS hr_device_users (sn TEXT NOT NULL, pin TEXT NOT NULL, name TEXT NOT NULL DEFAULT '', updated_at TEXT, PRIMARY KEY (sn, pin));
CREATE TABLE IF NOT EXISTS hr_device_log (sn TEXT NOT NULL, pin TEXT NOT NULL, at TEXT NOT NULL, status INTEGER, verify INTEGER, att_id INTEGER, created_at TEXT NOT NULL, PRIMARY KEY (sn, pin, at));
CREATE INDEX IF NOT EXISTS hr_device_log_wait ON hr_device_log(sn, att_id, at);
CREATE TABLE IF NOT EXISTS hr_device_cmds (id INTEGER PRIMARY KEY AUTOINCREMENT, sn TEXT NOT NULL, cmd TEXT NOT NULL, created_at TEXT NOT NULL, sent_at TEXT, done_at TEXT, result TEXT);

-- 2026-11-29: face from several angles (hr_staff.face = [[128], …]; the angle photos for the manager), and the face scan that opened a pass (no PIN)
-- ALTER TABLE hr_staff ADD COLUMN face_photos TEXT;
-- ALTER TABLE hr_tokens ADD COLUMN scan TEXT;

-- 2026-12-01: the HRM Android app — a phone linked to one person (key kept as its SHA-256), seen by its background watcher
CREATE TABLE IF NOT EXISTS hr_app_devices (key_hash TEXT PRIMARY KEY, staff_id INTEGER NOT NULL, site TEXT NOT NULL, model TEXT NOT NULL DEFAULT '', app_v TEXT, created_at TEXT NOT NULL, last_seen TEXT);
CREATE INDEX IF NOT EXISTS hr_app_devices_staff ON hr_app_devices (staff_id);

-- 2026-12-02: HRM access (per PMS login: role, departments, own permissions), staff biodata and language, housekeeping room cleaning logs
CREATE TABLE IF NOT EXISTS hr_access (site TEXT NOT NULL, desk_id INTEGER NOT NULL, role TEXT NOT NULL, depts TEXT, perms TEXT NOT NULL DEFAULT '[]', updated_at TEXT, updated_by INTEGER, PRIMARY KEY (site, desk_id));
-- ALTER TABLE hr_staff ADD COLUMN email TEXT; ALTER TABLE hr_staff ADD COLUMN iqama_no TEXT; ALTER TABLE hr_staff ADD COLUMN iqama_expiry TEXT; ALTER TABLE hr_staff ADD COLUMN iqama_photo TEXT;
-- ALTER TABLE hr_staff ADD COLUMN entry_date TEXT; ALTER TABLE hr_staff ADD COLUMN exit_date TEXT; ALTER TABLE hr_staff ADD COLUMN lang TEXT; ALTER TABLE hr_staff ADD COLUMN bio_at TEXT;
CREATE TABLE IF NOT EXISTS hr_room_logs (id INTEGER PRIMARY KEY AUTOINCREMENT, site TEXT NOT NULL, staff_id INTEGER NOT NULL, building TEXT NOT NULL DEFAULT '', room TEXT NOT NULL, at TEXT NOT NULL, day TEXT NOT NULL,
    items TEXT NOT NULL DEFAULT '[]', guest_name TEXT NOT NULL DEFAULT '', guest_phone TEXT NOT NULL DEFAULT '', signature TEXT NOT NULL DEFAULT '', rating INTEGER, feedback TEXT NOT NULL DEFAULT '', photo TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS hr_room_logs_day ON hr_room_logs (site, day);

-- 2026-12-02: working hours instead of shift presets — usual From–To and weekly days off per person; a roster day has its own From–To (NULL = off)
-- ALTER TABLE hr_staff ADD COLUMN work_start TEXT; ALTER TABLE hr_staff ADD COLUMN work_end TEXT; ALTER TABLE hr_staff ADD COLUMN off_days TEXT;
-- ALTER TABLE hr_schedule ADD COLUMN start TEXT; ALTER TABLE hr_schedule ADD COLUMN "end" TEXT;
-- 2026-12-02: departments merged (Mawaid, Housekeeping, Saudi); the original kept in sub_dept — ALTER TABLE hr_staff ADD COLUMN sub_dept TEXT;

-- 2026-12-03: Rooms → Maintenance & services — requests from the guest helpline (chat.html) and the staff maintenance bot (index.html)
CREATE TABLE IF NOT EXISTS service_requests (id INTEGER PRIMARY KEY AUTOINCREMENT, site TEXT NOT NULL, source TEXT NOT NULL, kind TEXT NOT NULL, room TEXT NOT NULL, building TEXT NOT NULL DEFAULT '',
    area TEXT NOT NULL DEFAULT '', item TEXT NOT NULL DEFAULT '', slot TEXT NOT NULL DEFAULT '', phone TEXT NOT NULL DEFAULT '', text TEXT NOT NULL DEFAULT '', photo TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'new', history TEXT NOT NULL DEFAULT '[]', note TEXT NOT NULL DEFAULT '', taken_by TEXT, taken_by_id INTEGER, taken_at TEXT, done_by TEXT, done_at TEXT, created_at TEXT NOT NULL, ip TEXT);
CREATE INDEX IF NOT EXISTS service_requests_site ON service_requests (site, status, created_at);

-- 2026-12-03: HRM in Arabic — the page's words (AI-translated once, kept) and each person's name in Arabic script
CREATE TABLE IF NOT EXISTS hr_i18n (src TEXT PRIMARY KEY, ar TEXT NOT NULL, kind TEXT, at TEXT);
-- ALTER TABLE hr_staff ADD COLUMN name_ar TEXT;

-- 2026-12-04: HRM e-mail — the outbox (sent from Gmail SMTP; secrets SMTP_USER / SMTP_PASS) and the once-only reminders already sent
CREATE TABLE IF NOT EXISTS hr_mail_outbox (id INTEGER PRIMARY KEY AUTOINCREMENT, site TEXT NOT NULL, staff_id INTEGER, kind TEXT NOT NULL, to_addr TEXT NOT NULL DEFAULT '', cc TEXT NOT NULL DEFAULT '',
    subject TEXT NOT NULL, html TEXT NOT NULL, text TEXT NOT NULL, created_at TEXT NOT NULL, sent_at TEXT, tries INTEGER NOT NULL DEFAULT 0, error TEXT);
CREATE INDEX IF NOT EXISTS hr_mail_outbox_wait ON hr_mail_outbox (sent_at, tries);
CREATE TABLE IF NOT EXISTS hr_mail_sent (key TEXT PRIMARY KEY, at TEXT NOT NULL);

-- 2026-12-06: access changes need a code e-mailed to the approver (one code per save)
CREATE TABLE IF NOT EXISTS access_otps (id INTEGER PRIMARY KEY AUTOINCREMENT, desk_id INTEGER NOT NULL, action TEXT NOT NULL, what TEXT NOT NULL, code_hash TEXT NOT NULL, created_at INTEGER NOT NULL, used_at INTEGER, tries INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS access_otps_desk ON access_otps (desk_id, created_at);

-- 2026-12-06: hours that differ on one weekday, every week ({"4":{"start":"20:00","end":"08:00"}})
-- ALTER TABLE hr_staff ADD COLUMN week_hours TEXT;

-- 2026-12-06: monthly report forms (Reports → one page per form), per site and Misri Hijri month ("1448-06"); data = the form's JSON
CREATE TABLE IF NOT EXISTS report_forms (site TEXT NOT NULL, month TEXT NOT NULL, form TEXT NOT NULL, data TEXT NOT NULL, updated_at TEXT, updated_by TEXT, PRIMARY KEY (site, month, form));
-- photos on the rows of the monthly report forms (a row's _pics field lists their ids)
CREATE TABLE IF NOT EXISTS report_photos (id INTEGER PRIMARY KEY AUTOINCREMENT, site TEXT NOT NULL, month TEXT NOT NULL, form TEXT NOT NULL, photo TEXT NOT NULL, created_at TEXT NOT NULL, created_by TEXT);
CREATE INDEX IF NOT EXISTS report_photos_month ON report_photos (month, site, form);
-- the Menu Card's menu of each day (kept on the server, for the Daily Menu report form)
CREATE TABLE IF NOT EXISTS menu_days (site TEXT NOT NULL, day TEXT NOT NULL, lunch TEXT, dinner TEXT, updated_at TEXT, updated_by TEXT, breakfast TEXT, tea TEXT, counts TEXT, season TEXT, PRIMARY KEY (site, day));

-- Public forms (no login): pms.raajsoftware.com/<site>/forms/1 = a department's challenge (also added to the Challenges monthly form),
-- /forms/2 = a guest's taabbudaat (ITS, tawaf / dua with a count). Photos of form 1 (data URLs, made small in the browser) apart.
CREATE TABLE IF NOT EXISTS public_forms (id INTEGER PRIMARY KEY AUTOINCREMENT, site TEXT NOT NULL, form INTEGER NOT NULL, data TEXT NOT NULL, photos INTEGER NOT NULL DEFAULT 0,
    day TEXT NOT NULL, created_at TEXT NOT NULL, ip TEXT);
CREATE INDEX IF NOT EXISTS public_forms_site ON public_forms (site, form, day);
CREATE TABLE IF NOT EXISTS public_form_photos (id INTEGER PRIMARY KEY AUTOINCREMENT, sub_id INTEGER NOT NULL, n INTEGER NOT NULL, photo TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS public_form_photos_sub ON public_form_photos (sub_id);

-- 2026-12-20: Roza (pms/makkah/forms/2.html, shown from the day before 13 to 15 and 27 Rajab, and the dates added on the Roza page).
-- One row per ITS and fasting date: breakfast and lunch of that date are counted without them (Mawaid). roza_dates = the added dates, for both sites.
CREATE TABLE IF NOT EXISTS roza (id INTEGER PRIMARY KEY AUTOINCREMENT, site TEXT NOT NULL, its TEXT NOT NULL, date TEXT NOT NULL, day TEXT NOT NULL, created_at TEXT NOT NULL, ip TEXT);
CREATE UNIQUE INDEX IF NOT EXISTS roza_once ON roza (its, date);
CREATE INDEX IF NOT EXISTS roza_date ON roza (site, date);
CREATE TABLE IF NOT EXISTS roza_dates (date TEXT PRIMARY KEY, created_at TEXT NOT NULL, created_by TEXT);

-- 2026-12-21: Transport → Vehicles. The cars, H1s, Hiaces and buses the hotel hires for a group's airport arrival or departure: the driver list,
-- one trip per site, kind ('arr' | 'dep') and SH, with its driver, vehicle, status and the REF number of the driver's message (per site, from
-- laundry_counters key '<site>|vehicle-ref'). info = what the messages were made from (name, contact, flight, pax …), kept for the driver ledger.
CREATE TABLE IF NOT EXISTS vehicle_drivers (id INTEGER PRIMARY KEY AUTOINCREMENT, site TEXT NOT NULL, name TEXT NOT NULL COLLATE NOCASE, phone TEXT NOT NULL DEFAULT '',
    active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, UNIQUE (site, name));
CREATE TABLE IF NOT EXISTS vehicle_trips (id INTEGER PRIMARY KEY AUTOINCREMENT, site TEXT NOT NULL, kind TEXT NOT NULL CHECK (kind IN ('arr', 'dep')), sh TEXT NOT NULL,
    day TEXT NOT NULL, driver_id INTEGER, vehicle TEXT NOT NULL DEFAULT '', terminal TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT '', ref INTEGER, note TEXT NOT NULL DEFAULT '',
    info TEXT, updated_at TEXT NOT NULL, updated_by TEXT, deleted INTEGER NOT NULL DEFAULT 0, time TEXT NOT NULL DEFAULT '', payment TEXT NOT NULL DEFAULT '', UNIQUE (site, kind, sh));
CREATE INDEX IF NOT EXISTS vehicle_trips_day ON vehicle_trips (site, day);
CREATE INDEX IF NOT EXISTS vehicle_trips_driver ON vehicle_trips (driver_id, day);

-- 2026-12-24: Groups & meals → Store requisition. The menu comes from the Menu planner (menu_days); the kitchen's recipes turn it into each meal's items.
-- kitchen_recipes: one recipe book for both sites. items = JSON [{n: item, u: unit, q: quantity PER THAAL}]; est = 1: estimated for a thaal of 8 with
-- about seven dishes, no desk has changed it yet. basis = the number of thaals the quantities are typed for. aka = other names of the dish on the menus, one per line.
CREATE TABLE IF NOT EXISTS kitchen_recipes (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE COLLATE NOCASE, aka TEXT NOT NULL DEFAULT '', items TEXT NOT NULL DEFAULT '[]',
    basis REAL NOT NULL DEFAULT 10, est INTEGER NOT NULL DEFAULT 0, note TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL, updated_by TEXT);
-- what the desks change on a day's sheet: JSON {section: {count, menu, qty: {item: text}, extra: [{n, q}]}}
CREATE TABLE IF NOT EXISTS store_requisitions (site TEXT NOT NULL, day TEXT NOT NULL, data TEXT NOT NULL DEFAULT '{}', updated_at TEXT NOT NULL, updated_by TEXT, PRIMARY KEY (site, day));

-- 2026-12-25: Request access (top right of every page). A login asks for the pages it does not have, with a reason; an admin approves (with the approver's
-- e-mailed code, as every access change) or refuses it on Setup → Desks & access. pages = JSON list of page ids ('rep-<card>' = one Reports card),
-- given = the ones an admin gave. status: open, approved, refused, withdrawn. A login has at most one open request.
CREATE TABLE IF NOT EXISTS access_requests (id INTEGER PRIMARY KEY AUTOINCREMENT, desk_id INTEGER NOT NULL, site TEXT NOT NULL, pages TEXT NOT NULL, reason TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'open', given TEXT, note TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL, decided_at TEXT, decided_by TEXT);
CREATE UNIQUE INDEX IF NOT EXISTS access_requests_open ON access_requests (desk_id) WHERE status = 'open';
CREATE INDEX IF NOT EXISTS access_requests_status ON access_requests (status, id);
