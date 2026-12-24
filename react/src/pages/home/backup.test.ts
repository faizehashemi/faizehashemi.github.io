import { describe, expect, it } from 'vitest';
import { backupProblem } from './home';

describe('the backup warning on Home', () => {
    const now = '2026-12-24T06:30:00.000Z';
    it('is silent after a good backup', () => { expect(backupProblem({ ok: true, ok_at: '2026-12-24T06:00:30.000Z' }, now)).toBeNull(); expect(backupProblem({ ok: true, ok_at: '2026-12-24T04:31:00.000Z' }, now)).toBeNull(); });
    it('speaks when the last one failed, with the date of the last good one', () => { const p = backupProblem({ ok: false, ok_at: '2026-12-20T05:00:31.767Z', failed_at: '2026-12-24T05:00:31.586Z' }, now)!; expect(p.title).toBe('The last backup failed'); expect(p.detail).toContain('20 December'); });
    it('speaks when they stopped without an error, or never ran', () => { expect(backupProblem({ ok: true, ok_at: '2026-12-24T04:00:00.000Z' }, now)!.title).toBe('The backups have stopped'); expect(backupProblem(null, now)!.detail).toBe('There is no good backup yet.'); });
});
