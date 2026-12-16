import type { CSSProperties } from 'react';

// Loading placeholders: bars with a light passing over them, in the shape of what is coming (styles: pms/app/core/icons.css, .sk …).
// A screen reader hears "Loading" once; the bars themselves are hidden from it.
export const Sk = ({ w = '100%', h = 14, style }: { w?: number | string; h?: number; style?: CSSProperties }) => <i aria-hidden="true" className="sk" style={{ width: w, height: h, ...style }} />;
const WIDTHS = ['96%', '88%', '92%', '80%', '94%', '85%'];

/** lines of a list or a table that is loading */
export function SkLines({ rows = 5, label = 'Loading' }: { rows?: number; label?: string }) {
    return <div role="status" aria-label={label} style={{ display: 'grid', gap: 12, padding: '10px 0', width: '100%', minWidth: 0 }}>{Array.from({ length: rows }, (_, i) => <Sk key={i} w={WIDTHS[i % WIDTHS.length]} />)}</div>;
}
/** cards of a board that is loading */
export function SkCards({ n = 6, h = 120 }: { n?: number; h?: number }) {
    return <div role="status" aria-label="Loading" style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fill, minmax(min(280px, 100%), 1fr))' }}>{Array.from({ length: n }, (_, i) => <Sk key={i} h={h} />)}</div>;
}
/** a whole page: its title, the figures and a table */
export function SkPage() {
    return (
        <div className="sk-page" role="status" aria-label="Loading">
            <div style={{ display: 'grid', gap: 8 }}><Sk w={130} h={12} /><Sk w="min(280px, 70%)" h={28} /></div>
            <div className="sk-tiles">{[0, 1, 2, 3].map(i => <Sk key={i} h={84} />)}</div>
            <div className="sk-panel"><Sk w="40%" h={18} />{WIDTHS.map((w, i) => <Sk key={i} w={w} h={16} />)}</div>
        </div>
    );
}
