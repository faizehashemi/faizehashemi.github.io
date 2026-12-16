// Public screens (TVs) stay open for weeks: when a new version of the site is published they reload themselves within about two minutes, nobody has
// to touch them. version.json carries the build id of every publish (web/deploy.sh). A screen shown inside another page is left to that page.
const CHECK_MS = 2 * 60e3;
export function autoReload({ when = () => true } = {}) {
    if (window.top !== window.self) return;
    let build = null, due = false;
    const look = async () => {
        try {
            const r = await fetch(`${new URL('../../version.json', import.meta.url).href}?t=${Date.now()}`, { cache: 'no-store' });
            const v = r.ok ? (await r.json()).web : null;
            if (build && v && v !== build) due = true;
            build ||= v || null;
        } catch { /* offline: the slides go on, next round */ }
    };
    const go = () => { if (due && when()) { due = false; location.reload(); } };
    void look();
    setInterval(async () => { if (!due) await look(); go(); }, CHECK_MS);
    setInterval(go, 5000);
}
