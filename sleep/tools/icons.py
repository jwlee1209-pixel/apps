# 아이콘 만들기: python3 tools/icons.py → src/web/icon.svg, icon-192.png, icon-512.png, icon-maskable-512.png, apple-touch-icon.png
#  쪽빛 밤에 치자빛 초승달, 그 아래 누빈 이불 세 겹. 앱의 ‘밤 띠’와 같은 천·땀이다. pip install cairosvg
import os, cairosvg
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'web')
SKY, MOON, THREAD = '#1B2552', '#F2B83A', '#F6E3B4'
def band(y, up, fill): return f'<path d="M-20 {y}C110 {y - up} 190 {y - up} 270 {y - up * .35:.0f}S430 {y + up * .3:.0f} 532 {y - up * .5:.0f}V540H-20z" fill="{fill}"/><path d="M-8 {y + 34}C110 {y + 34 - up} 190 {y + 34 - up} 270 {y + 34 - up * .35:.0f}S430 {y + 34 + up * .3:.0f} 532 {y + 34 - up * .5:.0f}" fill="none" stroke="{THREAD}" stroke-width="9" stroke-linecap="round" stroke-dasharray="26 22"/>'
ART = ('<path d="M330 86a118 118 0 1 0 74 176 98 98 0 1 1-74-176z" fill="%s"/>' % MOON + band(330, 44, '#4A64A8') + band(400, 38, '#6D86C0') + band(468, 30, '#A9B9DF'))
def svg(rx, k):
    clip = f'<clipPath id="c"><rect width="512" height="512" rx="{rx}"/></clipPath>' if rx else ''
    inner = ART if k == 1 else f'<g transform="translate({256 * (1 - k):.1f} {512 * (1 - k) * .72:.1f}) scale({k})">{ART.replace("540H-20", "900H-20").replace("M-20", "M-120").replace("532", "640")}</g>'
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">{clip}<g' + (' clip-path="url(#c)"' if rx else '') + f'><rect width="512" height="512" fill="{SKY}"/>{inner}</g></svg>'
os.makedirs(ROOT, exist_ok=True)
round_ = svg(112, 1)
open(f'{ROOT}/icon.svg', 'w').write(round_)
for name, size, src in [('icon-192.png', 192, round_), ('icon-512.png', 512, round_), ('icon-maskable-512.png', 512, svg(0, 0.84)), ('apple-touch-icon.png', 180, svg(0, 0.94))]:
    cairosvg.svg2png(bytestring=src.encode(), write_to=f'{ROOT}/{name}', output_width=size, output_height=size)
print('아이콘 완료', os.path.getsize(f'{ROOT}/icon.svg'))
