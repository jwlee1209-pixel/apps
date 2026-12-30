#!/usr/bin/env python3
"""글꼴 추리기: src/web/*.woff2 와 src/web/fonts.json

쓰는 법: python3 tools/font.py 글꼴폴더
  글꼴폴더 안: NotoSerifKR.ttf · NotoSerifJP.ttf · NotoSerifSC.ttf (굵기를 바꿀 수 있는 것) · SongMyung.ttf   — 모두 google/fonts 저장소의 ofl/ 에서 받음(SIL Open Font License 1.1)
필요: pip install fonttools brotli
한자는 Noto Serif KR 굵기 600 으로 급수 한자와 짜임 글자를 담고, 거기 없는 약자·부분 글자만 JP·SC 에서 가져온다. 제목과 훈음은 송명.
화면 글을 고쳐 송명에 없는 한글이 생기면 다시 돌린다(시험 test/unit.js 가 알려 준다)
"""
import glob, json, os, re, sys
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
from fontTools import subset
DIR = sys.argv[1]; ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); WEB = os.path.join(ROOT, 'src', 'web')
data = ''.join(open(f, encoding='utf-8').read() for f in glob.glob(os.path.join(ROOT, 'src', 'data', '*.js')) if '24-' not in f)
code = ''.join(open(f, encoding='utf-8').read() for d in ('core', 'js') for f in glob.glob(os.path.join(ROOT, 'src', d, '*.js')))
hanja = {c for c in data if '\u2e80' <= c <= '\u2fdf' or '\u3400' <= c <= '\u9fff'} | {c for c in code if '\u3400' <= c <= '\u9fff'}
chars = open(os.path.join(ROOT, 'src', 'data', '10-chars.js'), encoding='utf-8').read().split('`')[1]
hun = {c for l in chars.split('\n') if not l.startswith('#') for c in l.split('|')[1]} | set(open(os.path.join(ROOT, 'src', 'data', '18-parts.js'), encoding='utf-8').read())
hangul = {c for c in hun | set(code) if '\uac00' <= c <= '\ud7a3'} | set('0123456789 .,!?·‘’“”()[]%~/-+—…:급획자') | {c for c in code if c in '○△／'}
def make(src, out, want, wght):
    f = TTFont(os.path.join(DIR, src)); cm = f.getBestCmap(); have = {c for c in want if ord(c) in cm}
    if wght: f = instancer.instantiateVariableFont(f, {'wght': wght})
    o = subset.Options(); o.flavor = 'woff2'; o.layout_features = []; o.hinting = False; o.desubroutinize = True; o.name_IDs = [0, 1, 2, 13, 14]; o.notdef_outline = True
    s = subset.Subsetter(o); s.populate(unicodes=[ord(c) for c in have]); s.subset(f); p = os.path.join(WEB, out); subset.save_font(f, p, o)
    print(f'{out:18} {len(have):5}자 {os.path.getsize(p) / 1024:6.0f}KB'); return have
rng = lambda s: ','.join(f'U+{ord(c):X}' for c in sorted(s))
kr = make('NotoSerifKR.ttf', 'hanja.woff2', hanja, 600)
jp = make('NotoSerifJP.ttf', 'hanja-jp.woff2', hanja - kr, 600)
sc = make('NotoSerifSC.ttf', 'hanja-sc.woff2', hanja - kr - jp, 600)
sm = make('SongMyung.ttf', 'myung.woff2', hangul, None)
json.dump({'jp': rng(jp), 'sc': rng(sc), 'none': ''.join(sorted(hanja - kr - jp - sc)), 'myung': ''.join(sorted(sm))}, open(os.path.join(WEB, 'fonts.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('어느 글꼴에도 없는 글자', ''.join(sorted(hanja - kr - jp - sc)), '| 송명에 없는 한글', ''.join(sorted(hangul - sm)))
