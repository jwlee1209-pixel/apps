#!/usr/bin/env python3
"""아이콘과 설치 QR 만들기: python3 tools/icons.py 글꼴폴더 → src/web/icon.svg, icon-192.png, icon-512.png, icon-maskable-512.png, apple-touch-icon.png, qr.svg
먹 바탕에 습자지 한 칸, 그 안에 눈 목(目). 목의 가운데 두 획 사이에 붉은 점(권점)이 눈동자가 된다. pip install cairosvg fonttools qrcode"""
import os, sys, cairosvg, qrcode
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.boundsPen import BoundsPen
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'web')
INK, PAPER, GRID, RED = '#1B1D22', '#FAFBF8', '#DDA39C', '#B9252B'
f = instancer.instantiateVariableFont(TTFont(os.path.join(sys.argv[1], 'NotoSerifKR.ttf')), {'wght': 700}); gs = f.getGlyphSet(); g = gs[f.getBestCmap()[ord('目')]]
b = BoundsPen(gs); g.draw(b); x0, y0, x1, y1 = b.bounds; k = 292 / (y1 - y0); cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
p = SVGPathPen(gs, ntos=lambda v: f'{v:.1f}'.rstrip('0').rstrip('.')); g.draw(TransformPen(p, (k * 1.18, 0, 0, -k, 256 - cx * k * 1.18, 256 + cy * k)))
ART = (f'<rect x="76" y="76" width="360" height="360" fill="{PAPER}" stroke="{GRID}" stroke-width="8"/><path d="M256 80v352M80 256h352" stroke="{GRID}" stroke-width="5" stroke-dasharray="14 12" fill="none"/>'
       f'<path d="{p.getCommands()}" fill="{INK}"/><circle cx="256" cy="256" r="31" fill="{PAPER}" stroke="{RED}" stroke-width="15"/>')
def svg(rx, z): return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="{rx}" fill="{INK}"/><g transform="translate({256 * (1 - z):.1f} {256 * (1 - z):.1f}) scale({z})">{ART}</g></svg>'
round_ = svg(108, 1); open(f'{ROOT}/icon.svg', 'w').write(round_)
for name, size, src in [('icon-192.png', 192, round_), ('icon-512.png', 512, round_), ('icon-maskable-512.png', 512, svg(0, .84)), ('apple-touch-icon.png', 180, svg(0, 1))]: cairosvg.svg2png(bytestring=src.encode(), write_to=f'{ROOT}/{name}', output_width=size, output_height=size)
URL = 'https://jwlee1209-pixel.github.io/apps/hanja/?add=home'
q = qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_M, border=0); q.add_data(URL); q.make(fit=True); m, n, quiet, d = q.get_matrix(), len(q.get_matrix()), 4, ''
for y in range(n):
    x = 0
    while x < n:
        if not m[y][x]: x += 1; continue
        w = 1
        while x + w < n and m[y][x + w]: w += 1
        d += f'M{x + quiet} {y + quiet}h{w}v1h-{w}z'; x += w
s = n + quiet * 2; open(f'{ROOT}/qr.svg', 'w').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {s} {s}" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h{s}v{s}H0z"/><path fill="{INK}" d="{d}"/></svg>')
print('아이콘', os.path.getsize(f'{ROOT}/icon.svg'), 'QR', n, '칸', URL)
