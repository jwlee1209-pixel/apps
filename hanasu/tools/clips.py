# 앱에 넣는 소리: 높낮이 짝(PITCH_CLIP)과 ‘시험해 보기’ 문장(EAR_CLIP) → src/data/clips.js
#  python3 tools/clips.py  (pip install pyopenjtalk-plus, ffmpeg 필요). Open JTalk 과 HTS voice “Mei”(CC BY 3.0). 악센트는 사전 값(핵 자리)을 확인해 넣는다
import base64, json, os, subprocess, sys, tempfile, numpy as np, pyopenjtalk
from scipy.io import wavfile
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'data', 'clips.js')
# 표기: (읽을 글, 핵 자리, 높낮이). 뒤에 が 를 붙여 읽힌다: 낱말만 읽으면 끝에서 떨어지는지(橋)를 들을 수 없다
PAIRS = {'雨[あめ]': ('雨', 1, '100'), '飴[あめ]': ('飴', 0, '011'), '箸[はし]': ('箸', 1, '100'), '橋[はし]': ('橋', 2, '010'), '牡蠣[かき]': ('牡蠣', 1, '100'), '柿[かき]': ('柿', 0, '011'), '鮭[さけ]': ('鮭', 1, '100'), '酒[さけ]': ('酒', 0, '011')}
SENT = sys.argv[1] if len(sys.argv) > 1 else 'スーパーで野菜や果物を買いました'
def mp3(text, speed, pad=0.12, rate=24000, br='24k'):
    x, sr = pyopenjtalk.tts(text, speed=speed); x = np.asarray(x, dtype=np.float64); x = x / max(1, np.abs(x).max()) * 0.85
    q = np.zeros(int(sr * pad)); x = np.concatenate([q, x, q])
    with tempfile.TemporaryDirectory() as d:
        wavfile.write(f'{d}/a.wav', sr, (x * 32767).astype(np.int16)); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'{d}/a.wav', '-ac', '1', '-ar', str(rate), '-b:a', br, '-map_metadata', '-1', f'{d}/a.mp3'], check=True)
        return base64.b64encode(open(f'{d}/a.mp3', 'rb').read()).decode()
clips = {}
for ja, (t, acc, p) in PAIRS.items():
    f = pyopenjtalk.run_frontend(t); got = f[0]['acc']
    if len(f) != 1 or got != acc: sys.exit(f'{ja}: 사전의 악센트가 {got} (생각한 것 {acc})')
    clips[ja] = {'p': p, 'b': mp3(t + 'が', 0.8)}
js = '// tools/clips.py 가 만든다(손으로 고치지 않는다). Open JTalk + HTS voice “Mei”(MMDAgent Project Team, CC BY 3.0). p 뒤에 붙인 が 까지 박마다의 높낮이(0 낮음 1 높음), b MP3\n'
js += 'const PITCH_CLIP = ' + json.dumps(clips, ensure_ascii=False) + ';\n'
js += '// 설정의 ‘시험해 보기’에 쓰는 문장\nconst EAR_CLIP = ' + json.dumps({'s': SENT, 'b64': mp3(SENT, 0.9, 0.3)}, ensure_ascii=False) + ';\n'
open(OUT, 'w', encoding='utf-8').write(js); print('clips', len(js) // 1024, 'KB', {k: len(v['b']) for k, v in clips.items()})
