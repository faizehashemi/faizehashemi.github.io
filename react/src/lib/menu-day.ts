// The menu's day runs from 9 PM to 9 PM, Saudi (Riyadh) time: from 21:00 the menu on the floor screen is the next day's (the same rule as menuDay in
// pms/app/core/floor.js and publicScreen in worker.js).
export const riyadh = (ms = Date.now()) => new Date(ms + 3 * 3600e3).toISOString();
export const menuDay = (ms = Date.now()) => riyadh(ms + 3 * 3600e3).slice(0, 10);

export type DayMenu = { breakfast?: string | null; lunch?: string | null; dinner?: string | null } | null | undefined;
/** the meals still to come in the running menu day that have nothing written (a meal that is over is not asked for) */
export function missingMeals(menu: DayMenu, ms = Date.now()): string[] {
    const now = riyadh(ms), today = now.slice(0, 10) === menuDay(ms), hm = now.slice(11, 16);
    return ([['breakfast', 'Breakfast', '09:00'], ['lunch', 'Lunch', '14:30'], ['dinner', 'Dinner', '20:15']] as const)
        .filter(([k, , end]) => !String(menu?.[k] || '').trim() && !(today && hm >= end)).map(([, l]) => l);
}
