# 한글 발음 표를 만들 때 쓰는 소리표: 낱말 목록(한 줄에 하나) → 소리 기호
#   pip install espeakng-loader phonemizer-fork
#   python3 read-ipa.py de < 낱말 > 낱말.tsv
# 인도네시아어는 e 의 두 소리(에·으)만 필요해서 g2p ID(Apache-2.0)의 낱말 소리 사전 lexicon_id.tsv 에서 찾는다
#   pip download g2p-id-py --no-deps 로 받은 whl 을 풀어  python3 read-ipa.py id lexicon_id.tsv < 낱말 > 낱말.tsv
import re, sys
lang = sys.argv[1]
ws = [w.strip() for w in sys.stdin if w.strip()]
if lang == 'id':
    lex = {}
    for l in open(sys.argv[2], encoding='utf8'):
        w, p = l.rstrip('\n').split('\t')[:2]
        lex.setdefault(w, p.replace(' ', ''))
    E = lambda p: re.sub('[^eə]', '', p)                                         # 그 낱말의 e 들이 차례로 무슨 소리인지
    def look(w):
        if w in lex: return E(lex[w])
        for suf in ('nya', 'lah', 'kah', 'pun', 'kan', 'an', 'ku', 'mu', 'i'):      # 덧붙은 말을 떼고
            if w.endswith(suf) and len(w) > len(suf) + 2:
                r = look(w[:-len(suf)])
                if r is not None: return r
        for pre, e in (('di', ''), ('ku', ''), ('se', 'ə'), ('ke', 'ə'), ('ter', 'ə'), ('ber', 'ə'), ('be', 'ə'), ('memper', 'əə'), ('per', 'ə')):
            if w.startswith(pre) and len(w) > len(pre) + 2:
                r = look(w[len(pre):])
                if r is not None: return e + r
        for pre in ('meng', 'peng', 'meny', 'peny', 'mem', 'pem', 'men', 'pen', 'me', 'pe'):      # me-·pe- 뒤에서 첫소리가 사라진 것까지
            if w.startswith(pre) and len(w) > len(pre) + 2:
                for on in {'meng': ('', 'k'), 'peng': ('', 'k'), 'meny': ('s',), 'peny': ('s',), 'mem': ('', 'p'), 'pem': ('', 'p'), 'men': ('', 't'), 'pen': ('', 't')}.get(pre, ('',)):
                    r = lex.get(on + w[len(pre):])
                    if r is not None: return 'ə' + E(r)
                r = look(w[len(pre):])
                if r is not None: return 'ə' + r
        return None
    for w in ws:
        r = look(w) if 'e' in w else ''
        if r: print(w + '\t' + r)
    sys.exit()
import espeakng_loader
from phonemizer.backend.espeak.wrapper import EspeakWrapper
from phonemizer.backend import EspeakBackend
EspeakWrapper.set_library(espeakng_loader.get_library_path())
EspeakWrapper.set_data_path(espeakng_loader.get_data_path())
out = EspeakBackend({'de': 'de', 'es': 'es-419', 'fr': 'fr-fr', 'it': 'it'}[lang], with_stress=True, language_switch='remove-flags').phonemize(ws, strip=True)
for w, p in zip(ws, out):
    print(w + '\t' + p)
