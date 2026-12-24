import { useId, useMemo, useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { dishesOf, key, type Book } from '../store-requisition/requisition';
import { complete, dishAt, putDish, type Index } from './dishes';

// Menu planner: the box of one meal. While a dish is typed, the dishes of the recipe book that fit stand under its line (arrow keys and Enter, Tab for the
// first, or a click). A dish the book does not have is named under the box, with its recipe to write or to generate.

const LINE = 20, PAD = 9;   // the height of a line of the box (text-sm) and the space above the first
export function DishBox({ label, value, onChange, book, index, onRecipe }: { label: string; value: string; onChange: (v: string) => void; book: Book | null; index: Index; onRecipe: (name: string, ai: boolean) => void }) {
    const box = useRef<HTMLTextAreaElement>(null), id = useId();
    const [caret, setCaret] = useState<number | null>(null), [open, setOpen] = useState(false), [on, setOn] = useState(-1);   // caret null: not in the box
    const here = caret === null ? null : dishAt(value, Math.min(caret, value.length));
    const list = useMemo(() => (open && here ? complete(index, here.typed).filter(r => r.name.toLowerCase() !== here.whole.toLowerCase()) : []), [open, here?.typed, here?.whole, index]);   // eslint-disable-line react-hooks/exhaustive-deps
    // no recipe of the book: id 0 is only an estimate by the name. The dish still being typed is not named.
    const missing = useMemo(() => (book ? dishesOf(book, value).filter(d => !d.recipe?.id) : []), [book, value]).filter(d => !here || key(d.text) !== key(here.whole));
    const take = (name: string) => {
        const r = putDish(value, caret ?? value.length, name); onChange(r.text); setOpen(false); setOn(-1); setCaret(r.caret);
        requestAnimationFrame(() => { box.current?.focus(); box.current?.setSelectionRange(r.caret, r.caret); });
    };
    const keys = (e: React.KeyboardEvent) => {
        if (!list.length) return;
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setOn(n => (e.key === 'ArrowDown' ? (n + 1) % list.length : n <= 0 ? list.length - 1 : n - 1)); }
        else if (e.key === 'Tab' && !e.shiftKey) { e.preventDefault(); take(list[Math.max(on, 0)].name); }
        else if (e.key === 'Enter' && on >= 0) { e.preventDefault(); take(list[on].name); }
        else if (e.key === 'Enter' || e.key === 'Escape') { setOpen(false); setOn(-1); }
    };
    const line = here ? value.slice(0, here.from).split('\n').length : 1;
    return (
        <div className="grid content-start gap-1">
            <div className="relative">
                <Textarea ref={box} rows={9} maxLength={2000} className="min-h-44 font-normal leading-5" spellCheck={false} aria-label={label} role="combobox" aria-expanded={list.length > 0} aria-controls={`${id}l`} aria-autocomplete="list" aria-activedescendant={on >= 0 && list[on] ? `${id}${on}` : undefined}
                    value={value} onChange={e => { onChange(e.target.value); setCaret(e.target.selectionStart); setOpen(true); setOn(-1); }} onKeyDown={keys} onSelect={e => setCaret(e.currentTarget.selectionStart)} onClick={() => setOpen(false)} onBlur={() => { setCaret(null); setOpen(false); setOn(-1); }} />
                {list.length > 0 && <ul id={`${id}l`} role="listbox" data-dish-list aria-label="Dishes of the recipe book" className="absolute inset-x-2 z-20 max-h-64 overflow-y-auto border bg-popover text-sm text-popover-foreground shadow-lg" style={{ top: PAD + line * LINE + 2 }}>
                    {list.map((r, i) => <li key={r.id} id={`${id}${i}`} role="option" aria-selected={i === on} className={cn('cursor-pointer px-2.5 py-1.5', i === on ? 'bg-primary text-primary-foreground' : 'hover:bg-accent')} onMouseDown={e => { e.preventDefault(); take(r.name); }}>{r.name}</li>)}</ul>}
            </div>
            {missing.length > 0 && <ul className="grid gap-1.5" aria-label={`${label}, dishes without a recipe`}>{missing.map(d => (
                <li key={d.text} className="grid gap-1 border border-l-4 border-l-primary bg-accent/40 p-2 text-sm"><span><b>{d.text}</b> is not in the recipe book.{d.recipe ? ' Its items are estimated by its name until it has a recipe.' : ' Its items are not on the store requisition until it has a recipe.'}</span>
                    <span className="flex flex-wrap gap-1.5" onMouseDown={e => e.preventDefault() /* the box keeps the caret, so nothing moves under the click */}><Button type="button" size="sm" variant="outline" className="h-7" onClick={() => onRecipe(d.text, false)}>Write the recipe</Button><Button type="button" size="sm" className="h-7" onClick={() => onRecipe(d.text, true)}><Sparkles className="size-3.5" />Generate with AI</Button></span></li>))}</ul>}
        </div>);
}
