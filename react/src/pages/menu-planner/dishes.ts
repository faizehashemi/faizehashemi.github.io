import { NOTHING, key, type Book, type Recipe } from '../store-requisition/requisition';

// Menu planner: the dish a desk is typing, the dishes of the recipe book it can be, and the dishes of a menu the book does not have yet.

const CUT = /[\n,/&+]/;   // what separates two dishes, as in dishesOf()
/** the dish the caret is in: from → to in the text, and what is typed of it up to the caret */
export function dishAt(text: string, caret: number): { from: number; to: number; typed: string; whole: string } {
    let from = caret, to = caret;
    while (from > 0 && !CUT.test(text[from - 1])) from--;
    while (to < text.length && !CUT.test(text[to])) to++;
    while (from < caret && text[from] === ' ') from++;
    while (to > caret && text[to - 1] === ' ') to--;
    return { from, to, typed: text.slice(from, caret), whole: text.slice(from, to).trim() };
}
/** the text with the dish at the caret replaced by the chosen one, and where the caret goes */
export function putDish(text: string, caret: number, name: string): { text: string; caret: number } {
    const d = dishAt(text, caret);
    return { text: text.slice(0, d.from) + name + text.slice(d.to), caret: d.from + name.length };
}

/** letters to change to make a the beginning of b, or 9 when more than max */
function slips(a: string, b: string, max: number): number {
    if (a[0] !== b[0]) return 9;
    let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
        const row = [i];
        for (let j = 1; j <= b.length; j++) row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (Math.min(...row) > max) return 9;
        prev = row;
    }
    return Math.min(...prev);
}
const plain = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();
type Entry = { r: Recipe; words: string[]; other: string[][] };
export type Index = Entry[];
/** the book ready for searching; the recipes come in the order the kitchen uses them (the most cooked first), later ones after them */
export const indexOf = (b: Book): Index => [...b.all].filter(r => r.name !== NOTHING).sort((a, c) => a.id - c.id).map(r => ({ r, words: key(r.name).split(' '), other: [plain(r.name).split(' '), ...r.aka.split('\n').map(a => key(a).split(' '))].filter(w => w[0]) }));   // also the name as the kitchen writes it

/** Dishes that fit what is typed: every typed word begins a word of the name, in any order, in any of the kitchen's spellings; a slip of the pen is
 *  forgiven when nothing else fits. Names that begin with it come first, then the more cooked ones. */
export function complete(ix: Index, typed: string, n = 8): Recipe[] {
    const raw = plain(typed); if (raw.length < 2) return [];
    const full = key(raw).split(' ').filter(Boolean), last = raw.split(' ').at(-1)!, words = full.length ? full : [raw];
    // the last word is still being typed: as it stands, or in the kitchen's one spelling
    const fits = (names: string[], test: (typed: string, w: string) => boolean) => {
        const left = [...names];
        return words.every((w, i) => { const at = left.findIndex(x => test(w, x) || (i === words.length - 1 && test(last, x))); if (at < 0) return false; left.splice(at, 1); return true; });
    };
    const begins = (t: string, w: string) => w.startsWith(t), near = (t: string, w: string) => begins(t, w) || (t.length >= 4 && slips(t, w, t.length >= 7 ? 2 : 1) <= (t.length >= 7 ? 2 : 1));
    const first = (e: Entry) => begins(words[0], e.words[0]) || (words.length === 1 && begins(last, e.words[0]));
    const rank = (e: Entry) => (fits(e.words, begins) ? (first(e) ? 0 : 1) : e.other.some(o => fits(o, begins)) ? 2 : 9);
    const pick = (score: (e: Entry) => number) => ix.map((e, i) => [score(e), i, e.r] as const).filter(x => x[0] < 9).sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, n).map(x => x[2]);
    const sure = pick(rank); if (sure.length) return sure;
    return pick(e => (fits(e.words, near) || e.other.some(o => fits(o, near)) ? (first(e) ? 0 : 1) : 9));
}
