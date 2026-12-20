import { describe, expect, it } from 'vitest';
import { MEAL_DEFAULTS, mealThalsFor, rozaOff } from '@core/meals.js';

const slip = (building: string, gents: number) => ({ building, gents, ladies: 0, children: 0, infants: 0, total: gents, checkin_date: '2026-12-18', checkin_time: '10:00', checkout_date: '2026-12-25', checkout_time: '10:00' });
describe('Roza off the meals', () => {
    it('takes whole thals off, never more than there are', () => {
        expect(rozaOff(7, 100, 13, 8)).toEqual({ pax: 7, thals: 0 });
        expect(rozaOff(17, 100, 13, 8)).toEqual({ pax: 17, thals: 2 });
        expect(rozaOff(500, 20, 3, 8)).toEqual({ pax: 20, thals: 3 });
        expect(rozaOff(0, 0, 0, 8)).toEqual({ pax: 0, thals: 0 });
    });
    it('breakfast and lunch of that date only', () => {
        const S = [slip('RUBAT', 40), slip('TOWER', 30)], o = { ...MEAL_DEFAULTS, roza: { '2026-12-21': 16 } } as any;
        expect(mealThalsFor(S, '2026-12-21', o)).toEqual({ breakfast: 7, lunch: 7, dinner: 9, pax: { breakfast: 54, lunch: 54, dinner: 70 }, roza: 16 });
        expect(mealThalsFor(S, '2026-12-22', o)).toMatchObject({ breakfast: 9, lunch: 9, dinner: 9, roza: 0 });
    });
});
