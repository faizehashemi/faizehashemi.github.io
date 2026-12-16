import { describe, expect, it } from 'vitest';
import { menuDay, missingMeals } from './menu-day';

const at = (s: string) => Date.parse(`${s}:00+03:00`);   // Saudi time
describe('the 9 PM to 9 PM menu day', () => {
    it('changes at 21:00 Saudi time', () => {
        expect(menuDay(at('2026-12-16T20:59'))).toBe('2026-12-16');
        expect(menuDay(at('2026-12-16T21:00'))).toBe('2026-12-17');
        expect(menuDay(at('2026-12-17T00:30'))).toBe('2026-12-17');
        expect(menuDay(at('2026-12-31T21:00'))).toBe('2027-01-01');
    });
    it('asks for the meals that are empty and not over', () => {
        expect(missingMeals(null, at('2026-12-16T21:00'))).toEqual(['Breakfast', 'Lunch', 'Dinner']);
        expect(missingMeals({ lunch: 'Dal', dinner: 'Sholo' }, at('2026-12-16T08:00'))).toEqual(['Breakfast']);
        expect(missingMeals({ lunch: 'Dal', dinner: 'Sholo' }, at('2026-12-16T09:00'))).toEqual([]);
        expect(missingMeals({ breakfast: ' ' }, at('2026-12-16T15:00'))).toEqual(['Dinner']);
        expect(missingMeals(null, at('2026-12-16T20:30'))).toEqual([]);
        expect(missingMeals({ breakfast: 'a', lunch: 'b', dinner: 'c' }, at('2026-12-16T22:00'))).toEqual([]);
    });
});
