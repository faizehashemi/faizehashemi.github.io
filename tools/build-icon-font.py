"""Builds pms/assets/fonts/pms-icons-N.woff: Microsoft's Fluent UI System Icons (MIT) drawn on the code points of the emoji the PMS uses, so every
symbol in the interface is a one-colour line icon in the colour of its text. CSS: pms/app/core/icons.css (family PmsIcons, put first in the font list).
  npm pack @fluentui/svg-icons  → unpack  → python tools/build-icon-font.py <package/icons> <out.woff>
A symbol that is missing here shows as the system's colour emoji: add it to MAP, raise the number in the file name (assets are cached for 30 days)."""
import re, sys, os
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.pens.transformPen import TransformPen
from fontTools.svgLib.path import parse_path
from fontTools.ttLib import newTable
from fontTools.ttLib.tables._c_m_a_p import CmapSubtable
MAP = {
 'receipt':'🧾','checkmark':'✓✔','checkmark_circle':'✅','dismiss':'✕✖✗','dismiss_circle':'❌','arrow_download':'⬇','lock_closed':'🔒','lock_open':'🔓','shield_keyhole':'🔐',
 'key':'🔑','weather_sunny_low':'🌄🌅','weather_moon':'🌙🌃','building_mosque':'🕌🕋','calendar_ltr':'📅','calendar_month':'🗓📆','airplane_landing':'🛬','airplane_take_off':'🛫','airplane':'✈',
 'luggage':'🧳','document_text':'📜📄','person':'👤🧔🧕👷','building':'🏨🏢','question_circle':'❔❓','warning':'⚠','vehicle_bus':'🚌🚍🚐','vehicle_cab':'🚖','vehicle_car':'🚗','vehicle_subway':'🚆',
 'weather_sunny':'☀','edit':'✏✎✍','camera':'📷📸','phone':'📱📲','location':'📍📌','eye':'👁👀','emoji':'🙂😀','hand_left':'🖐✋👋','data_bar_vertical':'📊','data_trending':'📈','people':'👥',
 'clock':'🕒🕘🕗🕝🕕🕰','patient':'🤒','clipboard_task_list_ltr':'📋','broom':'🧹','puzzle_piece':'🧩','settings':'⚙','hourglass':'⏳⌛','search':'🔎🔍','add':'➕','contact_card':'🪪',
 'delete':'🗑','print':'🖨','arrow_left':'⬅','arrow_right':'➡','arrow_up':'⬆','lightbulb':'💡','save':'💾','attach':'📎','library':'📚','clock_alarm':'⏰','chat':'💬','bed':'🛏🛌','showerhead':'🚿🛁',
 'clothes_hanger':'🧺🧥👖🎽🩲🧦👗🩱👚🧣🧶👔','shirt':'👕','window':'🪟','drink_bottle':'🧴','drop':'💧🚰','emoji_angry':'😡','emoji_sad_slight':'🙁','emoji_meh':'😐','emoji_laugh':'😍','calculator':'🧮',
 'person_voice':'🗣','alert_on':'🛎','alert':'🔔','mail':'✉','mail_inbox_arrow_down':'📨📩','flag_checkered':'🏁','beach':'🌴🏖','arrow_repeat_all':'🔁','arrow_sync':'🔄♻','arrow_upload':'📤','arrow_import':'📥',
 'link':'🔗','food':'🍽🍳🍱','box':'📦','archive':'🗄','wrench':'🔧','wrench_screwdriver':'🛠','shield':'🛡','circle_hint':'🕳','call':'📞☎','compass_northwest':'🧭','scales':'⚖','notebook':'📒','money':'💵','wallet':'💰','payment':'💳',
 'door':'🚪','hand_point':'👆👉','number_row':'🔢','tag':'🏷','note_edit':'📝','checkbox_unchecked':'☐','checkbox_checked':'☑','gift':'🆓🎁','folder_open':'🗂','prohibited':'⛔🚫','bot':'🤖','sparkle':'✨🔮','star_emphasis':'✦🎉',
 'book_open':'📖','handshake':'🤝','fire':'🔥','rewind':'⏪','fast_forward':'⏩','next':'⏭','star':'☆','globe':'🌐🌍','navigation':'☰','color':'🎨','image':'🖼','video_clip':'🎬','bookmark_multiple':'📑','tv':'📺','text_t':'🅃',
 'cut':'✂','person_swap':'⚥','food_toast':'🥪🥐','wifi_1':'📶','hand_open_heart':'🤲🙏📿','backspace':'⌫','home':'🏠','bowl_chopsticks':'🍛🍲🥘','drink_coffee':'☕🫖','megaphone_loud':'📢','mountain_trail':'⛰','toilet':'🚽🚾','speaker_2':'🔊',
 'arrow_shuffle':'🔀','cellular_data_1':'📡','alert_urgent':'🚨','sleep':'💤','heart':'🤍❤','bubble_multiple':'🧼','weather_snowflake':'❄','weather_squalls':'💨','flash':'⚡','bug':'🐜','briefcase':'🎒','shopping_bag':'🛍','info':'ℹ','filter':'',
}
FILLED = {'star':'★⭐','circle':'🟡🔵🔴⚪🟢🔹⚫🟠🟣','radio_button':'🔘'}
ALT = {'question_circle':['question_circle'],'toilet':['bathroom','drop'],'mountain_trail':['mountain_trail','mountain_location_top','map'],'bug':['bug']}
def main(src, out):
    def svg(n, style):
        for m in [n] + ALT.get(n, []):
            for size in (20, 24):
                p = os.path.join(src, f'{m}_{size}_{style}.svg')
                if os.path.exists(p): return open(p, encoding='utf-8').read(), size
        raise SystemExit('no icon ' + n)
    UPM = 1000; BOX = 1180; DESC = -215   # the 20-unit box is a little over 1 em, sitting a fifth below the baseline
    glyphs, cmap, adv = {}, {}, {}
    def empty(): return TTGlyphPen(None).glyph()
    glyphs['.notdef'] = empty(); glyphs['vs16'] = empty(); adv['.notdef'] = 500; adv['vs16'] = 0; cmap[0xFE0F] = 'vs16'
    for style, M in (('regular', MAP), ('filled', FILLED)):
        for n, chars in M.items():
            if not chars: continue
            s, size = svg(n, style); k = BOX / size; g = f'{n}.{style}'
            pen = TTGlyphPen(None); t = TransformPen(Cu2QuPen(pen, 1.0, reverse_direction=True), (k, 0, 0, -k, 20, BOX + DESC))
            for d in re.findall(r'<path[^>]*\sd="([^"]+)"', s): parse_path(d, t)
            glyphs[g] = pen.glyph(); adv[g] = BOX + 40
            for c in chars:
                assert ord(c) not in cmap, c; cmap[ord(c)] = g
    fb = FontBuilder(UPM, isTTF=True); fb.setupGlyphOrder(list(glyphs)); fb.setupCharacterMap(cmap); fb.setupGlyf(glyphs)
    fb.setupHorizontalMetrics({g: (adv[g], fb.font['glyf'][g].xMin if hasattr(fb.font['glyf'][g], 'xMin') else 0) for g in glyphs})
    fb.setupHorizontalHeader(ascent=900, descent=-250); fb.setupNameTable({'familyName': 'PmsIcons', 'styleName': 'Regular', 'copyright': 'Fluent UI System Icons, (c) Microsoft Corporation, MIT License'})
    fb.setupOS2(sTypoAscender=900, sTypoDescender=-250, sTypoLineGap=0, usWinAscent=900, usWinDescent=250, sxHeight=500, sCapHeight=700, version=4); fb.setupPost()
    # "⚠️" = character + variation selector 16: the same glyph, so the browser does not go to the colour emoji font
    vs = CmapSubtable.newSubtable(14); vs.platformID = 0; vs.platEncID = 5; vs.language = 0; vs.cmap = {}; vs.uvsDict = {0xFE0F: [(c, None) for c in sorted(cmap) if c != 0xFE0F]}
    fb.font['cmap'].tables.append(vs)
    fb.font.flavor = 'woff'; fb.save(out)
    print(len(cmap), 'characters,', os.path.getsize(out) // 1024, 'KB'); print(', '.join(f'U+{c:X}' for c in sorted(cmap)))
main(*sys.argv[1:])
