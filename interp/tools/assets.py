# 아이콘과 설치 QR 만들기: node build.js 를 한 번 돌려 dist/apps.json 이 생긴 뒤  python3 tools/assets.py  → src/web/<폴더>/icon.svg, icon-*.png, apple-touch-icon.png, qr.svg
#  짙은 자막판 바탕 + 흰 말풍선에 그 말의 글자(상대) + 내 빛깔 말풍선에 ‘가’(나). 영어·일본어·중국어 통역 아이콘과 같은 짜임이라 한 묶음으로 보인다
#  글자 모양은 Noto Sans CJK Bold(SIL OFL 1.1)에서 뽑아 길로 넣는다. QR 은 주소가 늘 같아 그림으로 넣어 둔다. pip install fonttools cairosvg qrcode
import json, os, cairosvg, qrcode
from fontTools.ttLib import TTCollection
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.boundsPen import BoundsPen
HERE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
APPS = json.load(open(os.path.join(HERE, 'dist', 'apps.json'), encoding='utf8'))
F = next(x for x in TTCollection('/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc').fonts if 'KR' in x['name'].getDebugName(1)); GS, CM = F.getGlyphSet(), F.getBestCmap()
def glyph(text, cx, cy, size):                                       # 글자 상자의 가운데를 (cx, cy) 에
    x, parts, box = 0, [], [1e9, 1e9, -1e9, -1e9]
    for ch in text:
        g = GS[CM[ord(ch)]]; b = BoundsPen(GS); g.draw(b); q = b.bounds; parts.append((g, x)); box = [min(box[0], x + q[0]), min(box[1], q[1]), max(box[2], x + q[2]), max(box[3], q[3])]; x += g.width
    s = min(size / (box[2] - box[0]), size / (box[3] - box[1])); out = ''
    for g, dx in parts:
        p = SVGPathPen(GS, ntos=lambda v: f'{v:.1f}'.rstrip('0').rstrip('.')); g.draw(TransformPen(p, (s, 0, 0, -s, cx + s * (dx - (box[0] + box[2]) / 2), cy + s * (box[1] + box[3]) / 2))); out += p.getCommands()
    return out
def bubble(x, y, w, h, r, right, fill, gap=''):
    tail = f'h-14l2 50 -58 -50h-{w - 2 * r - 72}' if right else f'h-{w - 2 * r - 72}l-58 50 2 -50h-16'
    edge = f' stroke="{gap}" stroke-width="22" stroke-linejoin="round" paint-order="stroke"' if gap else ''
    return f'<path d="M{x + r} {y}h{w - 2 * r}a{r} {r} 0 0 1 {r} {r}v{h - 2 * r}a{r} {r} 0 0 1 -{r} {r}{tail}a{r} {r} 0 0 1 -{r} -{r}v-{h - 2 * r}a{r} {r} 0 0 1 {r} -{r}z" fill="{fill}"{edge}/>'
for a in APPS:
    root = os.path.join(HERE, 'src', 'web', a['dir']); os.makedirs(root, exist_ok=True); L = a['light']; board, me = L['board'], L['me']
    art = (bubble(68, 80, 240, 184, 44, False, '#fff') + f'<path d="{glyph(a["mark"], 166, 158, 100)}" fill="{board}"/>' + bubble(212, 228, 234, 180, 44, True, me, board) + f'<path d="{glyph("가", 330, 318, 112)}" fill="#fff"/>')
    def svg(rx, k):
        inner = art if k == 1 else f'<g transform="translate({256 * (1 - k):.1f} {256 * (1 - k):.1f}) scale({k})">{art}</g>'
        return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512"' + (f' rx="{rx}"' if rx else '') + f' fill="{board}"/>{inner}</svg>'
    open(f'{root}/icon.svg', 'w').write(svg(112, 1))
    for name, size, src in [('icon-192.png', 192, svg(112, 1)), ('icon-512.png', 512, svg(112, 1)), ('icon-maskable-512.png', 512, svg(0, 0.8)), ('apple-touch-icon.png', 180, svg(0, 0.92))]:
        cairosvg.svg2png(bytestring=src.encode(), write_to=f'{root}/{name}', output_width=size, output_height=size)
    q = qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_M, border=0); q.add_data(f'https://jwlee1209-pixel.github.io/apps/{a["dir"]}/?add=home'); q.make(fit=True)
    m, d = q.get_matrix(), ''; n = len(m)
    for y in range(n):
        x = 0
        while x < n:
            if not m[y][x]: x += 1; continue
            w = 1
            while x + w < n and m[y][x + w]: w += 1
            d += f'M{x + 4} {y + 4}h{w}v1h-{w}z'; x += w
    z = n + 8
    open(f'{root}/qr.svg', 'w').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {z} {z}" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h{z}v{z}H0z"/><path fill="#1c1a19" d="{d}"/></svg>')
print('아이콘·QR', len(APPS), '벌')
