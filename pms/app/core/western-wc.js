// Rooms with a western toilet: in the MOHAMMEDI building (Makkah) the rooms numbered x02, x07, x08, x12, x13 and x18 on every floor
// (502, 507, 1012 …). They carry a WC sign (a line drawing of a western toilet with two sparkles) on Pick rooms, the slip's room table,
// the printed slip and the GL copy. The sign is our own SVG drawing in neutral grey, used as an <img> so it looks the same on screen,
// on paper and in the GL copy picture (html2canvas).
export const WESTERN_WC = '\u{1F6BE}';   // kept for text-only places (e.g. a title or a plain-text export)
export const WC_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="400" viewBox="0 0 300 400" fill="none" stroke="#3d3d3d" stroke-width="20" stroke-linecap="round" stroke-linejoin="round">'
    + '<rect x="14" y="10" width="92" height="30" rx="8"/>'                                              // tank lid
    + '<path d="M28 40 L33 172 C35 214 58 236 80 252 C98 266 104 284 104 306 L104 388"/>'              // tank and the back of the pan
    + '<path d="M92 40 L88 178"/>'
    + '<rect x="82" y="178" width="208" height="28" rx="14"/>'                                          // seat
    + '<path d="M100 206 C102 262 142 296 196 298 C248 296 284 262 286 206"/>'                         // bowl
    + '<path d="M214 296 C216 334 230 362 244 388"/>'                                                   // foot
    + '<path d="M100 388 L248 388"/>'
    + '<rect x="76" y="306" width="28" height="46" rx="3"/>'                                            // pipe
    + '<path d="M170 18 C174 46 182 54 208 58 C182 62 174 70 170 98 C166 70 158 62 132 58 C158 54 166 46 170 18 Z" stroke-width="15"/>'   // sparkles
    + '<path d="M240 96 C243 114 248 119 264 122 C248 125 243 130 240 148 C237 130 232 125 216 122 C232 119 237 114 240 96 Z" stroke-width="13"/>'
    + '</svg>';
const SRC = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(WC_SVG);
/** the WC sign as HTML (a picture) */
export const wcHtml = () => `<img src="${SRC}" alt="WC" style="width:1.1em;height:1.45em;vertical-align:-.35em;display:inline-block">`;
const ENDS = /^\d+(02|07|08|12|13|18)$/;
export const hasWesternWC = (building, room) => {
    const r = String(room ?? '').trim();
    return /MOHAMMEDI/i.test(String(building ?? '')) && r.length >= 3 && ENDS.test(r);
};
/** the mark as HTML (empty when the room has none) */
export const westernWCTag = (building, room) => (hasWesternWC(building, room)
    ? `<span class="wwc" title="Western toilet" aria-label="Western toilet" role="img" style="margin-left:1mm;display:inline-block;line-height:1">${wcHtml()}</span>` : '');
