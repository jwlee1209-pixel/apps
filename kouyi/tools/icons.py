# 아이콘 만들기: python3 tools/icons.py → src/web/icon.svg, icon-192.png, icon-512.png, icon-maskable-512.png, apple-touch-icon.png
#  옻칠한 주홍 바탕 + 흰 말풍선 ‘中’(상대) + 청화백자 파랑 말풍선 ‘가’(나). 영어 통역(청록·살구빛)·일본어 통역(보라·풀빛) 아이콘과 같은 짜임이라 짝으로 보인다
#  글자 모양은 Noto Sans CJK Bold(SIL OFL 1.1)에서 뽑아 길로 넣는다. pip install fonttools cairosvg
import os
from fontTools.ttLib import TTCollection
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.boundsPen import BoundsPen
import cairosvg
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'web')
FONT = '/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc'
BOARD, LEAF, INK = '#8E1A20', '#2C62AE', '#FFFFFF'
def glyph(ch, lang, cx, cy, size):
    f = next(x for x in TTCollection(FONT).fonts if lang in x['name'].getDebugName(1)); gs = f.getGlyphSet(); g = gs[f.getBestCmap()[ord(ch)]]
    b = BoundsPen(gs); g.draw(b); x0, y0, x1, y1 = b.bounds; s = size / max(x1 - x0, y1 - y0)
    p = SVGPathPen(gs, ntos=lambda v: f'{v:.1f}'.rstrip('0').rstrip('.')); g.draw(TransformPen(p, (s, 0, 0, -s, cx - s * (x0 + x1) / 2, cy + s * (y0 + y1) / 2)))
    return p.getCommands()
def bubble(x, y, w, h, r, right, fill, gap=''):
    tail = f'h-14l2 50 -58 -50h-{w - 2 * r - 72}' if right else f'h-{w - 2 * r - 72}l-58 50 2 -50h-16'
    edge = f' stroke="{gap}" stroke-width="22" stroke-linejoin="round" paint-order="stroke"' if gap else ''
    return f'<path d="M{x + r} {y}h{w - 2 * r}a{r} {r} 0 0 1 {r} {r}v{h - 2 * r}a{r} {r} 0 0 1 -{r} {r}{tail}a{r} {r} 0 0 1 -{r} -{r}v-{h - 2 * r}a{r} {r} 0 0 1 {r} -{r}z" fill="{fill}"{edge}/>'
ART = (bubble(68, 80, 240, 184, 44, False, '#fff') + f'<path d="{glyph("中", "SC", 174, 170, 118)}" fill="{BOARD}"/>'
       + bubble(212, 228, 234, 180, 44, True, LEAF, BOARD) + f'<path d="{glyph("가", "KR", 330, 318, 116)}" fill="{INK}"/>')
def svg(rx, k):
    inner = ART if k == 1 else f'<g transform="translate({256 * (1 - k):.1f} {256 * (1 - k):.1f}) scale({k})">{ART}</g>'
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512"' + (f' rx="{rx}"' if rx else '') + f' fill="{BOARD}"/>{inner}</svg>'
os.makedirs(ROOT, exist_ok=True)
round_ = svg(112, 1)
open(f'{ROOT}/icon.svg', 'w').write(round_)
for name, size, src in [('icon-192.png', 192, round_), ('icon-512.png', 512, round_), ('icon-maskable-512.png', 512, svg(0, 0.8)), ('apple-touch-icon.png', 180, svg(0, 0.92))]:
    cairosvg.svg2png(bytestring=src.encode(), write_to=f'{ROOT}/{name}', output_width=size, output_height=size)
print('아이콘 완료', os.path.getsize(f'{ROOT}/icon.svg'))
