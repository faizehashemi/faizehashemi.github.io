-- 2026-12-21: Transport → Vehicles. The cars, H1s, Hiaces and buses the hotel hires for a group's airport arrival or departure: the driver list,
-- one trip per site, kind ('arr' | 'dep') and SH, with its driver, vehicle, status and the REF number of the driver's message (per site, from
-- laundry_counters key '<site>|vehicle-ref'). info = what the messages were made from (name, contact, flight, pax …), kept for the driver ledger.
CREATE TABLE IF NOT EXISTS vehicle_drivers (id INTEGER PRIMARY KEY AUTOINCREMENT, site TEXT NOT NULL, name TEXT NOT NULL COLLATE NOCASE, phone TEXT NOT NULL DEFAULT '',
    active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, UNIQUE (site, name));
CREATE TABLE IF NOT EXISTS vehicle_trips (id INTEGER PRIMARY KEY AUTOINCREMENT, site TEXT NOT NULL, kind TEXT NOT NULL CHECK (kind IN ('arr', 'dep')), sh TEXT NOT NULL,
    day TEXT NOT NULL, driver_id INTEGER, vehicle TEXT NOT NULL DEFAULT '', terminal TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT '', ref INTEGER, note TEXT NOT NULL DEFAULT '',
    info TEXT, updated_at TEXT NOT NULL, updated_by TEXT, UNIQUE (site, kind, sh));
CREATE INDEX IF NOT EXISTS vehicle_trips_day ON vehicle_trips (site, day);
CREATE INDEX IF NOT EXISTS vehicle_trips_driver ON vehicle_trips (driver_id, day);
