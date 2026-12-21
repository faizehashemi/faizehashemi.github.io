// Menu planner: calories and nutrition of a dish, estimated for one person's portion in a thaal. These are kitchen-style estimates from the dish
// name (typical Bohra / Indian / Arabic recipes), not lab values: the recipe and the portion change them. The first rule that matches a dish wins,
// so the specific names come before the general ones ("chicken biryani" before "chicken", "dal gosht" before "dal").

export type Tag = 'veg' | 'egg' | 'chicken' | 'mutton' | 'fish' | 'dairy' | 'wheat' | 'nuts' | 'sweet' | 'fried';
export type Nut = { kcal: number; protein: number; carbs: number; fat: number; tags: Tag[]; guess?: boolean };
export const TAG_NAME: Record<Tag, string> = { veg: 'Vegetarian', egg: 'Egg', chicken: 'Chicken', mutton: 'Mutton', fish: 'Fish', dairy: 'Dairy', wheat: 'Wheat', nuts: 'Nuts', sweet: 'Sweet', fried: 'Fried' };

type Rule = [RegExp, number, number, number, number, string];   // kcal, protein g, carbs g, fat g, tags (v e c m f d w n s r = fried)
const T: Record<string, Tag> = { v: 'veg', e: 'egg', c: 'chicken', m: 'mutton', f: 'fish', d: 'dairy', w: 'wheat', n: 'nuts', s: 'sweet', r: 'fried' };
/** not food, or nothing to count: salt to start the thaal, water, tissue paper, headings */
const NONE = /^(namak|salt|water|tissue|drinks?|iftari|sihori|break ?fast|lunch|dinner|menu|thaal|\(.*\))\b|[\u0600-\u06ff]/i;
const RULES: Rule[] = [
    // breakfast table
    [/^tea\s*&\s*toast/, 200, 6, 34, 4, 'vwd'], [/^(tea|chai|adrak|pudina tea|masala tea)\b|\btea$/, 60, 2, 9, 2, 'vd'], [/coffee/, 60, 2, 8, 2, 'vd'],
    [/honey\s*(&|and)?\s*kalonji|shehad kalonji/, 65, 0, 17, 0, 'vs'], [/^(honey|shehad)$/, 60, 0, 17, 0, 'vs'], [/kalonji/, 5, 0, 0, 0, 'v'],
    [/khajoor (halw|anjeer)|anjeer khajoor/, 320, 4, 50, 12, 'vsdn'], [/khajoor|ajwa|kharak$|dates|sukkari|majdul|sugai/, 70, 1, 18, 0, 'vs'],
    [/corn ?flakes salad|dahi cornflakes/, 150, 5, 18, 6, 'vd'], [/corn ?flakes|oats|muesli/, 110, 3, 24, 1, 'v'],
    [/chocolate milk|rose doodh|fruit milk|horlicks soup/, 220, 8, 32, 7, 'vds'], [/^milk/, 150, 8, 12, 8, 'vd'],
    [/cream\s*(&|and)\s*jam|jam\s*(&|and)\s*cream/, 110, 1, 14, 6, 'vds'], [/(cheese|butter)\s*(&|and)\s*jam|jam\s*(&|and)\s*(cheese|butter)/, 120, 3, 13, 7, 'vds'],
    [/^jam$/, 50, 0, 13, 0, 'vs'], [/^butter$/, 72, 0, 0, 8, 'vd'], [/^cheese$|cheese slice/, 70, 4, 1, 6, 'vd'], [/^cream$/, 100, 1, 2, 10, 'vd'],
    [/olive salad|green salad with olive/, 70, 1, 6, 5, 'v'], [/olive/, 25, 0, 1, 2.5, 'v'], [/^dahi$|^curd/, 100, 5, 7, 5, 'vd'],
    [/(cheese )?omel+et+e?|scramble|bhurji(?!.*paneer)|half fry|anda bhurji/, 200, 12, 3, 15, 'e'], [/boil(ed)? eggs?|^eggs?$/, 78, 6, 1, 5, 'e'],
    [/egg (curry|kari)|anda (curry|kari)/, 250, 13, 8, 18, 'e'], [/egg halwa|beda/, 320, 9, 40, 14, 'esd'], [/egg pulav/, 380, 14, 50, 13, 'e'],
    [/keema (ghotala)/, 330, 22, 6, 24, 'me'], [/keema (khichdi)/, 420, 20, 48, 16, 'm'], [/keema (vatana|bateta|aaloo|methi|capsicum|karela)|keemo bateta/, 300, 18, 14, 19, 'm'],
    [/kh?ara keema|kh?ado keemo|keema|keemo/, 300, 20, 6, 22, 'm'], [/kaleji|gurda/, 230, 22, 6, 13, 'm'],
    [/paya (soup)/, 200, 14, 4, 14, 'm'], [/paya/, 360, 20, 8, 28, 'm'], [/nihari/, 390, 25, 12, 26, 'mw'], [/khich[dr]o|khichda|haleem/, 420, 22, 45, 16, 'mw'],
    [/harr?e+ra?o?\b|hareer/, 220, 6, 30, 8, 'vw'], [/upma/, 220, 5, 35, 7, 'vw'], [/poha/, 250, 5, 45, 6, 'v'], [/pan ?cake/, 230, 6, 32, 9, 'vwes'],
    [/samuli/, 220, 6, 30, 8, 'vw'], [/cheese cro(i)?ssant/, 300, 7, 28, 18, 'vwd'], [/pizza bread/, 250, 9, 34, 9, 'vwd'],
    [/biscuit roti/, 220, 5, 34, 7, 'vw'], [/biscuits?/, 120, 2, 18, 5, 'vws'], [/toast/, 140, 5, 26, 2, 'vw'], [/^(bread|pav|bun)$/, 150, 5, 28, 2, 'vw'],
    // breads
    [/tandoori roti/, 220, 7, 40, 3, 'vw'], [/rangooni paratha|paratha/, 300, 6, 38, 14, 'vw'], [/naan|kulcha/, 260, 8, 45, 5, 'vw'], [/khubz|pitta(?! aaloo)/, 200, 7, 40, 1, 'vw'],
    [/poori|bhature/, 250, 4, 28, 14, 'vwr'], [/manda|mandu/, 250, 6, 40, 7, 'vw'], [/^roti|^chapati|^gakhar/, 200, 6, 36, 4, 'vw'],
    // fruit, pickles, drinks
    [/achar\s*(&|and)\s*fruits?/, 100, 1, 22, 1, 'v'], [/achar|pickle/, 20, 0, 2, 1.5, 'v'], [/chatni|chutney|sauce/, 20, 0, 4, 0, 'v'],
    [/fruit (salad|chaat)/, 110, 1, 27, 0, 'v'], [/(fresh )?fruit (custard|cream)|mix fruit cream/, 230, 4, 30, 11, 'vds'],
    [/fruits?$|^banana|^apple$|^orange$|^guava|melon$|^papaya|^grapes/, 90, 1, 22, 0, 'v'],
    [/ja+m ?e ?shireen|rooh ?afza|sharbat|gol pani|shehad pani|tang\b|nimbu pani|fresh l(e|i)m(on|e)|juice|mojito|rose drink|kalingar|shammam/, 110, 0, 28, 0, 'vs'],
    [/lassi/, 180, 6, 25, 6, 'vds'], [/chaas|buttermilk/, 60, 3, 5, 2, 'vd'], [/maththo|maththa|shrikhand/, 200, 6, 26, 8, 'vds'],
    // soups
    [/almond soup|badam soup/, 180, 5, 10, 13, 'vnd'], [/paya soup|mutton soup|marag|maraq|mundi soup|moondi soup/, 200, 14, 4, 14, 'm'],
    [/chicken (ball |corn |clear )?soup/, 120, 10, 8, 5, 'c'], [/clear soup|lemon (coriander|grass) soup|tum yum|coriander soup/, 50, 2, 6, 2, 'v'],
    [/cream soup|corn soup|horlicks/, 150, 4, 18, 7, 'vd'], [/soup/, 90, 3, 12, 3, 'v'],
    // sweets
    [/ice cream with|coco(a)? with ice cream/, 260, 4, 34, 12, 'vds'], [/ice ?cream|kulfi|br ice/, 210, 4, 25, 11, 'vds'], [/falood|faludo/, 300, 6, 45, 10, 'vds'],
    [/caramel|custard|pudding/, 220, 6, 32, 7, 'eds'], [/souf+l+e/, 220, 4, 30, 9, 'vds'], [/tiramisu|cheese ?cake|swiss roll|cake|brownie/, 340, 5, 40, 17, 'wdes'],
    [/keri ?ras|^ras$|aam ?ras|rabdi|rabri|firni/, 220, 4, 34, 8, 'vds'],
    [/kunafa|baq?lawa|baklava/, 380, 7, 42, 20, 'wdns'], [/shahi tukda|shaahi tukda|pav (halw|no halwo)/, 380, 7, 45, 19, 'wdns'],
    [/gulab ?ja+m[ou]+n|gulam nabi/, 300, 4, 45, 12, 'vdrs'], [/jalebi/, 300, 2, 50, 11, 'vwrs'], [/malpu(w)?a/, 320, 5, 42, 15, 'wdrs'],
    [/sev (zard|kheer|no zard)/, 330, 5, 55, 10, 'vwns'], [/sheer kh(u|o)rm/, 330, 8, 40, 15, 'vdns'], [/kheer|doodh pak|fateha/, 250, 7, 38, 8, 'vdns'],
    [/(doodi|gajar|carrot|rose) (nu )?doodh|doodi nu pivanu|gajar nu pivanu|fruit nu pivanu/, 220, 6, 30, 8, 'vds'],
    [/(chawal|chaval)( no)? zard|zarda|sodan+u|sholo|shola/, 350, 4, 62, 10, 'vns'],
    [/mal(e|i)edo|malida|chickoli.*sweet/, 380, 6, 50, 17, 'vwds'], [/suji|sooji|rava/, 330, 4, 45, 15, 'vwds'],
    [/halw|halvo|halwo|ladwa|laddu|ladoo|pak\b|lachko|kalamro|thooli|thuli|shakranu|kasak|candy|sweet/, 300, 5, 42, 13, 'vds'],
    [/nukti|boondi(?! salad)/, 250, 3, 35, 11, 'vrs'], [/phool|tameez|mehsoob/, 300, 6, 40, 13, 'ds'],
    // rice
    [/chicken (seekh )?biryani|chicken mandi|mandi biryani|chicken bukhari/, 520, 27, 58, 19, 'c'], [/(mutton )?biryani(?!.*veg)|seekh biryani/, 550, 25, 55, 24, 'm'],
    [/veg(etable)? biryani/, 380, 8, 58, 12, 'v'], [/chicken .*pulav|chicken (fried rice|frid rice)|chicken akhni/, 450, 22, 55, 14, 'c'],
    [/(mutton|gosht).*pulav|akhni pulav|goshtwalo/, 500, 22, 55, 20, 'm'], [/masoor pulav|tuver pulav|chana pulav|mug pulav/, 380, 12, 58, 10, 'v'],
    [/paneer pulav/, 420, 13, 52, 17, 'vd'], [/pulav|fried rice|schezwan rice/, 340, 7, 52, 11, 'v'],
    [/birasta rice/, 280, 5, 45, 9, 'v'], [/butter rice/, 300, 4, 44, 11, 'vd'], [/rice|chawal|bhaat/, 220, 4, 46, 2, 'v'],
    [/khichdi|khichri/, 260, 8, 42, 6, 'v'], [/kh(u)?rdi|kadi|kari$|sarki/, 120, 4, 10, 6, 'vd'],
    // dals
    [/dal gosht|dal goshtl|dal maas|doodi chana dal/, 350, 22, 22, 18, 'm'], [/dal (chawal|bhaat) palidu/, 380, 13, 60, 9, 'v'],
    [/dal makh(a)?ni|butter dal/, 280, 10, 25, 15, 'vd'], [/dal|masoor|lobiya|rajma|chole|chana masala|maas|mass dal|mas dal/, 190, 10, 24, 6, 'v'],
    [/palidu/, 120, 4, 12, 6, 'v'],
    // chicken
    [/chicken.*(fry|fried|65|crispy|kurkure|lollipop)|full fr(y|ied)|fried chicken|al ?baik|nuggets|broast|chicken leg/, 380, 26, 15, 24, 'cr'],
    [/chicken .*(roll|pie|sizzler|steak|pizza)|shawarma|pathani roll/, 420, 24, 35, 20, 'cw'],
    [/chicken (seekh|tikka|kabab|malai|angara|kebab)|cream tikka|malai tikka|shawaya|shavaya|tandoori leg/, 260, 26, 4, 15, 'c'],
    [/chicken (manchurian|chilli)|chilli chicken|honey chicken|chicken honey|hong ?kong|singapuri chicken|orange chicken/, 330, 22, 22, 17, 'cr'],
    [/chicken salad/, 200, 15, 8, 12, 'c'], [/chicken|murg|green chicken|white chicken|crispy|halwan/, 330, 26, 9, 21, 'c'],
    // mutton and fish
    [/mutton (cutlets|kofta)|seekh kabab|seekh|shami|chapli|nargis|kabab|kebab|cutlets?/, 300, 18, 12, 20, 'mr'],
    [/fish|machchi/, 280, 22, 8, 18, 'fr'], [/mutton|gosht|lamb|kari chawal|kit$|keat/, 380, 24, 8, 28, 'm'],
    // vegetables, salads, snacks
    [/malai kofta/, 330, 8, 20, 24, 'vdr'], [/cheese roll/, 280, 8, 28, 15, 'vwdr'], [/manchurian gravy/, 220, 4, 24, 12, 'vr'],
    [/lawabdar/, 380, 24, 8, 28, 'm'], [/khaman|dhokla/, 160, 6, 22, 5, 'v'], [/hummus/, 180, 6, 14, 11, 'vn'], [/kani kela|raw banana/, 180, 2, 28, 7, 'vr'],
    [/^(carrot|gajar|cucumber|kakri|onion|mula|mooli|radish|kothmeer|lemon)$/, 25, 1, 5, 0, 'v'], [/^birasta$/, 100, 1, 8, 7, 'vr'],
    [/paneer/, 330, 15, 10, 25, 'vd'], [/samosa/, 260, 5, 28, 15, 'vwr'], [/spring roll/, 220, 4, 26, 11, 'vwr'], [/bhajiy?a|pakod|bateta vada|vada pav|kachori/, 280, 5, 30, 16, 'vr'],
    [/pav bhaji|ragda|chole bhature|chaat/, 400, 10, 55, 16, 'vw'], [/pizza/, 350, 14, 38, 15, 'vwd'], [/noodles|chopsuey|chop suey|pasta|macaroni(?! salad)/, 380, 10, 55, 13, 'vw'],
    [/dahi (vada|wada)|dahi bundi/, 200, 7, 24, 9, 'vdr'], [/(macaroni|pasta|russian|rasian|coleslaw|ceas(a)?er|sausage).*salad/, 230, 6, 22, 14, 'vd'],
    [/(chana|rajma|moong|mung|kala chana|bhel|corn|aaloo|bateta).*salad|bhel/, 160, 7, 24, 4, 'v'], [/dahi.*salad|salad.*dahi|cucumber dahi/, 110, 5, 10, 5, 'vd'],
    [/tahina/, 150, 4, 6, 12, 'vn'], [/salad|kachumb?er|papad/, 60, 2, 10, 2, 'v'],
    [/korma|navratan/, 280, 6, 20, 20, 'vdn'], [/aaloo|bateta|potato|french fries/, 200, 3, 26, 10, 'v'],
    [/tarkari|bhaji|bhinda|bhindi|gavar|doodi|ringna|began|bharta|bhartu|palak|saag|veg|cabbage|kokam|patra|arvi|hashmo|chickoli/, 170, 4, 18, 9, 'v'],
];

const cache = new Map<string, Nut | null>();
/** the estimate for one dish ("Dal Gosht"), or null when it is not food (salt, water, tissue paper) */
export function nutritionOf(dish: string): Nut | null {
    const key = dish.toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
    if (cache.has(key)) return cache.get(key)!;
    let out: Nut | null;
    if (!key || NONE.test(key)) out = null;
    else {
        const r = RULES.find(x => x[0].test(key));
        out = r ? { kcal: r[1], protein: r[2], carbs: r[3], fat: r[4], tags: [...r[5]].map(c => T[c]) } : { kcal: 180, protein: 5, carbs: 22, fat: 8, tags: [], guess: true };
    }
    cache.set(key, out);
    return out;
}
/** the dishes of a menu line: "Dal Gosht, Jeera Rice" → two; "Cream & Jam" stays one */
export const dishesOf = (line: string) => line.split(/\s*,\s*/).map(x => x.trim()).filter(Boolean);
export type Total = { kcal: number; protein: number; carbs: number; fat: number; dishes: number; guesses: number };
export function totalOf(text: string): Total {
    const t: Total = { kcal: 0, protein: 0, carbs: 0, fat: 0, dishes: 0, guesses: 0 };
    for (const line of text.split('\n')) for (const d of dishesOf(line)) {
        const n = nutritionOf(d); if (!n) continue;
        t.kcal += n.kcal; t.protein += n.protein; t.carbs += n.carbs; t.fat += n.fat; t.dishes++; if (n.guess) t.guesses++;
    }
    return t;
}
export const lineKcal = (line: string) => dishesOf(line).reduce((s, d) => s + (nutritionOf(d)?.kcal ?? 0), 0);
export const fmt = (n: number) => Math.round(n).toLocaleString('en-US');
