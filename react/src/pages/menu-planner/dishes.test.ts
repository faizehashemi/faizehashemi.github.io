import { describe, expect, it } from 'vitest';
import { bookOf, key, type Recipe } from '../store-requisition/requisition';
import { estimate, fit } from '../store-requisition/estimate';
import { complete, dishAt, indexOf, putDish } from './dishes';

const names = ['Paya', 'Roti', 'Chicken Biryani', 'Mutton Biryani', 'Dal Fry', 'Palak Paneer', 'Paneer Masala', 'Fruit Salad', 'Mix Veg', 'Khichdo', 'Dudhi Halwa', 'Gajar Halwa'];
const recs: Recipe[] = [...names.map((name, i) => ({ id: i + 2, name, aka: name === 'Roti' ? 'Chapati' : '', items: [{ n: 'Roti', u: 'pkt', q: 1 }], basis: 10, est: true, note: '', updated_at: '', updated_by: null })), { id: 1, name: 'Nothing needed', aka: 'Tea', items: [], basis: 1, est: false, note: '', updated_at: '', updated_by: null }];
const ix = indexOf(bookOf(recs)), go = (t: string) => complete(ix, t).map(r => r.name);

describe('dish suggestions of the Menu planner', () => {
    it('suggests while typing, the beginning of the name first', () => {
        expect(go('pa')).toEqual(['Paya', 'Palak Paneer', 'Paneer Masala']); expect(go('paneer')).toEqual(['Paneer Masala', 'Palak Paneer']); expect(go('bir')).toEqual(['Chicken Biryani', 'Mutton Biryani']);
        expect(go('mutton b')).toEqual(['Mutton Biryani']); expect(go('biryani mut')).toEqual(['Mutton Biryani']); expect(go('p')).toEqual([]); expect(go('nothing')).toEqual([]);
    });
    it('knows the other spellings, the linked names and slips of the pen', () => {
        expect(go('doodi hal')).toEqual(['Dudhi Halwa']); expect(go('chapati')).toEqual(['Roti']); expect(go('chiken bir')).toEqual(['Chicken Biryani']); expect(go('khicdo')).toEqual(['Khichdo']); expect(go('dal')).toEqual(['Dal Fry']); expect(go('zzzz')).toEqual([]);
    });
    it('works on the dish at the caret, also in the middle of a line', () => {
        const t = 'Paya, ro\nDal Fry'; expect(dishAt(t, 8)).toEqual({ from: 6, to: 8, typed: 'ro', whole: 'ro' });
        expect(putDish(t, 8, 'Roti')).toEqual({ text: 'Paya, Roti\nDal Fry', caret: 10 }); expect(putDish('mutton bir / Roti', 10, 'Mutton Biryani').text).toBe('Mutton Biryani / Roti');
    });
});
describe('a recipe of the AI', () => {
    const q = (l: Recipe['items'], n: string) => l.find(i => i.n === n)?.q;
    it('written as if it were the whole meal, comes down to its place in the thaal and gets what it forgot', () => {
        const r = fit('tarkari', [{ n: 'Chicken boti', u: 'kg', q: 2 }, { n: 'Piyaz (onion)', u: 'kg', q: 0.5 }, { n: 'Garam masala', u: 'kg', q: 0.2 }], key('Fig Salan'));
        expect(q(r, 'Chicken boti')).toBeCloseTo(0.72, 2); expect(q(r, 'Garam masala')).toBe(0.02); for (const n of ['Namak (salt)', 'Oil', 'Haldi powder', 'Kothmir (coriander)']) expect(q(r, n), n).toBeGreaterThan(0);
        expect(q(fit('tarkari', [{ n: 'Batata (potato)', u: 'kg', q: 0.4 }, { n: 'Kothmir (coriander)', u: 'jodi', q: 10 }], 'X'), 'Kothmir (coriander)')).toBe(0.4);
        expect(q(fit('rice', [{ n: 'Chawal (rice)', u: 'kg', q: 0.8 }], 'X'), 'Chawal (rice)')).toBeLessThanOrEqual(0.34);
    });
    it('leaves a good recipe and an unknown item as they are', () => {
        const own = estimate(key('Malvi Gosht'))!.items, r = fit('tarkari', [...own, { n: 'Lotus root', u: 'kg', q: 0.01 }], 'MALVI GOSHT');
        expect(q(r, 'Mutton boti')).toBeCloseTo(0.44, 2); expect(q(r, 'Lotus root')).toBe(0.01); expect(r.length).toBe(own.length + 1);
    });
});
