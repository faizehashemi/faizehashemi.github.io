import { useQuery } from '@tanstack/react-query';
import { useCore, useGuard, useNav } from '@/pms/PmsContext';
import { backupProblem, type BackupStatus } from './home';

// Home, admins only: says so when the hourly backups fail or stop (from 20 to 24 December 2026 they failed and nobody was told).
export function BackupWarning() {
    const { cloud } = useCore() as any, guard = useGuard(), { href } = useNav(), admin = cloud.currentDesk()?.role === 'admin';
    const q = useQuery({ queryKey: ['backup-status'], enabled: admin, refetchInterval: 5 * 60_000, queryFn: async () => (await guard(cloud.request('GET', '/api/backups/status'))) as { status: BackupStatus; now: string } });
    const text = admin && q.data ? backupProblem(q.data.status, q.data.now) : null;
    if (!text) return null;
    return <section role="alert" className="hm-alert"><div><h2>{text.title}</h2><p>{text.detail}</p></div><a href={href('backups')}>Open Backups</a></section>;
}
