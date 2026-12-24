-- 2026-12-24: Vehicles. How a trip's driver is paid: '' (not chosen), 'Voucher' or 'Cash'. For the drivers' report only, never in a message.
-- The message formats a site changes are in settings, key '<site>/vehicle_messages'.
ALTER TABLE vehicle_trips ADD COLUMN payment TEXT NOT NULL DEFAULT '';
