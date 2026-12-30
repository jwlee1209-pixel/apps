#!/usr/bin/env python3
"""급수별 한자·한자어·사자성어·상대어·유의어·약자 자료를 만들어 src/data/*.js 로 쓴다.
쓰는 법: python3 tools/build_data.py <자료 폴더>
자료 폴더에 있어야 하는 것(모두 공개 저장소):
  hanja-grade-dataset/     github.com/rycont/hanja-grade-dataset      한국어문회 급수별 배정한자(대표 훈음·부수·획수)
  korean-dict-nikl/        github.com/spellcheck-ko/korean-dict-nikl  국립국어원 한국어기초사전·표준국어대사전(CC BY-SA 2.0 KR)
  libhangul-libhangul/     github.com/libhangul/libhangul             한자어 빈도(BSD)
  makemeahanzi-skishore/   github.com/skishore/makemeahanzi           글자의 짜임 dictionary.txt(LGPL)
처음 한 번은 사전을 읽느라 1분쯤 걸리고, 그 뒤에는 자료 폴더의 *.jsonl 을 다시 쓴다."""
import sys, os, re, csv, ast, json, math, glob, io, unicodedata, collections
import xml.etree.ElementTree as ET

SRC = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else sys.exit(__doc__)
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '..', 'src', 'data')
P = lambda *a: os.path.join(SRC, *a)
N = lambda s: unicodedata.normalize('NFKC', s)
LEVELS = ['8급', '7급Ⅱ', '7급', '6급Ⅱ', '6급', '5급Ⅱ', '5급', '4급Ⅱ', '4급', '3급Ⅱ', '3급', '2급', '1급', '특급Ⅱ', '특급']
TOP = 12                                            # 1급까지만 싣는다
HANJA = re.compile(r'^[\u3400-\u9fff]+$')
lines = lambda f: [l.rstrip('\n') for l in open(os.path.join(HERE, f), encoding='utf-8') if l.strip() and not l.startswith('#')]

# ── 배정한자 ──
ROW, LV = {}, {}
for r in csv.DictReader(open(P('hanja-grade-dataset', 'hanja.csv'), encoding='utf-8')):
    h = N(r['hanja']); h = '熙' if h == '煕' else h
    ROW[h] = r; LV[h] = LEVELS.index(r['level'])
# 사전과 급수표가 다른 꼴로 적는 같은 글자
VAR = dict(x.split('>') for x in ('絕>絶 奬>獎 姊>姉 煕>熙 郎>郞 柹>柿 妒>妬 葱>蔥 笋>筍 躙>躪 蹸>躪 癇>癎 秘>祕 研>硏 衮>袞 慚>慙 畵>畫 鷰>燕 峰>峯 舖>鋪 椄>接 堙>湮 贋>贗 顏>顔 窗>窓 贊>贊 清>淸 青>靑 户>戶 鬭>鬪 裡>裏 迹>跡 '
  '烟>煙 厨>廚 温>溫 真>眞 為>爲 晉>晋 効>效 册>冊 翻>飜 劒>劍 濶>闊 鑒>鑑 盖>蓋 恆>恒 鄰>隣 並>竝 併>倂 屏>屛 瓶>甁 餅>餠 兎>兔 寃>冤 凉>涼 脉>脈 咒>呪 叙>敍 敘>敍 粮>糧 雞>鷄 鐘>鍾 嘆>歎 豐>豊 砂>沙 麵>麪 姙>妊 烝>蒸 痹>痺 牀>床 讐>讎 '
  '强>強 碁>棋 雕>彫 佈>布 饑>飢 幫>幇 痴>癡 嶽>岳 湧>涌 遯>遁 瞋>嗔 粲>燦 簒>篡 戱>戲 据>據 坂>阪 牆>墻 栢>柏 厖>尨 菴>庵 冢>塚 猪>豬 貍>狸 摹>模 馭>御 顓>專 皜>皓').split())
VAR = {a: b for a, b in VAR.items() if a != b and LV.get(b, 99) <= TOP and LV.get(a, 99) > TOP}
norm = lambda s: ''.join(VAR.get(c, c) for c in N(s))
fits = lambda o, top=TOP: all(LV.get(c, 99) <= top for c in o)
lv = lambda o: max(LV[c] for c in o)

# ── 사전 읽기 ──
def krdict():
    f = P('krdict.jsonl')
    if not os.path.exists(f):
        with open(f, 'w', encoding='utf-8') as out:
            for x in sorted(glob.glob(P('korean-dict-nikl', 'krdict', '*.xml'))):
                raw = re.sub(r'[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]', '', open(x, encoding='utf-8', errors='replace').read())
                raw = re.sub(r'&(?!(amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)', '&amp;', raw)
                raw = re.sub(r'val="(.*?)" ?/>\r?\n', lambda m: 'val="' + m.group(1).replace('<', '&lt;').replace('>', '&gt;').replace('"', '&quot;') + '" />\n', raw)
                for _, el in ET.iterparse(io.BytesIO(raw.encode())):
                    if el.tag != 'LexicalEntry': continue
                    fe = {c.get('att'): c.get('val') for c in el.findall('feat')}; org = fe.get('origin') or ''
                    if re.search(r'[\u3400-\u9fff\uf900-\ufaff]', org):
                        g = lambda e, k: [c.get('val') for c in e.findall('feat') if c.get('att') == k and c.get('val')]
                        out.write(json.dumps({'w': g(el.find('Lemma'), 'writtenForm')[0], 'h': fe.get('homonym_number'), 'pos': fe.get('partOfSpeech'), 'lv': fe.get('vocabularyLevel'), 'o': org,
                            'p': [v for wf in el.findall('WordForm') for v in g(wf, 'pronunciation')],
                            's': [{'d': (g(s, 'definition') or [''])[0], 'ex': [' '.join(g(e, 'example')) for e in s.findall('SenseExample') if g(e, 'type')[:1] == ['문장']],
                                   'rel': [[(g(r, 'type') or [None])[0], (g(r, 'lemma') or [None])[0], (g(r, 'homonymNumber') or [None])[0]] for r in s.findall('SenseRelation')]} for s in el.findall('Sense')]}, ensure_ascii=False) + '\n')
                    el.clear()
    for l in open(f, encoding='utf-8'): yield json.loads(l)
def stdict():
    f = P('stdict.jsonl')
    if not os.path.exists(f):
        with open(f, 'w', encoding='utf-8') as out:
            for x in sorted(glob.glob(P('korean-dict-nikl', 'stdict', '*.xml'))):
                for _, el in ET.iterparse(x):
                    if el.tag != 'item': continue
                    wi = el.find('word_info')
                    ol = [o.findtext('original_language') or '' for o in wi.findall('original_language_info')]
                    if wi.findtext('word_type') == '한자어' or (len(ol) == 2 and ol[1] == '하다'):
                        out.write(json.dumps({'id': el.findtext('target_code'), 'w': re.sub(r'\d+$', '', wi.findtext('word')).replace('-', '').replace('^', ''), 'u': wi.findtext('word_unit'),
                            'o': ''.join(ol), 'p': [p.findtext('pronunciation') for p in wi.findall('pronunciation_info')],
                            's': [{'d': s.findtext('definition') or '', 'cat': [c.findtext('cat') for c in s.findall('cat_info')], 'rel': [[l.findtext('type'), l.findtext('word'), l.findtext('link_target_code')] for l in s.findall('lexical_info')]} for s in wi.iter('sense_info')]}, ensure_ascii=False) + '\n')
                    el.clear()
    for l in open(f, encoding='utf-8'): yield json.loads(l)
print('사전 읽기'); K, S = list(krdict()), list(stdict()); print(' 기초사전 한자어', len(K), '표준국어대사전 한자어와 ‘-하다’', len(S))
FREQ = {}
for l in open(P('libhangul-libhangul', 'data', 'hanja', 'freq-hanjaeo.txt'), encoding='utf-8'):
    a, b = l.rstrip('\n').split(':'); n = int(b) % 1000000; FREQ[norm(a)] = max(FREQ.get(norm(a), 0), n - 100 if n > 115 else 0)
PREF = set(norm(w) for l in lines('pref.txt') for w in l.split())

# ── 낱말 ──
EASY = {'초급': 1, '중급': 2, '고급': 3, '없음': 4}
C = {}
for k in K:
    best = None
    if k['w'].startswith('-') or k['w'].endswith('-'): continue
    for o in k['o'].split('/'):
        o, w, stem = norm(o.strip()), k['w'].replace(' ', ''), False
        if not HANJA.match(o):
            m = re.match(r'^([\u3400-\u9fff]{2,4})(하다|되다|히|스럽다|롭다)$', o)
            if not m: continue
            o, stem = m.group(1), True; w = w[:len(o)]
            if o.endswith('當') and len(o) > 2: continue        # ‘거절당하다’ 꼴
        if 2 <= len(o) <= 4 and len(o) == len(w) and fits(o) and (best is None or lv(o) < best[0]): best = (lv(o), o, w, stem)
    if not best: continue
    _, o, w, stem = best
    r = dict(o=o, w=w, src='k', ez=EASY[k['lv']], d=k['s'][0]['d'], stem=stem, ex=[e for s in k['s'][:2] for e in s['ex']], p=(k['p'] or [''])[0], cat=[], hn=k['h'], kw=k['w'])
    q = C.get((o, w))
    if q is None or (q['stem'] and not stem) or (q['stem'] == stem and r['ez'] < q['ez']): C[o, w] = r
STD, HADA = {}, {}                                  # HADA: ‘영롱(玲瓏)하다’ 꼴의 뜻. 뿌리만 올림말인 ‘영롱’에 붙인다
for s in S:
    raw = norm(s['o'])
    if raw.endswith('하다'): HADA.setdefault((raw[:-2].replace('▽', '').split('/')[0], s['w'][:-2]), s['s'][0]['d']); continue
    for i, o in enumerate(raw.replace('▽', '').split('/')):
        if not HANJA.match(o) or len(o) != len(s['w']) or not 2 <= len(o) <= 5 or not fits(o): continue
        q = STD.get((o, s['w']))
        if q is None or (q['i'] and not i): STD[o, s['w']] = dict(o=o, w=s['w'], src='s', ez=5, d=s['s'][0]['d'], stem=False, ex=[], p=(s['p'] or [''])[0] or '', cat=s['s'][0]['cat'], u=s['u'], i=i, id=s['id'], ds=s['s'])
for k, r in STD.items():
    if len(r['o']) > 4: continue
    if k in C: C[k]['std'] = r; C[k]['p'] = r['p'] or C[k]['p']
    else: C[k] = r
PROPER = {'지명', '인명', '책명', '고유명 일반', '서명'}
for (o, w), r in C.items():
    f = FREQ.get(o, 0); r['f'] = f; r['lv'] = lv(o)
    x = [0, 60, 48, 34, 26, 0][r['ez']] + (9 * math.log10(f + 1) if f else 0) + (40 if o in PREF else 0) - 9 * (len(o) - 2)
    if r['src'] == 's': x -= (8 if PROPER & set(r['cat']) else 3 if r['cat'] else 0) + (10 if r['u'] == '구' else 0) + (5 if r['i'] else 0) + (6 if re.match(r'^(→|=)', r['d']) else 0)
    r['sc'] = x
BY = collections.defaultdict(list)
for r in C.values():
    for c in set(r['o']): BY[c].append(r)
for c in BY: BY[c].sort(key=lambda r: (-r['sc'], r['o']))
PICK = {}
for c, l in LV.items():
    if l > TOP: continue
    own = [r for r in BY[c] if r['lv'] == l]
    got = [r for r in own if r['sc'] >= 20][:8]
    if len(got) < 2: got += [r for r in own if r not in got and r['sc'] >= 8][:2 - len(got)]
    for r in got: PICK[r['o'], r['w']] = r

# 뜻 다듬기: 첫 문장만, 마침표 빼기. 너무 길면 표준국어대사전의 짧은 뜻으로
def tidy(d):
    d = re.sub(r'<[^>]+>', '', d or ''); d = re.sub(r'\s+', ' ', d).strip(); d = re.sub(r'「[^」]*」', '', d)
    d = re.sub(r'\(([^)]*[\u3400-\u9fff][^)]*)\)', '', d)               # 괄호 속 한자
    d = re.sub(r'(‘[^’]*?)\d\d(’)', r'\1\2', d)
    m = re.match(r'^(.*?[가-힣)\]’”])\.(\s|$)', d)
    if m: d = m.group(1)
    return d.replace('|', '/').strip(' .')
GLOSS = {norm(a): b for a, b in (l.split('=', 1) for l in lines('gloss.txt'))}
ROOT = re.compile(r'의 어근$|^(→|=)')
def gloss(r):
    if r['o'] in GLOSS: return GLOSS[r['o']]
    d = tidy(r['d'])
    alt = [a for a in (tidy(x['d']) for x in (r.get('std') or r).get('ds', [])[:2]) if a and not ROOT.search(a)]
    if len(d) > 58:
        c = [a for a in alt if 6 <= len(a) <= 58]
        if c: d = c[0]
    if r['stem'] and alt and len(alt[0]) <= 58: d = alt[0]
    if ROOT.search(d) or not d: d = alt[0] if alt else tidy(HADA.get((r['o'], r['w']), ''))
    return d if len(d) <= 90 else d[:88].rsplit(' ', 1)[0] + '…'
# 예문: 낱말이 한 번만, 토씨 앞에서 끊기는 짧은 문장
JOSA = r'(?=$|[ ,.!?”’]|(?:은|는|이|가|을|를|의|에|도|로|으로|와|과|만|까지|부터|에서|에게|께|처럼|보다|이나|나|이다|이었|였|이라|라고|라는|이란|란|하|했|한|할|함|해|히|되|된|될|됐|돼|적|스러|스럽|로운|롭|로이|들|이며|이고|인|일|임|입)(?![가-힣]*니다만))'
BADG = re.compile(r'성교|성관계|성행위|음부|성기[가를는의 ]|생식기|강간|매춘|목을 매어')                    # 뜻이 이런 낱말은 싣지 않는다
BADX = re.compile(r'자살|성교|성관계|성행위|성기[가를는의 ]|매춘|강간|변태|음란|성폭|추행|시체|시신|토막|목을 매|학대|마약')      # 이런 예문은 고르지 않는다
def sentence(r):
    best = None
    for e in r['ex']:
        e = re.sub(r'\s+', ' ', e).strip()
        if BADX.search(e) or e.count(r['w']) != 1 or not 12 <= len(e) <= 44 or '|' in e or '^' in e: continue
        if not re.search(r'(^|[ “‘(])' + r['w'] + JOSA, e): continue
        s = abs(len(e) - 22) + (6 if re.search(r'(민준|지수|유민|승규|김 |이 씨|박 )', e) else 0)
        if best is None or s < best[0]: best = (s, e)
    return best[1].replace(r['w'], '^', 1) if best else ''
W = sorted(PICK.values(), key=lambda r: (r['lv'], -r['sc'], r['o']))
for r in W: r['g'] = gloss(r); r['sent'] = sentence(r); r['long'] = len(r['p']) > 1 and r['p'][1] == 'ː'
KIND = re.compile(r'^[가-힣]+(과|목|속|강)의 (한해살이|여러해살이|두해살이|낙엽|상록|늘푸른|바닷|민물|포유류|곤충|새|풀|나무|하나|한 )')
W = [r for r in W if r['g'] and not KIND.match(r['g'])]

# ── 첫소리의 길이(표준국어대사전 발음) ──
LEN = collections.defaultdict(lambda: [0, 0])
for s in S:
    o = norm(s['o']).replace('▽', '').replace('하다', '').split('/')[0]
    if not s['o'].endswith('하다') and s['u'] == '단어' and s['p'] and s['p'][0] and len(o) >= 2 and len(o) == len(s['w']) and HANJA.match(o): LEN[o[0]][s['p'][0][1:2] == 'ː'] += 1
def length(c):
    a, b = LEN[c]
    if a + b < 2: return ''
    x = b / (a + b)
    return 'L' if x >= 0.9 else 'S' if x <= 0.03 else 'M'

# ── 글자의 짜임 ──
BASE = dict(x.split('>') for x in '氵>水 氺>水 忄>心 㣺>心 扌>手 龵>手 亻>人 𠆢>人 刂>刀 艹>艸 辶>辵 ⻌>辵 ⻍>辵 灬>火 犭>犬 礻>示 衤>衣 飠>食 釒>金 糹>糸 訁>言 ⺼>肉 罒>网 罓>网 冈>网 爫>爪 攵>攴 耂>老 𧾷>足 牜>牛 ⺮>竹 彐>彐 王>玉 ⺩>玉 月>月 门>門 纟>糸 钅>金 讠>言 饣>食 车>車 贝>貝 见>見 马>馬 鸟>鳥 鱼>魚 青>靑 户>戶 旣>旣 眞>眞 真>眞 争>爭 录>彔 㐄>㐄 兑>兌 吴>吳 奂>奐 呙>咼 囬>回 丬>爿 ⺗>心 ⺳>网 黄>黃 内>內 册>冊 顛>顚 郎>郞 鄉>鄕 虚>虛 既>旣 徴>徵 尚>尙 俞>兪 隽>雋 覀>襾 吕>呂 呈>呈 争>爭 羊>羊 ⺶>羊 𦍌>羊 𤣩>玉 ⺈>刀 肀>聿'.split())
base = lambda c: BASE.get(N(c), N(c))
MMH = {}
for l in open(P('makemeahanzi-skishore', 'dictionary.txt'), encoding='utf-8'):
    j = json.loads(l); MMH[N(j['character'])] = j
SOUND = {h: [N(b[0])[0] for a, b in ast.literal_eval(r['meaning'])] for h, r in ROW.items()}
for l in open(P('libhangul-libhangul', 'data', 'hanja', 'hanja.txt'), encoding='utf-8'):
    x = l.rstrip('\n').split(':')
    if len(x) > 1 and re.match(r'^[가-힣]$', x[0]) and len(x[1]) == 1: SOUND.setdefault(N(x[1]), []).append(x[0]) if N(x[1]) not in ROW else None
HUN0 = {}
for l in open(P('libhangul-libhangul', 'data', 'hanja', 'hanja.txt'), encoding='utf-8'):
    x = l.rstrip('\n').split(':')
    if len(x) > 2 and re.match(r'^[가-힣]$', x[0]) and len(x[1]) == 1 and re.match(r'^[가-힣 ]+ [가-힣]$', x[2].split(',')[0].strip()): HUN0.setdefault(N(x[1]), x[2].split(',')[0].strip())
split = lambda s: ((ord(s) - 0xac00) // 588, (ord(s) - 0xac00) % 588 // 28, (ord(s) - 0xac00) % 28)
FAM = {0: 1, 1: 1, 15: 1, 18: 1, 11: 1, 2: 2, 5: 2, 3: 3, 4: 3, 16: 3, 6: 4, 7: 4, 8: 4, 17: 4, 9: 5, 10: 5, 12: 5, 13: 5, 14: 5}
def near(a, b):                                    # 3 같은 소리, 2 첫소리만 다름, 1 첫소리 갈래와 받침이 같음
    A, B = split(a), split(b)
    if a == b or ({A[0], B[0]} <= {2, 5, 11} and A[1:] == B[1:]): return 3
    if A[1:] == B[1:]: return 2
    return 1 if A[2] == B[2] and FAM.get(A[0]) == FAM.get(B[0]) else 0
COMP = {}
for l in lines('comp.txt'):
    for x in l.split(): a, b = x.split('='); COMP[a] = b
# 나누어 보여도 뜻을 외우는 데 도움이 안 되는 글자
NOCOMP = set('可旁虜裔叩舜商炭廚篡喬生二三父王內下成書晝局典原未往走布脈毒豊冊威屬座華朱甘甚丹丈吏幼耐肯曰丑旨呈熊兢丕禮量讀別所壓寺貳夜乘央史六交充求處舞鳳民萬風建吉赤黃墮監訓就容兵島孝存奔某匹皆巷勿昔侮敏墻敦孰頻暢縣廟睦徹促哥夙龐麾弑勘甦釘岳尖衍奈伊焦舒沓臥')
known = lambda x: LV.get(x, 99) <= TOP or x in '宀疒辵艸广阜邑攴殳歹彳虍网隹豕聿糸彡廴豸耒鬼鹿矢欠舛'      # 배우는 글자나 이름이 익은 부수로만 나눈다
def comp(c):
    """'뜻,소리' 또는 '부분+부분'. 알 수 없으면 빈칸"""
    v = COMP.get(c)
    if v is None and c in MMH:
        j = MMH[c]; e = j.get('etymology') or {}
        if e.get('type') == 'pictophonetic' and e.get('phonetic') and e.get('semantic'):
            v = base(e['semantic']) + ',' + base(e['phonetic'])
        elif e.get('type') == 'pictographic': v = ''
        else:
            d = j['decomposition']
            if len(d) == 3 and d[0] in '⿰⿱⿸⿺⿵⿴⿹⿷⿶⿻' and '？' not in d: v = base(d[1]) + '+' + base(d[2])
    if not v or c in NOCOMP: return ''
    if ',' in v:
        s, p = v.split(',')
        if s == p or c in (s, p): return ''
        if s == '月' and N(ROW[c]['radical']) == '肉': s = '肉'
        if s == '阝': s = N(ROW[c]['radical']) if N(ROW[c]['radical']) in '阜邑' else s
        ps = SOUND.get(p)
        if not ps: return ''
        k = max(near(a, b) for a in SOUND[c] for b in ps)
        return f'{s},{p}{k}' if k else f'{s}+{p}' if known(s) and known(p) and c not in NOCOMP else ''
    a, b = v.split('+')
    if c in (a, b): return ''
    if a == '阝' or b == '阝': return ''
    if a == '月' and N(ROW[c]['radical']) == '肉': a = '肉'
    if b == '月' and N(ROW[c]['radical']) == '肉': b = '肉'
    # 부수가 아닌 쪽의 소리가 글자와 같으면 형성자로 본다: 花 = 艸 + 化(화), 功 = 力 + 工(공)
    r = N(ROW[c]['radical'])
    if r in (a, b) and a != b:
        o = b if r == a else a
        if SOUND.get(o) and max(near(x, y) for x in SOUND[c] for y in SOUND[o]) == 3: return f'{r},{o}3'
    return f'{a}+{b}' if known(a) and known(b) and c not in NOCOMP else ''
CP = {c: comp(c) for c, l in LV.items() if l <= TOP}

# ── 훈음 ──
def hunum(c):
    out = []
    for a, b in ast.literal_eval(ROW[c]['meaning']):
        hs = []
        for h in a:
            h = re.sub(r'\[[^\]]*\]', '', h); h = re.sub(r'\([\u3400-\u9fff]+\)', '', h); h = h.replace('오른(쪽)', '오른').replace('제비(점대)', '제비').replace('버마재비(사마귀)', '버마재비').strip()
            h = re.sub(r'\([^)]*\)', '', h).strip()
            if h and h not in hs: hs.append(h)
        out.append('·'.join(hs) + ' ' + N(re.sub(r'\(.*\)', '', b[0])))
    return '/'.join(out)
NOTE = {}
for l in lines('notes.txt'): a, b = l.split('=', 1); NOTE[a] = b

# ── 외우는 차례: 자주 쓰는 글자부터, 같은 소리 부분을 가진 글자는 이어서 ──
def useful(c): return sum(sorted((r['f'] + [0, 9000, 3000, 600, 100, 0][r['ez']] for r in BY[c] if r['lv'] <= LV[c]), reverse=True)[:6]) or 0
ORDER = []
for l in range(TOP + 1):
    left = sorted((c for c in LV if LV[c] == l), key=lambda c: (-useful(c), c)); seq = []
    while left:
        c = left.pop(0); seq.append(c); v = CP[c]
        if ',' in v:
            p = v.split(',')[1][0]
            for x in [x for x in left if ',' in CP[x] and CP[x].split(',')[1][0] == p][:3]: left.remove(x); seq.append(x)
    ORDER += seq

# ── 사자성어 ──
IDI, own, names = {}, False, []
for l in lines('idioms.txt'):
    if '|' in l: o, w, g = l.split('|'); IDI[norm(o)] = (w, g)
    else: names += l.split()
KI = collections.defaultdict(list)
for (o, w), r in C.items():
    if len(o) == 4: KI[w].append(r)
WANT = {'단금지교': '斷金之交', '동문수학': '同門受學', '망양지탄': '亡羊之歎', '불고이거': '不顧而去', '전심전력': '全心全力', '지동지서': '之東之西'}
lost = []
for w in dict.fromkeys(names):
    rs = [r for r in KI.get(w, []) if w not in WANT or r['o'] == WANT[w]]
    if not rs: lost.append(w); continue
    r = sorted(rs, key=lambda r: -r['sc'])[0]; IDI.setdefault(r['o'], (w, gloss(r)))
idi = lambda g: re.sub(r'(을|를) (비유적으로 )?이르는 말$', '', g)
IDI = {o: (w, idi(g)) for o, (w, g) in IDI.items() if fits(o)}

# ── 상대되는 글자·비슷한 글자, 상대되는 낱말·비슷한 낱말 ──
ALL = {}
for (o, w) in list(STD) + list(C): ALL.setdefault(o, w)
pair, sec = {'opp': [], 'syn': []}, None
for l in lines('pairs.txt'):
    if l.startswith('['): sec = l[1:-1]; continue
    for x in l.split() if sec in pair else ():
        x = norm(x)
        if len(x) == 2 and fits(x) and x in ALL and x not in pair[sec]: pair[sec].append(x)
IDS = {r['id']: r for r in STD.values()}
KW = {(r['kw'], r['hn']): r for r in C.values() if r['src'] == 'k' and not r['stem']}
def wordpairs(kinds, krkinds):
    out = {}
    good = lambda r: r and (r['o'], r['w']) in C and C[r['o'], r['w']]['sc'] >= 20 and 2 <= len(r['o']) <= 3
    for r in STD.values():
        for s in r['ds']:
            for t, w, i in s['rel']:
                q = IDS.get(i)
                if q and re.sub(r'\d+$', '', w or '').replace('-', '').replace('^', '') != q['w']: q = None      # 번호가 다른 올림말을 가리키면 버린다
                if t in kinds and good(r) and good(q) and q['o'] != r['o'] and len(q['o']) == len(r['o']): out[tuple(sorted((r['o'], q['o']), key=lambda o: (lv(o), o)))] = 1
    for k in K:
        r = KW.get((k['w'], k['h']))
        for s in k['s']:
            for t, w, h in s['rel']:
                q = KW.get((w, h or '0'))
                if t in krkinds and good(r) and good(q) and q['o'] != r['o'] and len(q['o']) == len(r['o']): out[tuple(sorted((r['o'], q['o']), key=lambda o: (lv(o), o)))] = 1
    return sorted(out, key=lambda p: (max(lv(p[0]), lv(p[1])), p))
WOPP, WSYN = wordpairs({'반대말'}, {'반대말'}), wordpairs({'비슷한말', '동의어'}, {'유의어'})
# 같은 소리의 다른 낱말로 잘못 이어진 것
WRONG = {'正室-消失', '強國-藥局', '利他-利器', '公金-沙金', '落薦-厭世', '境內-敬畏', '年上-競賣'}
WOPP = [p for p in WOPP if '-'.join(p) not in WRONG and '-'.join(p[::-1]) not in WRONG]
# 비슷한 낱말은 사전의 것이 너무 넓어 tools/pairs.txt 의 [wsyn] 에 고른 것만 쓴다
WSYN = []
for l in lines('pairs.txt'):
    if l.startswith('['): sec = l[1:-1]; continue
    if sec == 'wsyn':
        for x in l.split():
            a, b = (norm(y) for y in x.split('-'))
            if fits(a + b) and a in ALL and b in ALL: WSYN.append((a, b))
            else: print('  비슷한 낱말 가운데 사전에 없는 것', x)
    if sec == 'wopp':
        for x in l.split():
            a, b = (norm(y) for y in x.split('-'))
            if fits(a + b) and a in ALL and b in ALL: WOPP.append((a, b))
            else: print('  상대 낱말 가운데 사전에 없는 것', x)
# 짝에 나오는 낱말은 낱말 자료에도 있어야 뜻을 보일 수 있다
have = {r['o'] for r in W}; more = []
for o in dict.fromkeys(x for p in WOPP + WSYN for x in p):
    if o in have: continue
    r = max((C[k] for k in ((o, w) for w in {ALL[o]}) if k in C), key=lambda r: r['sc'], default=None)
    if r: r['g'] = gloss(r); r['sent'] = sentence(r); r['long'] = len(r['p']) > 1 and r['p'][1] == 'ː'; more.append(r)
# 한자가 같고 소리가 둘인 낱말(年度 연도·년도, 盟誓 맹세·맹서): 하나로 모으고 다른 소리도 답으로 받는다
SOUND1 = {'年度': '연도', '盟誓': '맹세', '琴瑟': '금실'}
DROP = set('縊死 自縊 割腹 飮毒 自刎 性交 交合 强姦 輪姦 賣春 情死 抗卞 男根 夢精 射精 陰莖 陽物 陰囊 陰部 手淫 自慰 媚藥 春藥 和姦 抱主 遊廓 私娼街 娼女'.split()) | {norm(x) for x in '强姦 強姦'.split()}
def merge(rows):
    by = collections.OrderedDict()
    for r in rows:
        if r['o'] not in DROP and not BADG.search(r['g']): by.setdefault(r['o'], []).append(r)
    for o, L in by.items():
        if len(L) > 1:
            L.sort(key=lambda r: (r['w'] != SOUND1.get(o, r['w']), '원말' in r['g'], r['ez'], -r['sc'])); L[0]['alt'] = [r['w'] for r in L[1:]]
            if not L[0].get('sent'): L[0]['sent'] = next((r['sent'] for r in L[1:] if r.get('sent')), '')
    return [L[0] for L in by.values()]
# 손으로 적은 낱말(tools/words.txt): 사전에 다른 꼴로만 있거나 이름에만 쓰는 글자
for l in lines('words.txt'):
    o, w, z, g = l.split('|'); o = norm(o)
    if not fits(o) or len(o) != len(w): print('  words.txt 가운데 급수 밖 글자나 소리 수가 다른 것', l); continue
    for a, b in zip(o, w):
        if not any(near(x, b) == 3 for x in SOUND[a]): print('  words.txt 소리 확인', l, a, SOUND[a])
    if o in have or any(r['o'] == o for r in more): print('  words.txt 이미 있음', o); continue
    more.append(dict(o=o, w=w, ez=int(z), g=g, sent='', long=False, sc=70, lv=lv(o)))
W = sorted(merge(W + [r for r in more if r['g']]), key=lambda r: (r['lv'], -r['sc'], r['o'])); have = {r['o'] for r in W}
WOPP, WSYN = ([p for p in L if p[0] in have and p[1] in have] for L in (WOPP, WSYN))
YAK = [y for l in lines('yakja.txt') for y in l.split() if len(y) == 2 and LV.get(y[0], 99) <= TOP and y[0] != y[1]]
ALIKE = []
for l in lines('alike.txt'):
    for g in l.split():
        g = ''.join(dict.fromkeys(c for c in norm(g) if LV.get(c, 99) <= TOP))
        if len(g) > 1 and g not in ALIKE: ALIKE.append(g)

# ── 쓰기 ──
os.makedirs(OUT, exist_ok=True)
MADE = '// 만든 파일: tools/build_data.py 가 씀. 손으로 고치지 않는다'
def put(f, *parts):
    t = MADE + '\n' + '\n'.join(parts) + '\n'
    assert '`' not in ''.join(p.split('`', 1)[1].rsplit('`', 1)[0] for p in parts if '`' in p) and '${' not in t and '\\' not in t, f
    open(os.path.join(OUT, f), 'w', encoding='utf-8').write(t); print(f' {f:16} {len(t.encode())/1024:7.0f}KB')
def bylevel(rows, level, text):
    out, now = [], None
    for r in rows:
        if level(r) != now: now = level(r); out.append(f'#{now}')
        out.append(text(r))
    return '\n'.join(out)
put('10-chars.js', '// 글자|훈음|부수와 총획|첫소리 길이(L 긺·S 짧음·M 둘 다)|짜임(뜻 부분,소리 부분과 닮은 정도 / 부분+부분)|풀이. #숫자는 급수(0=8급 … 12=1급), 차례는 외우는 차례',
    'const D_CHARS = `' + bylevel(ORDER, lambda c: LV[c], lambda c: '|'.join([c, hunum(c), N(ROW[c]['radical']) + str(int(ROW[c]['total_strokes'])), length(c), CP[c], NOTE.get(c, '') if re.sub(r'[ ,·/]', '', NOTE.get(c, '')) != re.sub(r'[ ,·/]', '', hunum(c)) else '']).rstrip('|')) + '`;')
put('12-words.js', '// 한자어|소리(다른 소리)|쉬운 정도(1 쉬움 … 5 사전에만)와 첫소리 긺(L)|뜻|예문(^ 자리에 낱말). 뜻과 예문은 국립국어원 사전(CC BY-SA 2.0 KR)에서 가려 뽑아 줄인 것',
    'const D_WORDS = `' + bylevel(W, lambda r: r['lv'], lambda r: f"{r['o']}|{','.join([r['w']] + r.get('alt', []))}|{r['ez']}{'L' if r['long'] else ''}|{r['g']}|{r['sent']}".rstrip('|')) + '`;')
I = sorted(IDI, key=lambda o: (lv(o), -C[o, IDI[o][0]]['sc'] if (o, IDI[o][0]) in C else 0, o))
put('14-idioms.js', '// 사자성어|소리|뜻(국립국어원 사전에서 가려 뽑음)', 'const D_IDIOMS = `' + bylevel(I, lv, lambda o: f'{o}|{IDI[o][0]}|{IDI[o][1]}') + '`;')
one = lambda L: ' '.join(x + ALL[x] for x in sorted(L, key=lambda x: (lv(x), L.index(x))))
put('16-pairs.js', '// 상대되는 글자·뜻이 비슷한 글자(이어 쓴 낱말과 그 소리), 상대되는 낱말·비슷한 낱말, 약자, 모양이 비슷한 글자', 'const D_OPP = `' + one(pair['opp']) + '`;', 'const D_SYN = `' + one(pair['syn']) + '`;',
    'const D_WOPP = `' + ' '.join('-'.join(p) for p in WOPP) + '`;', 'const D_WSYN = `' + ' '.join('-'.join(p) for p in WSYN) + '`;', 'const D_YAK = `' + ' '.join(YAK) + '`;', 'const D_ALIKE = `' + ' '.join(ALIKE) + '`;')
# 짜임에 나오는 부분 가운데 배정한자가 아닌 것의 훈음
RADS = {}
for l in open(os.path.join(HERE, 'radicals.txt'), encoding='utf-8'):
    if '=' in l and not l.startswith('#'): a, b = l.rstrip('\n').split('=', 1); RADS[a] = b
parts = sorted({x for v in CP.values() if v for x in re.sub(r'\d$', '', v).replace('+', ',').split(',')} - {c for c in LV if LV[c] <= TOP} - set(RADS))
nm = lambda x: hunum(x).split('/')[0] if x in ROW else HUN0.get(x) or ('– ' + SOUND[x][0] if x in SOUND else '')
put('18-parts.js', '// 부수의 이름, 그리고 급수 밖 글자인 부분의 훈음(한국어문회 급수표·libhangul)', 'const D_RADS = `' + '\n'.join(f'{a}|{b}' for a, b in RADS.items()) + '`;', 'const D_PARTS = `' + '\n'.join(f'{x}|{nm(x)}' for x in parts if nm(x)) + '`;')
json.dump({'words': len(W), 'idioms': len(IDI)}, sys.stdout); print()
print('성어로 못 찾음', ' '.join(lost)); cnt = collections.Counter(r['lv'] for r in W); print('급수별 낱말', [cnt[i] for i in range(13)], '예문', sum(bool(r['sent']) for r in W))
cnt = collections.Counter(lv(o) for o in IDI); print('급수별 성어', [cnt[i] for i in range(13)]); print('상대', len(pair['opp']), '유의', len(pair['syn']), '상대 낱말', len(WOPP), '비슷한 낱말', len(WSYN), '약자', len(YAK), '닮은 묶음', len(ALIKE))
cnt = collections.Counter('형성' if ',' in v else '모임' if v else '없음' for v in CP.values()); print('짜임', dict(cnt)); few = [c for c in ORDER if sum(c in r['o'] for r in W) < 2]; print('낱말이 둘보다 적은 글자', len(few), ''.join(few))
