-- 2026-12-24: Groups & meals → Store requisition. The menu comes from the Menu planner (menu_days); the kitchen's recipes turn it into each meal's items.
-- kitchen_recipes: one recipe book for both sites. items = JSON [{n: item, u: unit, q: quantity PER THAAL}]; est = 1: estimated for a thaal of 8 with
-- about seven dishes, no desk has changed it yet. basis = the number of thaals the quantities are typed for. aka = other names of the dish on the menus, one per line.
CREATE TABLE IF NOT EXISTS kitchen_recipes (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE COLLATE NOCASE, aka TEXT NOT NULL DEFAULT '', items TEXT NOT NULL DEFAULT '[]',
    basis REAL NOT NULL DEFAULT 10, est INTEGER NOT NULL DEFAULT 0, note TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL, updated_by TEXT);
-- what the desks change on a day's sheet: JSON {section: {count, menu, qty: {item: text}, extra: [{n, q}]}}
CREATE TABLE IF NOT EXISTS store_requisitions (site TEXT NOT NULL, day TEXT NOT NULL, data TEXT NOT NULL DEFAULT '{}', updated_at TEXT NOT NULL, updated_by TEXT, PRIMARY KEY (site, day));
