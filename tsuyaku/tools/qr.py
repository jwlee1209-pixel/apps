# ‘휴대폰에 설치’ QR: python3 tools/qr.py → src/web/qr.svg (컴퓨터 화면에 띄우고 휴대폰 카메라로 비추면 설치 화면이 열린다)
# 주소가 늘 같아 앱 안에서 만들지 않고 그림으로 넣어 둔다. pip install qrcode
import os, qrcode
URL = 'https://jwlee1209-pixel.github.io/apps/tsuyaku/?add=home'
q = qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_M, border=0); q.add_data(URL); q.make(fit=True)
m, n, quiet, d = q.get_matrix(), len(q.get_matrix()), 4, ''
for y in range(n):
    x = 0
    while x < n:
        if not m[y][x]: x += 1; continue
        w = 1
        while x + w < n and m[y][x + w]: w += 1
        d += f'M{x + quiet} {y + quiet}h{w}v1h-{w}z'; x += w
size, out = n + quiet * 2, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'web', 'qr.svg')
open(out, 'w').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {size} {size}" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h{size}v{size}H0z"/><path fill="#1D1626" d="{d}"/></svg>')
print('QR', n, '칸', URL)
