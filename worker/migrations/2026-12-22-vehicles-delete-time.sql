-- 2026-12-22: Vehicles. A trip can be deleted (the guests use their own transport; restorable, left out of the drivers' hisaab), and its time can be
-- changed (arrival: landing time; departure: pick-up time). The status and REF columns are no longer used.
ALTER TABLE vehicle_trips ADD COLUMN deleted INTEGER NOT NULL DEFAULT 0;
ALTER TABLE vehicle_trips ADD COLUMN time TEXT NOT NULL DEFAULT '';
