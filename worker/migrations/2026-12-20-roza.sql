-- 2026-12-20: Roza (pms/makkah/forms/2.html, shown from the day before 13 to 15 and 27 Rajab, and the dates added on the Roza page).
-- One row per ITS and fasting date: breakfast and lunch of that date are counted without them (Mawaid). roza_dates = the added dates, for both sites.
CREATE TABLE IF NOT EXISTS roza (id INTEGER PRIMARY KEY AUTOINCREMENT, site TEXT NOT NULL, its TEXT NOT NULL, date TEXT NOT NULL, day TEXT NOT NULL, created_at TEXT NOT NULL, ip TEXT);
CREATE UNIQUE INDEX IF NOT EXISTS roza_once ON roza (its, date);
CREATE INDEX IF NOT EXISTS roza_date ON roza (site, date);
CREATE TABLE IF NOT EXISTS roza_dates (date TEXT PRIMARY KEY, created_at TEXT NOT NULL, created_by TEXT);
