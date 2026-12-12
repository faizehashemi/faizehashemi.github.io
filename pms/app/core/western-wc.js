// Rooms with a western toilet: in the MOHAMMEDI building (Makkah) the rooms numbered x02, x07, x08, x12, x13 and x18 on every floor
// (502, 507, 1012 …). They carry the WC sign 🚾 (Unicode U+1F6BE) on Pick rooms, the slip's room table, the printed slip and the GL copy.
// The emoji is shown in neutral grey, not its own blue: it is drawn once onto a small canvas and turned grey there, then used as a picture —
// so it looks the same on screen, on paper and in the GL copy picture (html2canvas, which ignores CSS filters).
export const WESTERN_WC = '\u{1F6BE}';
const EMOJI_FONT = "'Segoe UI Emoji','Apple Color Emoji','Noto Color Emoji',sans-serif";
let grey = null;
/** the WC sign as a grey picture (data: URL), or null where there is no canvas */
function greyWC() {
    if (grey !== null || typeof document === 'undefined') return grey;
    try {
        const S = 96, c = document.createElement('canvas'); c.width = c.height = S;
        const g = c.getContext('2d');
        g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `${Math.round(S * 0.82)}px ${EMOJI_FONT}`;
        g.fillText(WESTERN_WC, S / 2, S / 2 + S * 0.04);
        const im = g.getImageData(0, 0, S, S), d = im.data;
        let any = false;
        for (let i = 0; i < d.length; i += 4) {
            if (!d[i + 3]) continue; any = true;
            const y = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
            const v = y > 200 ? 255 : Math.max(0, Math.round(y * 0.62));   // the light letters stay white, the blue square becomes a dark neutral grey
            d[i] = d[i + 1] = d[i + 2] = v;
        }
        g.putImageData(im, 0, 0);
        grey = any ? c.toDataURL('image/png') : '';
    } catch { grey = ''; }
    return grey;
}
/** the WC sign as HTML: the grey picture, else the emoji itself */
export const wcHtml = () => { const src = greyWC(); return src ? `<img src="${src}" alt="WC" style="width:1.3em;height:1.3em;vertical-align:-.28em;display:inline-block">` : `<span style="font-family:${EMOJI_FONT}">${WESTERN_WC}</span>`; };
const ENDS = /^\d+(02|07|08|12|13|18)$/;
export const hasWesternWC = (building, room) => {
    const r = String(room ?? '').trim();
    return /MOHAMMEDI/i.test(String(building ?? '')) && r.length >= 3 && ENDS.test(r);
};
/** the mark as HTML (empty when the room has none) */
export const westernWCTag = (building, room) => (hasWesternWC(building, room)
    ? `<span class="wwc" title="Western toilet" aria-label="Western toilet" role="img" style="margin-left:1mm;display:inline-block;line-height:1">${wcHtml()}</span>` : '');
