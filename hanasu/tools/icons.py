# 아이콘 만들기: python3 tools/icons.py  → src/web/icon.svg, icon-192.png, icon-512.png, icon-maskable-512.png, apple-touch-icon.png
#  원고지 한 칸을 말풍선으로 그리고 그 안에 話(말하다), 위에 높낮이 선. 글자 모양은 Noto Sans CJK JP Bold(SIL OFL 1.1)에서 뽑아 길로 넣는다
import os, sys
from fontTools.ttLib import TTCollection
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.boundsPen import BoundsPen
import cairosvg
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'web')
FONT = '/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc'
f = next(x for x in TTCollection(FONT).fonts if 'JP' in x['name'].getDebugName(1)); gs = f.getGlyphSet(); g = gs[f.getBestCmap()[ord('話')]]
b = BoundsPen(gs); g.draw(b); x0, y0, x1, y1 = b.bounds; S = 222 / max(x1 - x0, y1 - y0); cx, cy = 256, 262
p = SVGPathPen(gs, ntos=lambda v: f'{v:.1f}'.rstrip('0').rstrip('.')); g.draw(TransformPen(p, (S, 0, 0, -S, cx - S * (x0 + x1) / 2, cy + S * (y0 + y1) / 2)))
GREEN, PAPER, SHU = '#17614B', '#CDE7D6', '#E4572E'
def art(k=1.0):
    t = f'translate({256 - 256 * k:.1f} {256 - 256 * k:.1f}) scale({k})' if k != 1 else ''
    return (f'<g transform="{t}">' if t else '<g>') + (
        f'<path d="M112 128h288v268H236l-62 58v-58h-62z" fill="#fff" stroke="{GREEN}" stroke-width="24" stroke-linejoin="round"/>'
        f'<path d="{p.getCommands()}" fill="{GREEN}"/>'
        f'<path d="M108 78h208v32" fill="none" stroke="{SHU}" stroke-width="26" stroke-linecap="round" stroke-linejoin="round"/></g>')
svg = lambda r, k=1.0: f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="{r}" fill="{PAPER}"/>{art(k)}</svg>\n'
os.makedirs(ROOT, exist_ok=True)
open(f'{ROOT}/icon.svg', 'w').write(svg(112, 0.92))
for name, size, src in [('icon-192.png', 192, svg(112, 0.92)), ('icon-512.png', 512, svg(112, 0.92)), ('icon-maskable-512.png', 512, svg(0, 0.74)), ('apple-touch-icon.png', 180, svg(0, 0.88))]:
    cairosvg.svg2png(bytestring=src.encode(), write_to=f'{ROOT}/{name}', output_width=size, output_height=size)
print('icons ok', os.path.getsize(f'{ROOT}/icon.svg'))
