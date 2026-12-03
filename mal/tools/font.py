# 브라우저 편집기의 그림(matplotlib)용 한글 글꼴 만들기
#   python3 tools/font.py [원본.ttc] [번호]  →  src/web/mal-font.otf
# 원본: Noto Sans CJK KR Regular (SIL Open Font License 1.1). 한글 음절 11,172자 + 영문·기호만 남기고
# 이름을 'MalKR' 로 바꿔 줄인다(OFL 허용). 라이선스: src/web/mal-font-OFL.txt
import os
import sys

from fontTools import subset
from fontTools.ttLib import TTCollection, TTFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = sys.argv[1] if len(sys.argv) > 1 else '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc'
IDX = int(sys.argv[2]) if len(sys.argv) > 2 else 1     # 1 = Noto Sans CJK KR
OUT = os.path.join(ROOT, 'src', 'web', 'mal-font.otf')

ranges = [
    (0x0020, 0x007E), (0x00A0, 0x00FF),          # 영문·라틴-1 (°·±×÷ 포함)
    (0x2010, 0x206F),                            # 문장 부호(– — ‘ ’ “ ” … ‰)
    (0x2190, 0x21FF), (0x2200, 0x22FF),          # 화살표·수학 기호
    (0x2460, 0x24FF),                            # ①②③
    (0x2500, 0x257F), (0x25A0, 0x25FF),          # 선·도형(■□▲●○)
    (0x2600, 0x26FF),                            # ★☆
    (0x3000, 0x303F),                            # 「」『』〈〉 · 한중일 기호
    (0x3131, 0x318E),                            # ㄱㄴㄷ 호환 자모
    (0x3200, 0x32FF),                            # ㈜ ㉠
    (0x3380, 0x33FF),                            # ㎏ ㎞ ㎡
    (0xAC00, 0xD7A3),                            # 한글 음절 전부
    (0xFF01, 0xFF5E),                            # 전각 영문·기호
]
unicodes = [u for a, b in ranges for u in range(a, b + 1)]

if SRC.lower().endswith(('.ttc', '.otc')):
    font = TTCollection(SRC).fonts[IDX]
else:
    font = TTFont(SRC)

opts = subset.Options()
opts.layout_features = ['kern', 'liga', 'ccmp', 'locl']
opts.name_IDs = ['*']
opts.notdef_outline = True
opts.hinting = False
opts.desubroutinize = False
sub = subset.Subsetter(opts)
sub.populate(unicodes=unicodes)
sub.subset(font)

# 이름 바꾸기 (OFL: 고친 글꼴은 원래 이름을 쓰지 않음)
name = font['name']
for rec in list(name.names):
    if rec.nameID in (1, 16):
        rec.string = 'MalKR'
    elif rec.nameID in (4,):
        rec.string = 'MalKR Regular'
    elif rec.nameID in (3,):
        rec.string = 'MalKR-Regular;subset of Noto Sans CJK KR'
    elif rec.nameID in (6,):
        rec.string = 'MalKR-Regular'
    elif rec.nameID == 2:
        rec.string = 'Regular'
if 'CFF ' in font:
    cff = font['CFF ']
    cff.cff.fontNames = ['MalKR-Regular']
    top = cff.cff.topDictIndex[0]
    for k in ('FullName', 'FamilyName'):
        if hasattr(top, k):
            setattr(top, k, 'MalKR')
os.makedirs(os.path.dirname(OUT), exist_ok=True)
font.save(OUT)
print('글꼴: %s (%.0f KB, %d자)' % (OUT, os.path.getsize(OUT) / 1024, len(unicodes)))
