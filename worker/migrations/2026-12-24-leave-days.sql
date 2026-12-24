-- 2026-12-24: annual leave days a year are set for each employee (HRM, Staff, Edit). Empty = not set yet. The general number in the HRM settings no longer counts.
ALTER TABLE hr_staff ADD COLUMN leave_days INTEGER;
