# 밤에 듣는 이야기 목소리 만들기: python3 tools/voice.py [이야기 id …] [--voice f,m] [--draft]
#  src/audio/stories.txt·words.txt → src/audio/<목소리>/<id>.webm 과 src/audio/index.json
#  · 목소리: Supertonic 3(Supertone, 코드 MIT·모형 OpenRAIL-M)의 F5(여자)·M3(남자). 사람 목소리를 흉내 낸 합성 목소리라고 앱에 적는다
#  · 한 줄씩 읽히고, 받아쓰기(faster-whisper)로 글과 견주어 빠뜨리거나 잘못 읽은 줄은 다시 읽힌다
#  · 뒤로 갈수록 말이 조금씩 느려지고 작아지고 쉬는 틈이 길어진다
# 필요한 것: pip install supertonic faster-whisper soundfile, ffmpeg(libopus)
import sys, os, re, json, subprocess, hashlib, time, difflib
import numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt, resample_poly
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'audio')
VOICE = {'f': 'F5', 'm': 'M3'}
args = [a for a in sys.argv[1:] if not a.startswith('--')]
pick = next((a.split('=')[1].split(',') for a in sys.argv if a.startswith('--voice=')), ['f', 'm'])
SR = 44100

def stories():
    out = []
    for b in open(os.path.join(ROOT, 'stories.txt'), encoding='utf-8').read().split('\n== ')[1:]:
        head, body = b.split('\n', 1)
        i, title, sub = [x.strip() for x in head.split('|')]
        out.append(dict(id=i, title=title, sub=sub, paras=[p.split('\n') for p in re.split(r'\n\s*\n', body.strip())]))
    return out
def words():
    return [w for l in open(os.path.join(ROOT, 'words.txt'), encoding='utf-8') if not l.startswith('#') for w in l.split()]

from supertonic import TTS
from faster_whisper import WhisperModel
tts = TTS(auto_download=True)
ear = WhisperModel('large-v3-turbo', device='cpu', compute_type='int8', cpu_threads=2)
only = lambda s: re.sub(r'[^가-힣]', '', s)
# 낮은 웅웅거림과 날카로운 치찰음을 덜고, 휴대폰 스피커에서도 들리게 가운데 소리를 조금 올린다
HP = butter(2, 110, 'highpass', fs=SR, output='sos'); MID = butter(1, [900, 3000], 'bandpass', fs=SR, output='sos'); HI = butter(2, 5200, 'highpass', fs=SR, output='sos')
def tone(x): y = sosfilt(HP, x); return y + 0.35 * sosfilt(MID, y) - 0.5 * sosfilt(HI, y)
def trim(x):
    e = np.sqrt(np.convolve(x ** 2, np.ones(441) / 441, 'same')); k = np.where(e > 0.006)[0]
    return x[max(0, k[0] - 2600):min(len(x), k[-1] + 4400)] if len(k) else x[:0]
def level(x, want=0.06):
    e = np.sqrt(np.convolve(x ** 2, np.ones(882) / 882, 'same')); a = x[e > 0.012]
    return x * (want / (np.sqrt((a ** 2).mean()) if len(a) else want))
quiet = lambda s: np.zeros(int(SR * s))
GAP = 0.5
def hear(xs):
    """소리 여럿을 이어 한 번에 받아쓴다(받아쓰기는 짧아도 30초치 시간이 걸린다)"""
    x = np.concatenate([np.concatenate([y / max(1e-6, np.abs(y).max()) * 0.5, np.zeros(int(SR * GAP))]) for y in xs])
    q, _ = ear.transcribe(resample_poly(x, 160, 441).astype(np.float32), language='ko', beam_size=1, condition_on_previous_text=False)
    return only(''.join(t.text for t in q))
def wrong(refs, hyp):
    """이어 읽은 글을 줄마다 견주어 틀린 글자의 비율"""
    ref = ''.join(refs); own = [i for i, r in enumerate(refs) for _ in r]; err = [0] * len(refs)
    for op, a, b, c, d in difflib.SequenceMatcher(None, ref, hyp, autojunk=False).get_opcodes():
        if op == 'equal': continue
        n = max(b - a, d - c)
        for k in range(n): err[own[min(len(own) - 1, min(a + k, max(a, b - 1)))]] += 1
    return [e / max(1, len(r)) for e, r in zip(err, refs)]
bad = []
def read(st, lines, speeds):
    """줄마다 읽히고, 받아쓴 글이 다르거나 빠르기가 튀는 줄은 다시(다섯 번까지) 읽혀 가장 나은 것을 고른다"""
    N = len(lines); ref = [only(l) for l in lines]; best = [None] * N; todo = list(range(N))
    for turn in range(5):
        new = {}
        for j, k in enumerate(todo):
            w, _ = tts.synthesize(lines[k], voice_style=st, lang='ko', speed=speeds[k], total_steps=8); new[k] = trim(np.asarray(w, dtype=np.float64).reshape(-1))
            if not len(new[k]): new[k] = quiet(0.3)
        rate = {k: len(new[k]) / SR * speeds[k] / (len(ref[k]) + 1.6 + 2 * lines[k].count(',')) for k in todo}
        for k in range(N): rate.setdefault(k, best[k][2] if best[k] else 0)
        mid = np.median(list(rate.values())); g = []; sec = 0; groups = []
        for k in todo:
            d = len(new[k]) / SR + GAP
            if g and sec + d > 27: groups.append(g); g = []; sec = 0
            g.append(k); sec += d
        if g: groups.append(g)
        for g in groups:
            for k, e in zip(g, wrong([ref[k] for k in g], hear([new[k] for k in g]))):
                odd = abs(np.log(rate[k] / mid)); s = e + max(0, odd - 0.4)
                if best[k] is None or s < best[k][0]: best[k] = (s, new[k], rate[k], e)
        todo = [k for k in range(N) if best[k][0] > max(0.13, 1.01 / len(ref[k]))]
        print(f'   {turn + 1}번째: 다시 읽힐 줄 {len(todo)}/{N}', flush=True)
        if not todo: break
    bad.extend((lines[k], round(best[k][0], 2)) for k in todo)
    return [b[1] for b in best]
def fade(x, a=0.012, b=0.05):
    x = x.copy(); n = min(len(x) // 2, int(SR * a)); m = min(len(x) // 2, int(SR * b)); x[:n] *= np.linspace(0, 1, n); x[-m:] *= np.linspace(1, 0, m); return x
def render(st, S):
    flat = [(p, i, l) for p in S['paras'] for i, l in enumerate(p)]; N = len(flat); out = [quiet(0.6)]
    body = S['id'] == 'body'; tip = S['id'] in ('breath', 'words')
    prog = [0 if tip else k / max(1, N - 1) for k in range(N)]
    clips = read(st, [l for _, _, l in flat], [(0.8 if tip else 0.78) - 0.06 * q for q in prog])
    for (p, i, l), q, c in zip(flat, prog, clips):
        out.append(fade(level(tone(c))) * 10 ** (-(0 if tip else 5.5) * q / 20))
        last = i == len(p) - 1
        out.append(quiet((1.1 if tip else (4.2 + 2.3 * q if last else 2.6 + 1.6 * q) if body else (2.6 + 2.6 * q if last else 1.15 + 1.45 * q))))
    out.append(quiet(0.5 if tip else 3))
    return np.concatenate(out)
def save(path, x, kbps):
    tmp = path + '.wav'; sf.write(tmp, np.clip(x, -1, 1), SR)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', tmp, '-ac', '1', '-c:a', 'libopus', '-b:a', f'{kbps}k', '-vbr', 'on', '-application', 'audio', path], check=True); os.remove(tmp)

idxf = os.path.join(ROOT, 'index.json'); idx = json.load(open(idxf, encoding='utf-8')) if os.path.exists(idxf) else {'stories': [], 'words': []}
for v in pick:
    st = tts.get_voice_style(voice_name=VOICE[v]); d = os.path.join(ROOT, v); os.makedirs(d, exist_ok=True)
    for S in stories() + [dict(id='wordlist', title='', sub='', paras=[])]:
        if args and S['id'] not in args: continue
        t0 = time.time(); marks = None
        if S['id'] == 'wordlist':      # 낱말들을 한 파일에 이어 담고 저마다의 자리를 적어 둔다
            x = [quiet(0.3)]; marks = []; at = 0.3
            for c in read(st, [w + '.' for w in words()], [0.8] * len(words())):
                y = fade(level(tone(c))) * 0.9; marks.append([round(at, 3), round(len(y) / SR, 3)]); x += [y, quiet(0.35)]; at += len(y) / SR + 0.35
            x = np.concatenate(x)
        else: x = render(st, S)
        f = os.path.join(d, S['id'] + '.webm'); save(f, x, 24)
        b = open(f, 'rb').read(); e = next((q for q in idx['stories'] if q['id'] == S['id']), None)
        if e is None: idx['stories'].append(e := {'id': S['id']})
        e.update(title=S['title'], sub=S['sub'], sec=e.get('sec', {})); e['sec'] = {**e['sec'], v: round(len(x) / SR)}; e['file'] = {**e.get('file', {}), v: {'n': len(b), 'sha': hashlib.sha256(b).hexdigest()[:16]}}
        if marks: e['at'] = {**e.get('at', {}), v: marks}; idx['words'] = words()
        order = [s['id'] for s in stories()] + ['wordlist']; idx['stories'].sort(key=lambda q: order.index(q['id']))
        json.dump(idx, open(idxf, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        print(f"{v} {S['id']}: {len(x) / SR / 60:.1f}분 {len(b) / 1024:.0f}KB, {time.time() - t0:.0f}초 걸림", flush=True)
print('글과 어긋나 보이는 줄', len(bad)); [print('  ', *b) for b in bad]
