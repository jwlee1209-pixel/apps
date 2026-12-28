# 읽는 소리(한글 발음의 바탕) 채우기·견주기: pip install pyopenjtalk-plus
#   python3 tools/yomi.py --fill   src/core/30-bank.js·31-bank-trip.js·32-sits.js(꼬리표|일본어||우리말)와 36-lines.js·39-more.js(일본어||우리말)에서 읽는 소리가 빈 줄을 채운다
#   python3 tools/yomi.py          적어 둔 읽는 소리를 모두 다시 뽑아 견주고, 다른 것을 보인다(OK 목록에 든 것은 사람이 보고 정한 것)
#   python3 tools/yomi.py --say 글…  적은 문장만
# 말마디마다 띄우고, 조사는 소리대로(わ·え·お) 적는다. 화면에는 나란히 일본어의 kanaHangul 이 한글로 바꿔 보인다
import os, re, sys, tempfile
import pyopenjtalk
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
FILES = [os.path.join(ROOT, 'src', 'core', f) for f in ('30-bank.js', '31-bank-trip.js', '32-sits.js', '36-lines.js', '39-more.js')]
# 사전이 모르거나 다르게 읽는 말
WORDS = '''種牡馬 シュボバ|種付け料 タネツケリョウ|種付け タネツケ|受胎条件 ジュタイジョウケン|出生条件 シュッショウジョウケン|受胎率 ジュタイリツ|受胎 ジュタイ|不受胎 フジュタイ|空胎 クウタイ|産駒 サンク|母の父 ハハノチチ|繁殖牝馬 ハンショクヒンバ|牝馬 ヒンバ|牡馬 ボバ|仔馬 コウマ|母馬 ハハウマ|当歳 トウサイ|一歳馬 イッサイバ|1歳馬 イッサイバ|離乳 リニュウ|預託料 ヨタクリョウ|初仔 ウイゴ|分娩予定日 ブンベンヨテイビ|上場番号 ジョウジョウバンゴウ|主取り ヌシドリ|馴致 ジュンチ|坂路 ハンロ|追い切り オイキリ|厩舎 キュウシャ|球節 キュウセツ|熱感 ネッカン|引き運動 ヒキウンドウ|検疫 ケンエキ|動物検疫 ドウブツケンエキ|馬主 ウマヌシ|装蹄 ソウテイ|気性 キショウ|血統書 ケットウショ|新馬戦 シンバセン|放牧地 ホウボクチ|税込み ゼイコミ|税抜き ゼイヌキ|宅配便 タクハイビン|現物 ゲンブツ|歩様 ホヨウ|獣医師 ジュウイシ|獣医 ジュウイ|調教師 チョウキョウシ|馬場 ババ|競馬場 ケイバジョウ|競走 キョウソウ|乾燥機 カンソウキ|領収書 リョウシュウショ|指定席 シテイセキ|自由席 ジユウセキ|診断書 シンダンショ|体高 タイコウ|速歩 ハヤアシ|常歩 ナミアシ|駈歩 カケアシ|飼い葉 カイバ|削蹄 サクテイ|入館証 ニュウカンショウ|引換証 ヒキカエショウ|出馬表 シュツバヒョウ|活躍馬 カツヤクバ|近親 キンシン|取り皿 トリザラ|出走取消 シュッソウトリケシ|貸切風呂 カシキリブロ|露天風呂 ロテンブロ|家族風呂 カゾクブロ|御朱印 ゴシュイン|紛失届 フンシツトドケ|盗難届 トウナントドケ|遺失届 イシツトドケ|満タン マンタン|給油口 キュウユコウ'''
def load_words():
    rows = []
    for x in WORDS.replace('\n', '').split('|'):
        w, r = x.split(' ')
        n = len(re.sub('[ァィゥェォャュョ]', '', r))
        rows.append(f'{w},,,-30000,名詞,一般,*,*,*,*,{w},{r},{r},0/{n},*')
    d = tempfile.mkdtemp()
    with open(d + '/w.csv', 'w', encoding='utf8') as f: f.write('\n'.join(rows) + '\n')
    keep, null = os.dup(1), os.open(os.devnull, os.O_WRONLY)      # 사전 만드는 C 코드가 화면을 가득 채운다
    os.dup2(null, 1)
    try: pyopenjtalk.mecab_dict_index(d + '/w.csv', d + '/w.dic')
    finally: os.dup2(keep, 1)
    pyopenjtalk.update_global_jtalk_with_user_dict(d + '/w.dic')
hira = lambda s: ''.join(chr(ord(c) - 0x60) if 'ァ' <= c <= 'ヶ' else c for c in s)
VOW = {**{c: 'ア' for c in 'アカサタナハマヤラワガザダバパャァ'}, **{c: 'イ' for c in 'イキシチニヒミリギジヂビピィ'}, **{c: 'ウ' for c in 'ウクスツヌフムユルグズヅブプュゥ'}, **{c: 'エ' for c in 'エケセテネヘメレゲゼデベペェ'}, **{c: 'オ' for c in 'オコソトノホモヨロヲゴゾドボポョォ'}}
LONG = {'ア': 'ア', 'イ': 'イ', 'ウ': 'ウ', 'エ': 'イ', 'オ': 'ウ'}
def long_out(p):      # トーキョー → トウキョウ
    o = ''
    for c in p: o += LONG.get(VOW.get(o[-1:], ''), 'ー') if c == 'ー' and o else c
    return o
def short_in(r):      # トウキョウ → トーキョー (견주기용)
    o = ''
    for c in r: v = VOW.get(o[-1:], '') if o[-1:] != 'ー' else ''; o += 'ー' if o and (c == v and v in 'アイウエオ' or v == 'エ' and c == 'イ' or v == 'オ' and c == 'ウ') else c
    return o
def read_of(w):       # 사전의 읽기를 쓰되, 숫자처럼 이어지며 소리가 바뀐 것(イッ・サンビャク)은 소리를 따른다
    r, p = w['read'].replace('’', ''), w['pron'].replace('’', '').replace("'", '')
    return r if short_in(r) == short_in(p) or not p or p == '*' else long_out(p)
is_kata = lambda s: re.fullmatch('[ァ-ヺー・]+', s) is not None
# 앞말에 붙는 말: 조사·조동사·접미사. 앞에 붙는 말(お·ご)은 뒷말과 함께
def yomi(text):
    out, hold = [], False
    for w in pyopenjtalk.run_frontend(text):
        s, pos, g1 = w['string'], w['pos'], w['pos_group1']
        if pos == '記号':
            p = {'、': '、', '。': '。', '？': '。', '！': '。', '?': '。'}.get(s, '')
            if p and out: out[-1] += p
            hold = False
            continue
        r = read_of(w)
        if not r or r == '*' : r = s
        r = r.replace('’', '')
        if is_kata(s): r = s
        elif pos == '助詞' and s in ('は', 'へ', 'を', 'には', 'では', 'とは', 'へは'): r = {'は': 'ワ', 'へ': 'エ', 'を': 'オ', 'には': 'ニワ', 'では': 'デワ', 'とは': 'トワ', 'へは': 'エワ'}[s]
        else: r = r if not is_kata(s) else s
        r = r if is_kata(s) else hira(r)
        glue = hold or (out and (pos in ('助詞', '助動詞') or s == 'の' and g1 == '非自立' or g1 in ('接尾',) or (g1 == '数' and out and prev == '数') or s in ('円', 'ん') and prev == '数' or pos == '動詞' and s in ('する', 'し', 'さ', 'せ', 'でき', 'できる', 'できない') and prev_g == 'サ変接続' ))
        if glue: out[-1] += r
        else: out.append(r)
        hold = pos == '接頭詞'
        prev, prev_g = g1, g1
    y = re.sub(r'(わ|も)(?=ありま)', r'\1 ', ' '.join(out)).replace('よろしくおねがい', 'よろしく おねがい').replace('おはなしし ください', 'おはなし ください').replace(' が、', 'が、')
    return re.sub(r'\s+', ' ', y).strip().rstrip('。')
LINE = re.compile(r'^(?![#@/ ])()([^|\n]*[ぁ-んァ-ヺ一-龥][^|\n]*)\|([^|\n]*)\|([^|\n]*[가-힣][^|\n]*)$')      # 36-lines.js·39-more.js 는 꼬리표가 없다
ROW = re.compile(r'^(?![#?!@/ ])([^|\n]*)\|([^|\n]*[ぁ-んァ-ヺ一-龥][^|\n]*)\|([^|\n]*)\|([^|\n]*[가-힣][^|\n]*)$')
OK = {}      # 사람이 정한 것: 일본어 → 읽는 소리
okf = os.path.join(ROOT, 'tools', 'yomi-ok.txt')
if os.path.exists(okf):
    for l in open(okf, encoding='utf8'):
        if '|' in l and not l.startswith('#'): a, b = l.rstrip('\n').split('|')[:2]; OK[a] = b
if __name__ == '__main__':
    load_words()
    if '--say' in sys.argv: print('\n'.join(yomi(x) for x in sys.argv[sys.argv.index('--say') + 1:])); sys.exit()
    fill, n, bad, seen = '--fill' in sys.argv, 0, 0, set()
    for f in FILES:
        if not os.path.exists(f): continue
        lines, row = open(f, encoding='utf8').read().split('\n'), LINE if f.endswith(('36-lines.js', '39-more.js')) else ROW
        for i, l in enumerate(lines):
            m = row.match(l)
            if not m: continue
            tag, ja, y, ko = m.groups()
            n += 1
            want = OK.get(ja) or yomi(ja)
            if fill and not y: lines[i] = (f'{tag}|' if row is ROW else '') + f'{ja}|{want}|{ko}'
            elif y != want and ja not in seen: seen.add(ja); bad += 1; print(f'{ja}\n   적힌 것 {y}\n   뽑은 것 {want}')
        if fill: open(f, 'w', encoding='utf8').write('\n'.join(lines))
    print(f'{n}줄, 다른 것 {bad}개')
    sys.exit(1 if bad else 0)
