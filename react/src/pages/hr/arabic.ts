// HRM in Arabic (the EN | عربي switch at the top right of HRM): every word of the HRM page — tabs, buttons, tables, dialogs, pop-ups — and every
// staff name is shown in Arabic, right to left. The page itself stays written in English: this layer replaces the text on screen as React
// draws it (a MutationObserver), so nothing can be missed and switching back restores the English at once.
//   · words: the hand-checked list below first, then /api/hr/i18n — translated once by the AI and kept for everyone (numbers are kept: "Staff (78)"
//     is looked up as "Staff ({n})")
//   · names: each person's name_ar (written by the AI, correctable on Staff ✏️)
type Row = Record<string, any>;

export const CURATED: Record<string, string> = {
    'HRM': 'الموارد البشرية', 'Today': 'اليوم', 'Staff ({n})': 'الموظفون ({n})', 'Staff': 'الموظفون', 'Attendance': 'الحضور', 'Roster': 'الجدول', 'Leave': 'الإجازات', 'Leave ({n})': 'الإجازات ({n})',
    'Tasks': 'المهام', 'Room cleaning': 'تنظيف الغرف', 'Roles': 'الأدوار', 'Settings': 'الإعدادات', 'Access': 'الصلاحيات', 'All': 'الكل', 'Department': 'القسم', 'No department': 'بدون قسم',
    'Housekeeping': 'التدبير المنزلي', 'Mawaid': 'الموائد', 'Saudi': 'السعوديون', 'Staff A': 'الموظفون أ', 'Staff B': 'الموظفون ب', 'Other Employees': 'موظفون آخرون', 'Coaster Driver': 'سائق الكوستر', 'Driver': 'سائق',
    'Kitchen Staff': 'موظفو المطبخ', 'Kitchen': 'المطبخ', 'Maintenance and Bell Desk Staff': 'الصيانة ومكتب الحمالين', 'Laundry Staff': 'المغسلة', 'Saudi Persons': 'السعوديون', 'Security': 'الأمن',
    'Working today': 'يعملون اليوم', 'Came': 'حضروا', 'Late': 'متأخر', 'Absent': 'غائب', 'On leave': 'في إجازة', 'Tasks done': 'المهام المنجزة', 'Refused check-ins': 'تسجيلات مرفوضة',
    'Present': 'حاضر', 'At work': 'في العمل', 'Day off': 'يوم راحة', 'Not yet': 'لم يحضر بعد', 'off today': 'راحة اليوم', 'off': 'راحة',
    'Add staff': 'إضافة موظف', '✏️ Edit': '✏️ تعديل', 'Edit': 'تعديل', 'Save': 'حفظ', 'Cancel': 'إلغاء', 'Delete': 'حذف', 'Close': 'إغلاق', 'Back': 'رجوع', 'Search': 'بحث', 'Add': 'إضافة',
    'Enroll face': 'تسجيل الوجه', 'Re-enroll face': 'إعادة تسجيل الوجه', 'Delete from HRM': 'حذف من الموارد البشرية', 'Show inactive': 'إظهار غير النشطين',
    'From': 'من', 'To': 'إلى', 'Person': 'الموظف', 'Everyone': 'الجميع', 'Day': 'اليوم', 'In': 'دخول', 'Out': 'خروج', 'Worked': 'ساعات العمل', 'Early': 'مبكر', 'Status': 'الحالة', 'Checks': 'ملاحظات',
    'Days': 'الأيام', 'Leave days': 'أيام الإجازة', 'Overtime': 'العمل الإضافي', 'Show late & overtime': 'إظهار التأخير والعمل الإضافي', 'Add a missed punch': 'إضافة بصمة فائتة',
    'Save roster ({n})': 'حفظ الجدول ({n})', 'Copy last week': 'نسخ الأسبوع الماضي', 'usual': 'المعتاد',
    'Add leave': 'إضافة إجازة', 'Approve': 'موافقة', '✔ Approve': '✔ موافقة', 'Reject': 'رفض', 'pending': 'قيد الانتظار', 'approved': 'موافق عليها', 'rejected': 'مرفوضة', 'cancelled': 'ملغاة',
    'annual': 'سنوية', 'sick': 'مرضية', 'emergency': 'طارئة', 'unpaid': 'بدون راتب', 'other': 'أخرى', 'Type': 'النوع', 'Dates': 'التواريخ', 'Reason': 'السبب', 'Annual left': 'المتبقي من السنوية',
    'New task': 'مهمة جديدة', 'From the library': 'من المكتبة', 'To do': 'للتنفيذ', 'Started': 'بدأت', 'Done — check it': 'أنجزت — راجعها', 'Checked ✔': 'تمت المراجعة ✔', 'Who does it': 'من ينفذها',
    'Rooms cleaned': 'غرف نُظفت', 'Signed by the guest': 'وقّعها الضيف', 'Unhappy guests': 'ضيوف غير راضين', 'Room': 'الغرفة', 'By': 'بواسطة', 'Guest': 'الضيف', 'Feedback': 'التقييم',
    'Shifts': 'الورديات', 'Hours': 'الساعات', 'Job roles and their duties': 'الأدوار الوظيفية ومهامها', 'Department by department': 'قسمًا قسمًا', 'people': 'موظفين',
    'Rules': 'القواعد', 'Save settings': 'حفظ الإعدادات', 'Punching machines': 'أجهزة البصمة', 'PMS login': 'دخول النظام', 'HRM role': 'دور الموارد البشرية', 'Departments': 'الأقسام', 'Can': 'يستطيع',
    'Everything': 'كل شيء', 'Loading…': 'جارٍ التحميل…', 'Loading HRM…': 'جارٍ تحميل الموارد البشرية…', 'Staff check-in page': 'صفحة تسجيل الموظفين',
};

const LATIN = /[A-Za-z]/;
const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT', 'CODE', 'SVG', 'NOSCRIPT']);
const ATTRS = ['placeholder', 'title', 'aria-label'];
/** "📸 Enroll face (3)" → lead "📸 ", core "Enroll face ({n})", tail "" and the numbers [3] */
function split(s: string) {
    const m = s.match(/^([^A-Za-z]*?)([A-Za-z][\s\S]*?[A-Za-z.…?!)%]|[A-Za-z])([^A-Za-z]*)$/);
    if (!m) return null;
    const nums: string[] = [];
    const core = m[2].replace(/\d+(?:[.:]\d+)*/g, x => (nums.push(x), '{n}')).replace(/\s+/g, ' ');
    return { lead: m[1], core, tail: m[3], nums };
}

export type ArabicLayer = { stop: () => void };
/**
 * Turns the HRM page (root) and its dialogs / menus / toasts into Arabic until stop(). names: English name → Arabic name.
 * api: the PMS request function (for /api/hr/i18n).
 */
export function startArabic(root: HTMLElement, names: Map<string, string>, api: (m: string, p: string, b?: unknown) => Promise<any>): ArabicLayer {
    const dict: Record<string, string> = { ...CURATED };
    try { Object.assign(dict, JSON.parse(localStorage.getItem('pms_hrm_ar') || '{}')); } catch { /* none kept */ }
    Object.assign(dict, CURATED);
    const texts = new Map<Text, { src: string; out: string }>();
    const attrs = new Map<Element, Record<string, string>>();
    const want = new Set<string>(); let timer: any = 0, stopped = false;

    const tr = (s: string): string | null => {
        if (!LATIN.test(s)) return null;
        const t = s.trim(); if (names.has(t)) return s.replace(t, names.get(t)!);
        const x = split(s); if (!x) return null;
        const k = x.core, n = names.get(k);
        if (n) return x.lead + n + x.tail;
        const v = dict[k] ?? dict[k.replace(/\s*\(\{n\}\)$/, '')];
        if (v === undefined) { want.add(k); queue(); return null; }
        const nums = [...x.nums]; const body = v.replace(/\{n\}/g, () => nums.shift() ?? '');
        return x.lead + body + (dict[k] === undefined && /\(\{n\}\)$/.test(k) ? ` (${x.nums[x.nums.length - 1]})` : '') + x.tail;
    };
    const inScope = (el: Element | null) => !!el && (root.contains(el) || !!el.closest('[role=dialog],[role=alertdialog],[role=menu],[role=listbox],[data-radix-popper-content-wrapper],[data-sonner-toast]'));
    const doText = (node: Text) => {
        const p = node.parentElement; if (!p || SKIP.has(p.tagName) || p.closest('[data-no-tr]') || !inScope(p)) return;
        const cur = node.nodeValue || '', had = texts.get(node);
        if (had && cur === had.out) return;   // our own Arabic
        const out = tr(cur);
        if (out != null && out !== cur) { texts.set(node, { src: cur, out }); node.nodeValue = out; }
    };
    const doAttrs = (el: Element) => {
        if (!inScope(el) || el.closest('[data-no-tr]')) return;
        for (const a of ATTRS) {
            const v = el.getAttribute(a); if (!v) continue;
            const kept = attrs.get(el) || {};
            if (kept[a + ':out'] === v) continue;
            const out = tr(v);
            if (out != null && out !== v) { kept[a] = v; kept[a + ':out'] = out; attrs.set(el, kept); el.setAttribute(a, out); }
        }
        if (el.getAttribute('role') === 'dialog' || el.getAttribute('role') === 'alertdialog') { if (el.getAttribute('dir') !== 'rtl') el.setAttribute('dir', 'rtl'); }
    };
    const walk = (n: Node) => {
        if (n.nodeType === 3) return doText(n as Text);
        if (n.nodeType !== 1) return;
        const el = n as Element; if (SKIP.has(el.tagName)) return;
        doAttrs(el);
        const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
        for (let x = w.nextNode(); x; x = w.nextNode()) x.nodeType === 3 ? doText(x as Text) : doAttrs(x as Element);
    };
    function queue() {
        if (timer || stopped) return;
        timer = setTimeout(async () => {
            timer = 0; const list = [...want].slice(0, 80); want.clear();
            if (!list.length) return;
            try {
                const r = await api('POST', '/api/hr/i18n', { texts: list });
                Object.assign(dict, r.dict || {});
                try { const keep = JSON.parse(localStorage.getItem('pms_hrm_ar') || '{}'); localStorage.setItem('pms_hrm_ar', JSON.stringify({ ...keep, ...r.dict })); } catch { /* not kept */ }
                for (const k of list) if (!(k in dict)) dict[k] = k;   // nothing came back: leave it in English, do not ask again
                if (!stopped) walk(document.body);
            } catch { for (const k of list) dict[k] = k; }
        }, 350);
    }
    void api('GET', '/api/hr/i18n').then(r => { Object.assign(dict, r.dict || {}, CURATED); if (!stopped) walk(document.body); }).catch(() => { /* the kept copy is used */ });

    root.setAttribute('dir', 'rtl'); root.setAttribute('lang', 'ar');
    walk(document.body);
    const mo = new MutationObserver(list => {
        for (const m of list) {
            if (m.type === 'characterData') doText(m.target as Text);
            else if (m.type === 'attributes') doAttrs(m.target as Element);
            else m.addedNodes.forEach(walk);
        }
    });
    mo.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
    return {
        stop() {
            stopped = true; mo.disconnect(); clearTimeout(timer);
            texts.forEach((v, node) => { if (node.nodeValue === v.out) node.nodeValue = v.src; });
            attrs.forEach((v, el) => { for (const a of ATTRS) if (v[a] && el.getAttribute(a) === v[a + ':out']) el.setAttribute(a, v[a]); });
            document.querySelectorAll('[role=dialog][dir=rtl]').forEach(d => d.removeAttribute('dir'));
            root.removeAttribute('dir'); root.removeAttribute('lang');
        },
    };
}
/** English name → Arabic name, for the staff who have one */
export const namesOf = (staff: Row[]) => new Map(staff.filter(s => s.name_ar).map(s => [String(s.name).trim(), String(s.name_ar)]));
