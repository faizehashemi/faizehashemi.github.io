import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import type { Lib } from './days';
import { TAG_NAME, dishesOf, fmt, nutritionOf, totalOf } from './nutrition';
import { MEALS, dateOf, lines, mealLabels, type MenuDay } from './planner';

// Menu planner: the calories and nutrition of each dish of a day, estimated for one person's portion.

export function NutritionDialog({ m, lib, onClose }: { m: MenuDay; lib: Lib; onClose: () => void }) {
    const L = mealLabels(lib.H.toHijri(dateOf(m.day)).month), day = totalOf(MEALS.map(k => m[k]).join('\n'));
    const td = 'border-t px-2 py-1.5', num = `${td} text-right tabular-nums`;
    return (
        <Dialog open onOpenChange={o => { if (!o) onClose(); }}>
            <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-[min(900px,96vw)]">
                <DialogHeader>
                    <DialogTitle>Nutrition, {dateOf(m.day).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</DialogTitle>
                    <DialogDescription>Estimates for one person’s serving of each dish, from the dish name. The kitchen’s recipe and portions change them. A meal’s total is a full serving of every dish.</DialogDescription>
                </DialogHeader>
                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead><tr className="text-left text-xs text-muted-foreground"><th className="px-2 py-1.5">Dish</th><th className="px-2 py-1.5 text-right">kcal</th><th className="px-2 py-1.5 text-right">Protein g</th><th className="px-2 py-1.5 text-right">Carbs g</th><th className="px-2 py-1.5 text-right">Fat g</th><th className="px-2 py-1.5">Contains</th></tr></thead>
                        {MEALS.map(k => { const ds = lines(m[k]).flatMap(dishesOf).map(d => ({ d, n: nutritionOf(d) })).filter(x => x.n), t = totalOf(m[k]); return ds.length > 0 && (
                            <tbody key={k}>
                                <tr className="bg-muted/60"><th colSpan={6} className="border-t px-2 py-1.5 text-left">{L[k]}</th></tr>
                                {ds.map(({ d, n }, i) => <tr key={i}><td className={td} dir="auto">{d}{n!.guess && <span className="ml-1 text-xs text-muted-foreground">(rough guess)</span>}</td><td className={num}>{fmt(n!.kcal)}</td><td className={num}>{fmt(n!.protein)}</td><td className={num}>{fmt(n!.carbs)}</td><td className={num}>{fmt(n!.fat)}</td><td className={`${td} text-xs`}>{n!.tags.map(x => TAG_NAME[x]).join(', ')}</td></tr>)}
                                <tr className="font-semibold"><td className={td}>Total {L[k].toLowerCase()}</td><td className={num}>{fmt(t.kcal)}</td><td className={num}>{fmt(t.protein)}</td><td className={num}>{fmt(t.carbs)}</td><td className={num}>{fmt(t.fat)}</td><td className={td} /></tr>
                            </tbody>); })}
                        <tfoot><tr className="border-t-2 font-bold"><td className={td}>The day</td><td className={num}>{fmt(day.kcal)}</td><td className={num}>{fmt(day.protein)}</td><td className={num}>{fmt(day.carbs)}</td><td className={num}>{fmt(day.fat)}</td><td className={td} /></tr></tfoot>
                    </table>
                </div>
            </DialogContent>
        </Dialog>);
}
