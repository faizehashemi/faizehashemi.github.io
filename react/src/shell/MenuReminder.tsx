import { useEffect } from 'react';
import { toast } from 'sonner';
import { menuDay, missingMeals } from '@/lib/menu-day';

// A toast at the top of every page while the running menu day (9 PM to 9 PM, Saudi time) has meals not filled in on the Menu Card: the Makkah floor
// screen shows that menu. For logins that may open the Menu Card and write to the site. Closing it hides it for an hour; filling the menu ends it.

const ID = 'menu-missing', CHECK_MS = 120_000, SNOOZE_MS = 60 * 60_000, SNOOZE = 'pms_menu_snooze';
const snoozed = (day: string) => { try { const [d, t] = (sessionStorage.getItem(SNOOZE) || '').split('|'); return d === day && Date.now() - Number(t) < SNOOZE_MS; } catch { return false; } };
const snooze = (day: string) => { try { sessionStorage.setItem(SNOOZE, `${day}|${Date.now()}`); } catch { /* shows again at the next check */ } };

export function MenuReminder({ cloud, siteId }: { cloud: { request: (m: string, p: string, b?: unknown) => Promise<any> }; siteId: string }) {
    useEffect(() => {
        let alive = true;
        async function check() {
            const day = menuDay();
            if (snoozed(day)) return;
            try {
                const r = await cloud.request('GET', `/api/menus?site=${siteId}&from=${day}&to=${day}`);
                if (!alive) return;
                const miss = missingMeals(r?.days?.[0]);
                if (!miss.length) { toast.dismiss(ID); return; }
                const d = new Date(`${day}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
                toast.warning(`Menu not filled for ${d}`, {
                    id: ID, position: 'top-center', duration: Infinity, closeButton: true,
                    description: `${miss.join(', ')} not written yet.`, style: { marginTop: 48, background: '#fff' },   // below the menu bar
                    action: { label: 'Open Menu Card', onClick: () => { snooze(day); location.hash = `#/${siteId}/menu-card`; } },
                    onDismiss: () => { if (alive) snooze(day); },
                });
            } catch { /* offline or logged out: next round */ }
        }
        void check();
        const t = window.setInterval(() => { if (document.visibilityState === 'visible') void check(); }, CHECK_MS);
        const saved = () => void check();
        window.addEventListener('pms:menu-saved', saved);
        return () => { alive = false; window.clearInterval(t); window.removeEventListener('pms:menu-saved', saved); toast.dismiss(ID); };
    }, [siteId]);   // eslint-disable-line react-hooks/exhaustive-deps
    return null;
}
