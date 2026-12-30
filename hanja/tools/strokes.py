#!/usr/bin/env python3
"""획(필순) 자료 만들기: src/data/24-strokes.js

쓰는 법: python3 tools/strokes.py 자료폴더
  자료폴더 안에 있어야 하는 것(공개 저장소를 받아 둔 것)
    hanja-grade-dataset/hanja.csv    급수표(총획)
    animCJK/graphics{Ko,ZhHant,Ja,ZhHans}.txt   획 중심선(Arphic Public License)
    makemeahanzi-skishore/graphics.txt          획 중심선(Arphic Public License)

획의 중심선만 쓴다. 한국 급수표의 총획과 같은 자료를 고르고, 없으면 한국 꼴로 바꾼다
(초두머리 4획·책받침 점 둘·보일시변·밥식변·者의 점·成의 7획). 자료가 아예 없는 글자는 부분을 모아 만든다.
"""
import csv, json, os, re, sys, unicodedata
SRC = sys.argv[1]; HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '..', 'src', 'data', '24-strokes.js')
N = lambda s: unicodedata.normalize('NFKC', s)
LEVELS = ['8급', '7급Ⅱ', '7급', '6급Ⅱ', '6급', '5급Ⅱ', '5급', '4급Ⅱ', '4급', '3급Ⅱ', '3급', '2급', '1급']
def load(*p):
    d = {}
    for l in open(os.path.join(SRC, *p), encoding='utf-8'):
        if l.strip():
            j = json.loads(l); d[j['character']] = [[tuple(q) for q in m] for m in j['medians']]
    return d
G = {'Ko': load('animCJK', 'graphicsKo.txt'), 'Hant': load('animCJK', 'graphicsZhHant.txt'), 'Ja': load('animCJK', 'graphicsJa.txt'), 'MMH': load('makemeahanzi-skishore', 'graphics.txt'), 'Hans': load('animCJK', 'graphicsZhHans.txt')}
ROWS = [r for r in csv.DictReader(open(os.path.join(SRC, 'hanja-grade-dataset', 'hanja.csv'), encoding='utf-8')) if r['level'] in LEVELS]
OFF = {}
for r in ROWS:
    c = {'煕': '熙'}.get(N(r['hanja']), N(r['hanja'])); OFF[c] = (LEVELS.index(r['level']), int(r['total_strokes']), N(r['radical']))

# ── 한국 꼴로 바꾸기 ──
ends = lambda m: (m[0][0], m[0][1], m[-1][0], m[-1][1])
def flat(m, a=90): x0, y0, x1, y1 = ends(m); return x1 - x0 > a and abs(y1 - y0) < (x1 - x0) * 0.35
def tall(m): x0, y0, x1, y1 = ends(m); return y0 - y1 > 60 and abs(x1 - x0) < (y0 - y1) * 0.75
def yat(m, x):
    for a, b in zip(m, m[1:]):
        if a[0] <= x <= b[0] and b[0] > a[0]: return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0])
    return m[0][1] if x < m[0][0] else m[-1][1]
def cross(h, v):                                    # 세로획 v 가 가로획 h 를 지나는 x
    x = (v[0][0] + v[-1][0]) / 2
    return x if h[0][0] - 20 < x < h[-1][0] + 20 and v[-1][1] - 25 < yat(h, x) < v[0][1] + 25 else None
def grass(ms):                                      # 艹 3획 → 十十 4획
    for i in range(len(ms) - 2):
        h, a, b = ms[i:i + 3]
        if not (flat(h) and tall(a) and tall(b)): continue
        w = h[-1][0] - h[0][0]; xa, xb = cross(h, a), cross(h, b)
        if xa is None or xb is None or xb - xa < w * 0.2 or max(a[0][1] - a[-1][1], b[0][1] - b[-1][1]) > 380: continue
        if not (h[0][0] + w * 0.1 < xa < h[0][0] + w * 0.52 and h[0][0] + w * 0.48 < xb < h[-1][0] - w * 0.05): continue
        mid, g = (xa + xb) / 2, w * 0.035
        L = [p for p in h if p[0] < mid - g] + [(mid - g, yat(h, mid - g))]; R = [(mid + g, yat(h, mid + g))] + [p for p in h if p[0] > mid + g]
        return ms[:i] + [L, a, R, b] + ms[i + 3:]
def grass4(ms):                                     # 丨一一丨 → 一丨一丨
    for i in range(len(ms) - 3):
        a, h, k, b = ms[i:i + 4]
        if tall(a) and flat(h, 40) and flat(k, 40) and tall(b) and h[-1][0] <= k[0][0] + 60 and cross(h, a) is not None and cross(k, b) is not None and abs(yat(h, h[-1][0]) - k[0][1]) < 90: return ms[:i] + [h, a, k, b] + ms[i + 4:]
def walk(ms):                                       # 책받침의 점 하나 → 둘
    if len(ms) < 4: return
    d, z, n = ms[-3:]
    if not (n[-1][0] - n[0][0] > 300 and d[0][1] > d[-1][1] and d[0][0] < d[-1][0] and d[0][0] < n[0][0] + (n[-1][0] - n[0][0]) * 0.45 and len(z) >= 3): return
    k = (n[-1][0] - n[0][0]) / 832; cx, cy = [(d[0][i] + d[-1][i]) / 2 for i in (0, 1)]
    mv = lambda dx, dy: [(cx + (x - cx) * 0.88 + dx * k, cy + (y - cy) * 0.88 + dy * k) for x, y in d]
    return ms[:-3] + [mv(40, 78), mv(-20, -46), z, n]
def show(ms):                                       # 礻 4획 → 示 5획
    if len(ms) > 5 and len(ms[1]) >= 3 and tall(ms[2]) and ms[1][0][0] < 200 and ms[2][0][0] < 420: return G['Ko']['神'][:5] + ms[4:]
def eat(ms):                                        # 飠 8획 → 9획
    if len(ms) > 9 and ms[0][-1][0] < 160: return G['Ko']['飮'][:9] + ms[8:]
def dot(ms):                                        # 者의 점
    for i in range(len(ms) - 4):
        s, v, z = ms[i], ms[i + 1], ms[i + 2]
        if s[0][0] - s[-1][0] > 180 and s[0][1] - s[-1][1] > 180 and tall(v) and len(z) >= 3 and z[-1][1] < z[0][1] and flat(ms[i + 3], 40) and flat(ms[i + 4], 40) and i >= 3 and flat(ms[i - 1]) and tall(ms[i - 2]) and flat(ms[i - 3]):
            top, x0, x1 = max(p[1] for p in z), v[0][0], max(p[0] for p in z); w = x1 - x0; k = w / 240
            q = [(x0 + w * 0.62, top + 92 * k), (x0 + w * 0.80, top + 66 * k), (x0 + w * 0.92, top + 34 * k)]
            return ms[:i + 1] + [q] + ms[i + 1:]
def cheng(ms):                                      # 成의 丁 1획 → 2획
    for i, m in enumerate(ms):
        if i < 6 or True:
            if len(m) >= 4 and i + 1 < len(ms) and ms[i + 1][0][1] > m[0][1] + 150 and ms[i + 1][-1][0] > m[-1][0] + 200 and i >= 2:
                j = max(range(len(m)), key=lambda j: m[j][0] + m[j][1] * 0.6)
                if 0 < j < len(m) - 1: return ms[:i] + [m[:j + 1], m[j:]] + ms[i + 1:]
FIXES = [('초', grass), ('받', walk), ('시', show), ('식', eat), ('점', dot), ('성', cheng)]
def fits(c, ms, n, rad):
    """총획이 n 이 되도록 바꾼 획. 못 하면 None"""
    if len(ms) == n: return ms, ''
    ok = [(k, f) for k, f in FIXES if not (k == '받' and rad != '辵' and c not in '縫蓮蓬蔽巡逆') and not (k == '시' and rad != '示' and c != '視') and not (k == '식' and rad != '食') and not (k == '점' and c not in '者老都著諸暑煮睹躇署曙薯') and not (k == '성' and c not in '成誠盛城晟')]
    todo = [(ms, '')]
    for _ in range(3):
        nxt = []
        for m, t in todo:
            for k, f in ok:
                r = f(m)
                if r is None: continue
                if len(r) == n: return r, t + k
                nxt.append((r, t + k))
        todo = nxt

# ── 자료가 없는 글자: 다른 글자의 부분을 모은다. 글자[부터:까지] 또는 글자[…]@x0,y0,x1,y1(그 칸에 맞춤) ──
MAKE = {l.split('=')[0]: l.split('=')[1] for l in '''癎=病[0:5] 間@330,-60,900,600
塏=地[0:3] 豈@400,-60,950,820
畓=沓[0:4] 田@230,-60,800,400
遝=鰥[11:21]@390,170,900,800 道[9:13]
乭=石@180,230,850,840 乙@150,-60,900,210
旼=明[0:4] 紋[6:10]
磻=砲[0:5] 播[3:15]
裵=裏[0:2]@90,690,940,850 非@200,300,830,680 裏[9:13]
屛=屋[0:3] 倂[2:10]@300,-60,950,600
昺=景[0:4]@270,520,760,830 丙@110,-70,920,470
昞=明[0:4] 柄[4:9]
嚬=呼[0:3]@60,260,240,640 頻@300,-60,960,800
揷=插
晳=皙[0:8] 日@270,-60,760,360
璿=珠[0:4] 濬[3:17]
媤=始[0:3] 思@440,-20,960,780
姸=始[0:3] 硏[5:11]
燁=燈[0:4] 樺[4:15]
鏞=銀[0:8] 傭[2:13]
鈗=銀[0:8] 吮[3:7]
玆=玄@50,-40,480,820 玄@540,-40,970,820
曺=曹
晙=明[0:4] 俊[2:9]
埈=地[0:3] 俊[2:9]
瓚=珠[0:4] 讚[7:26]
埰=地[0:3] 採[3:11]
攄=打[0:3] 濾[3:18]
爀=燈[0:4] 嚇[3:17]
瀅=江[0:3] 瑩@370,-60,960,820
澔=江[0:3] 皓@360,-40,960,800
壎=地[0:3] 燻[4:18]'''.split('\n')}
def box(ms): xs = [p[0] for m in ms for p in m]; ys = [p[1] for m in ms for p in m]; return min(xs), min(ys), max(xs), max(ys)
def into(ms, b):
    a = box(ms); sx = (b[2] - b[0]) / max(1, a[2] - a[0]); sy = (b[3] - b[1]) / max(1, a[3] - a[1])
    return [[(b[0] + (x - a[0]) * sx, b[1] + (y - a[1]) * sy) for x, y in m] for m in ms]
def best(c):
    if c in OFF: return pick(c)[0]
    return next(G[s][c] for s in G if c in G[s])
def make(c):
    if c == '卨':                                   # 卜 + 冂 + 儿 + 口 꼴(11획)
        return [[(500, 850), (500, 700)], [(505, 775), (720, 785)], [(210, 690), (205, 470), (190, 180), (175, -50)], [(215, 660), (500, 680), (800, 690), (800, 300), (795, 10), (740, -40), (660, 0)],
                [(420, 610), (400, 500), (320, 420)], [(590, 620), (595, 480), (620, 440), (720, 450)], [(330, 360), (700, 385)], [(350, 250), (365, 40)], [(355, 240), (510, 255), (655, 262), (640, 50)], [(370, 60), (640, 72)], [(505, 480), (505, 380)]]
    out = []
    for x in MAKE[c].split():
        m = re.match(r'^(.)(?:\[(\d+):(\d+)\])?(?:@([-\d,]+))?$', x); ms = best(m[1])
        if m[2]: ms = ms[int(m[2]):int(m[3])]
        out += into(ms, [float(v) for v in m[4].split(',')]) if m[4] else ms
    if c == '曺':                                   # 曹에서 세로획 하나를 뺀다
        v = [i for i, q in enumerate(out) if tall(q)][:4]
        near = sorted(v, key=lambda i: abs((q := out[i])[0][0] - 512))[:2]
        i, j = sorted(near); x = sum(out[k][0][0] for k in near) / 2
        out[i] = [(x, y) for _, y in out[i]]; del out[j]
    return out
def pick(c):
    lv, n, rad = OFF[c]
    for s in G:
        if c in G[s]:
            r = fits(c, G[s][c], n, rad)
            if r:
                ms, t = r; g = grass4(ms) if '초' not in t else None
                return (g, s + '초순') if g else (ms, s + t)
    if c in MAKE or c == '卨': return make(c), '모음'
    s = min((s for s in G if c in G[s]), key=lambda s: abs(len(G[s][c]) - n)); ms = G[s][c]
    return (grass(ms) if rad == '艸' else None) or ms, s + '≠'

# ── 줄이기: 중심선을 간단히 하고 0~88 칸에 맞춘다 ──
def rdp(p, e):
    if len(p) < 3: return p
    (x0, y0), (x1, y1) = p[0], p[-1]; dx, dy = x1 - x0, y1 - y0; L = (dx * dx + dy * dy) ** 0.5 or 1e-9
    d = [abs(dy * (x - x0) - dx * (y - y0)) / L if L > 1e-6 else ((x - x0) ** 2 + (y - y0) ** 2) ** 0.5 for x, y in p[1:-1]]; i = max(range(len(d)), key=d.__getitem__)
    return rdp(p[:i + 2], e)[:-1] + rdp(p[i + 1:], e) if d[i] > e else [p[0], p[-1]]
ABC = [chr(i) for i in range(33, 127) if chr(i) not in '`\\$"\'']            # 89자
def enc(ms):
    out = []
    for m in ms:
        q = rdp([(x, 900 - y) for x, y in m], 11); s = ''; last = None
        for x, y in q:
            a, b = (max(0, min(88, round(v / 1024 * 88))) for v in (x, y))
            if (a, b) != last: s += ABC[a] + ABC[b]; last = (a, b)
        if len(s) == 2: s += ABC[min(88, a + 1)] + ABC[min(88, b + 1)]
        out.append(s)
    return ' '.join(out)
if __name__ == '__main__':
    lines, kinds = [], {}
    for c in OFF:
        ms, how = pick(c); kinds.setdefault(re.sub(r'^(Ko|Hant|Ja|MMH|Hans)', '', how) or '그대로', []).append(c)
        good = OFF[c][0] <= 6 and how == 'Ko'                          # 필순 문제에 쓸 글자: 8~5급, 바꾸지 않은 한국판 자료
        lines.append(c + ('!' if good else ' ') + enc(ms))
    yak = [y[1] for l in open(os.path.join(HERE, 'yakja.txt'), encoding='utf-8') if not l.startswith('#') for y in l.split() if len(y) == 2 and y[0] in OFF and y[1] not in OFF]
    none = [c for c in dict.fromkeys(yak) if not any(c in G[s] for s in G)]
    for c in dict.fromkeys(yak):
        s = next((s for s in ('Ja', 'Hant', 'MMH', 'Hans') if c in G[s]), None)
        if s: lines.append(c + ' ' + enc(G[s][c]))
    t = '// 만든 파일: tools/strokes.py 가 씀. 손으로 고치지 않는다\n// 한 줄에 한 글자: 글자, 느낌표면 필순 문제에 씀, 획마다 점(x y 한 자씩, 33번 글자부터 0). AnimCJK·Make Me a Hanzi(Arphic Public License)의 것을 2026-12-30 에 중심선만 남겨 줄이고 한국 획수에 맞추어 바꿈\nconst D_STROKES = `' + '\n'.join(lines) + '`;\n'
    assert t.count('`') == 2 and '\\' not in t and '${' not in t
    open(OUT, 'w', encoding='utf-8').write(t); print('글자', len(lines), f'{len(t.encode()) / 1024:.0f}KB')
    for k, v in kinds.items(): print(' ', k, len(v), '' if k == '그대로' else ''.join(v))
    print('  약자 가운데 자료가 없는 것', ''.join(none))
