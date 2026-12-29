-- "Rooms checked by" for each arrival / departure card (Madina Cards management): one checker name per site, slip, kind and day.
-- Additive; no existing data is touched.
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
