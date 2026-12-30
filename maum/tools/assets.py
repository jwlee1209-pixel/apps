# 아이콘과 설치 QR 만들기: python3 tools/assets.py → src/web/icon.svg, icon-*.png, apple-touch-icon.png, qr.svg
#  통역 앱들과 같은 짜임(흰 말풍선 = 말이 되기 전, 빛깔 말풍선 ‘가’ = 말). 흰 말풍선에는 외국어 글자 대신 말줄임표가 있다: … 이 ‘가’가 된다
#  바탕은 해 질 녘 창밖(자둣빛 → 노을빛). 글자 모양은 Noto Sans CJK Bold(SIL OFL 1.1)에서 뽑아 길로 넣는다. pip install fonttools cairosvg qrcode
import os, cairosvg, qrcode
from fontTools.ttLib import TTCollection
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.boundsPen import BoundsPen
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'web')
TOP, MID, LOW, LAMP, INK = '#46374F', '#7A4B61', '#B3685F', '#FFE3AE', '#46374F'
F = next(x for x in TTCollection('/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc').fonts if 'KR' in x['name'].getDebugName(1)); GS, CM = F.getGlyphSet(), F.getBestCmap()
def glyph(ch, cx, cy, size):                                         # 글자 상자의 가운데를 (cx, cy) 에
    g = GS[CM[ord(ch)]]; b = BoundsPen(GS); g.draw(b); q = b.bounds; s = min(size / (q[2] - q[0]), size / (q[3] - q[1]))
    p = SVGPathPen(GS, ntos=lambda v: f'{v:.1f}'.rstrip('0').rstrip('.')); g.draw(TransformPen(p, (s, 0, 0, -s, cx - s * (q[0] + q[2]) / 2, cy + s * (q[1] + q[3]) / 2))); return p.getCommands()
def bubble(x, y, w, h, r, right, fill, gap=''):
    tail = f'h-14l2 50 -58 -50h-{w - 2 * r - 72}' if right else f'h-{w - 2 * r - 72}l-58 50 2 -50h-16'
    edge = f' stroke="{gap}" stroke-width="22" stroke-linejoin="round" paint-order="stroke"' if gap else ''
    return f'<path d="M{x + r} {y}h{w - 2 * r}a{r} {r} 0 0 1 {r} {r}v{h - 2 * r}a{r} {r} 0 0 1 -{r} {r}{tail}a{r} {r} 0 0 1 -{r} -{r}v-{h - 2 * r}a{r} {r} 0 0 1 {r} -{r}z" fill="{fill}"{edge}/>'
dots = ''.join(f'<circle cx="{x}" cy="172" r="17" fill="{INK}"/>' for x in (120, 178, 236))
art = bubble(58, 80, 240, 184, 44, False, '#fff') + dots + bubble(212, 228, 234, 180, 44, True, LAMP, MID) + f'<path d="{glyph("가", 330, 318, 112)}" fill="{INK}"/>'
def svg(rx, k):
    inner = art if k == 1 else f'<g transform="translate({256 * (1 - k):.1f} {256 * (1 - k):.1f}) scale({k})">{art}</g>'
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{TOP}"/><stop offset=".55" stop-color="{MID}"/><stop offset="1" stop-color="{LOW}"/></linearGradient></defs><rect width="512" height="512"' + (f' rx="{rx}"' if rx else '') + f' fill="url(#g)"/>{inner}</svg>'
os.makedirs(ROOT, exist_ok=True)
open(f'{ROOT}/icon.svg', 'w').write(svg(112, 1))
for name, size, src in [('icon-192.png', 192, svg(112, 1)), ('icon-512.png', 512, svg(112, 1)), ('icon-maskable-512.png', 512, svg(0, 0.8)), ('apple-touch-icon.png', 180, svg(0, 0.92))]:
    cairosvg.svg2png(bytestring=src.encode(), write_to=f'{ROOT}/{name}', output_width=size, output_height=size)
q = qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_M, border=0); q.add_data('https://jwlee1209-pixel.github.io/apps/maum/?add=home'); q.make(fit=True)
m, d = q.get_matrix(), ''; n = len(m)
for y in range(n):
    x = 0
    while x < n:
        if not m[y][x]: x += 1; continue
        w = 1
        while x + w < n and m[y][x + w]: w += 1
        d += f'M{x + 4} {y + 4}h{w}v1h-{w}z'; x += w
z = n + 8
open(f'{ROOT}/qr.svg', 'w').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {z} {z}" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h{z}v{z}H0z"/><path fill="#2A2230" d="{d}"/></svg>')
print('아이콘·QR 완료')
