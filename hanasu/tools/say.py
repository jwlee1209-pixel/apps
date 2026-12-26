# 글 목록을 지어낸 목소리(Supertonic 3)로 읽혀 16kHz 16비트 소리로 둔다: python3 tools/say.py 폴더 묶음 목소리,목소리 [빠르기 0.95]
#  폴더/list/<묶음>.json → 폴더/snd/<묶음>/<목소리>/<id>.pcm. 묶음 이름이 J 로 끝나면 일본어로, K 로 끝나면 한국말로 읽는다(한글로 적은 일본어 = 한국 억양)
#  pip install supertonic scipy (모형은 처음 한 번 저절로 받는다. 열 목소리 F1~F5·M1~M5). 그림 처리 장치 없이 문장 하나에 0.6초쯤
import json, os, sys, time, numpy as np
from scipy.signal import resample_poly
from supertonic import TTS
from supertonic.core import Style
root, name, voices = sys.argv[1:4]; speed = float(sys.argv[4]) if len(sys.argv) > 4 else 0.95; lang = 'ko' if name.endswith('K') else 'ja'
tts = TTS(auto_download=True); m = tts.model; items = json.load(open(f'{root}/list/{name}.json', encoding='utf-8')); t0 = time.time(); n = 0
for v in voices.split(','):
    d = f'{root}/snd/{name}/{v}'; os.makedirs(d, exist_ok=True); st = tts.get_voice_style(voice_name=v)
    todo = sorted((x for x in items if not os.path.exists(f"{d}/{x['id']}.pcm")), key=lambda x: len(x['text']))
    for i in range(0, len(todo), 8):
        B = todo[i:i + 8]; S = Style(np.repeat(st.ttl, len(B), 0), np.repeat(st.dp, len(B), 0)); np.random.seed(sum(map(ord, v)) * 1000 + i)
        w, dur = m([x['text'] for x in B], S, 5, speed, lang)
        for k, x in enumerate(B):
            y = resample_poly(w[k][:int(dur[k] * 44100)], 160, 441); (np.clip(y, -1, 1) * 32767).astype('<i2').tofile(f"{d}/{x['id']}.pcm"); n += 1
    print(name, v, n, round(time.time() - t0), '초', flush=True)
