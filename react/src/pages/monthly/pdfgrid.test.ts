import { describe, expect, it } from 'vitest';
import { pageGrid, pdfGrids, type PdfBox, type PdfPage, type PdfText } from './pdfgrid';

// a printed table: columns at x 0 | 40 | 200, rows every 20 from y 0; the Date cell of day 1 is merged over rows 2–3 (no border at y 60 under it)
const T = (str: string, x: number, y: number): PdfText => ({ str, x0: x, x1: x + 8 * str.length, y0: y, y1: y + 8 });
const h = (y: number, x0 = 0, x1 = 200): PdfBox => ({ x0, x1, y0: y - 0.4, y1: y + 0.4 });
const v = (x: number, y0 = 0, y1 = 100): PdfBox => ({ x0: x - 0.4, x1: x + 0.4, y0, y1 });
const table = (rows: PdfText[], extra: PdfBox[] = []): PdfPage => ({ text: rows, boxes: [v(0), v(40), v(200), h(0), h(20), h(40), h(60, 40), h(80), h(100), ...extra] });

describe('monthly report forms ← PDF', () => {
    it('puts a merged cell’s text in its first row and drops hidden numbers over the header', () => {
        const g = pageGrid(table([T('Thaal', 50, 4), T('Date', 4, 24), T('12', 6, 25), T('Name', 50, 24), T('1', 10, 54), T('Ali', 50, 44), T('Zaid', 50, 64), T('2', 10, 84), T('Hasan', 50, 84)]), 'p1');
        expect(g.rows).toEqual([['', 'Thaal'], ['Date', 'Name'], ['1', 'Ali'], ['', 'Zaid'], ['2', 'Hasan']]);
    });
    it('joins the pages of one sheet, dropping the repeated header', () => {
        const head = [T('Thaal', 50, 4), T('Date', 4, 24), T('Name', 50, 24)];
        const gs = pdfGrids([table([...head, T('1', 10, 44), T('Ali', 50, 44)]), table([...head, T('5', 10, 44), T('Zaid', 50, 44)])], 'f');
        expect(gs.length).toBe(1);
        expect(gs[0].rows.filter(r => r.some(Boolean)).map(r => r.join('|'))).toEqual(['|Thaal', 'Date|Name', '1|Ali', '5|Zaid']);
    });
});
