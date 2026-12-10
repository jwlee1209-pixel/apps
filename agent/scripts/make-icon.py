# 길잡이 비서 아이콘: 청록 바탕에 굽은 길과 도착 점
import sys
from PIL import Image, ImageDraw
S = 1024
img = Image.new('RGBA', (S, S), (0, 0, 0, 0))
d = ImageDraw.Draw(img)
d.rounded_rectangle([40, 40, S - 40, S - 40], radius=210, fill=(14, 124, 116, 255))
# 굽은 길(베지어 근사)
def bez(p0, p1, p2, p3, n=80):
    pts = []
    for i in range(n + 1):
        t = i / n
        x = (1-t)**3*p0[0] + 3*(1-t)**2*t*p1[0] + 3*(1-t)*t**2*p2[0] + t**3*p3[0]
        y = (1-t)**3*p0[1] + 3*(1-t)**2*t*p1[1] + 3*(1-t)*t**2*p2[1] + t**3*p3[1]
        pts.append((x, y))
    return pts
path = bez((250, 840), (250, 560), (760, 640), (740, 360))
w = 92
for (x, y) in path:
    d.ellipse([x - w/2, y - w/2, x + w/2, y + w/2], fill=(255, 255, 255, 255))
# 출발 점(작은 원)과 도착 표시(큰 원 + 가운데 점)
d.ellipse([250 - 70, 840 - 70, 250 + 70, 840 + 70], fill=(255, 255, 255, 255))
d.ellipse([250 - 34, 840 - 34, 250 + 34, 840 + 34], fill=(14, 124, 116, 255))
d.ellipse([740 - 150, 300 - 150, 740 + 150, 300 + 150], fill=(255, 196, 61, 255))
d.ellipse([740 - 58, 300 - 58, 740 + 58, 300 + 58], fill=(14, 124, 116, 255))
out = sys.argv[1]
big = img.resize((256, 256), Image.LANCZOS)
big.save(out, sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
img.resize((512, 512), Image.LANCZOS).save(out.replace('.ico', '.png'))
