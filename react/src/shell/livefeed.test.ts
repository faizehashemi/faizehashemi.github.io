import { describe, expect, it } from 'vitest';
import { isQuietView, isReport } from './LiveFeed';

describe('live changes leave report forms out', () => {
    it('is quiet on the Reports pages only', () => expect(['reports', 'mr-menu', 'mr-taabbudaat', 'home', 'menu-card', undefined].map(isQuietView)).toEqual([true, true, true, false, false, false]));
    it('hides sent-in report forms only', () => {
        const hidden = ['Challenges form · Mawaid', 'Non-regular form', 'Deeni Miqaat form', 'Elaqaat Amma form · X'].map(desk_name => isReport({ desk_id: null, desk_name }));
        expect(hidden).toEqual([true, true, true, true]);
        expect([isReport({ desk_id: null, desk_name: 'Guest helpline' }), isReport({ desk_id: null, desk_name: 'Staff bot' }), isReport({ desk_id: 3, desk_name: 'Challenges form' })]).toEqual([false, false, false]);
    });
});
