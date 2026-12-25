-- 2026-12-25: Request access (top right of every page). A login asks for the pages it does not have, with a reason; an admin approves (with the approver's
-- e-mailed code, as every access change) or refuses it on Setup → Desks & access. pages = JSON list of page ids ('rep-<card>' = one Reports card),
-- given = the ones an admin gave. status: open, approved, refused, withdrawn. A login has at most one open request.
CREATE TABLE IF NOT EXISTS access_requests (id INTEGER PRIMARY KEY AUTOINCREMENT, desk_id INTEGER NOT NULL, site TEXT NOT NULL, pages TEXT NOT NULL, reason TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'open', given TEXT, note TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL, decided_at TEXT, decided_by TEXT);
CREATE UNIQUE INDEX IF NOT EXISTS access_requests_open ON access_requests (desk_id) WHERE status = 'open';
CREATE INDEX IF NOT EXISTS access_requests_status ON access_requests (status, id);
