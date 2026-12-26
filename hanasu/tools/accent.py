# 높낮이 악센트 뽑기: node tools/export.js 글.json && python3 tools/accent.py 글.json > 보고, 결과는 src/data/accent.js
#  pyopenjtalk-plus(MIT, pip install pyopenjtalk-plus)가 문장에 단 악센트를 박마다의 높낮이(0 낮음·1 높음)로 바꾼다. 기계가 단 것이라 틀릴 수 있다
#  읽기가 우리 가나와 다르면(雨が降ります 를 おりる 로 읽는 식) 그 덩이를 가나로 바꿔 다시 넣는다
import sys, json, re, os
import pyopenjtalk as oj
data = json.load(open(sys.argv[1], encoding='utf8'))
VOW = {'a': 'ア', 'i': 'イ', 'u': 'ウ', 'e': 'エ', 'o': 'オ'}
PH = {}      # 소리(음소) → 히라가나 박
def rows(c, ks):
    for v, k in zip('aiueo', ks):
        if k != '　': PH[(c + v)] = k
rows('', 'あいうえお'); rows('k', 'かきくけこ'); rows('s', 'さ　すせそ'); rows('t', 'た　　てと'); rows('n', 'なにぬねの'); rows('h', 'はひ　へほ'); rows('m', 'まみむめも'); rows('y', 'や　ゆ　よ'); rows('r', 'らりるれろ'); rows('w', 'わ　　　　')
rows('g', 'がぎぐげご'); rows('z', 'ざ　ずぜぞ'); rows('d', 'だ　　でど'); rows('b', 'ばびぶべぼ'); rows('p', 'ぱぴぷぺぽ')
PH.update({'shi': 'し', 'chi': 'ち', 'tsu': 'つ', 'fu': 'ふ', 'ji': 'じ', 'sha': 'しゃ', 'shu': 'しゅ', 'sho': 'しょ', 'she': 'しぇ', 'cha': 'ちゃ', 'chu': 'ちゅ', 'cho': 'ちょ', 'che': 'ちぇ', 'ja': 'じゃ', 'ju': 'じゅ', 'jo': 'じょ', 'je': 'じぇ', 'fa': 'ふぁ', 'fi': 'ふぃ', 'fe': 'ふぇ', 'fo': 'ふぉ', 'ti': 'てぃ', 'di': 'でぃ', 'tu': 'とぅ', 'du': 'どぅ', 'N': 'ん', 'cl': 'っ', 'dyu': 'でゅ', 'wi': 'うぃ', 'we': 'うぇ', 'wo': 'うぉ', 'va': 'ゔぁ', 'vi': 'ゔぃ', 'vu': 'ゔ', 've': 'ゔぇ', 'vo': 'ゔぉ'})
for c, k in {'ky': 'き', 'ny': 'に', 'hy': 'ひ', 'my': 'み', 'ry': 'り', 'gy': 'ぎ', 'by': 'び', 'py': 'ぴ'}.items():
    for v, y in zip('auo', 'ゃゅょ'): PH[c + v] = k + y
def moras(text):
    """글 → [(히라가나 박, 높낮이)]"""
    out, cur, last, prev = [], '', None, None
    for lab in oj.make_label(oj.run_frontend(text)):
        p = re.search(r'-(.+?)\+', lab).group(1)
        if p in ('sil', 'pau'): last = None; continue
        a = re.search(r'/A:(-?\d+)\+(\d+)\+(\d+)', lab); f = re.search(r'/F:(\d+)_(\d+)', lab)
        key = (a.group(2), a.group(3)); n, acc, pos = int(f.group(1)), int(f.group(2)), int(a.group(2))
        if key != last: cur = ''; last = key
        cur += p if p in ('N', 'cl') else p.lower()
        if cur in PH or (cur and cur[-1] in 'aiueo') or p in ('N', 'cl'):
            hi = pos == 1 if acc == 1 else pos > 1 and (acc == 0 or pos <= acc)
            out.append((PH.get(cur, '?' + cur), 1 if hi else 0, pos)); cur = ''
    return out
V = {}
for v, ks in {'a': 'あかさたなはまやらわがざだばぱゃぁ', 'i': 'いきしちにひみりぎじびぴぃ', 'u': 'うくすつぬふむゆるぐずぶぷゅぅ', 'e': 'えけせてねへめれげぜでべぺぇ', 'o': 'おこそとのほもよろごぞどぼぽょぉ'}.items():
    for k in ks: V[k] = v
def norm(ms):      # 긴소리는 앞 모음으로 적힌다 → 모음 이름만 견준다
    out = []
    for k in ms:
        if k == 'ー': out.append('@' + (out[-1][-1] if out else '')); continue
        out.append({'ぢ': 'じ', 'づ': 'ず', 'を': 'お'}.get(k, k))
    r = []
    for i, k in enumerate(out):
        if k[0] == '@': r.append({'a': 'あ', 'i': 'い', 'u': 'う', 'e': 'え', 'o': 'お'}.get(V.get(r[-1][-1], ''), '?') if r else '?')
        else: r.append(k)
    return r
def same(a, b): return len(a) == len(b) and all(x == y or {x, y} in ({'い', 'え'}, {'う', 'お'}) for x, y in zip(a, b))
ACC, bad, fixed = {}, [], []
for s in data['sents']:
    want = norm([m for c in s['ch'] for m in c['mo']]); ok = None
    n = len(s['ch']); T = [c['t'] for c in s['ch']]; tries = [T]
    for i in range(1, n): tries.append(['、'.join([''.join(T[:i]), ''.join(T[i:])])])          # 쉼표로 나눠 보고
    for i in range(n - 1, -1, -1): tries.append([c['kana'] if k == i else c['t'] for k, c in enumerate(s['ch'])])      # 뒤(동사)부터 하나씩 가나로(명사를 가나로 하면 雨 와 飴 가 섞인다)
    tries.append([c['sp'] for c in s['ch']])
    tries.append([c['kana'] for c in s['ch']]); tries.append(['、'.join(c['kana'] for c in s['ch'])])
    for k, t in enumerate(tries):
        got = moras(''.join(t))
        if same(norm([g[0] for g in got]), want): ok = got; break
    if not ok: bad.append((s['text'], ''.join(want), ''.join(g[0] for g in moras(''.join(tries[0]))))); continue
    if k: fixed.append((s['text'], ''.join(t)))
    o, cs = 0, []
    for c in s['ch']: cs.append(''.join(str(ok[o + j][1]) for j in range(len(c['mo'])))); o += len(c['mo'])
    ACC[s['text']] = ' '.join(cs)
print('악센트', len(ACC), '가나로 고쳐 넣음', len(fixed), '못 닮', len(bad))
for x in fixed: print('  고침', *x)
for x in bad: print('  못 닮', *x)
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'data', 'accent.js')
with open(out, 'w', encoding='utf8') as f:
    f.write('// 높낮이 악센트(tools/accent.py 가 만든 것, 손으로 고치지 말 것). 글 → 덩이마다 박의 높낮이: 0 낮음 · 1 높음\n// pyopenjtalk-plus 가 단 것이라 틀릴 수 있다(화면에도 적는다)\nconst ACCENT = ' + json.dumps(ACC, ensure_ascii=False, separators=(',', ':')).replace('","', '",\n"') + ';\n')
