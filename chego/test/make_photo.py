# 시험 사진 만들기: 말 옆모습(tools/horse.py 의 점)과 기준 막대를 바늘구멍 사진기로 찍은 것처럼 그린다.
# 출력: test/fixtures/side.jpg, side.json(막대 아래·위·가운데 표시·기갑의 사진 좌표, 참 체고)
import json, math, os, sys
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'tools'))
HERE = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(HERE, '..', 'tools', 'horse.py'), encoding='utf-8').read()
ns = {}
exec(src.split("def path(src):")[0], ns)          # SHAPES 만 읽는다
SH = ns['SHAPES']
def pts(s):
    out = []
    for tok in s.replace('\n', ' ').split(';'):
        tok = tok.strip().rstrip('!')
        if tok: x, y = map(float, tok.split(',')); out.append((x, y))
    return out
W0, H0 = 3000, 2250
f = 2500.0
D = 4.6                     # 휴대폰 → 말 몸 중심면
hc, cx = 1.25, -0.6          # 휴대폰 높이·옆 위치(m): 막대가 사진 가운데쯤
pitch = math.radians(-7.0)  # 아래로 7° 기울여 찍음
roll = math.radians(1.5)
H = 1.584                   # 참 체고
s = H / (240 - 89)          # 그림 단위 → m (기갑 (168,89), 바닥 y=240)
def world(px, py):          # 그림 좌표 → (x, y) m, 기갑 x = 0, 말은 왼쪽(−x)을 봄
    return ((px - 168) * s, (240 - py) * s)
def proj(x, y, z=D):
    X, Y, Z = x - cx, y - hc, z
    cp, sp = math.cos(pitch), math.sin(pitch)
    Y1, Z1 = Y * cp - Z * sp, Y * sp + Z * cp
    cr, sr = math.cos(roll), math.sin(roll)
    X2, Y2 = X * cr + Y1 * sr, -X * sr + Y1 * cr
    return (W0 / 2 + f * X2 / Z1, H0 / 2 - f * Y2 / Z1)
img = Image.new('RGB', (W0, H0), (176, 196, 214))
d = ImageDraw.Draw(img)
# 땅(먼 쪽 지평선까지 사다리꼴)
g = [proj(-9, 0, 40), proj(9, 0, 40), proj(9, 0, 0.9), proj(-9, 0, 0.9)]
d.polygon(g, fill=(150, 128, 96))
for zz in [3, 4, 5, 6, 8, 10, 14]:
    d.line([proj(-6, 0, zz), proj(6, 0, zz)], fill=(138, 117, 88), width=3)
# 뒷다리·앞다리(먼 쪽) → 몸
for key, col in [('farHind', (60, 40, 28)), ('farFront', (60, 40, 28)), ('body', (92, 58, 36))]:
    poly = [proj(*world(px, py)) for px, py in pts(SH[key])]
    d.polygon(poly, fill=col)
# 기준 막대(가슴 앞 가운데, 기갑에서 0.6 m 앞): 1.2 m, 가운데 0.6 m 에 빨간 테이프
L, m, xs = 1.20, 0.60, -0.60
A, B, M = proj(xs, 0), proj(xs, L), proj(xs, m)
d.line([A, B], fill=(250, 250, 245), width=22)
for k in range(0, 12):     # 10 cm 마다 검은 띠
    if k % 2: d.line([proj(xs, k / 10), proj(xs, (k + 1) / 10)], fill=(30, 30, 30), width=22)
t0, t1 = proj(xs, m - 0.012), proj(xs, m + 0.012)
d.line([t0, t1], fill=(220, 30, 40), width=34)
Wp = proj(0, H)
img.save(os.path.join(HERE, 'fixtures', 'side.jpg'), quality=90)
json.dump({'size': [W0, H0], 'A': A, 'B': B, 'M': M, 'W': Wp, 'stickCm': L * 100, 'midCm': m * 100, 'trueCm': H * 100}, open(os.path.join(HERE, 'fixtures', 'side.json'), 'w'), indent=1)
print('side.jpg', os.path.getsize(os.path.join(HERE, 'fixtures', 'side.jpg')), 'bytes; A', A, 'W', Wp)
