-- 2026-12-20: Menu planner (Groups & meals). menu_days (one row per site and date, shared with the Menu Card, the Daily Menu report and the floor
-- screen) also keeps the tea, the thaal counts { b, l, d } and the season of the menu: 'haj', 'miqaat' or 'shehrullah'.
ALTER TABLE menu_days ADD COLUMN tea TEXT;
ALTER TABLE menu_days ADD COLUMN counts TEXT;
ALTER TABLE menu_days ADD COLUMN season TEXT;
