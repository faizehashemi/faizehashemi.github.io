import { describe, expect, it } from 'vitest';
import { dayNumbers } from './home';
// @ts-expect-error plain JS module
import { cardsOf, layoutSlip, DEFAULT_LAYOUT } from '@core/slip-print.js';

const stay = { departuresOf: () => [], presentAt: () => false, paxAt: () => ({ total: 0 }), isDelayed: () => false };
const meals = { mealThalsFor: () => null, mealGuestsFor: () => ({}) };
const slip = (id: number, d: string, t: string, gents: number, ladies: number) => ({ id, site: 'medina', checkin_date: d, checkin_time: t, gents, ladies, total: gents + ladies });

describe('Balagh (Madina)', () => {
    const all = [slip(1, '2026-12-05', '14:00', 10, 8), slip(2, '2026-12-06', '12:59', 5, 4), slip(3, '2026-12-06', '13:00', 7, 6), slip(4, '2026-12-06', '19:30', 3, 2), slip(5, '2026-12-06', '20:00', 9, 9)];
    const N = dayNumbers('2026-12-06', [], all, 'medina', { morning_from: '20:00', split: '07:00', night_to: '20:00' }, stay, meals, { gents_by: '13:00', ladies_by: '20:00' });
    it('gents who arrived before 1 PM (since 1 PM yesterday) go to the evening', () => expect(N.balaghPax.gents).toBe(10 + 5));
    it('ladies who arrived before 8 PM (since 8 PM yesterday) go to the night', () => expect(N.balaghPax.ladies).toBe(4 + 6 + 2));
});

describe('cards given', () => {
    it('gents + ladies, no children or infants', () => expect(cardsOf({ gents: 4, ladies: 3, children: 2, infants: 1 })).toBe(7));
    it('on the Madina slip, also with an older saved layout', () => {
        const old = { ...DEFAULT_LAYOUT, rows: DEFAULT_LAYOUT.rows.filter((r: string[]) => !r.includes('cards')) };
        const h = layoutSlip({ site: 'medina', gents: 4, ladies: 3, children: 2, infants: 1, rooms: {} }, 1, {}, old);
        expect(h).toContain('CARDS GIVEN');
    });
});
