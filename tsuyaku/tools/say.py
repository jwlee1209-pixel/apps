# 시험 문장(test/said.txt)을 소리로: python3 tools/say.py [폴더] → 폴더/번호.a.pcm 깨끗한 것, 번호.b.pcm 조금 빠르고 낮은 목소리에 잡음을 섞고 작게 한 것(16kHz 16비트)
#  Open JTalk(pyopenjtalk-plus)의 기본 목소리. 사람 목소리가 아니므로 맞게 들은 몫은 견줄 때만 쓴다
import os, sys, tempfile, numpy as np, pyopenjtalk
from scipy.signal import resample_poly, lfilter
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(tempfile.gettempdir(), 'tsuyaku-said'); os.makedirs(out, exist_ok=True)
def say(t, speed, tone=0):
    x, sr = pyopenjtalk.tts(t, speed=speed, half_tone=tone); return resample_poly(np.asarray(x, dtype=np.float64) / 32768, 1, sr // 16000)
def put(f, x, loud): (np.clip(x / max(1e-6, np.abs(x).max()) * loud, -1, 1) * 32767).astype('<i2').tofile(f)
rows = [l.rstrip('\n').split('|') for l in open(os.path.join(ROOT, 'test', 'said.txt'), encoding='utf-8') if l.strip() and l[0] != '#']
for i, r in enumerate(rows):
    t = r[3] or r[2]; rng = np.random.default_rng(i)
    put(f'{out}/{i}.a.pcm', say(t, 1.0), 0.5)
    x = say(t, 1.15, -3); n = lfilter([1], [1, -0.95], rng.standard_normal(len(x))); lv = np.sqrt((x[np.abs(x) > 0.01] ** 2).mean())
    put(f'{out}/{i}.b.pcm', x + n / np.sqrt((n ** 2).mean()) * lv * 10 ** (-15 / 20), 0.06)      # 말소리보다 15dB 작은 잡음, 아주 작게
print(len(rows), out)
