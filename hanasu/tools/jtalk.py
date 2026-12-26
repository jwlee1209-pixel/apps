# 시험에 쓸 일본어 소리: python3 tools/jtalk.py 목록.json 폴더  — 목록 [{ id, parts: [글…], gap 덩이 사이 쉼(초), speed }] → 폴더/id.pcm (16kHz 16비트)
#  Open JTalk(pyopenjtalk-plus)의 기본 목소리. parts 가 여럿이면 따로 읽혀 gap 만큼 띄워 잇는다(덩이마다 쉬며 말하는 초보 흉내)
import json, os, sys, numpy as np, pyopenjtalk
from scipy.signal import resample_poly
items = json.load(open(sys.argv[1], encoding='utf-8')); out = sys.argv[2]; os.makedirs(out, exist_ok=True)
def say(t, speed):
    x, sr = pyopenjtalk.tts(t, speed=speed); x = resample_poly(np.asarray(x, dtype=np.float64) / 32768, 1, sr // 16000)
    r = np.abs(x) > 0.004; i = np.argmax(r); j = len(x) - np.argmax(r[::-1]); return x[max(0, i - 800):j + 800]
for it in items:
    f = os.path.join(out, it['id'] + '.pcm')
    if os.path.exists(f): continue
    gap = np.zeros(int(16000 * it.get('gap', 0))); y = np.concatenate([np.concatenate([say(p, it.get('speed', 0.9)), gap]) for p in it['parts']])
    (np.clip(y / max(0.3, np.abs(y).max()) * 0.5, -1, 1) * 32767).astype('<i2').tofile(f)
print(len(items), out)
