// Rooms with a western toilet: in the MOHAMMEDI building (Makkah) the rooms numbered x02, x07, x08, x12, x13 and x18 on every floor
// (502, 507, 1012 …). They carry a western-toilet mark on Pick rooms, the slip's room table, the printed slip and the GL copy: a solid
// side-view toilet (tank, seat, bowl) drawn in the text colour, so it prints clearly in black and white (the 🚽 emoji is white and faded on paper).
export const WESTERN_WC_SVG = '<svg viewBox="0 0 24 24" width="1.05em" height="1.05em" fill="currentColor" aria-hidden="true" style="vertical-align:-.15em">'
    + '<rect x="3" y="1.5" width="7.5" height="9" rx="1.2"/><rect x="2.5" y="11" width="19" height="3" rx="1.5"/>'
    + '<path d="M5 14.5h14c0 3.6-2.6 5.6-5.6 5.9l.9 2.1H8.1l.9-2.4C6.6 19.4 5 17.4 5 14.5z"/></svg>';
const ENDS = /^\d+(02|07|08|12|13|18)$/;
export const hasWesternWC = (building, room) => {
    const r = String(room ?? '').trim();
    return /MOHAMMEDI/i.test(String(building ?? '')) && r.length >= 3 && ENDS.test(r);
};
/** the mark as HTML (empty when the room has none) */
export const westernWCTag = (building, room) => (hasWesternWC(building, room)
    ? `<span class="wwc" title="Western toilet" aria-label="Western toilet" role="img" style="margin-left:1mm;display:inline-block;line-height:1">${WESTERN_WC_SVG}</span>` : '');
