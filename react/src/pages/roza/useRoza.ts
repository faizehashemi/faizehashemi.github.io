import { useQuery } from '@tanstack/react-query';
import { useCore, useGuard } from '@/pms/PmsContext';

export type RozaDay = { date: string; h: string; auto: boolean; added: boolean; by: string; open: boolean; n: number };
export type Roza = { today: string; days: RozaDay[]; counts: Record<string, number>; can_edit: boolean };

/** the fasting dates and how many guests fast on each, for one site (GET /api/roza). Mawaid and Home take counts[date] off breakfast and lunch (core/meals.js rozaOff) */
export function useRoza(siteId: string) {
    const { cloud } = useCore() as any;
    const guard = useGuard();
    return useQuery({ queryKey: ['roza', siteId], refetchInterval: 60_000, queryFn: async () => (await guard(cloud.request('GET', `/api/roza?site=${siteId}`))) as Roza });
}
